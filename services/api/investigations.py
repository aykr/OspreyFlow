"""Investigation metadata — `spec/03_CONDUIT_MIDDLEWARE.md` §3.1.

Neither the graph itself (the Vault's job) nor ephemeral working-set state
(Valkey's job, `working_set/store.py`) — an investigation record is small,
relational, control-plane metadata: who created it and when. Postgres already
exists in this phase for the audit stream, so investigation metadata lives in the same database
rather than inventing a fourth store for a handful of columns.

**R90 (ADR-052 Amendment 13): a level comes from the person's unit and role,** never from sharing
one person at a time. In the case's unit (`schemas.units`), a holder of `work_cases` (Analyst, Data
engineer) works every case at Editor and a holder of `read_cases` (Reports viewer) reads every case
at Viewer; the case's Author grant gives Author. Person and team grants at Editor or Viewer, and the
unit-wide level, are no longer read: their rows are kept for the history. A dashboard identity (a
principal whose routes are limited, ADR-148 Amendment 10) takes no level from its role, only the
grant its case's Author gave it.

**`owning_unit` is the investigation-level authorization boundary** —
the divergence-review fix: every investigation-scoped route in `app.py`
now checks that the case's unit is among the person's units (`schemas.units`) before doing
anything else. Deliberately shaped like `Handling.owning_unit`
(`01_DOMAIN_MODEL.md` §2.2) rather than a new concept, and deliberately
*not* `clearance`-gated — a shared investigation is exactly the case this
column exists to allow, with node/edge-level visibility still governed
separately by the handling filter on every read
(`working_set/service.py`'s `_project`).
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable, Sequence
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import cast, get_args

import asyncpg
from pydantic import BaseModel, Field, field_validator

from conduit_common.identity import new_id
from schemas.domain import DomainPack, Principal
from schemas.rights import Right, rights_for, teams_of
from schemas.units import UnitNotDeclaredError, units_of

logger = logging.getLogger(__name__)

#: What a stored pack may be. `schemas.domain.DomainPack` is the one definition (ADR-126).
_KNOWN_PACKS: frozenset[str] = frozenset(get_args(DomainPack))

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS investigations (
    id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL,
    created_by TEXT NOT NULL,
    owning_unit TEXT NOT NULL
);
"""

#: ADR-052. Applied once: `investigation_grants` not existing yet is what marks a database from
#: before the change, so the migration below runs exactly then and never again (an Author who
#: removes the creator's own grant must not have it put back by a restart).
_ACCESS_SQL = """
ALTER TABLE investigations ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';
ALTER TABLE investigations ADD COLUMN IF NOT EXISTS unit_level TEXT;
ALTER TABLE investigations ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
ALTER TABLE investigations ADD COLUMN IF NOT EXISTS removed_by TEXT;
CREATE TABLE IF NOT EXISTS investigation_grants (
    investigation_id TEXT NOT NULL REFERENCES investigations (id),
    account_id TEXT NOT NULL,
    level TEXT NOT NULL,
    PRIMARY KEY (investigation_id, account_id)
);
CREATE TABLE IF NOT EXISTS investigation_access_history (
    id BIGSERIAL PRIMARY KEY,
    investigation_id TEXT NOT NULL REFERENCES investigations (id),
    changed_at TIMESTAMPTZ NOT NULL,
    changed_by TEXT NOT NULL,
    action TEXT NOT NULL,
    subject TEXT NOT NULL,
    level TEXT
);
"""

#: ADR-084. Which case tabs an account has closed: a row means hidden, and no row means open. One
#: row per account and case, so closing a tab says nothing about anyone else's strip of tabs.
_TAB_SQL = """
CREATE TABLE IF NOT EXISTS investigation_tab_state (
    investigation_id TEXT NOT NULL REFERENCES investigations (id),
    account_id TEXT NOT NULL,
    hidden_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (investigation_id, account_id)
);
"""

#: ADR-126 decision 1. The case's domain packs: NULL until anyone chooses (read as the empty list,
#: the POLE core model), an array once someone has, `{}` included. Run on every start, so a database
#: from before the change gains the column. There is no CHECK constraint, so a new pack needs no
#: constraint change; an unknown value is refused on the way in and dropped on the way out.
_DOMAIN_SQL = "ALTER TABLE investigations ADD COLUMN IF NOT EXISTS domains TEXT[]"

#: The owner's answer to the access lane's Q2 (ADR-052 Amendment 14): the cases an administrator
#: chose for each dashboard identity to pull, by its account id. The only way a dashboard reaches a
#: case: no grant and no role gives it one.
#:
#: `dashboard_accounts` (0.7.6, hand-off 002) is the store's own record of which accounts are
#: dashboard identities': written when one is registered at Admin › Dashboards and whenever its
#: cases are chosen, filled from `dashboard_cases` at start, and kept when the dashboard is removed
#: (an account id is never a person's after). Every level query reads it, so an account recorded
#: there is held to its chosen cases by the query itself, whatever the principal's `routes` say.
_DASHBOARD_SQL = """
CREATE TABLE IF NOT EXISTS dashboard_cases (
    account_id TEXT NOT NULL,
    investigation_id TEXT NOT NULL REFERENCES investigations (id),
    chosen_by TEXT NOT NULL,
    chosen_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (account_id, investigation_id)
);
CREATE TABLE IF NOT EXISTS dashboard_accounts (
    account_id TEXT PRIMARY KEY,
    registered_at TIMESTAMPTZ NOT NULL
);
INSERT INTO dashboard_accounts (account_id, registered_at)
    SELECT DISTINCT account_id, now() FROM dashboard_cases ON CONFLICT DO NOTHING;
"""

#: ADR-052 Amendment 15 (D-151): when the purge took what a removed case alone held. The row itself
#: is kept, a tombstone the audit stream's rows still name; a purged case is never restored.
_PURGE_SQL = "ALTER TABLE investigations ADD COLUMN IF NOT EXISTS purged_at TIMESTAMPTZ"

#: ADR-052 Amendment 15 (D-151, proposed as a constant): how long a removed case can be restored,
#: and after which the purge takes what it alone held. The same 30 days as a removed site plan's
#: file (`sites.KEEP_REMOVED_DAYS`), which is a constant too: no deployment setting holds either.
KEEP_REMOVED_CASE_DAYS = 30

def is_unit_administrator(principal: Principal) -> bool:
    """Whether the principal is an administrator of the case's own unit, as ADR-052 §4's safety net
    asks it: a holder of `administer_system` (RR-1 F3; D-227: a role is only a bundle of rights, so
    the Administrator is whoever holds the right, by the role or singly). Never a dashboard
    identity."""
    return Right.ADMINISTER_SYSTEM in rights_for(principal.roles) and not is_dashboard(principal)


_MIGRATE_EXISTING_SQL = """
UPDATE investigations SET unit_level = 'viewer';
INSERT INTO investigation_grants (investigation_id, account_id, level)
    SELECT id, created_by, 'author' FROM investigations ON CONFLICT DO NOTHING;
"""

