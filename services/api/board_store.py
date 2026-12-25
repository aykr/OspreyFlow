"""What a board holds, by id only, and the watches drawing sets (ADR-143 decisions 4 and 5;
Amendment 2 decision 8; L3.3).

**Ids, never data.** The registry says which graph elements were drawn on which board of which case,
by whom, and whether they were withdrawn. What an item *is* (its type, label, marking, grading,
source) lives on the element in the graph, in the case's analyst layer or its drawn dataset, and is
read through the reader's own principal, filtered in the adapter (rule 3). So a registry row tells a
reader nothing the graph would not: an id the adapter will not return to them is simply not shown.

**Every read names its case** (rule 3: access in the query): an item of another case's board is
absent from the answer exactly as an item that does not exist is.

**A watch per drawn item** (Amendment 2 decision 8), owned by the item's author, kept with the
case, on the case's dataset; withdrawing the item ends it. A load meeting it raises a `drawn_watch`
alert in the one queue: that is L3.6's, with the rules lane's L2.10, which read `active_watches`.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, Protocol

import asyncpg

from conduit_common.identity import new_id
from ontology.handling import HandlingScheme
from schemas.boards import DrawnWatch
from schemas.domain import Handling, Principal

from .handling_sql import viewable_handlings_sql

#: `match`: a *Same* or *Not the same* link a decision wrote, registered so that withdrawing its
#: drawn node finds it as it finds a drawn link (the orchestrator's review of L3.3).
ItemKind = Literal["node", "link", "picture", "match"]


@dataclass(frozen=True)
class BoardItem:
    item_id: str
    board_id: str
    case_id: str
    kind: ItemKind
    element_id: str
    author: str
    #: The dataset it was written into: the case's analyst layer, or its drawn dataset.
    dataset_id: str
    created_at: datetime
    withdrawn_at: datetime | None = None
    withdrawn_by: str | None = None
    #: A link's ends (a picture's: its Document and the drawn node it depicts), so a withdrawal
    #: finds every drawn link resting on a node from the registry, by id, with no graph read.
    source: str | None = None
    target: str | None = None
    #: When the element was promoted into a dataset (L3.4 sets it). A withdrawal reads this, never
    #: the element, so a promoted link the withdrawer may not see is left in place and tells them
    #: nothing (the orchestrator's ruling (a), 8 November 2026).
    promoted_at: datetime | None = None


class BoardItemStore(Protocol):
    async def add(self, item: BoardItem, watch: DrawnWatch | None) -> None: ...
    async def on_board(self, case_id: str, board_id: str) -> list[BoardItem]: ...
    async def in_case(self, case_id: str) -> list[BoardItem]: ...
    #: 0.7.6 item 0.2 (c2), ADR-143 Amendment 15 (D-131): what a person reads of the registry,
    #: each item filtered in the store's own read on the handlings its submission row keeps (a
    #: picture's, its drawn node's); an item with no such row, or whose handlings are not known, is
    #: no one's. The unscoped reads above are the write paths' and the Conduit's own.
    async def on_board_for(
        self, case_id: str, board_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]: ...
    async def in_case_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]: ...
    async def active_watches_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[DrawnWatch]: ...
    async def get(self, case_id: str, item_id: str) -> BoardItem | None: ...
    async def by_element(self, case_id: str, element_id: str) -> BoardItem | None: ...
    async def resting_on(self, element_ids: Sequence[str]) -> list[BoardItem]: ...
    async def withdraw(
        self, case_id: str, item_ids: Sequence[str], by: str, at: datetime
    ) -> int: ...
    async def active_watches(self, case_id: str) -> list[DrawnWatch]: ...
    #: L3.6: every case's live watches on one dataset, for a load into it (ADR-146 decision 4: a
    #: watch is run by every load into its dataset, whatever pipeline loads it).
    async def active_watches_on(self, dataset_id: str) -> list[DrawnWatch]: ...
    #: L3.6: a match claimed once per case (the drawn element and the loaded node, in the watch's
    #: case): true for the first claim alone, so one alert is raised per match per case, whatever
    #: loads it again. The claim is the dedupe; it is kept when the watch ends.
    async def claim_match(self, watch: DrawnWatch, loaded_id: str, at: datetime) -> bool: ...
    #: L3.6: a claim given back when its alert could not be saved, so the next load raises it.
    async def release_match(self, watch: DrawnWatch, loaded_id: str) -> None: ...
    #: L3.4: a promotion's items marked when it commits, cleared when it is reverted.
    async def mark_promoted(
        self, case_id: str, item_ids: Sequence[str], at: datetime | None
    ) -> None: ...
    #: Hand-off 024 point 1: *Bring into this case* once per record and case. A claim, taken before
    #: anything is written, by one request alone (one statement), **with the ids its copy will
    #: have** (INT's B2, 046: the node's and the registry item's, made by the route before it
    #: claims), so a claim never waits to be filled: true for the first, and again only once the
    #: copy it names is withdrawn or turned down. A claim whose copy has no registry item is not
    #: taken here, however old: `stale_brought` says so, and the route looks for its copy first.
    #: The record's id is kept here alone: no route returns these rows, and the copy carries
    #: nothing of it.
    async def claim_brought(
        self, case_id: str, source_node_id: str, at: datetime, *, element_id: str, item_id: str
    ) -> bool: ...
    #: INT's B2: a claim another holds whose copy has no registry item (its request died, or is
    #: still drawing) and that is older than `BROUGHT_CLAIM_STALE`: the ids it names, `(element_id,
    #: item_id)`, either `None` for a claim an earlier build left unfilled; else `None`.
    async def stale_brought(
        self, case_id: str, source_node_id: str, at: datetime
    ) -> tuple[str | None, str | None] | None: ...
    #: INT's B2: a stale claim taken over, compare-and-swap on the item it named (`old_item_id`),
    #: only while it is still stale and still has no registry item: of two at once, one wins.
    async def retake_brought(
        self,
        case_id: str,
        source_node_id: str,
        at: datetime,
        *,
        old_item_id: str | None,
        element_id: str,
        item_id: str,
    ) -> bool: ...
    #: INT's B2: whether the claim on the record is still the one naming `item_id` (a slow request
    #: asks, just before it writes its copy, that nobody took its claim over).
    async def holds_brought(self, case_id: str, source_node_id: str, item_id: str) -> bool: ...
    #: A claim given back by its own request when nothing was drawn under it: only the claim
    #: naming `item_id`, and only while that item has no registry row.
    async def release_brought(self, case_id: str, source_node_id: str, item_id: str) -> None: ...
    #: Of `source_node_ids`, those with a live copy in the case: filled, its item not withdrawn,
    #: and its submission not turned down (026: a rejected copy frees the record).
    async def brought_from(self, case_id: str, source_node_ids: Sequence[str]) -> set[str]: ...


#: A claim whose copy has no registry item after this long is taken to be a dead request's, and its
#: copy is looked for before it is taken over (`stale_brought`, `retake_brought`).
BROUGHT_CLAIM_STALE = timedelta(minutes=10)


@dataclass
class _Brought:
    claimed_at: datetime
    element_id: str | None = None
    item_id: str | None = None


def new_item(
    *,
    board_id: str,
    case_id: str,
    kind: ItemKind,
    element_id: str,
    author: str,
    dataset_id: str,
    item_id: str | None = None,
    source: str | None = None,
    target: str | None = None,
) -> BoardItem:
    return BoardItem(
        item_id=item_id or new_id(),
        board_id=board_id,
        case_id=case_id,
        kind=kind,
        element_id=element_id,
        author=author,
        dataset_id=dataset_id,
        created_at=datetime.now(UTC),
        source=source,
        target=target,
    )


def new_watch(item: BoardItem, *, dataset_id: str | None) -> DrawnWatch:
    """The watch drawing `item` sets: on the case's dataset, owned by the item's author."""
    return DrawnWatch(
        id=new_id(),
        item_id=item.item_id,
        element_id=item.element_id,
        case_id=item.case_id,
        dataset_id=dataset_id,
        owner=item.author,
        created_at=item.created_at,
    )


class InMemoryBoardItemStore:
    def __init__(self) -> None:
        self.items: dict[str, BoardItem] = {}
        self.watches: dict[str, DrawnWatch] = {}
        self.matches: dict[tuple[str, str, str], datetime] = {}
        #: 024: each record brought into each case, by (case, record).
        self.brought: dict[tuple[str, str], _Brought] = {}
        #: The submission rows' handlings by item id, as `InMemorySubmissionStore.handlings_of`
        #: answers them (`BoardService` links the two). Unlinked, the `*_for` reads filter nothing:
        #: a stand-in for tests of other things; the Postgres store's own access test is the
        #: store's (`test_board_reads_take_the_reader.py`).
        self.handlings_of: Callable[[str], list[Handling] | None] | None = None
        #: 026: whether an item's submission is turned down (rejected, *Added* again), as
        #: `InMemorySubmissionStore` holds it (`BoardService` links the two, as `handlings_of`).
        self.turned_down: Callable[[str], bool] | None = None

    def _visible(self, item: BoardItem, reader: Principal, scheme: HandlingScheme) -> bool:
        if self.handlings_of is None:
            return True
        from .submissions import handlings_visible

        held = item.item_id
        if item.kind == "picture":
            nodes = sorted(
                (
                    i
                    for i in self.items.values()
                    if i.case_id == item.case_id
                    and i.kind == "node"
                    and i.element_id == item.target
                ),
                key=lambda i: i.created_at,
            )
            if not nodes:
                return False
            held = nodes[0].item_id
        return handlings_visible(self.handlings_of(held), reader, scheme)

    async def on_board_for(
        self, case_id: str, board_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]:
        return [
            i for i in await self.on_board(case_id, board_id) if self._visible(i, reader, scheme)
        ]

    async def in_case_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]:
        return [i for i in await self.in_case(case_id) if self._visible(i, reader, scheme)]

    async def active_watches_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[DrawnWatch]:
        return [
            w
            for w in await self.active_watches(case_id)
            if (item := self.items.get(w.item_id)) is not None
            and self._visible(item, reader, scheme)
        ]

    async def add(self, item: BoardItem, watch: DrawnWatch | None) -> None:
        self.items[item.item_id] = item
        if watch is not None:
            self.watches[watch.id] = watch

    async def on_board(self, case_id: str, board_id: str) -> list[BoardItem]:
        return sorted(
            (i for i in self.items.values() if i.case_id == case_id and i.board_id == board_id),
            key=lambda i: (i.created_at, i.item_id),
        )

    async def in_case(self, case_id: str) -> list[BoardItem]:
        return sorted(
            (i for i in self.items.values() if i.case_id == case_id),
            key=lambda i: (i.created_at, i.item_id),
        )

    async def get(self, case_id: str, item_id: str) -> BoardItem | None:
        item = self.items.get(item_id)
        return item if item is not None and item.case_id == case_id else None

    async def by_element(self, case_id: str, element_id: str) -> BoardItem | None:
        for item in self.items.values():
            if item.case_id == case_id and item.element_id == element_id:
                return item
        return None

    async def resting_on(self, element_ids: Sequence[str]) -> list[BoardItem]:
        """The live items, of any case, whose element or either end is one of `element_ids`: for
        the submission rows' refresh after a node's handling is raised outside the board's edit
        (`submission_handlings.refresh_resting_on`). The Conduit's own read, never a reader's."""
        wanted = set(element_ids)
        return sorted(
            (
                i
                for i in self.items.values()
                if i.withdrawn_at is None and wanted & {i.element_id, i.source, i.target}
            ),
            key=lambda i: (i.created_at, i.item_id),
        )

    async def withdraw(self, case_id: str, item_ids: Sequence[str], by: str, at: datetime) -> int:
        wanted = set(item_ids)
        for item_id, item in list(self.items.items()):
            if item_id in wanted and item.case_id == case_id and item.withdrawn_at is None:
                self.items[item_id] = replace(item, withdrawn_at=at, withdrawn_by=by)
        ended = 0
        for watch_id, watch in list(self.watches.items()):
            if watch.case_id == case_id and watch.item_id in wanted and watch.ended_at is None:
                self.watches[watch_id] = watch.model_copy(update={"ended_at": at})
                ended += 1
        return ended

    async def active_watches(self, case_id: str) -> list[DrawnWatch]:
        return sorted(
            (w for w in self.watches.values() if w.case_id == case_id and w.ended_at is None),
            key=lambda w: (w.created_at, w.id),
        )

    async def active_watches_on(self, dataset_id: str) -> list[DrawnWatch]:
        return sorted(
            (w for w in self.watches.values() if w.dataset_id == dataset_id and w.ended_at is None),
            key=lambda w: (w.created_at, w.id),
        )

    async def claim_match(self, watch: DrawnWatch, loaded_id: str, at: datetime) -> bool:
        key = (watch.case_id, watch.element_id, loaded_id)
        if key in self.matches:
            return False
        self.matches[key] = at
        return True

    async def release_match(self, watch: DrawnWatch, loaded_id: str) -> None:
        self.matches.pop((watch.case_id, watch.element_id, loaded_id), None)

    def _live(self, held: _Brought) -> bool:
        """A copy is live while its item is not withdrawn and its submission not turned down."""
        item = self.items.get(held.item_id) if held.item_id is not None else None
        if item is None or item.withdrawn_at is not None:
            return False
        return not (self.turned_down is not None and self.turned_down(item.item_id))

    def _drawn(self, held: _Brought) -> bool:
        """Whether the claim's copy has its registry item (live or not)."""
        return held.item_id is not None and held.item_id in self.items

    async def claim_brought(
        self, case_id: str, source_node_id: str, at: datetime, *, element_id: str, item_id: str
    ) -> bool:
        # No await between the look and the write: one claim at a time on the event loop. As
        # Postgres: a held claim is taken again only where its copy's item exists and is not live;
        # one whose item is missing is in flight, or stale (`stale_brought`), never taken here.
        held = self.brought.get((case_id, source_node_id))
        if held is not None and not (self._drawn(held) and not self._live(held)):
            return False
        self.brought[(case_id, source_node_id)] = _Brought(at, element_id, item_id)
        return True

    async def stale_brought(
        self, case_id: str, source_node_id: str, at: datetime
    ) -> tuple[str | None, str | None] | None:
        held = self.brought.get((case_id, source_node_id))
        if held is None or self._drawn(held) or held.claimed_at >= at - BROUGHT_CLAIM_STALE:
            return None
        return held.element_id, held.item_id

    async def retake_brought(
        self,
        case_id: str,
        source_node_id: str,
        at: datetime,
        *,
        old_item_id: str | None,
        element_id: str,
        item_id: str,
    ) -> bool:
        held = self.brought.get((case_id, source_node_id))
        if held is None or held.item_id != old_item_id or self._drawn(held):
            return False
        if held.claimed_at >= at - BROUGHT_CLAIM_STALE:
            return False
        self.brought[(case_id, source_node_id)] = _Brought(at, element_id, item_id)
        return True

    async def holds_brought(self, case_id: str, source_node_id: str, item_id: str) -> bool:
        held = self.brought.get((case_id, source_node_id))
        return held is not None and held.item_id == item_id

    async def release_brought(self, case_id: str, source_node_id: str, item_id: str) -> None:
        held = self.brought.get((case_id, source_node_id))
        if held is not None and held.item_id == item_id and not self._drawn(held):
            del self.brought[(case_id, source_node_id)]

    async def brought_from(self, case_id: str, source_node_ids: Sequence[str]) -> set[str]:
        return {
            s
            for s in source_node_ids
            if (held := self.brought.get((case_id, s))) is not None and self._live(held)
        }

    async def mark_promoted(
        self, case_id: str, item_ids: Sequence[str], at: datetime | None
    ) -> None:
        for item_id in item_ids:
            item = self.items.get(item_id)
            if item is not None and item.case_id == case_id:
                self.items[item_id] = replace(item, promoted_at=at)


