"""The deployment's access settings (`06_DECISIONS.md` ADR-148 Amendment 24; dfl 023 and 024, the
owner's word of 15 December 2026): one row, kept in the deployment's own store, never in
`osprey.yaml`.

- **The default clearance and unit** (023): given at sign-in to a person whose own value comes out
  empty, read by the resolver only then (`principal_auth.DefaultAccessSource`), never written as the
  person's own. Blank keeps today's behaviour exactly: such a person is refused, in the same words.
- **Where each value comes from** (024): a stored override of the install's claim mapping, by
  field; none until an administrator changes one.

An install may name a starting default (`OSPREY_DEFAULT_CLEARANCE`, `OSPREY_DEFAULT_UNIT`), given
once ever: the row, once written, is the administrator's, so a default an administrator later
clears is not put back at the next start.
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

import asyncpg

from principal_auth import ClaimMapping, DefaultAccess
from schemas.domain import Principal

from .org_units import unit_key

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS access_sources (
    one BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (one),
    version INTEGER NOT NULL,
    -- Each field's source as an administrator chose it (dfl 024); NULL where it is the install's.
    sources JSONB,
    default_clearance TEXT,
    default_unit TEXT,
    changed_by TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL
);
"""

_INSTALL_SQL = (
    "INSERT INTO access_sources (one, version, sources, default_clearance, default_unit, "
    "changed_by, changed_at) VALUES (TRUE, 0, NULL, $1, $2, $3, $4) "
    "ON CONFLICT (one) DO NOTHING"
)

_CHANGE_SQL = (
    "INSERT INTO access_sources (one, version, sources, default_clearance, default_unit, "
    "changed_by, changed_at) VALUES (TRUE, $1, $2::jsonb, $3, $4, $5, $6) "
    "ON CONFLICT (one) DO UPDATE SET version = EXCLUDED.version, sources = EXCLUDED.sources, "
    "default_clearance = EXCLUDED.default_clearance, default_unit = EXCLUDED.default_unit, "
    "changed_by = EXCLUDED.changed_by, changed_at = EXCLUDED.changed_at RETURNING *"
)

#: The install's starting default clearance: a level of the handling scheme, at most the ceiling.
DEFAULT_CLEARANCE_SETTING = "OSPREY_DEFAULT_CLEARANCE"
#: The install's starting default unit: a declared unit (the installer declares it).
DEFAULT_UNIT_SETTING = "OSPREY_DEFAULT_UNIT"
#: Who wrote a row the install gave.
INSTALLER = "install"


def installed_default(environ: Mapping[str, str]) -> DefaultAccess:
    """The starting default the install names; blank where it names none."""
    clearance = environ.get(DEFAULT_CLEARANCE_SETTING, "").strip() or None
    unit = " ".join(environ.get(DEFAULT_UNIT_SETTING, "").split()) or None
    return DefaultAccess(clearance=clearance, org_unit=unit)


class _Scheme(Protocol):
    name: str
    classification: Any


class _Ceiling(Protocol):
    @property
    def marking(self) -> str: ...

    def above(self, classification: str) -> bool: ...


@dataclass(frozen=True)
class DefaultRefused:
    """A default refused in words: `above_ceiling`, `unknown_level` or `unknown_unit`."""

    error: str
    detail: str


def default_refusals(
    default: DefaultAccess, scheme: _Scheme, ceiling: _Ceiling, *, unit_declared: bool | None
) -> list[DefaultRefused]:
    """Why a default may not be set, in words, or none: a clearance that is not a level of the
    handling scheme, or is above the deployment's marking ceiling (ADR-148 Amendment 2); a unit not
    on the declared list (`unit_declared` False; None where the list was not asked)."""
    refused: list[DefaultRefused] = []
    level, unit = default.clearance, default.org_unit
    if level is not None and level not in list(scheme.classification):
        words = f"{level!r} is not a level of the {scheme.name} handling scheme"
        refused.append(DefaultRefused("unknown_level", words))
    elif level is not None and ceiling.above(level):
        words = (
            f"{level} is above this deployment's highest marking, {ceiling.marking}: a default "
            f"clearance is at most {ceiling.marking}"
        )
        refused.append(DefaultRefused("above_ceiling", words))
    if unit is not None and unit_declared is False:
        words = (
            f"{unit!r} is not one of this deployment's units: add it in Admin › Organisation and "
            "units first"
        )
        refused.append(DefaultRefused("unknown_unit", words))
    return refused


