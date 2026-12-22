"""The organisation's units: a declared, flat list, never free text (the owner's ruling R89,
5 December 2026; `06_DECISIONS.md` ADR-145 Amendment 21).

**What it holds.** One row per unit, by its name, which is what a person's `org_unit`, a dataset's
and a case's `owning_unit` already hold. Today a unit is stored by its name, so a rename has to
change every person, dataset and case at once, and renaming comes later. Units are flat in 0.7.5.
The organisation's own name is not kept here: it is `appearance.organisation`, the one every page's
header and footer already read (Admin › Themes' store), and Admin › Organisation and units changes
it there.

**Names are unique ignoring case and spacing** (`unit_key`, as datasets' names are, ADR-099
Amendment 6), so "Intelligence unit, North" and "intelligence unit,  north" can't both be listed.
A duplicate is refused in words (`UnitTakenError`).

**Removing.** A unit can be removed only when no person, dataset or case belongs to it. The caller
counts them (people live in the identity provider, not here) and passes the counts in. This store
refuses a non-empty unit (`UnitNotEmptyError`), and refuses a unit it doesn't list
(`UnitNotFoundError`).

**The units data already belongs to are always on the list.** At every start, every unit a
dataset or a live case belongs to is declared (a deployment from before the list, and a seed that
registers its dataset in a unit directly). A unit taken off is never put back by this: it can be
taken off only when nothing belongs to it. People's directory units are deliberately not copied: a
unit spelt differently in the directory is exactly what Admin's warning is for, and its people open
nothing (`Principal.org_unit_declared`).

**Every change is audited** in its own transaction (`AuditWriter.record(conn=...)`), as
`unit_added` and `unit_removed`, with the unit's name.
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from typing import Protocol

import asyncpg
from pydantic import BaseModel

from schemas.domain import Principal

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS org_units (
    name TEXT PRIMARY KEY,
    name_key TEXT NOT NULL UNIQUE,
    added_at TIMESTAMPTZ NOT NULL,
    added_by TEXT NOT NULL
);
-- The owner's ruling D-191: the name a person reads, beside the key that is stored and sent.
ALTER TABLE org_units ADD COLUMN IF NOT EXISTS display_name TEXT;
-- The installer's starting units, given once ever (the recheck's S1 and S2).
CREATE TABLE IF NOT EXISTS org_units_given (
    given_at TIMESTAMPTZ NOT NULL,
    units TEXT[] NOT NULL
);
"""

#: The longest unit name: what a person's unit may hold (`schemas.admin.AccessInput.org_unit`).
NAME_MAX = 60
#: D-191: the longest display name.
DISPLAY_MAX = 80


def unit_key(name: str) -> str:
    """A unit name as compared: lower case, runs of spaces as one."""
    return " ".join(name.split()).casefold()


def clean_unit_name(name: str) -> str:
    """A unit name as stored: runs of spaces as one, trimmed. A blank or too-long name is a
    `ValueError` in words."""
    cleaned = " ".join(name.split())
    if not cleaned:
        raise ValueError("Enter the unit's name")
    if len(cleaned) > NAME_MAX:
        raise ValueError(f"A unit's name must be {NAME_MAX} characters or fewer")
    return cleaned


#: The Conduit's setting naming the units a fresh install starts with (the conductor's ruling of
#: 5 December 2026, 20:43, on R89): a JSON list of unit names, since a name may hold a comma. The
#: installer writes the units its own accounts are given (`harness.realm.STARTING_UNITS`).
STARTING_UNITS_SETTING = "OSPREY_INITIAL_UNITS"
#: The unit a person arriving through the organisation's identity provider is given until an
#: administrator gives them one (`harness.realm.ORGANISATION_ARRIVAL_ATTRIBUTES`): never declared
#: by the setting, so arrivals open nothing (the recheck's N1).
ARRIVALS_UNIT = "unassigned"


