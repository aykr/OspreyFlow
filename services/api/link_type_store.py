"""Where analyst-proposed relationship types are kept (ADR-090): the control-plane store, never
the shared ontology and never the graph. One row per proposal, and one row for the overlay's
revision, which rises at every promotion and retirement.

**Who sees a proposal.** An administrator reads and acts on the proposals of their own units only
(`*_authorized`: `owning_unit = ANY(principal.units)` in the query, ADR-090 decision 5; R92); one
from another unit is not found, exactly as a missing one. The reads with no principal are the
Conduit's own: composing the ontology at start-up and after a decision, and finding what a case may
use, whose callers have already checked the case.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import TYPE_CHECKING

import asyncpg

from schemas.domain import PoleClass, Principal

from .link_types import LinkTypeProposal, ProposalNotFoundError, ProposalStatus

if TYPE_CHECKING:
    from .audit import AuditWriter

__all__ = [
    "CLOSED_AT_UPGRADE",
    "CLOSED_AT_UPGRADE_REASON",
    "LinkTypeProposalStore",
    "ProposalNotFoundError",
]

#: D-380 (the owner: "Remove all four, and close any waiting"): the audit action of the start step
#: that turns down each waiting proposal naming no dataset (`close_waiting_without_dataset`).
CLOSED_AT_UPGRADE = "link_type_closed_at_upgrade"
#: Its reason, in plain words, kept as the proposal's decision and in its audit entry.
CLOSED_AT_UPGRADE_REASON = "Closed at the upgrade to 0.7.7: a link type now belongs to a dataset"
#: Who decides and audits it: the platform itself, naming no case, as the alerts' start step does
#: (`alerts._START_STEP`): Admin › Audit shows it to no unit (`audit.recorded_unit`:
#: `system:system`).
_START_STEP = Principal(id="conduit-start", clearance="", org_unit="system")

_SQL = """
CREATE TABLE IF NOT EXISTS link_type_proposals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    label TEXT,
    from_types TEXT[] NOT NULL,
    to_types TEXT[] NOT NULL,
    directed BOOLEAN NOT NULL,
    colour TEXT,
    thickness INTEGER,
    investigation_id TEXT NOT NULL,
    owning_unit TEXT NOT NULL,
    proposed_by TEXT NOT NULL,
    proposed_at TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN
        ('pending', 'promoted', 'rejected', 'withdrawn', 'merged', 'retired', 'accepted')),
    decided_by TEXT,
    decided_at TIMESTAMPTZ,
    decision_reason TEXT,
    basis TEXT CHECK (basis IS NULL OR basis IN ('direct', 'probabilistic')),
    promoted_name TEXT,
    direct_since TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS link_type_proposals_case_idx
    ON link_type_proposals (investigation_id, status);
CREATE INDEX IF NOT EXISTS link_type_proposals_name_idx ON link_type_proposals (name, status);
CREATE TABLE IF NOT EXISTS link_type_overlay (
    singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
    revision INTEGER NOT NULL
);
INSERT INTO link_type_overlay (singleton, revision) VALUES (TRUE, 0) ON CONFLICT DO NOTHING;
-- ADR-099 Amendment 3: the dataset a proposal belongs to; none for one made before it.
ALTER TABLE link_type_proposals ADD COLUMN IF NOT EXISTS dataset_id TEXT;
CREATE INDEX IF NOT EXISTS link_type_proposals_dataset_idx
    ON link_type_proposals (dataset_id, status);
-- ADR-143 decision 9: `accepted` on the dataset's Model tab. The check is replaced whole, so a
-- table made before it takes the new status too.
ALTER TABLE link_type_proposals DROP CONSTRAINT IF EXISTS link_type_proposals_status_check;
ALTER TABLE link_type_proposals ADD CONSTRAINT link_type_proposals_status_check CHECK (status IN
    ('pending', 'promoted', 'rejected', 'withdrawn', 'merged', 'retired', 'accepted'));