def checked_installed_default(
    environ: Mapping[str, str], scheme: _Scheme, ceiling: _Ceiling
) -> DefaultAccess:
    """`installed_default`, refused at the Conduit's start in words naming the setting where the
    scheme or the ceiling refuses it, as a mistyped `OSPREY_INITIAL_UNITS` is: a fresh install never
    starts on a default it could not set on Admin › Sign-in and access."""
    installed = installed_default(environ)
    refused = default_refusals(installed, scheme, ceiling, unit_declared=None)
    if refused:
        raise ValueError(f"{DEFAULT_CLEARANCE_SETTING}: {refused[0].detail}")
    return installed


def starting_units_with_default(units: Sequence[str], installed: DefaultAccess) -> tuple[str, ...]:
    """A fresh install's starting units with the install's default unit among them (dfl 023 point
    1: "General" where the setting asks for it). The starting units are given once ever
    (`OrgUnitStore.connect`), so an existing deployment's list is never added to."""
    unit = installed.org_unit
    if unit is None or unit_key(unit) in {unit_key(u) for u in units}:
        return tuple(units)
    return (*units, unit)


@dataclass(frozen=True)
class AccessSettings:
    """The row as held: its version (0 until an administrator changes anything), each field's
    source as an administrator chose it (none where it is the install's), the default, and who
    last changed it, when."""

    version: int
    sources: dict[str, Any] | None
    default: DefaultAccess
    changed_by: str | None
    changed_at: datetime | None


NOTHING_SET = AccessSettings(
    version=0, sources=None, default=DefaultAccess(), changed_by=None, changed_at=None
)


class _Audit(Protocol):
    async def record(
        self,
        *,
        principal: Principal,
        action: str,
        resolved_query: dict[str, object],
        result_cardinality: int,
        conn: asyncpg.Connection | None = None,
    ) -> None: ...


class StaleVersion(Exception):
    """The settings changed since the version the change was made against."""

    def __init__(self, current: int) -> None:
        super().__init__(f"the access settings are at version {current} now")
        self.current = current


def _row(row: Mapping[str, Any] | None) -> AccessSettings:
    if row is None:
        return NOTHING_SET
    sources = row["sources"]
    return AccessSettings(
        version=int(row["version"]),
        sources=json.loads(sources) if isinstance(sources, str) else sources,
        default=DefaultAccess(clearance=row["default_clearance"], org_unit=row["default_unit"]),
        changed_by=row["changed_by"],
        changed_at=row["changed_at"],
    )


def said(settings: AccessSettings) -> dict[str, object]:
    """The settings as an audit line says them: levels, unit names and sources, nothing secret."""
    return {
        "sources": settings.sources,
        "default_clearance": settings.default.clearance,
        "default_unit": settings.default.org_unit,
    }


def _audited(
    before: AccessSettings, after: AccessSettings, extra: Mapping[str, object] | None
) -> dict[str, object]:
    return {"before": said(before), "after": said(after), **(extra or {})}


class AccessSourcesStore:
    """The row in the deployment's Postgres. Every read is fresh: a change applies at the next
    sign-in, in every Conduit, with no restart."""

    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        #: False where the pool is lent (the Conduit's audit pool): the lender closes it.
        self._owns_pool = owns_pool

    @classmethod
    async def connect(
        cls,
        dsn: str,
        *,
        installed: DefaultAccess = DefaultAccess(),
        pool: asyncpg.Pool | None = None,
    ) -> AccessSourcesStore:
        # A Conduit lends its audit pool (hand-off 090: its own pool, two more connections,
        # took one Conduit past CONDUIT_POOL_CEILING). The resolver's read is rare and an
        # administrator's change is rarer; neither needs a pool of its own. A command run on its
        # own, outside a Conduit, opens two connections of its own.
        owns = pool is None
        if pool is None:
            pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=2)
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(148024)")
            await conn.execute(_BOOTSTRAP_SQL)
            if installed.clearance is not None or installed.org_unit is not None:
                # Given once ever: a row already there is the administrator's, or an earlier
                # install's.
                now = datetime.now(UTC)
                await conn.execute(
                    _INSTALL_SQL, installed.clearance, installed.org_unit, INSTALLER, now
                )
        return cls(pool, owns_pool=owns)

    async def close(self) -> None:
        if self._owns_pool:
            await self._pool.close()

    async def settings(self) -> AccessSettings:
        async with self._pool.acquire() as conn:
            return _row(await conn.fetchrow("SELECT * FROM access_sources WHERE one"))

    async def default_access(self) -> DefaultAccess:
        """`principal_auth.DefaultAccessSource`: read fresh; raises on any failure (the
        resolver's 503)."""
        return (await self.settings()).default

    async def change_settings(
        self,
        *,
        expected_version: int,
        sources: dict[str, Any] | None,
        default: DefaultAccess,
        principal: Principal,
        audit: _Audit,
        extra: Mapping[str, object] | None = None,
        before_write: Any = None,
    ) -> tuple[AccessSettings, AccessSettings]:
        """Write the row against the version read (`StaleVersion` if it moved), audited on the
        same connection with what it was and what it is now. `before_write(conn)`, when given,
        runs inside the transaction first (dfl 024's copy of current values). Returns (before,
        after)."""
        async with self._pool.acquire() as conn, conn.transaction():
            held = await conn.fetchrow("SELECT * FROM access_sources WHERE one FOR UPDATE")
            before = _row(held)
            if before.version != expected_version:
                raise StaleVersion(before.version)
            if before_write is not None:
                await before_write(conn)
            written = json.dumps(sources, sort_keys=True) if sources is not None else None
            row = await conn.fetchrow(
                _CHANGE_SQL,
                before.version + 1,
                written,
                default.clearance,
                default.org_unit,
                principal.id,
                datetime.now(UTC),
            )
            after = _row(row)
            await audit.record(
                principal=principal,
                action="set_access_sources",
                resolved_query=_audited(before, after, extra),
                result_cardinality=1,
                conn=conn,
            )
        return before, after