def starting_units_from(environ: Mapping[str, str]) -> tuple[str, ...]:
    """The starting units the setting names, each as stored; none when it is absent or empty.
    Anything but a JSON list of names is a `ValueError` naming the setting, so a mistyped value
    stops the Conduit at its start rather than leaving a fresh install with no unit declared."""
    raw = environ.get(STARTING_UNITS_SETTING, "").strip()
    if not raw:
        return ()
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        refused = f"{STARTING_UNITS_SETTING} is not a JSON list of unit names: {exc}"
        raise ValueError(refused) from exc
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise ValueError(f"{STARTING_UNITS_SETTING} must be a JSON list of unit names")
    try:
        named = tuple(clean_unit_name(v) for v in value)
    except ValueError as exc:
        raise ValueError(f"{STARTING_UNITS_SETTING}: {exc}") from exc
    if any(unit_key(n) == unit_key(ARRIVALS_UNIT) for n in named):
        raise ValueError(
            f"{STARTING_UNITS_SETTING} names {ARRIVALS_UNIT!r}, the unit people arriving from the "
            "organisation's sign-in hold until given one: it is never declared"
        )
    return named


async def declare_units(conn: asyncpg.Connection, names: Sequence[str], *, by: str) -> list[str]:
    """D-216: `names` put on the organisation's list where not already on it (by key), on the
    caller's
    connection and transaction, the list's tables made first if this start has not made them yet.
    Returns the names added."""
    await conn.execute(_BOOTSTRAP_SQL)
    added: list[str] = []
    for name in dict.fromkeys(clean_unit_name(n) for n in names):
        made = await conn.fetchval(
            "INSERT INTO org_units (name, name_key, added_at, added_by) VALUES ($1, $2, $3, $4) "
            "ON CONFLICT DO NOTHING RETURNING name",
            name,
            unit_key(name),
            datetime.now(UTC),
            by,
        )
        if made is not None:
            added.append(name)
    return added


class OrgUnit(BaseModel):
    name: str
    added_at: datetime
    added_by: str
    #: D-191: the name a person reads; none until an administrator gives one (the key is shown).
    display_name: str | None = None

    @property
    def shown(self) -> str:
        """What a page shows for this unit: its display name, else its key."""
        return self.display_name or self.name


def clean_display_name(display: str) -> str | None:
    """A display name as stored: runs of spaces as one, trimmed; blank clears it (None). One too
    long is a `ValueError` in words."""
    cleaned = " ".join(display.split())
    if len(cleaned) > DISPLAY_MAX:
        raise ValueError(f"A unit's display name must be {DISPLAY_MAX} characters or fewer")
    return cleaned or None


#: D-208: the most unit keys one read of display names may ask for (a page names a handful;
#: Admin's own list is not this read).
DISPLAY_NAMES_MOST = 200
#: D-208: the longest key that read takes. Longer than `NAME_MAX`: a unit already in use when the
#: list began was declared from its datasets and cases as written (`_declare_units_in_use`).
ASKED_KEY_MOST = 256


def asked_keys(keys: Sequence[str]) -> list[str]:
    """The keys a read of display names asks for, each once, in the order asked; blank ones left
    out. More than `DISPLAY_NAMES_MOST`, or one over `ASKED_KEY_MOST` characters, is a `ValueError`
    in words."""
    seen: dict[str, None] = {}
    for key in keys:
        if len(key) > ASKED_KEY_MOST:
            raise ValueError(f"Ask for units by keys of {ASKED_KEY_MOST} characters or fewer")
        if key.strip():
            seen.setdefault(key, None)
    if len(seen) > DISPLAY_NAMES_MOST:
        raise ValueError(f"Ask for {DISPLAY_NAMES_MOST} units or fewer at once")
    return list(seen)


def answered_as_keys(keys: Sequence[str]) -> dict[str, str]:
    """Each key answered as itself: what a person with no role is told, and what an unknown or
    unnamed key reads as."""
    return {key: key for key in keys}


