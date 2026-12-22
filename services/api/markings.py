"""The deployment's markings: a list the administrator manages, in dominance order (0.7.6 item
UX15, M2; the owner's decisions D-049 and D-050 of 16 December 2026; `06_DECISIONS.md` ADR-157).

**What it holds.** One row per marking:
- its **code**, what every record, clearance and default stores, made from its first label and never
  changed, so no record is rewritten for a marking's sake;
- its **label**, what people see and choose, which can be renamed. No two labels are the same
  ignoring case and spacing;
- its **position** in the dominance order, lowest first: every access check ranks by it
  (`ordered_codes`, retired markings included);
- whether it is **retired** (offered nowhere, still ranked) and whether it has been **used** (set by
  the first write that takes it, and never cleared: `mark_used`).

**The change rules** (D-050; ADR-157 decision 4), each in its own transaction with its audit row,
and each refused in words (`MarkingRefused`) before anything is written:
- add, at a place in the order (`above` names the marking beneath it), so never below the lowest;
- rename, the label alone;
- retire, and restore (proposed);
- delete, only a marking never used;
- reorder, only markings never used: the used ones keep their order among themselves;
- the lowest marking (what a blank marking becomes, ADR-068) is never retired, deleted or moved
  (proposed).

**Seeded once ever** (`markings_seeded`): from the install's starting profile, or, on upgrade, from
the deployment's handling scheme, every one then marked used (`used=True`), so none can be moved or
deleted (ADR-157 decision 5, proposed).
"""

from __future__ import annotations

import os
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, Protocol

import asyncpg

from schemas.domain import Principal