#: ADR-112 Amendment 5 decision 3 (L2.5): a team holds a case level as `team:<its role's id>`, and
#: a person holds it through each team whose role (`role:<id>`) their token carries on this
#: request: read from the principal every time, never kept, so it ends when they leave the team.
#: A person's level is the highest they hold, in their own name or through a team.
TEAM_GRANT_PREFIX = "team:"


async def case_name_for_a_dataset(
    investigations: InvestigationStore, maker: Principal, unit: str, dataset_name: str
) -> str:
    """D-154: a dataset's own case is named after the dataset; if a live case of `unit` (the unit
    the case will be made in) already has that name, "<dataset name> (dataset)". Cases already
    made keep their names. D-170: only a case the maker may open counts (`has_live_case_named`,
    through the store's access step), so the name never tells the maker of a case hidden from
    them."""
    name = dataset_name.strip()
    if await investigations.has_live_case_named(maker, unit, name):
        return f"{name} (dataset)"
    return name


def grant_subjects(principal: Principal) -> list[str]:
    """Whom a case's grants may name for this principal: the account, and each team it is in (a
    team may still be a home case's Author, a dataset's owners: ADR-145 Amendment 4)."""
    teams = teams_of(principal.roles)
    return [principal.id, *(f"{TEAM_GRANT_PREFIX}{t}" for t in teams)]


def is_dashboard(principal: Principal) -> bool:
    """A dashboard identity as the resolver built it: admitted to a few routes only (ADR-148
    Amendment 10). Not the only check: every level query also asks `dashboard_accounts` for the
    account, so the store holds a dashboard to its chosen cases even with no routes named."""
    return principal.routes is not None


def role_level(principal: Principal) -> AccessLevel | None:
    """R90: the level a person's role gives them on every case of their unit. A dashboard identity
    takes none from its role (it holds `reports_viewer`), only its grant."""
    if is_dashboard(principal):
        return None
    held = rights_for(principal.roles)
    if Right.WORK_CASES in held:
        return AccessLevel.EDITOR
    if Right.READ_CASES in held:
        return AccessLevel.VIEWER
    return None


#: Which grants a principal's level reads (every level query below writes it out, so the principal
#: predicate is visibly in each, ADR-041): an Author grant, anyone's; a dashboard's (`$5`, or its
#: account in `dashboard_accounts`), only a case chosen for it, which the `WHERE` asks itself.
_LEVEL_SQL = (
    "SELECT i.id, i.name, i.created_at, i.created_by, i.owning_unit, i.domains, "
    "(SELECT g.level FROM investigation_grants g "
    "WHERE g.investigation_id = i.id AND g.account_id = ANY($3::text[]) "
    "AND g.level = 'author' "
    "ORDER BY CASE g.level WHEN 'author' THEN 3 WHEN 'editor' THEN 2 ELSE 1 END DESC "
    "LIMIT 1) AS grant_level, EXISTS (SELECT 1 FROM dashboard_cases d "
    "WHERE d.investigation_id = i.id AND d.account_id = $4::text) AS chosen, "
    "($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
    "WHERE a.account_id = $4::text)) AS dashboard "
    "FROM investigations i "
    "WHERE i.id = $1 AND i.owning_unit = ANY($2::text[]) AND i.removed_at IS NULL "
    "AND (NOT ($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
    "WHERE a.account_id = $4::text)) OR EXISTS (SELECT 1 FROM dashboard_cases c "
    "WHERE c.investigation_id = i.id AND c.account_id = $4::text))"
)

#: The store's one step for which cases a principal may open (R90; ADR-052 Amendment 14), the
#: `WHERE` of `list_for` and of every read that lists cases as a person sees them (D-170): a live
#: case of their units, and then, for a dashboard identity (its routes, `$5`, or its account in
#: `dashboard_accounts`), only one chosen for it; for anyone else, every one when their role opens
#: cases (`$4`), else only one they or a team of theirs is Author of. Bound, in this order: `$1`
#: `principal.units`, `$2` `grant_subjects(principal)`, `$3` `principal.id`, `$4`
#: `role_level(principal) is not None`, `$5` `is_dashboard(principal)`.
_OPENS_SQL = (
    "i.owning_unit = ANY($1::text[]) AND i.removed_at IS NULL "
    "AND CASE WHEN ($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
    "WHERE a.account_id = $3::text)) "
    "THEN EXISTS (SELECT 1 FROM dashboard_cases c "
    "WHERE c.investigation_id = i.id AND c.account_id = $3::text) "
    "ELSE ($4::boolean OR EXISTS (SELECT 1 FROM investigation_grants o "
    "WHERE o.investigation_id = i.id AND o.account_id = ANY($2::text[]) "
    "AND o.level = 'author')) END"
)

#: D-202: the case list's `q` (`$6`, or NULL for none), in the store's `WHERE` beside `_OPENS_SQL`,
#: so a page and its counts are narrowed by one predicate. `strpos`, not `LIKE`: the words are
#: matched as typed, never as a pattern.
_WORDS_SQL = "($6::text IS NULL OR strpos(lower(i.name), lower($6::text)) > 0)"

#: D-202: the cases the reader is the Author of, as `_parse_level_row` reads a level: a person by
#: an Author grant to them or one of their teams (`$2`); a dashboard (`$5`, or its account) never.
_AUTHORED_SQL = (
    "(NOT ($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
    "WHERE a.account_id = $3::text)) AND EXISTS (SELECT 1 FROM investigation_grants g "
    "WHERE g.investigation_id = i.id AND g.account_id = ANY($2::text[]) "
    "AND g.level = 'author'))"
)

_RANK = {"viewer": 1, "editor": 2, "author": 3}


class AccessLevel(StrEnum):
    """What an account may do on a case; each level includes the one below (ADR-052 §1)."""

    VIEWER = "viewer"
    EDITOR = "editor"
    AUTHOR = "author"

    @property
    def rank(self) -> int:
        return _RANK[self.value]


class InsufficientAccessError(Exception):
    """The account holds a level on the case, but not the one this action needs. A 403: unlike
    "no level at all" (a 404, so the case's existence does not leak), the account can already see
    that the case exists."""


class AccessHistoryEntry(BaseModel):
    changed_at: datetime
    changed_by: str
    action: str
    subject: str
    level: str | None = None
    #: Who changed the case, and the account a hand-over or grant named, by name (0.7.5 group 7):
    #: set by the history route from the directory, never stored; none where it has no name.
    changed_by_name: str | None = None
    subject_name: str | None = None


class RemovedCase(BaseModel):
    """A removed case as Admin › Cases offers it back (ADR-052 Amendment 15): its id, its name and
    when it was removed, and the last moment it can be restored. Nothing inside it."""

    id: str
    name: str
    removed_at: datetime
    restorable_until: datetime