class InMemoryAccessSources:
    """`AccessSourcesStore` without a database, for tests: the same version rule, the same audit
    line. It refuses as the real store does (a stale version), and `fail`, when set, is raised by
    every read, as a store that cannot answer."""

    def __init__(self, installed: DefaultAccess = DefaultAccess()) -> None:
        nothing = installed.clearance is None and installed.org_unit is None
        self.held = (
            NOTHING_SET
            if nothing
            else AccessSettings(0, None, installed, INSTALLER, datetime.now(UTC))
        )
        self.fail: Exception | None = None

    async def settings(self) -> AccessSettings:
        if self.fail is not None:
            raise self.fail
        return self.held

    async def default_access(self) -> DefaultAccess:
        return (await self.settings()).default

    async def change_settings(
        self,
        *,
        expected_version: int,
        sources: dict[str, Any] | None,
        default: DefaultAccess,
        principal: Principal,
        audit: _Audit,
        extra: Mapping[str, object] | None = None,
        before_write: Any = None,
    ) -> tuple[AccessSettings, AccessSettings]:
        before = self.held
        if before.version != expected_version:
            raise StaleVersion(before.version)
        if before_write is not None:
            await before_write(None)
        now = datetime.now(UTC)
        after = AccessSettings(before.version + 1, sources, default, principal.id, now)
        await audit.record(
            principal=principal,
            action="set_access_sources",
            resolved_query=_audited(before, after, extra),
            result_cardinality=1,
        )
        self.held = after
        return before, after


#: The three values whose source an administrator chooses (dfl 024).
FIELDS = ("clearance", "org_unit", "handling_codes")
#: How long a Conduit keeps the sources it read: a change saved in another Conduit applies within
#: this; the Conduit that saved it reads them again at once (`LiveSources.invalidate`).
SOURCES_TTL_SECONDS = 5.0


def effective_mapping(install: ClaimMapping, sources: Mapping[str, Any] | None) -> ClaimMapping:
    """The install's claim mapping with the sources an administrator chose in place of its own,
    validated as the install's is (`ClaimMapping`'s validators are the safety). Only an Entra
    mapping's sources are chosen; the tenant, clients and scope are always the install's."""
    if not sources or not install.is_entra:
        return install
    data = install.model_dump(mode="python")
    for field in FIELDS:
        if field in sources:
            data[field] = sources[field]
    return ClaimMapping.model_validate(data)


def administrator_sets(mapping: ClaimMapping) -> frozenset[str]:
    """The values the mapping sources from the administrator (ADR-148 Amendment 15)."""
    return frozenset(f for f in FIELDS if getattr(mapping, f).administrator)


class _Settings(Protocol):
    async def settings(self) -> AccessSettings: ...


class LiveSources:
    """The claim mapping in force: the install's, with the sources an administrator chose (dfl
    024), read by the resolver at each sign-in and by the people store, kept for
    `SOURCES_TTL_SECONDS`. On Keycloak it is the install's, never read from the store."""

    def __init__(
        self,
        install: ClaimMapping,
        store: _Settings | None,
        *,
        ttl_seconds: float = SOURCES_TTL_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.install = install
        self._store = store
        self._ttl = ttl_seconds
        self._clock = clock
        self._held: tuple[float, ClaimMapping] | None = None

    async def mapping(self) -> ClaimMapping:
        if self._store is None or not self.install.is_entra:
            return self.install
        now = self._clock()
        if self._held is not None and now - self._held[0] < self._ttl:
            return self._held[1]
        current = effective_mapping(self.install, (await self._store.settings()).sources)
        self._held = (now, current)
        return current

    async def sets(self) -> frozenset[str]:
        return administrator_sets(await self.mapping())

    def invalidate(self) -> None:
        self._held = None