if TYPE_CHECKING:
    from ontology.handling import HandlingScheme

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS markings (
    code TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    label_key TEXT NOT NULL UNIQUE,
    position INTEGER NOT NULL,
    retired BOOLEAN NOT NULL DEFAULT false,
    used BOOLEAN NOT NULL DEFAULT false,
    added_at TIMESTAMPTZ NOT NULL,
    added_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS markings_seeded (
    one BOOLEAN PRIMARY KEY DEFAULT true CHECK (one),
    seeded_at TIMESTAMPTZ NOT NULL
);
-- UX17: bumped by every change, so another Conduit learns of it (MarkingsFollower).
CREATE TABLE IF NOT EXISTS markings_version (
    one BOOLEAN PRIMARY KEY DEFAULT true CHECK (one),
    version BIGINT NOT NULL
);
INSERT INTO markings_version (one, version) VALUES (true, 0) ON CONFLICT (one) DO NOTHING;
"""

#: The longest label: as a unit's name (`org_units.NAME_MAX`).
LABEL_MAX = 60


def _scheme_order(name: str) -> tuple[str, ...]:
    from ontology.handling import load_uk_le_scheme, load_us_criminal_intelligence_scheme

    loads = {"uk": load_uk_le_scheme, "us": load_us_criminal_intelligence_scheme}
    return tuple(loads[name]().classification)


#: The starting profiles an administrator may apply (UX23; ADR-157 decision 8, proposed), each
#: lowest first: OspreyFlow's own, the owner's out of the box (D-049), and the shipped schemes'.
PROFILES: dict[str, tuple[str, ...]] = {
    "ospreyflow": ("PUBLIC", "OFFICIAL"),
    "uk-law-enforcement": _scheme_order("uk"),
    "us-criminal-intelligence": _scheme_order("us"),
}


def starting_markings(environ: Mapping[str, str], scheme: HandlingScheme) -> tuple[list[str], bool]:
    """0.7.6 item UX20 M7 (D-175): what the list is seeded from, once ever, and whether each is
    then used. A new install names its profile (`OSPREY_MARKINGS_PROFILE`, the installer's
    answer): those markings, none used yet. None named (an existing deployment, a test, CI): the
    handling scheme's own list, every one used, as before. An unknown profile stops the start."""
    mode = (environ.get("OSPREY_MARKINGS_MODE") or "").strip()
    if mode:
        # D-217 (D-213, D-214): the single-marking deployment seeds its one marking, the label.
        if mode != "off":
            raise ValueError(f"OSPREY_MARKINGS_MODE is {mode!r}: only off in this release")
        return [(environ.get("OSPREY_MARKING_LABEL") or "OFFICIAL").strip() or "OFFICIAL"], False
    named = (environ.get("OSPREY_MARKINGS_PROFILE") or "").strip()
    if not named:
        return list(scheme.classification), True
    if named not in PROFILES:
        raise ValueError(
            f"OSPREY_MARKINGS_PROFILE is {named!r}, which is not a starting profile: one of "
            f"{', '.join(PROFILES)}"
        )
    return list(PROFILES[named]), False


class _Audit(Protocol):
    """What the store writes its audit rows through, in the change's own transaction: the
    Conduit's `AuditWriter`, as the unit list's store takes it (`org_units._Audit`)."""

    async def record(
        self,
        *,
        principal: Principal,
        action: str,
        resolved_query: dict[str, Any],
        result_cardinality: int,
        conn: asyncpg.Connection | None = None,
    ) -> None: ...


@dataclass(frozen=True)
class Marking:
    code: str
    label: str
    position: int
    retired: bool
    used: bool


class MarkingRefused(Exception):
    """A change refused before anything is written, in words, with its code."""

    def __init__(self, error: str, words: str) -> None:
        super().__init__(words)
        self.error = error
        self.words = words


def label_key(label: str) -> str:
    """A label as compared: case and spacing ignored."""
    return " ".join(label.split()).casefold()


def clean_label(label: str) -> str:
    cleaned = " ".join(label.split())
    if not cleaned or len(cleaned) > LABEL_MAX:
        raise MarkingRefused("label_invalid", f"A marking's name is 1 to {LABEL_MAX} characters.")
    return cleaned


def code_of(label: str) -> str:
    """The code a new marking is given from its first label: capitals, each run of anything but a
    letter or a digit one hyphen ("Official sensitive" is OFFICIAL-SENSITIVE)."""
    code = re.sub(r"[^A-Z0-9]+", "-", label.upper()).strip("-")
    if not code:
        raise MarkingRefused("label_invalid", "A marking's name needs a letter or a digit.")
    return code


def _row(r: asyncpg.Record) -> Marking:
    return Marking(
        code=str(r["code"]),
        label=str(r["label"]),
        position=int(r["position"]),
        retired=bool(r["retired"]),
        used=bool(r["used"]),
    )


class MarkingStore:
    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        self._owns_pool = owns_pool

    @classmethod
    async def connect(
        cls, dsn: str, *, starting: Sequence[str], used: bool, pool: asyncpg.Pool | None = None
    ) -> MarkingStore:
        """The store, its tables made, and the list seeded once ever from `starting`, lowest
        first, each marked used when `used` (an existing deployment's own). A Conduit lends its
        audit pool (027: no pool of its own past the ceiling); on its own it opens its own."""
        owns = pool is None
        if pool is None:
            pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext('markings_bootstrap'))")
            await conn.execute(_BOOTSTRAP_SQL)
            if not await conn.fetchval("SELECT EXISTS (SELECT 1 FROM markings_seeded)"):
                now = datetime.now(UTC)
                for position, code in enumerate(dict.fromkeys(starting)):
                    await conn.execute(
                        "INSERT INTO markings (code, label, label_key, position, used, added_at, "
                        "added_by) VALUES ($1, $1, $2, $3, $4, $5, 'installer') "
                        "ON CONFLICT (code) DO NOTHING",
                        code,
                        label_key(code),
                        position,
                        used,
                        now,
                    )
                await conn.execute("INSERT INTO markings_seeded (seeded_at) VALUES ($1)", now)
        return cls(pool, owns_pool=owns)

    @classmethod
    async def attach(cls, dsn: str) -> MarkingStore:
        """The list for a process that only follows it (a worker, ingest, the search index): its
        tables made if absent, and never seeded, since such a process may start before the
        Conduit, which seeds it (UX17)."""
        # A short wait: a process with no Postgres to ask starts on the install's order at once.
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=2, timeout=5)
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext('markings_bootstrap'))")
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool)

    async def close(self) -> None:
        if self._owns_pool:
            await self._pool.close()

    # --- reads -------------------------------------------------------------------------------

    async def markings(self) -> list[Marking]:
        """Every marking, lowest first, retired ones included."""
        async with self._pool.acquire() as conn:
            return [_row(r) for r in await conn.fetch("SELECT * FROM markings ORDER BY position")]

    async def ordered_codes(self) -> list[str]:
        """The dominance order every access check ranks by: every code, lowest first, retired
        ones included (ADR-157 decision 3)."""
        return [m.code for m in await self.markings()]

    async def choices(self) -> list[Marking]:
        """What a drop-down may offer: the markings not retired, lowest first."""
        return [m for m in await self.markings() if not m.retired]

    async def mark_used(self, codes: Sequence[str]) -> None:
        """The markings a write took are used from now on (sticky). A code not on the list is
        passed over here: the write's own check refuses it."""
        wanted = sorted(set(codes))
        if not wanted:
            return
        async with self._pool.acquire() as conn:
            await conn.execute(
                "UPDATE markings SET used = true WHERE code = ANY($1::text[]) AND NOT used", wanted
            )

    # --- changes -----------------------------------------------------------------------------

    async def version(self) -> int:
        """The list's version: bumped by every change (UX17)."""
        async with self._pool.acquire() as conn:
            return int(await conn.fetchval("SELECT version FROM markings_version"))

    @staticmethod
    async def _locked(conn: asyncpg.Connection) -> list[Marking]:
        await conn.execute("LOCK TABLE markings IN SHARE ROW EXCLUSIVE MODE")
        # Every change takes the lock first, so every change bumps the version in its transaction.
        await conn.execute("UPDATE markings_version SET version = version + 1")
        return [_row(r) for r in await conn.fetch("SELECT * FROM markings ORDER BY position")]

    @staticmethod
    def _held(listed: list[Marking], code: str) -> Marking:
        for m in listed:
            if m.code == code:
                return m
        raise MarkingRefused("not_found", f"{code} is not one of the deployment's markings.")

    @staticmethod
    def _label_free(listed: list[Marking], label: str, own: str | None = None) -> None:
        for m in listed:
            if m.code != own and label_key(m.label) == label_key(label):
                raise MarkingRefused("label_taken", f"{m.label} is already one of the markings.")

    async def add(self, label: str, *, above: str, principal: Principal, audit: _Audit) -> Marking:
        """A new marking, placed just above `above` in the order."""
        cleaned = clean_label(label)
        code = code_of(cleaned)
        now = datetime.now(UTC)
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            beneath = self._held(listed, above)
            self._label_free(listed, cleaned)
            if any(m.code == code for m in listed):
                raise MarkingRefused(
                    "code_taken", f"A marking already has the code {code}: name it otherwise."
                )
            await conn.execute(
                "UPDATE markings SET position = position + 1 WHERE position > $1", beneath.position
            )
            await conn.execute(
                "INSERT INTO markings (code, label, label_key, position, added_at, added_by) "
                "VALUES ($1, $2, $3, $4, $5, $6)",
                code,
                cleaned,
                label_key(cleaned),
                beneath.position + 1,
                now,
                principal.id,
            )
            await audit.record(
                principal=principal,
                action="marking_added",
                resolved_query={"code": code, "label": cleaned, "above": above},
                result_cardinality=1,
                conn=conn,
            )
        return Marking(
            code=code, label=cleaned, position=beneath.position + 1, retired=False, used=False
        )

    async def rename(
        self, code: str, label: str, *, principal: Principal, audit: _Audit
    ) -> Marking:
        """The label alone; the code, and everything that holds it, unchanged."""
        cleaned = clean_label(label)
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            held = self._held(listed, code)
            self._label_free(listed, cleaned, own=code)
            await conn.execute(
                "UPDATE markings SET label = $2, label_key = $3 WHERE code = $1",
                code,
                cleaned,
                label_key(cleaned),
            )
            await audit.record(
                principal=principal,
                action="marking_renamed",
                resolved_query={"code": code, "label_before": held.label, "label_after": cleaned},
                result_cardinality=1,
                conn=conn,
            )
        return Marking(
            code=code, label=cleaned, position=held.position, retired=held.retired, used=held.used
        )

    async def _set_retired(
        self, code: str, retired: bool, principal: Principal, audit: _Audit
    ) -> Marking:
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            held = self._held(listed, code)
            if retired and held.position == listed[0].position:
                raise MarkingRefused(
                    "lowest",
                    f"{held.label} is the lowest marking, what a blank marking becomes: "
                    "it is never retired.",
                )
            await conn.execute("UPDATE markings SET retired = $2 WHERE code = $1", code, retired)
            await audit.record(
                principal=principal,
                action="marking_retired" if retired else "marking_restored",
                resolved_query={"code": code},
                result_cardinality=1,
                conn=conn,
            )
        return Marking(
            code=code, label=held.label, position=held.position, retired=retired, used=held.used
        )

    async def retire(self, code: str, *, principal: Principal, audit: _Audit) -> Marking:
        """Offered nowhere from now on; everything that holds it keeps it and is ranked by it."""
        return await self._set_retired(code, True, principal, audit)

    async def restore(self, code: str, *, principal: Principal, audit: _Audit) -> Marking:
        return await self._set_retired(code, False, principal, audit)

    async def delete(self, code: str, *, principal: Principal, audit: _Audit) -> None:
        """Only a marking never used, and never the lowest."""
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            held = self._held(listed, code)
            if held.position == listed[0].position:
                raise MarkingRefused(
                    "lowest",
                    f"{held.label} is the lowest marking, what a blank marking becomes: "
                    "it is never deleted.",
                )
            if held.used:
                raise MarkingRefused(
                    "in_use",
                    f"{held.label} has been used, so it can't be deleted: retire it instead.",
                )
            await conn.execute("DELETE FROM markings WHERE code = $1", code)
            await conn.execute(
                "UPDATE markings SET position = position - 1 WHERE position > $1", held.position
            )
            await audit.record(
                principal=principal,
                action="marking_deleted",
                resolved_query={"code": code},
                result_cardinality=1,
                conn=conn,
            )

    async def apply_profile(
        self, profile: str, *, principal: Principal, audit: _Audit
    ) -> list[str]:
        """Adds each marking of `profile` the list does not hold, just above the profile's marking
        beneath it (above the list's lowest where none is), so nothing listed moves and nothing is
        placed below the lowest; refused whole, adding nothing, for an unknown profile or a label
        another marking holds. The codes added, in order."""
        if profile not in PROFILES:
            raise MarkingRefused("profile_not_found", f"There is no starting profile {profile}.")
        added: list[str] = []
        now = datetime.now(UTC)
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            for code in PROFILES[profile]:
                if any(m.code == code for m in listed):
                    continue
                self._label_free(listed, code)
                held = [c for c in PROFILES[profile][: PROFILES[profile].index(code)]
                        if any(m.code == c for m in listed)]  # fmt: skip
                beneath = self._held(listed, held[-1]) if held else listed[0]
                await conn.execute(
                    "UPDATE markings SET position = position + 1 WHERE position > $1",
                    beneath.position,
                )
                await conn.execute(
                    "INSERT INTO markings (code, label, label_key, position, added_at, added_by) "
                    "VALUES ($1, $1, $2, $3, $4, $5)",
                    code, label_key(code), beneath.position + 1, now, principal.id,
                )  # fmt: skip
                added.append(code)
                listed = [
                    _row(r) for r in await conn.fetch("SELECT * FROM markings ORDER BY position")
                ]
            if added:
                await audit.record(
                    principal=principal, action="markings_profile_applied",
                    resolved_query={"profile": profile, "added": added},
                    result_cardinality=len(added), conn=conn,
                )  # fmt: skip
        return added

    async def reorder(
        self, codes: Sequence[str], *, principal: Principal, audit: _Audit
    ) -> list[Marking]:
        """The whole list in a new order, lowest first: only markings never used move, and the
        lowest stays lowest."""
        wanted = list(codes)
        async with self._pool.acquire() as conn, conn.transaction():
            listed = await self._locked(conn)
            before = [m.code for m in listed]
            if sorted(wanted) != sorted(before) or len(set(wanted)) != len(wanted):
                raise MarkingRefused("not_the_list", "Give every marking once, in its new order.")
            if wanted[0] != before[0]:
                raise MarkingRefused(
                    "lowest",
                    f"{listed[0].label} is the lowest marking, what a blank marking becomes: "
                    "it stays lowest.",
                )
            used = {m.code for m in listed if m.used}
            if [c for c in wanted if c in used] != [c for c in before if c in used]:
                raise MarkingRefused(
                    "used_order",
                    "A marking that has been used keeps its place among the other used ones: "
                    "only unused markings can be moved.",
                )
            for position, code in enumerate(wanted):
                await conn.execute(
                    "UPDATE markings SET position = $2 WHERE code = $1", code, position
                )
            await audit.record(
                principal=principal,
                action="markings_reordered",
                resolved_query={"before": before, "after": wanted},
                result_cardinality=len(wanted),
                conn=conn,
            )
            return [_row(r) for r in await conn.fetch("SELECT * FROM markings ORDER BY position")]