_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS board_items (
    item_id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL,
    case_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('node', 'link', 'picture', 'match')),
    element_id TEXT NOT NULL,
    author TEXT NOT NULL,
    dataset_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    withdrawn_at TIMESTAMPTZ,
    withdrawn_by TEXT,
    source TEXT,
    target TEXT,
    promoted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS board_items_by_board ON board_items (case_id, board_id);
CREATE INDEX IF NOT EXISTS board_items_by_element ON board_items (case_id, element_id);
CREATE TABLE IF NOT EXISTS drawn_watches (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES board_items (item_id),
    element_id TEXT NOT NULL,
    case_id TEXT NOT NULL,
    dataset_id TEXT,
    owner TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS drawn_watches_by_case ON drawn_watches (case_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS drawn_watches_by_dataset ON drawn_watches (dataset_id)
    WHERE ended_at IS NULL;
-- L3.6: each drawn watch's match, once per case (the drawn element and the loaded node).
CREATE TABLE IF NOT EXISTS drawn_watch_matches (
    case_id TEXT NOT NULL,
    element_id TEXT NOT NULL,
    loaded_id TEXT NOT NULL,
    watch_id TEXT NOT NULL,
    matched_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (case_id, element_id, loaded_id)
);
-- Hand-off 024 point 1: each record brought into each case, once (`bring_into_case`). The
-- record's id is kept here alone, for the claim and the person read's `brought_here`; no route
-- returns it.
CREATE TABLE IF NOT EXISTS brought_records (
    case_id TEXT NOT NULL,
    source_node_id TEXT NOT NULL,
    element_id TEXT,
    item_id TEXT,
    claimed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (case_id, source_node_id)
);
-- INT's B1 (046): whether the claims were backfilled from the audit (`_backfill_brought`), once.
CREATE TABLE IF NOT EXISTS brought_records_backfill (
    done_at TIMESTAMPTZ NOT NULL
);
"""

#: INT's B1 (046 to seat 1): a copy made before the claims existed (0.7.6, or an earlier W2 build)
#: has no claim, so the page would offer *Bring* again and the route allow it. Every such copy has
#: its `bring_into_case` audit row (the case, the record's `node_id`, the copy's `element_id` and
#: `item_id`): each record is claimed, filled, from it. Where an old build brought one record twice,
#: the claim names a live copy first (its item there, not withdrawn and not turned down, as
#: `_copy_gone` reads it: INT 058), else the latest. A claim already held is never rewritten, but
#: one an earlier W2 build left with no ids is filled (INT 058), so a later Bring finds its copy. A
#: case purged before the upgrade gets no claim (its claims went with it: `case_purge.py`; INT 058).
_BROUGHT_BACKFILL_SQL = """
INSERT INTO brought_records (case_id, source_node_id, element_id, item_id, claimed_at)
SELECT DISTINCT ON (a.investigation_id, a.resolved_query->>'node_id')
       a.investigation_id, a.resolved_query->>'node_id', a.resolved_query->>'element_id',
       a.resolved_query->>'item_id', a.recorded_at
FROM audit_log a
LEFT JOIN board_items b ON b.item_id = a.resolved_query->>'item_id'
WHERE a.action = 'bring_into_case' AND a.investigation_id IS NOT NULL
  AND a.resolved_query->>'node_id' IS NOT NULL AND a.resolved_query->>'item_id' IS NOT NULL
  AND {open_case}
ORDER BY a.investigation_id, a.resolved_query->>'node_id',
         (b.item_id IS NOT NULL AND b.withdrawn_at IS NULL AND NOT {turned_down}) DESC,
         a.recorded_at DESC
ON CONFLICT (case_id, source_node_id) DO UPDATE
   SET element_id = EXCLUDED.element_id, item_id = EXCLUDED.item_id
   WHERE brought_records.item_id IS NULL
"""
#: The backfill reads the whole audit once, at the store's start (INT 058): bounded, so a very
#: large audit cannot hold the start. Over the bound nothing is written or marked, and the next
#: start tries again (the upgrade note says the backfill needs a full stop of every 0.7.6 Conduit).
BROUGHT_BACKFILL_TIMEOUT = "120s"


#: SQL true when the copy a claim `a` names has its registry item (live or not): the claim's
#: request drew it whole. A claim without one is in flight, or its request died (INT's B2).
_DRAWN_SQL = (
    "EXISTS (SELECT 1 FROM board_items b WHERE b.case_id = {a}.case_id AND b.item_id = {a}.item_id)"
)


async def _backfill_brought(conn: asyncpg.Connection) -> int:
    """INT's B1: the claims for the copies the audit names, once (`brought_records_backfill` marks
    it done); run at the store's start. Not done, and not marked, where the deployment has no audit
    table yet, or where the read passes `BROUGHT_BACKFILL_TIMEOUT`: the next start looks again.
    Returns the claims made or filled."""
    if await conn.fetchval("SELECT 1 FROM brought_records_backfill LIMIT 1") is not None:
        return 0
    if await conn.fetchval("SELECT to_regclass('audit_log')") is None:
        return 0
    turned_down = (
        "EXISTS (SELECT 1 FROM submission_states s WHERE s.item_id = b.item_id "
        "AND s.state = 'added' AND s.rejected_at IS NOT NULL)"
        if await conn.fetchval("SELECT to_regclass('submission_states')") is not None
        else "FALSE"
    )
    open_case = (
        "EXISTS (SELECT 1 FROM investigations i WHERE i.id = a.investigation_id "
        "AND i.purged_at IS NULL)"
        if await conn.fetchval(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'investigations' "
            "AND column_name = 'purged_at' AND table_schema = current_schema()"
        )
        is not None
        else "TRUE"
    )
    sql = _BROUGHT_BACKFILL_SQL.format(turned_down=turned_down, open_case=open_case)
    try:
        async with conn.transaction():
            await conn.execute(f"SET LOCAL statement_timeout = '{BROUGHT_BACKFILL_TIMEOUT}'")
            made = await conn.execute(sql)
            await conn.execute("INSERT INTO brought_records_backfill (done_at) VALUES (now())")
    except asyncpg.exceptions.QueryCanceledError:
        return 0
    return int(made.split()[-1])


#: The registry's columns, in `BoardItem`'s order, and its row reader: exported for a reader of
#: the registry outside this store (the grading change, `scripts.grading_change`; CARRIES, L3.6).
ITEM_COLUMNS = (
    "item_id, board_id, case_id, kind, element_id, author, dataset_id, created_at, withdrawn_at, "
    "withdrawn_by, source, target, promoted_at"
)
_WATCH_COLUMNS = "id, item_id, element_id, case_id, dataset_id, owner, created_at, ended_at"
#: The same columns qualified, for a read joining the registry to the submission rows.
_COLUMNS_AS_B = ", ".join(f"b.{c}" for c in ITEM_COLUMNS.split(", "))
_WATCH_COLUMNS_AS_W = ", ".join(f"w.{c}" for c in _WATCH_COLUMNS.split(", "))


def _readable(
    alias: str, reader: Principal, scheme: HandlingScheme, position: int
) -> tuple[str, list[object]]:
    """0.2 (c2), ADR-143 Amendment 15 (D-131): SQL true when the board item `alias` rests on
    handlings `reader` may view, as its submission row keeps them (a picture by its drawn node's
    row, the node it depicts), the row's handlings known; parameters from `$position`. No row: no
    one's."""
    viewable, params = viewable_handlings_sql("s.handlings", reader, scheme, position)
    sql = (
        "EXISTS (SELECT 1 FROM submission_states s WHERE s.item_id = "
        f"(CASE WHEN {alias}.kind = 'picture' THEN (SELECT n.item_id FROM board_items n "
        f"WHERE n.case_id = {alias}.case_id AND n.kind = 'node' AND n.element_id = {alias}.target "
        f"ORDER BY n.created_at LIMIT 1) ELSE {alias}.item_id END) "
        f"AND s.handlings IS NOT NULL AND {viewable})"
    )
    return sql, params


def item_from_row(row: Any) -> BoardItem:
    return BoardItem(**{k: row[k] for k in ITEM_COLUMNS.split(", ")})


def _watch(row: Any) -> DrawnWatch:
    return DrawnWatch.model_validate({k: row[k] for k in _WATCH_COLUMNS.split(", ")})


class PostgresBoardItemStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str) -> PostgresBoardItemStore:
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
            await _backfill_brought(conn)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def add(self, item: BoardItem, watch: DrawnWatch | None) -> None:
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                f"INSERT INTO board_items ({ITEM_COLUMNS}) "
                "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
                item.item_id, item.board_id, item.case_id, item.kind, item.element_id,
                item.author, item.dataset_id, item.created_at, item.withdrawn_at,
                item.withdrawn_by, item.source, item.target, item.promoted_at,
            )  # fmt: skip
            if watch is not None:
                await conn.execute(
                    f"INSERT INTO drawn_watches ({_WATCH_COLUMNS}) "
                    "VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
                    watch.id, watch.item_id, watch.element_id, watch.case_id, watch.dataset_id,
                    watch.owner, watch.created_at, watch.ended_at,
                )  # fmt: skip

    async def on_board(self, case_id: str, board_id: str) -> list[BoardItem]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {ITEM_COLUMNS} FROM board_items WHERE case_id = $1 AND board_id = $2 "
                "ORDER BY created_at, item_id",
                case_id,
                board_id,
            )
        return [item_from_row(r) for r in rows]

    async def in_case(self, case_id: str) -> list[BoardItem]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {ITEM_COLUMNS} FROM board_items WHERE case_id = $1 "
                "ORDER BY created_at, item_id",
                case_id,
            )
        return [item_from_row(r) for r in rows]

    async def _kept(self, conn: asyncpg.Connection) -> bool:
        """Whether the submission rows are kept here: without them, nothing is anyone's to read."""
        return await conn.fetchval("SELECT to_regclass('submission_states')") is not None

    async def on_board_for(
        self, case_id: str, board_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]:
        readable, params = _readable("b", reader, scheme, 3)
        async with self._pool.acquire() as conn:
            if not await self._kept(conn):
                return []
            rows = await conn.fetch(
                f"SELECT {_COLUMNS_AS_B} FROM board_items b WHERE b.case_id = $1 "
                f"AND b.board_id = $2 AND {readable} ORDER BY b.created_at, b.item_id",
                case_id,
                board_id,
                *params,
            )
        return [item_from_row(r) for r in rows]

    async def in_case_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[BoardItem]:
        readable, params = _readable("b", reader, scheme, 2)
        async with self._pool.acquire() as conn:
            if not await self._kept(conn):
                return []
            rows = await conn.fetch(
                f"SELECT {_COLUMNS_AS_B} FROM board_items b WHERE b.case_id = $1 AND {readable} "
                "ORDER BY b.created_at, b.item_id",
                case_id,
                *params,
            )
        return [item_from_row(r) for r in rows]

    async def active_watches_for(
        self, case_id: str, reader: Principal, scheme: HandlingScheme
    ) -> list[DrawnWatch]:
        readable, params = _readable("b", reader, scheme, 2)
        async with self._pool.acquire() as conn:
            if not await self._kept(conn):
                return []
            rows = await conn.fetch(
                f"SELECT {_WATCH_COLUMNS_AS_W} FROM drawn_watches w "
                "JOIN board_items b ON b.item_id = w.item_id "
                f"WHERE w.case_id = $1 AND w.ended_at IS NULL AND {readable} "
                "ORDER BY w.created_at, w.id",
                case_id,
                *params,
            )
        return [_watch(r) for r in rows]

    async def get(self, case_id: str, item_id: str) -> BoardItem | None:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {ITEM_COLUMNS} FROM board_items WHERE case_id = $1 AND item_id = $2",
                case_id,
                item_id,
            )
        return item_from_row(row) if row is not None else None

    async def resting_on(self, element_ids: Sequence[str]) -> list[BoardItem]:
        if not element_ids:
            return []
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {ITEM_COLUMNS} FROM board_items WHERE withdrawn_at IS NULL AND "  # noqa: S608
                "(element_id = ANY($1::text[]) OR source = ANY($1::text[]) "
                "OR target = ANY($1::text[])) ORDER BY created_at, item_id",
                list(element_ids),
            )
        return [item_from_row(r) for r in rows]

    async def by_element(self, case_id: str, element_id: str) -> BoardItem | None:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {ITEM_COLUMNS} FROM board_items WHERE case_id = $1 AND element_id = $2 "
                "ORDER BY created_at LIMIT 1",
                case_id,
                element_id,
            )
        return item_from_row(row) if row is not None else None

    async def withdraw(self, case_id: str, item_ids: Sequence[str], by: str, at: datetime) -> int:
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "UPDATE board_items SET withdrawn_at = $3, withdrawn_by = $4 "
                "WHERE case_id = $1 AND item_id = ANY($2::text[]) AND withdrawn_at IS NULL",
                case_id,
                list(item_ids),
                at,
                by,
            )
            ended = await conn.fetch(
                "UPDATE drawn_watches SET ended_at = $3 WHERE case_id = $1 "
                "AND item_id = ANY($2::text[]) AND ended_at IS NULL RETURNING id",
                case_id,
                list(item_ids),
                at,
            )
        return len(ended)

    async def active_watches(self, case_id: str) -> list[DrawnWatch]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_WATCH_COLUMNS} FROM drawn_watches WHERE case_id = $1 "
                "AND ended_at IS NULL ORDER BY created_at, id",
                case_id,
            )
        return [_watch(r) for r in rows]

    async def active_watches_on(self, dataset_id: str) -> list[DrawnWatch]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_WATCH_COLUMNS} FROM drawn_watches WHERE dataset_id = $1 "
                "AND ended_at IS NULL ORDER BY created_at, id",
                dataset_id,
            )
        return [_watch(r) for r in rows]

    async def claim_match(self, watch: DrawnWatch, loaded_id: str, at: datetime) -> bool:
        async with self._pool.acquire() as conn:
            done = await conn.execute(
                "INSERT INTO drawn_watch_matches (case_id, element_id, loaded_id, watch_id, "
                "matched_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
                watch.case_id, watch.element_id, loaded_id, watch.id, at,
            )  # fmt: skip
        return bool(done == "INSERT 0 1")

    async def release_match(self, watch: DrawnWatch, loaded_id: str) -> None:
        async with self._pool.acquire() as conn:
            await conn.execute(
                "DELETE FROM drawn_watch_matches WHERE case_id = $1 AND element_id = $2 "
                "AND loaded_id = $3 AND watch_id = $4",
                watch.case_id, watch.element_id, loaded_id, watch.id,
            )  # fmt: skip

    async def claim_brought(
        self, case_id: str, source_node_id: str, at: datetime, *, element_id: str, item_id: str
    ) -> bool:
        """One statement: a new claim with its copy's ids, or a held one taken again only where
        its copy's item exists and is no longer live (withdrawn, or turned down). A held claim
        whose item is missing is never taken here (`stale_brought`, `retake_brought`). Two at
        once: the row's lock lets one win."""
        async with self._pool.acquire() as conn:
            gone = await self._copy_gone(conn, "r")
            won = await conn.fetchval(
                "INSERT INTO brought_records AS r "
                "(case_id, source_node_id, element_id, item_id, claimed_at) "
                "VALUES ($1, $2, $3, $4, $5) ON CONFLICT (case_id, source_node_id) DO UPDATE "
                "SET element_id = EXCLUDED.element_id, item_id = EXCLUDED.item_id, "
                "claimed_at = EXCLUDED.claimed_at "
                f"WHERE r.item_id IS NOT NULL AND {_DRAWN_SQL.format(a='r')} AND {gone} "
                "RETURNING true",
                case_id, source_node_id, element_id, item_id, at,
            )  # fmt: skip
        return bool(won)

    async def stale_brought(
        self, case_id: str, source_node_id: str, at: datetime
    ) -> tuple[str | None, str | None] | None:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT r.element_id, r.item_id FROM brought_records r "
                "WHERE r.case_id = $1 AND r.source_node_id = $2 AND r.claimed_at < $3 "
                f"AND NOT (r.item_id IS NOT NULL AND {_DRAWN_SQL.format(a='r')})",
                case_id, source_node_id, at - BROUGHT_CLAIM_STALE,
            )  # fmt: skip
        return None if row is None else (row["element_id"], row["item_id"])

    async def retake_brought(
        self,
        case_id: str,
        source_node_id: str,
        at: datetime,
        *,
        old_item_id: str | None,
        element_id: str,
        item_id: str,
    ) -> bool:
        """Compare-and-swap on the claim's old item: one statement, so of two retakers the row's
        lock lets one win, and the second finds the item changed."""
        async with self._pool.acquire() as conn:
            won = await conn.fetchval(
                "UPDATE brought_records r SET element_id = $3, item_id = $4, claimed_at = $5 "
                "WHERE r.case_id = $1 AND r.source_node_id = $2 "
                "AND r.item_id IS NOT DISTINCT FROM $6 AND r.claimed_at < $7 "
                f"AND NOT (r.item_id IS NOT NULL AND {_DRAWN_SQL.format(a='r')}) RETURNING true",
                case_id, source_node_id, element_id, item_id, at, old_item_id,
                at - BROUGHT_CLAIM_STALE,
            )  # fmt: skip
        return bool(won)

    async def holds_brought(self, case_id: str, source_node_id: str, item_id: str) -> bool:
        async with self._pool.acquire() as conn:
            held = await conn.fetchval(
                "SELECT true FROM brought_records "
                "WHERE case_id = $1 AND source_node_id = $2 AND item_id = $3",
                case_id, source_node_id, item_id,
            )  # fmt: skip
        return bool(held)

    async def _copy_gone(self, conn: asyncpg.Connection, alias: str) -> str:
        """SQL true when the copy a claim `alias` holds is no longer live: its board item
        withdrawn, or (where submission rows are kept) its submission turned down, a rejection
        that left it *Added* (026).

        A turned-down copy frees the record (the owner, 028 and 029), but stays on its sketch as
        *Added*, its rejection kept. Once a second copy is brought, the claim names the second
        alone, and nothing here holds the first: it is held only as any item turned down is, by
        the two-person rule (R94; `submissions._check_verify`): its author cannot send it on, and
        a second person may verify it again only by deciding to, beside the newer copy, both
        linked *Same as* the anchor. Should both then be live, the case holds two copies by two
        people's choice, never by a Bring; the person page's `brought_here` follows the claim's."""
        withdrawn = (
            f"EXISTS (SELECT 1 FROM board_items b WHERE b.case_id = {alias}.case_id "
            f"AND b.item_id = {alias}.item_id AND b.withdrawn_at IS NOT NULL)"
        )
        if not await self._kept(conn):
            return f"({withdrawn})"
        rejected = (
            f"EXISTS (SELECT 1 FROM submission_states s WHERE s.item_id = {alias}.item_id "
            "AND s.state = 'added' AND s.rejected_at IS NOT NULL)"
        )
        return f"({withdrawn} OR {rejected})"

    async def release_brought(self, case_id: str, source_node_id: str, item_id: str) -> None:
        async with self._pool.acquire() as conn:
            await conn.execute(
                "DELETE FROM brought_records r WHERE r.case_id = $1 AND r.source_node_id = $2 "
                f"AND r.item_id = $3 AND NOT {_DRAWN_SQL.format(a='r')}",
                case_id, source_node_id, item_id,
            )  # fmt: skip

    async def brought_from(self, case_id: str, source_node_ids: Sequence[str]) -> set[str]:
        if not source_node_ids:
            return set()
        async with self._pool.acquire() as conn:
            gone = await self._copy_gone(conn, "r")
            rows = await conn.fetch(
                "SELECT r.source_node_id FROM brought_records r "
                "WHERE r.case_id = $1 AND r.source_node_id = ANY($2::text[]) "
                "AND r.item_id IS NOT NULL AND EXISTS (SELECT 1 FROM board_items b "
                f"WHERE b.case_id = r.case_id AND b.item_id = r.item_id) AND NOT {gone}",
                case_id, list(source_node_ids),
            )  # fmt: skip
        return {r["source_node_id"] for r in rows}

    async def mark_promoted(
        self, case_id: str, item_ids: Sequence[str], at: datetime | None
    ) -> None:
        async with self._pool.acquire() as conn:
            await conn.execute(
                "UPDATE board_items SET promoted_at = $3 "
                "WHERE case_id = $1 AND item_id = ANY($2::text[])",
                case_id,
                list(item_ids),
                at,
            )