class Investigation(BaseModel):
    id: str
    name: str = ""
    created_at: datetime
    created_by: str
    owning_unit: str
    #: ADR-126: the domain packs the case carries, sorted and without repeats. Empty means the POLE
    #: core model alone. An unknown value is refused here, so no write can take one; a stored one is
    #: dropped on the way out by `_known_domains`, before it reaches this model.
    domains: list[DomainPack] = Field(default_factory=list)
    #: ADR-126 decision 2: someone has chosen (the column is not NULL), `{}` included. Not on the
    #: wire (`exclude`): it is for a case opened from this one's alert, which takes the stored value
    #: exactly, so one opened from a never-chosen case is never chosen too. See
    #: `domains_to_inherit`.
    domains_chosen: bool = Field(default=False, exclude=True)

    def domains_to_inherit(self) -> list[DomainPack] | None:
        """What a case opened from this one's alert is created with: the stored value, NULL (None)
        included, not the read-side list, which cannot tell "never chosen" from "chosen POLE"."""
        return self.domains if self.domains_chosen else None

    @field_validator("domains")
    @classmethod
    def _sorted_without_repeats(cls, value: list[DomainPack]) -> list[DomainPack]:
        return sorted(set(value))


class CasePage(BaseModel):
    """D-202: one page of the reader's cases (`InvestigationStore.page_for`), each with the level
    they hold, and the store's own counts under the same predicate: `total`, the rows of this
    listing (all of them, or the Author's alone); `listed`, every case the reader holds a level on
    under the words; `authored`, those they are the Author of."""

    rows: list[tuple[Investigation, AccessLevel]]
    total: int = Field(ge=0)
    listed: int = Field(ge=0)
    authored: int = Field(ge=0)


def _known_domains(stored: Sequence[str] | None, investigation_id: str) -> list[str]:
    """The stored column as the empty list when NULL, without any value the model does not know
    (written by hand, or left by a removed pack). Such a value is logged and dropped, never an
    error: every case-scoped route reads the case through `get_authorized`, so a strict read would
    make the whole case unreadable (ADR-126 decision 1)."""
    if stored is None:
        return []
    unknown = sorted({value for value in stored if value not in _KNOWN_PACKS})
    if unknown:
        logger.warning(
            "case %s holds domain packs this deployment does not know, ignored: %s",
            investigation_id,
            ", ".join(unknown),
        )
    return [value for value in stored if value in _KNOWN_PACKS]


def _domain_fields(row: asyncpg.Record) -> dict[str, object]:
    """The `domains` and `domains_chosen` fields of a case row, as stored."""
    return {
        "domains": _known_domains(row["domains"], row["id"]),
        "domains_chosen": row["domains"] is not None,
    }


def _checked_domains(domains: Sequence[str]) -> list[DomainPack]:
    """`domains` as the model holds it: sorted, without repeats, and a `ValueError` naming any pack
    this deployment does not know."""
    unknown = sorted({value for value in domains if value not in _KNOWN_PACKS})
    if unknown:
        raise ValueError(
            f"unknown domain packs {', '.join(unknown)}; domains are among "
            f"{', '.join(sorted(_KNOWN_PACKS))}"
        )
    return sorted({cast(DomainPack, value) for value in domains})


class DashboardCaseRefusedError(Exception):
    """A case chosen for a dashboard that is not a live case of its unit: one answer for another
    unit's, a removed one and one that does not exist (rule 3)."""


class InvestigationNotFoundError(Exception):
    """Also raised — deliberately, not a 403 — when the investigation
    exists but `principal.org_unit` does not match `owning_unit`: the
    existence-leak discipline `00_ARCHITECTURE.md` §5 already applies at
    node/edge level extends to the investigation id itself. An
    unauthorised principal must not be able to tell "wrong unit" apart
    from "no such investigation" from outside."""


class InvestigationStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str) -> InvestigationStore:
        # `min_size`/`max_size` — `hotlists.py::HotlistStore.connect`'s own comment has the full
        # Stage 6c connection-ceiling reasoning. Sized larger than the control-plane stores: every
        # investigation-scoped route depends on this one via the level dependencies.
        pool = await asyncpg.create_pool(dsn=dsn, min_size=2, max_size=8)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
            # One Conduit instance migrates; another starting at the same moment waits and then
            # finds the tables already there.
            async with conn.transaction():
                await conn.execute("SELECT pg_advisory_xact_lock(52052)")
                first_time = (
                    await conn.fetchval("SELECT to_regclass('investigation_grants')") is None
                )
                await conn.execute(_ACCESS_SQL)
                await conn.execute(_TAB_SQL)
                await conn.execute(_DOMAIN_SQL)
                await conn.execute(_DASHBOARD_SQL)
                await conn.execute(_PURGE_SQL)
                if first_time:
                    await conn.execute(_MIGRATE_EXISTING_SQL)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def create(
        self,
        principal: Principal,
        *,
        name: str,
        domains: Sequence[str] | None = None,
        unit: str | None = None,
    ) -> Investigation:
        """`owning_unit` is always the *acting* principal's own `org_unit`, never another case's.
        The creator is the case's first Author, and every Analyst, Data engineer and Reports viewer
        of the unit reaches it at once through their role (R90, ADR-052 Amendment 13).

        `domains` (ADR-126): None leaves the column NULL, "never chosen"; a list, empty included,
        is a choice. An unknown pack is a `ValueError`, before any row is written."""
        if not units_of(principal):
            # R89 (pen-test finding S-10): nothing is made under a unit not on the declared list.
            raise UnitNotDeclaredError(principal.id)
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("a case needs a name")
        chosen = None if domains is None else _checked_domains(domains)
        investigation = Investigation(
            id=new_id(),
            name=clean_name,
            created_at=datetime.now(UTC),
            created_by=principal.id,
            # R92 (D-130 answer 2): a case belongs to its dataset's unit, which its caller names
            # (`unit`, a dataset the caller has already reached); else the creator's first unit.
            owning_unit=unit if unit is not None else principal.org_unit,
            domains=chosen or [],
            domains_chosen=chosen is not None,
        )
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "INSERT INTO investigations "
                "(id, name, created_at, created_by, owning_unit, domains) "
                "VALUES ($1, $2, $3, $4, $5, $6)",
                investigation.id,
                investigation.name,
                investigation.created_at,
                investigation.created_by,
                investigation.owning_unit,
                chosen,
            )
            await conn.execute(
                "INSERT INTO investigation_grants (investigation_id, account_id, level) "
                "VALUES ($1, $2, 'author')",
                investigation.id,
                principal.id,
            )
            await self._record(
                conn, investigation.id, principal.id, "create", principal.id, AccessLevel.AUTHOR
            )
        return investigation

    async def get(self, investigation_id: str) -> Investigation:
        """No authorization check here — this is the raw record lookup.
        `get_authorized` is what every route actually uses."""
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT id, name, created_at, created_by, owning_unit, domains "
                "FROM investigations WHERE id = $1 AND removed_at IS NULL",
                investigation_id,
            )
        if row is None:
            raise InvestigationNotFoundError(investigation_id)
        return Investigation(**{**dict(row), **_domain_fields(row)})

    @staticmethod
    def _parse_level_row(
        row: asyncpg.Record | None, principal: Principal
    ) -> tuple[Investigation, AccessLevel | None] | None:
        """The case and the level held on it, from the row both queries below return. A person's
        level is the higher of the grant the query read and their role level (`role_level`); a
        dashboard's, as the query itself answered it (`dashboard`), is Viewer on a case chosen for
        it and nothing else: no grant and no role (ADR-052 Amendment 14)."""
        if row is None:
            return None
        held: list[AccessLevel] = []
        if row["dashboard"]:
            if row["chosen"]:
                held.append(AccessLevel.VIEWER)
        else:
            if row["grant_level"] is not None:
                held.append(AccessLevel(row["grant_level"]))
            if (by_role := role_level(principal)) is not None:
                held.append(by_role)
        level = max(held, key=lambda held_level: held_level.rank) if held else None
        fields = {k: row[k] for k in ("id", "name", "created_at", "created_by", "owning_unit")}
        fields.update(_domain_fields(row))
        return Investigation(**fields), level

    async def effective_level(
        self, investigation_id: str, principal: Principal
    ) -> AccessLevel | None:
        found = await self._fetch_level(investigation_id, principal)
        return None if found is None else found[1]

    async def _fetch_level(
        self, investigation_id: str, principal: Principal
    ) -> tuple[Investigation, AccessLevel | None] | None:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                _LEVEL_SQL,
                investigation_id,
                principal.units,
                grant_subjects(principal),
                principal.id,
                is_dashboard(principal),
            )
        return self._parse_level_row(row, principal)

    async def get_authorized(
        self, investigation_id: str, principal: Principal, *, need: AccessLevel
    ) -> Investigation:
        """The one method every route calls, with the level the route needs (ADR-052 §2).

        No level at all — no such case, another unit's case, or a case of the unit this person's
        role does not open — is `InvestigationNotFoundError`, one and the same, so the case's
        existence does not leak (ADR-041). A level too low for `need` is
        `InsufficientAccessError`. A grant never widens what the unit, clearance and handling rules
        already allow: the unit check is in the query and the others are applied by every read the
        route goes on to make."""
        # The query is written out here, not delegated, so that the principal predicate is
        # visibly in this method's own body (ADR-041's `authorized-query-check`): the case's unit
        # among the person's units (R89's one helper), and the grants their level may read.
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT i.id, i.name, i.created_at, i.created_by, i.owning_unit, i.domains, "
                "(SELECT g.level FROM investigation_grants g "
                "WHERE g.investigation_id = i.id AND g.account_id = ANY($3::text[]) "
                "AND g.level = 'author' "
                "ORDER BY CASE g.level WHEN 'author' THEN 3 WHEN 'editor' THEN 2 ELSE 1 END DESC "
                "LIMIT 1) AS grant_level, EXISTS (SELECT 1 FROM dashboard_cases d "
                "WHERE d.investigation_id = i.id AND d.account_id = $4::text) AS chosen, "
                "($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
                "WHERE a.account_id = $4::text)) AS dashboard "
                "FROM investigations i "
                "WHERE i.id = $1 AND i.owning_unit = ANY($2::text[]) AND i.removed_at IS NULL "
                "AND (NOT ($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
                "WHERE a.account_id = $4::text)) OR EXISTS (SELECT 1 FROM dashboard_cases c "
                "WHERE c.investigation_id = i.id AND c.account_id = $4::text))",
                investigation_id,
                principal.units,
                grant_subjects(principal),
                principal.id,
                is_dashboard(principal),
            )
        found = self._parse_level_row(row, principal)
        if found is None:
            raise InvestigationNotFoundError(investigation_id)
        investigation, level = found
        if level is None:
            raise InvestigationNotFoundError(investigation_id)
        if level.rank < need.rank:
            raise InsufficientAccessError(
                f"{need.value} access is needed on this case; this account has {level.value}"
            )
        return investigation

    # --- managing access (ADR-052 §4, §5) ------------------------------------------------

    @staticmethod
    async def _record(
        conn: asyncpg.Connection,
        investigation_id: str,
        by: str,
        action: str,
        subject: str,
        level: AccessLevel | None,
    ) -> None:
        await conn.execute(
            "INSERT INTO investigation_access_history "
            "(investigation_id, changed_at, changed_by, action, subject, level) "
            "VALUES ($1, $2, $3, $4, $5, $6)",
            investigation_id,
            datetime.now(UTC),
            by,
            action,
            subject,
            None if level is None else level.value,
        )

    async def set_grant(
        self, investigation_id: str, account_id: str, level: AccessLevel, *, by: Principal
    ) -> None:
        """Authorisation is the caller's job (an Author, or `osprey-admin`); this records it."""
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "INSERT INTO investigation_grants (investigation_id, account_id, level) "
                "VALUES ($1, $2, $3) "
                "ON CONFLICT (investigation_id, account_id) DO UPDATE SET level = EXCLUDED.level",
                investigation_id,
                account_id,
                level.value,
            )
            await self._record(conn, investigation_id, by.id, "grant", account_id, level)

    async def remove_grant(self, investigation_id: str, account_id: str, *, by: Principal) -> None:
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "DELETE FROM investigation_grants WHERE investigation_id = $1 AND account_id = $2",
                investigation_id,
                account_id,
            )
            await self._record(conn, investigation_id, by.id, "revoke", account_id, None)

    async def dashboard_cases_read(self, account_id: str, principal: Principal) -> list[str]:
        """The live cases chosen for a dashboard, by name, newest first, of the reader's units, the
        units asked in the query's own `WHERE` (FE10; rule 3; the C3 review's M1)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT i.name FROM dashboard_cases d JOIN investigations i "
                "ON i.id = d.investigation_id WHERE d.account_id = $1 "
                "AND i.owning_unit = ANY($2::text[]) AND i.removed_at IS NULL "
                "ORDER BY i.created_at DESC, i.id DESC",
                account_id,
                principal.units,
            )
        return [r["name"] for r in rows]

    async def dashboard_choices(self, account_id: str) -> set[str]:
        """The cases chosen for a dashboard identity (ADR-052 Amendment 14), live or not."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT investigation_id FROM dashboard_cases WHERE account_id = $1", account_id
            )
        return {r["investigation_id"] for r in rows}

    async def dashboards_of_case(self, investigation_id: str) -> list[str]:
        """The dashboard identities chosen to pull a case, by account id, sorted."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT account_id FROM dashboard_cases WHERE investigation_id = $1 "
                "ORDER BY account_id",
                investigation_id,
            )
        return [r["account_id"] for r in rows]

    async def choose_dashboard_cases(
        self, account_id: str, case_ids: Sequence[str], units: Sequence[str], *, by: Principal
    ) -> list[str]:
        """Admin › Dashboards' choice (ADR-052 Amendment 14), the set whole, in one transaction:
        each case must be a live case of `units` (the dashboard's, which the caller has held to
        the administrator's own); any other refuses the whole choice (`DashboardCaseRefusedError`)
        with nothing changed. Returns the chosen ids, sorted."""
        wanted = sorted(set(case_ids))
        async with self._pool.acquire() as conn, conn.transaction():
            live = {
                r["id"]
                for r in await conn.fetch(
                    "SELECT id FROM investigations WHERE id = ANY($1::text[]) "
                    "AND owning_unit = ANY($2::text[]) AND removed_at IS NULL",
                    wanted,
                    list(units),
                )
            }
            if live != set(wanted):
                raise DashboardCaseRefusedError("a case chosen is not a live case of its unit")
            now = datetime.now(UTC)
            await self._record_dashboard_account(conn, account_id, now)
            await conn.execute("DELETE FROM dashboard_cases WHERE account_id = $1", account_id)
            for case_id in wanted:
                await conn.execute(
                    "INSERT INTO dashboard_cases (account_id, investigation_id, chosen_by, "
                    "chosen_at) VALUES ($1, $2, $3, $4)",
                    account_id,
                    case_id,
                    by.id,
                    now,
                )
        return wanted

    @staticmethod
    async def _record_dashboard_account(
        conn: asyncpg.Connection, account_id: str, now: datetime
    ) -> None:
        await conn.execute(
            "INSERT INTO dashboard_accounts (account_id, registered_at) VALUES ($1, $2) "
            "ON CONFLICT (account_id) DO NOTHING",
            account_id,
            now,
        )

    async def register_dashboard_account(self, account_id: str) -> None:
        """Records `account_id` as a dashboard identity's (Admin › Dashboards' registration), so
        every level query holds it to its chosen cases, none yet, whatever its principal's routes.
        Kept when the dashboard is removed."""
        async with self._pool.acquire() as conn:
            await self._record_dashboard_account(conn, account_id, datetime.now(UTC))

    async def revoke_everywhere(self, account_id: str, *, by: Principal) -> list[str]:
        """Every case grant an account holds, removed and each recorded as a revoke: a dashboard
        identity removed from Admin › Dashboards (ADR-148 Amendment 10). The cases it held a level
        in, which the caller counts and never shows."""
        async with self._pool.acquire() as conn, conn.transaction():
            # ADR-052 Amendment 14: the cases chosen for it go too.
            await conn.execute("DELETE FROM dashboard_cases WHERE account_id = $1", account_id)
            cases = [
                str(row["investigation_id"])
                for row in await conn.fetch(
                    "DELETE FROM investigation_grants WHERE account_id = $1 "
                    "RETURNING investigation_id",
                    account_id,
                )
            ]
            for investigation_id in cases:
                await self._record(conn, investigation_id, by.id, "revoke", account_id, None)
        return cases

    async def grants_in_units(self, account_id: str, units: Sequence[str]) -> int:
        """How many cases of `units` an account holds a grant on (5.2's preview of a move, D-130
        answer 9): a count, never which."""
        if not units:
            return 0
        async with self._pool.acquire() as conn:
            found = await conn.fetchval(
                "SELECT count(*) FROM investigation_grants g JOIN investigations i "
                "ON i.id = g.investigation_id AND i.removed_at IS NULL "
                "WHERE g.account_id = $1 AND i.owning_unit = ANY($2::text[])",
                account_id,
                list(units),
            )
        return int(found or 0)

    async def revoke_in_units(
        self, account_id: str, units: Sequence[str], *, by: Principal
    ) -> list[str]:
        """0.7.6 item 5.2 (D-130 answer 7, as R208): a person moved out of `units` loses their own
        grants on those units' cases, each recorded as a revoke; a team's grant is the team's. The
        cases, which the caller counts and never shows."""
        if not units:
            return []
        async with self._pool.acquire() as conn, conn.transaction():
            cases = [
                str(row["investigation_id"])
                for row in await conn.fetch(
                    "DELETE FROM investigation_grants g USING investigations i "
                    "WHERE i.id = g.investigation_id AND g.account_id = $1 "
                    "AND i.owning_unit = ANY($2::text[]) RETURNING g.investigation_id",
                    account_id,
                    list(units),
                )
            ]
            for investigation_id in cases:
                await self._record(conn, investigation_id, by.id, "revoke", account_id, None)
        return cases

    async def set_author(
        self, investigation_id: str, account_id: str, *, by: Principal, action: str
    ) -> list[str]:
        """R90's Hand over, and Admin › Cases' Change Author (`action`, `hand_over` or
        `change_author`): `account_id` becomes the case's one Author and every other Author grant
        ends, a person's or a team's, in one transaction with one history entry. Authorisation and
        who may be named are the caller's. Returns the Authors before. A case that is gone (removed
        a moment ago) is `InvestigationNotFoundError`, with nothing written."""
        async with self._pool.acquire() as conn, conn.transaction():
            exists = await conn.fetchval(
                "SELECT id FROM investigations WHERE id = $1 AND removed_at IS NULL FOR UPDATE",
                investigation_id,
            )
            if exists is None:
                raise InvestigationNotFoundError(investigation_id)
            before = [
                r["account_id"]
                for r in await conn.fetch(
                    "DELETE FROM investigation_grants WHERE investigation_id = $1 "
                    "AND level = 'author' RETURNING account_id",
                    investigation_id,
                )
            ]
            await conn.execute(
                "INSERT INTO investigation_grants (investigation_id, account_id, level) "
                "VALUES ($1, $2, 'author') ON CONFLICT (investigation_id, account_id) "
                "DO UPDATE SET level = 'author'",
                investigation_id,
                account_id,
            )
            await self._record(
                conn, investigation_id, by.id, action, account_id, AccessLevel.AUTHOR
            )
        return sorted(before)

    async def authors(self, investigation_id: str) -> list[str]:
        """The case's Authors, by account id (a team's as `team:<id>`), sorted: one for a case made
        or handed over since R90; a home case may hold its dataset's several owners."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT account_id FROM investigation_grants "
                "WHERE investigation_id = $1 AND level = 'author' ORDER BY account_id",
                investigation_id,
            )
        return [r["account_id"] for r in rows]

    async def access_history(self, investigation_id: str) -> list[AccessHistoryEntry]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT changed_at, changed_by, action, subject, level "
                "FROM investigation_access_history WHERE investigation_id = $1 ORDER BY id",
                investigation_id,
            )
        return [AccessHistoryEntry(**dict(r)) for r in rows]

    # --- stage 2: listing, naming, reading who holds what ---------------------------------

    async def list_for(self, principal: Principal) -> list[tuple[Investigation, AccessLevel]]:
        """The cases `principal` holds a level on, newest first, with that level: every live case
        of their units when their role opens cases (R90), else only those a grant opens; a
        dashboard identity's (its routes, or its account in `dashboard_accounts`), only the cases
        chosen for it, whatever its role (ADR-052 Amendment 14). Another unit's cases never appear,
        whatever grants exist (ADR-052 §7)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT i.id, i.name, i.created_at, i.created_by, i.owning_unit, i.domains, "
                "(SELECT g.level FROM investigation_grants g "
                "WHERE g.investigation_id = i.id AND g.account_id = ANY($2::text[]) "
                "AND g.level = 'author' "
                "ORDER BY CASE g.level WHEN 'author' THEN 3 WHEN 'editor' THEN 2 ELSE 1 END DESC "
                "LIMIT 1) AS grant_level, EXISTS (SELECT 1 FROM dashboard_cases d "
                "WHERE d.investigation_id = i.id AND d.account_id = $3::text) AS chosen, "
                "($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
                "WHERE a.account_id = $3::text)) AS dashboard "
                f"FROM investigations i WHERE {_OPENS_SQL} "
                "ORDER BY i.created_at DESC, i.id DESC",
                principal.units,
                grant_subjects(principal),
                principal.id,
                role_level(principal) is not None,
                is_dashboard(principal),
            )
        listed: list[tuple[Investigation, AccessLevel]] = []
        for row in rows:
            found = self._parse_level_row(row, principal)
            if found is not None and found[1] is not None:
                listed.append((found[0], found[1]))
        return listed

    async def page_for(
        self,
        principal: Principal,
        *,
        words: str | None,
        authored_only: bool,
        page: int,
        page_size: int,
    ) -> CasePage:
        """D-202 (hand-off 042): one page of `list_for`, in its order (newest first, then the id,
        so a page is the same on every read while nothing changes), with the counts the list's
        tabs show. **Every count is the store's, in the same `WHERE` as the rows** (rule 3): the
        rows and the counts are two reads of one predicate, `_OPENS_SQL` and the name's words, in
        one read-only snapshot, so a case the reader holds no level on is neither on a page nor
        counted, and the counts cannot disagree with the pages. `words` narrows by name, letter
        case aside (`q`); `authored_only` keeps the cases the reader is the Author of (the list's
        second tab), which a person holds only by an Author grant and a dashboard never does, as
        `_parse_level_row` reads it."""
        where = f"{_OPENS_SQL} AND {_WORDS_SQL}"
        params = (
            principal.units,
            grant_subjects(principal),
            principal.id,
            role_level(principal) is not None,
            is_dashboard(principal),
            words,
        )
        async with (
            self._pool.acquire() as conn,
            conn.transaction(isolation="repeatable_read", readonly=True),
        ):
            counted = await conn.fetchrow(
                "SELECT count(*) AS listed, "
                f"count(*) FILTER (WHERE {_AUTHORED_SQL}) AS authored "
                f"FROM investigations i WHERE {where}",
                *params,
            )
            rows = await conn.fetch(
                "SELECT i.id, i.name, i.created_at, i.created_by, i.owning_unit, i.domains, "
                "(SELECT g.level FROM investigation_grants g "
                "WHERE g.investigation_id = i.id AND g.account_id = ANY($2::text[]) "
                "AND g.level = 'author' LIMIT 1) AS grant_level, "
                "EXISTS (SELECT 1 FROM dashboard_cases d "
                "WHERE d.investigation_id = i.id AND d.account_id = $3::text) AS chosen, "
                "($5::boolean OR EXISTS (SELECT 1 FROM dashboard_accounts a "
                "WHERE a.account_id = $3::text)) AS dashboard "
                f"FROM investigations i WHERE {where} "
                f"AND (NOT $7::boolean OR {_AUTHORED_SQL}) "
                "ORDER BY i.created_at DESC, i.id DESC LIMIT $8 OFFSET $9",
                *params,
                authored_only,
                page_size,
                (page - 1) * page_size,
            )
        listed: list[tuple[Investigation, AccessLevel]] = []
        for row in rows:
            found = self._parse_level_row(row, principal)
            if found is not None and found[1] is not None:
                listed.append((found[0], found[1]))
        assert counted is not None  # an aggregate always answers one row
        everything, authored = int(counted["listed"]), int(counted["authored"])
        return CasePage(
            rows=listed,
            total=authored if authored_only else everything,
            listed=everything,
            authored=authored,
        )

    # --- ADR-084: which tabs an account has closed -------------------------------------------

    async def hidden_tab_ids(self, principal: Principal) -> set[str]:
        """The cases whose tab `principal` has closed. Only this account's own rows: the account
        is in the `WHERE`, not applied afterwards, so one account can never read another's."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT investigation_id FROM investigation_tab_state WHERE account_id = $1",
                principal.id,
            )
        return {row["investigation_id"] for row in rows}

    async def set_tab_hidden(
        self, principal: Principal, investigation_id: str, hidden: bool
    ) -> None:
        """Closes (`hidden`) or reopens `investigation_id`'s tab for `principal` alone. Whether the
        account may see the case at all is the caller's job (the route's level dependency, which
        answers 404 for a case it cannot see); this writes only the caller's own row."""
        async with self._pool.acquire() as conn:
            if hidden:
                await conn.execute(
                    "INSERT INTO investigation_tab_state "
                    "(investigation_id, account_id, hidden_at) VALUES ($1, $2, $3) "
                    "ON CONFLICT (investigation_id, account_id) DO UPDATE SET hidden_at = $3",
                    investigation_id,
                    principal.id,
                    datetime.now(UTC),
                )
            else:
                await conn.execute(
                    "DELETE FROM investigation_tab_state "
                    "WHERE investigation_id = $1 AND account_id = $2",
                    investigation_id,
                    principal.id,
                )

    async def rename(self, investigation_id: str, name: str, *, by: Principal) -> None:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("a case needs a name")
        async with self._pool.acquire() as conn, conn.transaction():
            updated = await conn.fetchval(
                "UPDATE investigations SET name = $2 WHERE id = $1 RETURNING id",
                investigation_id,
                clean_name,
            )
            if updated is None:
                raise InvestigationNotFoundError(investigation_id)
            await self._record(conn, investigation_id, by.id, "rename", clean_name, None)

    async def change(
        self,
        investigation_id: str,
        *,
        name: str | None = None,
        domains: Sequence[str] | None = None,
        by: Principal,
    ) -> None:
        """An Author's change of the name, the packs or both, in one transaction: if the case is
        gone (removed by someone else a moment ago) nothing is written and nothing is recorded,
        so a request that changes both is never half applied. Each change is recorded in the
        access history as `rename` and `domains` do on their own. A blank name or an unknown pack
        is a `ValueError`, before anything is written. Authorisation is the caller's job."""
        clean_name = None if name is None else name.strip()
        if clean_name is not None and not clean_name:
            raise ValueError("a case needs a name")
        chosen = None if domains is None else _checked_domains(domains)
        async with self._pool.acquire() as conn, conn.transaction():
            exists = await conn.fetchval(
                "SELECT id FROM investigations WHERE id = $1 AND removed_at IS NULL FOR UPDATE",
                investigation_id,
            )
            if exists is None:
                raise InvestigationNotFoundError(investigation_id)
            if clean_name is not None:
                await conn.execute(
                    "UPDATE investigations SET name = $2 WHERE id = $1",
                    investigation_id,
                    clean_name,
                )
                await self._record(conn, investigation_id, by.id, "rename", clean_name, None)
            if chosen is not None:
                await conn.execute(
                    "UPDATE investigations SET domains = $2 WHERE id = $1", investigation_id, chosen
                )
                await self._record(
                    conn, investigation_id, by.id, "domains", ",".join(chosen) or "pole", None
                )

    async def set_domains(
        self, investigation_id: str, domains: Sequence[str], *, by: Principal
    ) -> None:
        """An Author's change of the case's packs (ADR-126 decision 1), kept in the access history
        as `domains`, the subject the packs in order or `pole` for none. Authorisation is the
        caller's job. An unknown pack is a `ValueError`, before anything is written."""
        chosen = _checked_domains(domains)
        async with self._pool.acquire() as conn, conn.transaction():
            updated = await conn.fetchval(
                "UPDATE investigations SET domains = $2 WHERE id = $1 AND removed_at IS NULL "
                "RETURNING id",
                investigation_id,
                chosen,
            )
            if updated is None:
                raise InvestigationNotFoundError(investigation_id)
            await self._record(
                conn, investigation_id, by.id, "domains", ",".join(chosen) or "pole", None
            )

    async def set_domains_if_unset(
        self, investigation_id: str, domains: Sequence[str], *, by: Principal
    ) -> bool:
        """The seeds' setting (ADR-126 decision 2): the packs, only while the column is NULL, in
        one atomic `UPDATE ... WHERE domains IS NULL`, so a choice anyone has made, POLE included,
        is never overwritten and two seeds racing set it once. True when this call set it, and only
        then is it recorded in the access history."""
        chosen = _checked_domains(domains)
        async with self._pool.acquire() as conn, conn.transaction():
            updated = await conn.fetchval(
                "UPDATE investigations SET domains = $2 "
                "WHERE id = $1 AND domains IS NULL AND removed_at IS NULL RETURNING id",
                investigation_id,
                chosen,
            )
            if updated is None:
                return False
            await self._record(
                conn, investigation_id, by.id, "domains", ",".join(chosen) or "pole", None
            )
            return True

    async def remove(self, investigation_id: str, *, by: Principal) -> None:
        """A soft remove (ADR-052 Amendment 7): the case, its grants and its history stay in the
        database and the graph and analytics stores are untouched; every read then treats the case
        as one that does not exist.

        Who (Amendment 7, held here in the query's own `WHERE`, rule 3, not only by the route's
        dependency; ADR-052 Amendment 15): a case of one of `by`'s units, of which `by` is an
        Author (in their own name or through a team), or which `by` may manage as the unit's
        administrator (`is_unit_administrator`). Anyone else, a case already removed and one that
        does not exist are the same `InvestigationNotFoundError`."""
        async with self._pool.acquire() as conn, conn.transaction():
            removed = await conn.fetchval(
                "UPDATE investigations i SET removed_at = $2, removed_by = $3 "
                "WHERE i.id = $1 AND i.removed_at IS NULL AND i.owning_unit = ANY($4::text[]) "
                "AND ($5::boolean OR EXISTS (SELECT 1 FROM investigation_grants g "
                "WHERE g.investigation_id = i.id AND g.account_id = ANY($6::text[]) "
                "AND g.level = 'author')) RETURNING i.id",
                investigation_id,
                datetime.now(UTC),
                by.id,
                by.units,
                is_unit_administrator(by),
                grant_subjects(by),
            )
            if removed is None:
                raise InvestigationNotFoundError(investigation_id)
            await self._record(conn, investigation_id, by.id, "remove", investigation_id, None)

    async def removed_cases_of(
        self, principal: Principal, *, now: datetime, keep_days: int = KEEP_REMOVED_CASE_DAYS
    ) -> list[RemovedCase]:
        """Admin › Cases' removed cases (ADR-052 Amendment 15): the cases of the administrator's
        units removed within `keep_days` of `now` and not purged, newest removal first, by id and
        name and when, nothing inside them. Only to the unit's administrator
        (`is_unit_administrator`), asked in the query (rule 3): to anyone else a removed case is
        one that does not exist, so they are given none."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT id, name, removed_at FROM investigations "
                "WHERE $1::boolean AND owning_unit = ANY($2::text[]) "
                "AND removed_at IS NOT NULL AND removed_at >= $3 AND purged_at IS NULL "
                "ORDER BY removed_at DESC, id DESC",
                is_unit_administrator(principal),
                principal.units,
                now - timedelta(days=keep_days),
            )
        return [
            RemovedCase(
                id=r["id"],
                name=r["name"] or "",
                removed_at=r["removed_at"],
                restorable_until=r["removed_at"] + timedelta(days=keep_days),
            )
            for r in rows
        ]

    async def restore(
        self,
        investigation_id: str,
        *,
        by: Principal,
        now: datetime,
        keep_days: int = KEEP_REMOVED_CASE_DAYS,
    ) -> Investigation:
        """Brings a removed case back exactly as it was (ADR-052 Amendment 15, D-151): the soft
        remove deleted nothing, so clearing `removed_at` returns its grants, history, views and
        everything else it held; a `restore` line joins its access history.

        Only the administrator of the case's own unit (`is_unit_administrator`), and only within
        `keep_days` of its removal and before the purge, all asked in the query's own `WHERE`
        (rule 3). A case of another unit, one removed longer ago, one purged, one not removed and
        one that does not exist are the same `InvestigationNotFoundError`."""
        async with self._pool.acquire() as conn, conn.transaction():
            row = await conn.fetchrow(
                "UPDATE investigations SET removed_at = NULL, removed_by = NULL "
                "WHERE id = $1 AND $2::boolean AND owning_unit = ANY($3::text[]) "
                "AND removed_at IS NOT NULL AND removed_at >= $4 AND purged_at IS NULL "
                "RETURNING id, name, created_at, created_by, owning_unit, domains",
                investigation_id,
                is_unit_administrator(by),
                by.units,
                now - timedelta(days=keep_days),
            )
            if row is None:
                raise InvestigationNotFoundError(investigation_id)
            await self._record(conn, investigation_id, by.id, "restore", investigation_id, None)
        return Investigation(**{**dict(row), **_domain_fields(row)})

    async def purgeable(
        self, *, now: datetime, keep_days: int = KEEP_REMOVED_CASE_DAYS
    ) -> list[str]:
        """The cases removed more than `keep_days` before `now` and not yet purged, oldest first:
        the purge's work (`case_purge.purge_removed_cases`)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT id FROM investigations WHERE removed_at IS NOT NULL AND removed_at < $1 "
                "AND purged_at IS NULL ORDER BY removed_at, id",
                now - timedelta(days=keep_days),
            )
        return [r["id"] for r in rows]

    async def purge(
        self,
        investigation_id: str,
        *,
        now: datetime,
        held: Sequence[tuple[str, str]],
        audit: Callable[[asyncpg.Connection, dict[str, int]], Awaitable[None]],
        keep_days: int = KEEP_REMOVED_CASE_DAYS,
    ) -> dict[str, int] | None:
        """Deletes what a removed case alone held (ADR-052 Amendment 15, D-151), in one
        transaction: first the case is claimed, `purged_at` set only if it was removed more than
        `keep_days` before `now` and not purged yet (the condition is this query's own, so no
        caller can purge a live or a restorable case); then each `(table, where)` of `held`, the
        `where` naming the case's id as `$1` and nothing else; then `audit` writes its row on the
        same connection. A failure part-way leaves nothing changed, and the next run tries again.
        Answers the rows deleted per table, or None when the case is not one to purge (live,
        restorable, already purged, missing).

        The case's own row stays, a tombstone every read already skips (it is removed)."""
        async with self._pool.acquire() as conn, conn.transaction():
            claimed = await conn.fetchval(
                "UPDATE investigations SET purged_at = $2 WHERE id = $1 "
                "AND removed_at IS NOT NULL AND removed_at < $3 AND purged_at IS NULL "
                "RETURNING id",
                investigation_id,
                now,
                now - timedelta(days=keep_days),
            )
            if claimed is None:
                return None
            deleted: dict[str, int] = {}
            for table, where in held:
                if await conn.fetchval("SELECT to_regclass($1)", table) is None:
                    continue  # a store this deployment never started holds nothing
                status = await conn.execute(
                    f"DELETE FROM {table} WHERE {where}",  # noqa: S608 - `case_purge.HELD`, fixed
                    investigation_id,
                )
                deleted[table] = int(status.rsplit(" ", 1)[-1])
            await audit(conn, deleted)
        return deleted

    async def replace_authors(
        self,
        investigation_id: str,
        owners: Sequence[str],
        *,
        by: Principal,
        audit: Callable[[asyncpg.Connection, list[str]], Awaitable[None]],
    ) -> list[str]:
        """Admin › Datasets' *Change owner…* (ADR-145 Amendment 4 decision 6): `owners` become the
        case's Authors and every other Author's grant ends, each recorded in the access history,
        and `audit` writes its entry on the same connection, all in one transaction: a failure
        part-way leaves nothing changed. Returns the Authors before."""
        async with self._pool.acquire() as conn, conn.transaction():
            rows = await conn.fetch(
                "SELECT account_id FROM investigation_grants WHERE investigation_id = $1 "
                "AND level = $2 ORDER BY account_id FOR UPDATE",
                investigation_id,
                AccessLevel.AUTHOR.value,
            )
            before = [r["account_id"] for r in rows]
            for owner in owners:
                await conn.execute(
                    "INSERT INTO investigation_grants (investigation_id, account_id, level) "
                    "VALUES ($1, $2, $3) ON CONFLICT (investigation_id, account_id) "
                    "DO UPDATE SET level = EXCLUDED.level",
                    investigation_id,
                    owner,
                    AccessLevel.AUTHOR.value,
                )
                await self._record(
                    conn, investigation_id, by.id, "grant", owner, AccessLevel.AUTHOR
                )
            for gone in sorted(set(before) - set(owners)):
                await conn.execute(
                    "DELETE FROM investigation_grants WHERE investigation_id = $1 "
                    "AND account_id = $2",
                    investigation_id,
                    gone,
                )
                await self._record(conn, investigation_id, by.id, "revoke", gone, None)
            await audit(conn, before)
        return before

    async def has_live_case_named(self, principal: Principal, unit: str, name: str) -> bool:
        """Whether a live (not removed) case of `unit` (the unit the dataset's case will be made
        in, R92) that `principal` may open already has this name, ignoring case and surrounding
        spaces. Case names are not unique in the store; this is only what a dataset's own case
        asks before it is named (D-154, `case_name_for_a_dataset`). D-170 (rule 3): read through
        the store's one access step (`_OPENS_SQL`, `list_for`'s), in the query's own `WHERE`, so a
        same-named case the maker cannot open, a case of another of their units and any case of a
        unit they are not in all answer exactly as no case does."""
        async with self._pool.acquire() as conn:
            found = await conn.fetchval(
                f"SELECT 1 FROM investigations i WHERE {_OPENS_SQL} "
                # The case's own unit, as a list of one (`schemas.units`: never one unit by hand).
                "AND i.owning_unit = ANY($6::text[]) "
                "AND lower(btrim(i.name)) = lower(btrim($7)) LIMIT 1",
                principal.units,
                grant_subjects(principal),
                principal.id,
                role_level(principal) is not None,
                is_dashboard(principal),
                [unit],
                name,
            )
        return found is not None

    async def admin_states(self, investigation_ids: Sequence[str]) -> dict[str, tuple[str, bool]]:
        """Admin › Datasets' linked cases (ADR-143 Amendment 2 decision 2): each case's name and
        whether it is removed, open and removed alike, and nothing else of it. No level check:
        the route's right (`administer_system`) is the gate. A case that does not exist is left
        out."""
        if not investigation_ids:
            return {}
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT id, name, removed_at IS NOT NULL AS removed FROM investigations "
                "WHERE id = ANY($1::text[])",
                list(set(investigation_ids)),
            )
        return {r["id"]: (r["name"] or "", bool(r["removed"])) for r in rows}

    async def admin_cases_of(self, units: Sequence[str]) -> list[tuple[Investigation, list[str]]]:
        """Admin › Cases (R90): every live case of `units`, newest first, with its Authors by
        account id (a team's as `team:<id>`). Names nothing inside a case; no level is read, the
        route's right (`administer_system`) and the administrator's unit are the gate."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT i.id, i.name, i.created_at, i.created_by, i.owning_unit, i.domains, "
                "COALESCE((SELECT array_agg(g.account_id ORDER BY g.account_id) "
                "FROM investigation_grants g WHERE g.investigation_id = i.id "
                "AND g.level = 'author'), '{}') AS authors "
                "FROM investigations i WHERE i.owning_unit = ANY($1::text[]) "
                "AND i.removed_at IS NULL ORDER BY i.created_at DESC, i.id DESC",
                list(units),
            )
        found = []
        for r in rows:
            fields = {k: r[k] for k in ("id", "name", "created_at", "created_by", "owning_unit")}
            fields.update(_domain_fields(r))
            found.append((Investigation(**fields), list(r["authors"])))
        return found

    async def live_cases_by_unit(self, principal: Principal, *, every_unit: bool) -> dict[str, int]:
        """How many live (not removed) cases each unit holds, of the reader's units, or of every
        unit for a holder of Manage the organisation (`every_unit`; C3, R101): Admin › Organisation
        and units' counts (R89), and what keeps a unit from being removed. The units are asked in
        the query's own `WHERE` (rule 3; the C3 review's M1), so another unit's row is never read
        for a reader who may not count it. Names nothing of any case. A case carries a unit and no
        classification or handling codes, so the unit is the whole of the store-side filter."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT owning_unit, count(*) AS n FROM investigations "
                "WHERE removed_at IS NULL AND ($2::boolean OR owning_unit = ANY($1::text[])) "
                "GROUP BY owning_unit",
                principal.units,
                every_unit,
            )
        return {r["owning_unit"]: int(r["n"]) for r in rows}

    async def list_grants(self, investigation_id: str) -> dict[str, AccessLevel]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT account_id, level FROM investigation_grants WHERE investigation_id = $1 "
                "ORDER BY account_id",
                investigation_id,
            )
        return {r["account_id"]: AccessLevel(r["level"]) for r in rows}

    async def get_for_access_admin(
        self, investigation_id: str, principal: Principal
    ) -> Investigation:
        """The administrator's safety net (ADR-052 §4): the case's record, found by unit only, so
        a case whose Authors have left can be given a new one. It returns the record and nothing of
        the case's contents, and it confers no level: reading still needs one. Another unit's
        administrator finds nothing."""
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT id, name, created_at, created_by, owning_unit, domains "
                "FROM investigations WHERE id = $1 AND owning_unit = ANY($2::text[]) "
                "AND removed_at IS NULL",
                investigation_id,
                principal.units,
            )
        if row is None:
            raise InvestigationNotFoundError(investigation_id)
        return Investigation(**{**dict(row), **_domain_fields(row)})