@dataclass(frozen=True)
class MarkingsView:
    """The list as one request reads it (ADR-157): every code in dominance order, lowest first
    (what ranks), and those that may be newly given (not retired)."""

    order: tuple[str, ...]
    offered: frozenset[str]
    #: Each code's label, what people see; a code is its own label without the managed list.
    labels: dict[str, str] = field(default_factory=dict, compare=False)
    #: The store it was read from, to mark what a write gives as used; none without one.
    store: MarkingStore | None = field(default=None, compare=False)

    @classmethod
    def of_scheme(cls, classification: Sequence[str]) -> MarkingsView:
        """A Conduit run without the managed list (an in-memory test): its handling scheme's own."""
        return cls(order=tuple(classification), offered=frozenset(classification))

    @classmethod
    async def read(cls, store: MarkingStore) -> MarkingsView:
        listed = await store.markings()
        return cls(
            order=tuple(m.code for m in listed),
            offered=frozenset(m.code for m in listed if not m.retired),
            store=store,
            labels={m.code: m.label for m in listed},
        )

    def choices_for(self, clearance: str) -> list[tuple[str, str]]:
        """What a person of `clearance` may choose (UX18 M5): `(code, label)`, lowest first, not
        retired, at or below the clearance; none for a clearance on no list."""
        if clearance not in self.order:
            return []
        top = self.order.index(clearance)
        return [(c, self.labels.get(c, c)) for c in self.order[: top + 1] if c in self.offered]

    async def used(self, codes: Sequence[str | None]) -> None:
        """What a write gave is used from now on (ADR-157 decision 5)."""
        if self.store is not None:
            await self.store.mark_used([c for c in codes if c])

    def given_refusal(self, clearance: str) -> str | None:
        """Why `clearance` may not be newly given (UX19 M6), in words; `None` when it may."""
        if clearance not in self.order:
            return f"{clearance} is not a classification of this deployment"
        if clearance not in self.offered:
            return f"{clearance} is retired: it is no longer given to anyone"
        return None

    def retired(self, code: str | None) -> bool:
        """Whether `code` is a marking of the list that is retired (D-192); none on no list."""
        return code is not None and code in self.order and code not in self.offered

    def above(self, clearance: str, own: str) -> bool:
        """Whether `clearance` ranks above `own`; one not on the list clears nothing."""
        if own not in self.order:
            return True
        return self.order.index(clearance) > self.order.index(own)