-- ET-P (0.7.7; D-259; the owner's answer (a) on the store): one store for both kinds of proposal.
-- Every row made before is a link; an entity type carries its POLE class, one of the five, and a
-- link none (`IS NOT NULL` too: a missing class would pass `IN` as unknown). The reason was already
-- kept (`reason`, required).
ALTER TABLE link_type_proposals ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'link';
ALTER TABLE link_type_proposals ADD COLUMN IF NOT EXISTS pole_class TEXT;
-- 015 point 2: who first proposed it, kept through an administrator's people transfer (which moves
-- `proposed_by` alone); a row made before it is its own proposer's. Safe to run at every start.
ALTER TABLE link_type_proposals ADD COLUMN IF NOT EXISTS first_proposed_by TEXT;
UPDATE link_type_proposals SET first_proposed_by = proposed_by WHERE first_proposed_by IS NULL;
ALTER TABLE link_type_proposals DROP CONSTRAINT IF EXISTS link_type_proposals_kind_check;
ALTER TABLE link_type_proposals ADD CONSTRAINT link_type_proposals_kind_check CHECK (
    (kind = 'link' AND pole_class IS NULL)
    OR (kind = 'entity' AND pole_class IS NOT NULL
        AND pole_class IN ('person', 'object', 'location', 'event', 'organisation'))
);
"""

_COLUMNS = (
    "id, name, label, from_types, to_types, directed, colour, thickness, investigation_id, "
    "owning_unit, proposed_by, proposed_at, reason, status, decided_by, decided_at, "
    "decision_reason, basis, promoted_name, direct_since, dataset_id, kind, pole_class, "
    "first_proposed_by"
)


def _row(record: asyncpg.Record) -> LinkTypeProposal:
    data = dict(record)
    data["from_types"] = list(data["from_types"])
    data["to_types"] = list(data["to_types"])
    # 015 point 2: who first proposed it is read as `None` while it is still the holder (the model's
    # own meaning of `None`), so a row reads the same before and after the column was kept.
    if data.get("first_proposed_by") == data["proposed_by"]:
        data["first_proposed_by"] = None
    return LinkTypeProposal.model_validate(data)


class LinkTypeProposalStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str) -> LinkTypeProposalStore:
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(90090)")
            await conn.execute(_SQL)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def close_waiting_without_dataset(self, audit: AuditWriter) -> list[str]:
        """D-380 (the owner: "Remove all four, and close any waiting"): the routes that decided a
        link type naming no dataset are gone in 0.7.7, and no proposal can be made without one
        (`LinkTypeService.propose`), so one made before ADR-099 Amendment 3 and still waiting would
        wait for good. Each is turned down (`rejected`) by the system, with
        `CLOSED_AT_UPGRADE_REASON`, and audited once by its id alone. Its links are not touched:
        they stay in their case and read as its name, as any declined type's do (`reads_as`), and
        the ontology in force is the same, so the revision does not rise (as `reject`). Only a
        waiting link type with no dataset: one with a dataset (its Model tab's), one already decided
        and a type live for the whole deployment are left as they are.

        Run by the Conduit at every start, before the ontology is composed: the first start of 0.7.7
        closes them, and so does the next start after a 0.7.6 backup is restored. The update and its
        entries commit together, under the start-up lock, so replicas starting together take turns;
        a second start finds nothing and writes nothing, no entry either. Returns the ids closed."""
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(90090)")
            rows = await conn.fetch(
                "UPDATE link_type_proposals SET status = $1, decided_by = $2, decided_at = $3, "
                "decision_reason = $4 "
                "WHERE status = 'pending' AND dataset_id IS NULL AND kind = 'link' RETURNING id",
                ProposalStatus.REJECTED.value,
                _START_STEP.id,
                datetime.now(UTC),
                CLOSED_AT_UPGRADE_REASON,
            )
            closed = sorted(row["id"] for row in rows)
            for proposal_id in closed:
                await audit.record(
                    principal=_START_STEP,
                    action=CLOSED_AT_UPGRADE,
                    resolved_query={
                        "proposal_id": proposal_id,
                        "status": ProposalStatus.REJECTED.value,
                    },
                    result_cardinality=1,
                    justification=CLOSED_AT_UPGRADE_REASON,
                    conn=conn,
                )
        return closed

    async def create(self, proposal: LinkTypeProposal) -> None:
        async with self._pool.acquire() as conn:
            await conn.execute(
                f"INSERT INTO link_type_proposals ({_COLUMNS}) VALUES "
                "($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,"
                "$24)",
                *_values(proposal),
            )

    async def all(self, *, kind: str = "link") -> list[LinkTypeProposal]:
        """Every proposal of this kind, for composing the ontology in force (the Conduit's own
        read): the relationship types by default, never an entity type's (ET-P); the entity types
        for the graph store's own schema alone (`with_entity_overlay`)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals WHERE kind = $1 "
                "ORDER BY proposed_at, id",
                kind,
            )
        return [_row(r) for r in rows]

    async def pending_for_cases(
        self, investigation_ids: Sequence[str], *, kind: str = "link"
    ) -> list[LinkTypeProposal]:
        """Pending proposals of this kind made in these cases."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals "
                "WHERE investigation_id = ANY($1::text[]) AND status = 'pending' AND kind = $2 "
                "ORDER BY proposed_at, id",
                list(investigation_ids),
                kind,
            )
        return [_row(r) for r in rows]

    async def named_in_case(
        self, investigation_id: str, names: Sequence[str] | None, *, kind: str = "link"
    ) -> list[LinkTypeProposal]:
        """This case's own proposals of these names (every name for `None`), whatever their
        status, oldest first: what the case may say of its own types (ADR-143 decision 9)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals WHERE investigation_id = $1 "
                "AND ($2::text[] IS NULL OR name = ANY($2::text[])) AND kind = $3 "
                "ORDER BY proposed_at, id",
                investigation_id,
                None if names is None else list(names),
                kind,
            )
        return [_row(r) for r in rows]

    async def accepted_for_datasets(
        self, dataset_ids: Sequence[str], *, kind: str = "link"
    ) -> list[LinkTypeProposal]:
        """The proposals accepted into these datasets' models on the Model tab."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals "
                "WHERE dataset_id = ANY($1::text[]) AND status = 'accepted' AND kind = $2 "
                "ORDER BY proposed_at, id",
                list(dataset_ids),
                kind,
            )
        return [_row(r) for r in rows]

    async def for_dataset(self, dataset_id: str) -> list[LinkTypeProposal]:
        """The Model tab's list: every proposal of this dataset, newest first. The dataset is in
        the query, so another dataset's proposal is never read (rule 3)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals WHERE dataset_id = $1 "
                "ORDER BY proposed_at DESC, id",
                dataset_id,
            )
        return [_row(r) for r in rows]

    async def get_for_dataset(self, proposal_id: str, dataset_id: str) -> LinkTypeProposal:
        """One proposal of this dataset; another dataset's is not found, as a missing one."""
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_COLUMNS} FROM link_type_proposals WHERE id = $1 AND dataset_id = $2",
                proposal_id,
                dataset_id,
            )
        if row is None:
            raise ProposalNotFoundError(proposal_id)
        return _row(row)

    async def get_for_case(self, proposal_id: str, investigation_id: str) -> LinkTypeProposal:
        """One proposal made in this case; another case's is not found, as a missing one."""
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_COLUMNS} FROM link_type_proposals "
                "WHERE id = $1 AND investigation_id = $2",
                proposal_id,
                investigation_id,
            )
        if row is None:
            raise ProposalNotFoundError(proposal_id)
        return _row(row)

    async def list_for_case(
        self, proposal_ids: Sequence[str], investigation_id: str
    ) -> list[LinkTypeProposal]:
        """ET-S (0.7.7): these proposals made in this case, in one query; another case's, or one
        gone, is left out, as `get_for_case` leaves it out."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals "
                "WHERE id = ANY($1::text[]) AND investigation_id = $2",
                list(proposal_ids),
                investigation_id,
            )
        return [_row(r) for r in rows]

    async def discard(self, proposal_id: str, investigation_id: str) -> bool:
        """A proposal taken back before anyone could act on it (review2's M1: a board's new type
        whose link was not drawn). Only a pending one, and only named with its own case: another
        case's, or a decided one, is kept. Whether a row went."""
        async with self._pool.acquire() as conn:
            done = await conn.execute(
                "DELETE FROM link_type_proposals "
                "WHERE id = $1 AND investigation_id = $2 AND status = 'pending'",
                proposal_id,
                investigation_id,
            )
        return str(done).endswith(" 1")

    async def reopen(self, proposal_id: str) -> bool:
        """FC11: a merge that fails after accepting a type gives the proposal back to pending, its
        decision cleared, and so any proposal the acceptance merged into it, so it can be merged
        again. Only from accepted or merged; anything else is left as it is. Whether it moved."""
        async with self._pool.acquire() as conn:
            done = await conn.execute(
                "UPDATE link_type_proposals SET status = 'pending', decided_by = NULL, "
                "decided_at = NULL, decision_reason = NULL, basis = NULL "
                "WHERE id = $1 AND status IN ('accepted', 'merged')",
                proposal_id,
            )
        return str(done).endswith(" 1")

    async def give_back(self, before: LinkTypeProposal) -> None:
        """An acceptance's claim undone: every decision field as it was read, while the row is
        still `accepted` (ADR-143 decision 9)."""
        async with self._pool.acquire() as conn:
            await conn.execute(
                "UPDATE link_type_proposals SET status = $2, decided_by = $3, decided_at = $4, "
                "decision_reason = $5, basis = $6, promoted_name = $7, direct_since = $8 "
                "WHERE id = $1 AND status = 'accepted'",
                before.id,
                before.status.value,
                before.decided_by,
                before.decided_at,
                before.decision_reason,
                before.basis,
                before.promoted_name,
                before.direct_since,
            )

    async def reclass(self, proposal_id: str, pole_class: PoleClass) -> bool:
        """ET-P (0.7.7): the class a data engineer chose for an entity type before *Accept*, while
        it is still `accepted` by that same acceptance (the table's own check refuses a sixth
        class)."""
        async with self._pool.acquire() as conn:
            done: str = await conn.execute(
                "UPDATE link_type_proposals SET pole_class = $2 "
                "WHERE id = $1 AND kind = 'entity' AND status = 'accepted'",
                proposal_id,
                pole_class,
            )
        return done.endswith(" 1")

    async def pending_named(self, names: Sequence[str]) -> list[LinkTypeProposal]:
        """Pending proposals of these names, for a case whose view holds one of their links."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} FROM link_type_proposals "
                "WHERE name = ANY($1::text[]) AND status = 'pending' AND kind = 'link' "
                "ORDER BY proposed_at, id",
                list(names),
            )
        return [_row(r) for r in rows]

    async def get(self, proposal_id: str) -> LinkTypeProposal:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_COLUMNS} FROM link_type_proposals WHERE id = $1", proposal_id
            )
        if row is None:
            raise ProposalNotFoundError(proposal_id)
        return _row(row)

    async def get_authorized(self, proposal_id: str, principal: Principal) -> LinkTypeProposal:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                # INT 042 point 2: every column, who first proposed it among them.
                f"SELECT {_COLUMNS} "
                "FROM link_type_proposals WHERE id = $1 AND owning_unit = ANY($2::text[])",
                proposal_id,
                principal.units,
            )
        if row is None:
            raise ProposalNotFoundError(proposal_id)
        return _row(row)

    async def list_authorized(
        self, principal: Principal, *, without_dataset: bool = False
    ) -> list[LinkTypeProposal]:
        """The proposals of the administrator's units, newest first. `without_dataset` keeps to
        those that name no dataset (`dataset_id IS NULL`): the administrator's list since L2.7. A
        proposal naming one is decided on its dataset's Model tab, whose words are withheld above
        the reader's clearance (ADR-143 Amendment 4), so it is never listed here."""
        clause = " AND dataset_id IS NULL" if without_dataset else ""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_COLUMNS} "
                f"FROM link_type_proposals WHERE owning_unit = ANY($1::text[]){clause} "
                "AND kind = 'link' "
                "ORDER BY proposed_at DESC, id",
                principal.units,
            )
        return [_row(r) for r in rows]

    async def decide(
        self,
        proposal_id: str,
        *,
        status: ProposalStatus,
        by: str,
        at: datetime,
        reason: str,
        basis: str | None = None,
        promoted_name: str | None = None,
        direct_since: datetime | None = None,
        only_from: ProposalStatus | None = None,
    ) -> bool:
        """Records a decision. With `only_from`, only while the proposal still has that status, so
        of two decisions at once one wins and the other is told (ADR-143 decision 9); answers
        whether it was written."""
        async with self._pool.acquire() as conn:
            done = await conn.execute(
                "UPDATE link_type_proposals SET status = $2, decided_by = $3, decided_at = $4, "
                "decision_reason = $5, basis = COALESCE($6, basis), "
                "promoted_name = COALESCE($7, promoted_name), "
                "direct_since = COALESCE($8, direct_since) "
                "WHERE id = $1 AND ($9::text IS NULL OR status = $9::text)",
                proposal_id,
                status.value,
                by,
                at,
                reason,
                basis,
                promoted_name,
                direct_since,
                only_from.value if only_from is not None else None,
            )
        return str(done).endswith(" 1")

    async def bump_revision(self) -> int:
        async with self._pool.acquire() as conn:
            value = await conn.fetchval(
                "UPDATE link_type_overlay SET revision = revision + 1 RETURNING revision"
            )
        return int(value)

    async def revision(self) -> int:
        async with self._pool.acquire() as conn:
            return int(await conn.fetchval("SELECT revision FROM link_type_overlay"))


def _values(p: LinkTypeProposal) -> tuple[object, ...]:
    return (
        p.id, p.name, p.label, p.from_types, p.to_types, p.directed, p.colour, p.thickness,
        p.investigation_id, p.owning_unit, p.proposed_by, p.proposed_at, p.reason, p.status.value,
        p.decided_by, p.decided_at, p.decision_reason, p.basis, p.promoted_name, p.direct_since,
        p.dataset_id, p.kind, p.pole_class, p.first_proposed_by or p.proposed_by,
    )  # fmt: skip