class UnitTakenError(Exception):
    """A unit of that name (ignoring case and spacing) is already on the list."""


class UnitNotFoundError(Exception):
    """No unit of that name is on the list."""


class UnitNotEmptyError(Exception):
    """A person, a dataset or a case still belongs to the unit."""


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


class OrgUnits(Protocol):
    """What the routes ask of the list: `OrgUnitStore`, or `InMemoryOrgUnitStore` in tests."""

    async def listed(self) -> list[OrgUnit]: ...
    async def names(self) -> list[str]: ...
    async def is_declared(self, name: str | None) -> bool: ...
    async def add(self, name: str, principal: Principal, audit: _Audit) -> OrgUnit: ...
    async def set_display_name(
        self, name: str, display: str, principal: Principal, audit: _Audit
    ) -> OrgUnit: ...
    async def display_names(self, keys: Sequence[str], principal: Principal) -> dict[str, str]: ...
    async def remove(
        self, name: str, principal: Principal, audit: _Audit, *, belonging: int
    ) -> None: ...


class OrgUnitStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str, *, starting_units: Sequence[str] = ()) -> OrgUnitStore:
        """`starting_units` are given once ever, beside any units already in use (an upgrade's), and
        the giving is recorded (`org_units_given`), so a unit an administrator later takes off is
        not put back, even with every unit taken off (the recheck's S1 and S2)."""
        # Two connections: an administrator's rare write, and the reads of Admin's pages.
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=2)
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(89089)")
            await conn.execute(_BOOTSTRAP_SQL)
            await cls._declare_units_in_use(conn)
            given = await conn.fetchval("SELECT EXISTS (SELECT 1 FROM org_units_given)")
            if starting_units and not given:
                await cls._declare(conn, starting_units, by="installer")
                await conn.execute(
                    "INSERT INTO org_units_given (given_at, units) VALUES ($1, $2)",
                    datetime.now(UTC),
                    list(starting_units),
                )
        return cls(pool)

    @staticmethod
    async def _declare(conn: asyncpg.Connection, names: Sequence[str], *, by: str) -> None:
        now = datetime.now(UTC)
        for name in names:
            cleaned = clean_unit_name(name)
            await conn.execute(
                "INSERT INTO org_units (name, name_key, added_at, added_by) "
                "VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
                cleaned,
                unit_key(cleaned),
                now,
                by,
            )

    @staticmethod
    async def _declare_units_in_use(conn: asyncpg.Connection) -> None:
        sources = []
        if await conn.fetchval("SELECT to_regclass('datasets')") is not None:
            sources.append("SELECT owning_unit AS name FROM datasets")
        if await conn.fetchval("SELECT to_regclass('investigations')") is not None:
            sources.append(
                "SELECT owning_unit AS name FROM investigations WHERE removed_at IS NULL"
            )
        if not sources:
            return
        rows = await conn.fetch(
            f"SELECT DISTINCT name FROM ({' UNION '.join(sources)}) AS used "  # noqa: S608
            "WHERE btrim(name) <> '' ORDER BY name"
        )
        now = datetime.now(UTC)
        for row in rows:
            name = " ".join(str(row["name"]).split())
            await conn.execute(
                "INSERT INTO org_units (name, name_key, added_at, added_by) "
                "VALUES ($1, $2, $3, 'units-in-use') ON CONFLICT DO NOTHING",
                name,
                unit_key(name),
                now,
            )

    async def close(self) -> None:
        await self._pool.close()

    async def listed(self) -> list[OrgUnit]:
        """Every unit on the list, by name."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT name, added_at, added_by, display_name FROM org_units ORDER BY name_key"
            )
        return [OrgUnit(**dict(r)) for r in rows]

    async def names(self) -> list[str]:
        return [unit.name for unit in await self.listed()]

    async def is_declared(self, name: str | None) -> bool:
        """Whether `name` is on the list, exactly as stored."""
        if not name:
            return False
        async with self._pool.acquire() as conn:
            return await conn.fetchval("SELECT 1 FROM org_units WHERE name = $1", name) is not None

    async def display_names(self, keys: Sequence[str], principal: Principal) -> dict[str, str]:
        """D-208 (the owner's ruling on D-191, option a): what each of `keys` is shown as, for a
        page that already names them. Only the keys asked are read (the query's own
        `WHERE name = ANY`), each answered by its display name, or by itself where none is set or no
        unit of that key is on the list: the answer tells nothing of a unit the page did not name,
        and an unknown key reads as an unnamed one. A person with no role (ADR-114 Amendment 33
        decision 4: such a person reads nothing on any route) is answered every key as itself,
        without the list being read."""
        asked = asked_keys(keys)
        if not principal.roles or not asked:
            return answered_as_keys(asked)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT name, display_name FROM org_units WHERE name = ANY($1::text[]) "
                "AND display_name IS NOT NULL",
                asked,
            )
        named = {str(r["name"]): str(r["display_name"]) for r in rows}
        return {key: named.get(key, key) for key in asked}

    async def add(self, name: str, principal: Principal, audit: _Audit) -> OrgUnit:
        cleaned = clean_unit_name(name)
        now = datetime.now(UTC)
        async with self._pool.acquire() as conn, conn.transaction():
            held = await conn.fetchval(
                "SELECT name FROM org_units WHERE name_key = $1", unit_key(cleaned)
            )
            if held is not None:
                raise UnitTakenError(f"{held} is already on the list")
            await conn.execute(
                "INSERT INTO org_units (name, name_key, added_at, added_by) "
                "VALUES ($1, $2, $3, $4)",
                cleaned,
                unit_key(cleaned),
                now,
                principal.id,
            )
            await audit.record(
                principal=principal,
                action="unit_added",
                resolved_query={"org_unit": cleaned},
                result_cardinality=1,
                conn=conn,
            )
        return OrgUnit(name=cleaned, added_at=now, added_by=principal.id)

    async def set_display_name(
        self, name: str, display: str, principal: Principal, audit: _Audit
    ) -> OrgUnit:
        """D-191: `name`'s display name, or none (blank). The key is unchanged, and so is every
        record that holds it. Refused in words when too long, or when another unit is already
        called it, by key or display name (ignoring case and spacing). Audited as
        `unit_display_named` in the same transaction."""
        cleaned = clean_display_name(display)
        async with self._pool.acquire() as conn, conn.transaction():
            row = await conn.fetchrow(
                "SELECT name, added_at, added_by, display_name FROM org_units WHERE name = $1 "
                "FOR UPDATE",
                name,
            )
            if row is None:
                raise UnitNotFoundError(name)
            if cleaned is not None:
                taken = await conn.fetchval(
                    "SELECT name FROM org_units WHERE name <> $1 AND (name_key = $2 OR lower("
                    "regexp_replace(btrim(coalesce(display_name, '')), '\\s+', ' ', 'g')) = $2)",
                    name,
                    unit_key(cleaned),
                )
                if taken is not None:
                    raise UnitTakenError(f"{taken} is already called {cleaned}")
            await conn.execute(
                "UPDATE org_units SET display_name = $2 WHERE name = $1", name, cleaned
            )
            await audit.record(
                principal=principal,
                action="unit_display_named",
                resolved_query={"org_unit": name, "display_name": cleaned,
                                "before": row["display_name"]},
                result_cardinality=1,
                conn=conn,
            )  # fmt: skip
        return OrgUnit(**{**dict(row), "display_name": cleaned})

    async def remove(
        self, name: str, principal: Principal, audit: _Audit, *, belonging: int
    ) -> None:
        """Removes `name`, given how many people, datasets and cases belong to it (`belonging`):
        refused unless that is none."""
        async with self._pool.acquire() as conn, conn.transaction():
            held = await conn.fetchval(
                "SELECT name FROM org_units WHERE name = $1 FOR UPDATE", name
            )
            if held is None:
                raise UnitNotFoundError(name)
            if belonging:
                raise UnitNotEmptyError(
                    f"{name} can be removed only when no person, dataset or case belongs to it"
                )
            await conn.execute("DELETE FROM org_units WHERE name = $1", name)
            await audit.record(
                principal=principal,
                action="unit_removed",
                resolved_query={"org_unit": name},
                result_cardinality=1,
                conn=conn,
            )


class InMemoryOrgUnitStore:
    """The list held in memory, for a Conduit run without Postgres and for tests: the same refusals
    as `OrgUnitStore` (a duplicate ignoring case and spacing, a blank name, a unit not listed, a
    unit something belongs to), and no audit of its own beyond the call it is given."""

    def __init__(self, names: Sequence[str] = ()) -> None:
        now = datetime.now(UTC)
        self._units = {
            unit_key(n): OrgUnit(name=clean_unit_name(n), added_at=now, added_by="test")
            for n in names
        }

    async def listed(self) -> list[OrgUnit]:
        return [self._units[k] for k in sorted(self._units)]

    async def names(self) -> list[str]:
        return [unit.name for unit in await self.listed()]

    async def is_declared(self, name: str | None) -> bool:
        return bool(name) and any(u.name == name for u in self._units.values())

    async def display_names(self, keys: Sequence[str], principal: Principal) -> dict[str, str]:
        asked = asked_keys(keys)
        if not principal.roles:
            return answered_as_keys(asked)
        named = {u.name: u.display_name for u in self._units.values() if u.display_name}
        return {key: named.get(key, key) for key in asked}

    async def add(self, name: str, principal: Principal, audit: _Audit) -> OrgUnit:
        cleaned = clean_unit_name(name)
        if unit_key(cleaned) in self._units:
            raise UnitTakenError(f"{self._units[unit_key(cleaned)].name} is already on the list")
        unit = OrgUnit(name=cleaned, added_at=datetime.now(UTC), added_by=principal.id)
        self._units[unit_key(cleaned)] = unit
        await audit.record(principal=principal, action="unit_added",
                           resolved_query={"org_unit": cleaned}, result_cardinality=1)  # fmt: skip
        return unit

    async def remove(
        self, name: str, principal: Principal, audit: _Audit, *, belonging: int
    ) -> None:
        key = next((k for k, u in self._units.items() if u.name == name), None)
        if key is None:
            raise UnitNotFoundError(name)
        if belonging:
            raise UnitNotEmptyError(
                f"{name} can be removed only when no person, dataset or case belongs to it"
            )
        del self._units[key]
        await audit.record(principal=principal, action="unit_removed",
                           resolved_query={"org_unit": name}, result_cardinality=1)  # fmt: skip

    async def set_display_name(
        self, name: str, display: str, principal: Principal, audit: _Audit
    ) -> OrgUnit:
        key = next((k for k, u in self._units.items() if u.name == name), None)
        if key is None:
            raise UnitNotFoundError(name)
        cleaned = clean_display_name(display)
        if cleaned is not None:
            for other_key, other in self._units.items():
                held = {other_key, unit_key(other.display_name or "")}
                if other_key != key and unit_key(cleaned) in held:
                    raise UnitTakenError(f"{other.name} is already called {cleaned}")
        before = self._units[key].display_name
        self._units[key] = self._units[key].model_copy(update={"display_name": cleaned})
        await audit.record(
            principal=principal,
            action="unit_display_named",
            resolved_query={"org_unit": name, "display_name": cleaned, "before": before},
            result_cardinality=1,
        )
        return self._units[key]

    async def close(self) -> None:
        return None


__all__ = [
    "InMemoryOrgUnitStore",
    "NAME_MAX",
    "OrgUnit",
    "OrgUnitStore",
    "OrgUnits",
    "UnitNotEmptyError",
    "UnitNotFoundError",
    "UnitTakenError",
    "clean_unit_name",
    "unit_key",
]