#: The markings forms chose since the follower last wrote them to the store (UX21): noted where a
#: form's marking is checked, written within the follower's interval. A process with no follower
#: notes them for no one; none of its writes can then be reordered or deleted meanwhile, by design.
_USED_PENDING: set[str] = set()


def note_used(codes: Sequence[str | None]) -> None:
    """A form chose these markings: used from the follower's next refresh (ADR-157 decision 5)."""
    _USED_PENDING.update(c for c in codes if c)


class MarkingNotOffered(Exception):
    """UX18 M5 (ADR-157 decision 7): a marking a form chose that the list does not offer this
    person, refused in words before anything is written. Answered as a site plan's refusal is,
    `{"error": code, "detail": words}`: 422 off the list or retired, 409 above the clearance."""

    def __init__(self, code: str, words: str, *, status: int) -> None:
        super().__init__(words)
        self.code = code
        self.words = words
        self.status = status


def refuse_unless_offered(scheme: Any, marking: str, *, thing: str) -> None:
    """A code on the managed list (the scheme follows it, retired markings included) that is not
    retired, or `MarkingNotOffered`. `thing` names what would be given it ("document")."""
    if marking not in scheme.classification:
        raise MarkingNotOffered(
            "not_a_marking",
            f"{marking} is not one of this deployment's markings: choose one from the list",
            status=422,
        )
    if not scheme.offers(marking):
        raise MarkingNotOffered(
            "marking_retired",
            f"{marking} is retired: no new {thing} is given it. Choose another marking",
            status=422,
        )


def refuse_above_the_clearance(scheme: Any, clearance: str, marking: str) -> None:
    """A marking at or below `clearance` by the list's order, or `MarkingNotOffered`; a clearance
    on no list clears nothing. Asked after `refuse_unless_offered`, so `marking` is on the list."""
    if not scheme.clears(clearance, marking):
        raise MarkingNotOffered(
            "above_your_clearance",
            f"{marking} is above your own clearance, {clearance}",
            status=409,
        )


class MarkingsFollower:
    """UX17 M4 (ADR-157 decision 3): keeps a handling scheme's order the managed list's, so every
    store filter holding that scheme ranks by the list. `refresh` at start and after a change made
    here; `run` learns another Conduit's change within `interval` seconds, through the list's
    version. Until it has learnt one, a new marking is unknown to the filters and opens nothing:
    stale fails closed. Only unused markings are reordered, so no record changes rank meanwhile."""

    def __init__(self, store: MarkingStore, scheme: Any, *, interval: float = 5.0) -> None:
        self._store = store
        self._scheme = scheme
        self._interval = interval
        self._seen: int | None = None

    async def refresh(self) -> bool:
        """Brings the scheme to the list's order; whether it changed."""
        self._seen = await self._store.version()
        await self._flush_used()
        listed = await self._store.markings()
        if not listed:  # not yet seeded by the Conduit: the scheme stays as it is
            return False
        retired = [m.code for m in listed if m.retired]
        # D-219: with markings off the list is the one label, and the scheme reads every stored
        # classification as it (038).
        single = (os.environ.get("OSPREY_MARKINGS_MODE") or "").strip() == "off"
        return bool(self._scheme.follow([m.code for m in listed], retired=retired, single=single))

    async def _flush_used(self) -> None:
        """What forms chose since the last refresh is used from now on (ADR-157 decision 5)."""
        if _USED_PENDING:
            taken = sorted(_USED_PENDING)
            _USED_PENDING.clear()
            await self._store.mark_used(taken)

    async def run(self) -> None:
        import asyncio

        while True:
            await asyncio.sleep(self._interval)
            try:
                await self._flush_used()
                if await self._store.version() != self._seen:
                    await self.refresh()
            except (OSError, asyncpg.PostgresError):
                continue


async def follow_once(dsn: str, scheme: Any) -> bool:
    """A process that runs once (ingest, the search index's rebuild) brings its scheme to the list
    at start; whether it changed. A list that cannot be read leaves the install's own order, so a
    marking only the list holds opens nothing there (fail closed)."""
    try:
        store = await MarkingStore.attach(dsn)
    except (OSError, asyncpg.PostgresError, TimeoutError):
        return False
    try:
        return await MarkingsFollower(store, scheme).refresh()
    finally:
        await store.close()


__all__ = [
    "LABEL_MAX",
    "Marking",
    "MarkingRefused",
    "MarkingsFollower",
    "MarkingsView",
    "PROFILES",
    "MarkingStore",
    "clean_label",
    "follow_once",
    "note_used",
    "code_of",
    "label_key",
]
