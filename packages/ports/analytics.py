"""`AnalyticsPort` — `spec/00_ARCHITECTURE.md` §2.2, `spec/01_DOMAIN_MODEL.md` §9.

Columnar aggregation over event-shaped data: temporal histograms, geospatial
binning, baseline statistics, cross-filter counts. This is SQL, not
traversal. There is no `raw_sql` escape hatch, deliberately — an arbitrary
SQL string cannot be access-filtered, the same reason the Conduit never
accepts free-form Gremlin (ADR-003). Every method takes a `Principal`; the
adapter injects the filter into the `WHERE` clause before the query runs.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from datetime import UTC, datetime, timedelta
from typing import Protocol

from schemas.analytics import (
    TIME_STEPS_MAX,
    ActivityRequest,
    ActivityResult,
    AlertFact,
    AlertTrendRequest,
    BaselineRequest,
    BaselineResult,
    CrossFilterRequest,
    EndHandlingPass,
    EventItemsRequest,
    EventItemsResult,
    EventListRequest,
    EventListResult,
    EventRecord,
    FirstSeenRequest,
    FirstSeenResult,
    FrequencyRequest,
    FrequencyResult,
    GeoBin,
    GeoBinRequest,
    GeocodedEvent,
    GeocodeRequest,
    GeometryRecord,
    Histogram,
    HistogramRequest,
    NearIncidentsRequest,
    NearIncidentsResult,
    SeenTogetherRequest,
    SeenTogetherResult,
    Sighting,
    SightingRequest,
    TimeStep,
    TimeStepsRequest,
    TimeStepsResult,
    TrendRequest,
    TrendResult,
    WithheldRequest,
)
from schemas.domain import Handling, NodeId, Principal


class TrendLimitExceeded(Exception):
    """A trend past its bound (ADR-113 decision 2, rule 2): refused, never cut. `would_be` counts
    only what the reader could see, so the refusal discloses nothing."""

    def __init__(self, cap_kind: str, cap: int, would_be: int) -> None:
        super().__init__(f"the trend would have {would_be} {cap_kind}; the bound is {cap}")
        self.cap_kind, self.cap, self.would_be = cap_kind, cap, would_be


class ProximityLimitExceeded(Exception):
    """A "who was near" or "seen together" question past its bound (rule 2): more incidents, or
    more reads, than one answer works through. Refused, never cut. `would_be` counts only what the
    reader may see, so the refusal discloses nothing."""

    def __init__(self, cap_kind: str, cap: int, would_be: int, options: Sequence[str] = ()) -> None:
        super().__init__(f"the question would read {would_be} {cap_kind}; the bound is {cap}")
        self.cap_kind, self.cap, self.would_be = cap_kind, cap, would_be
        #: What would answer it instead, as `ProximityLimitExceededBody.options` names them.
        self.options = list(options)


#: What a field name may be, said whenever one is refused: the rule, never what was sent (spec 08's
#: A7). Every adapter refuses in these words, so the routes answer each the same way.
FIELD_NAME_RULE = (
    "A field to filter, group, sum or write by is named with letters, digits and underscores "
    "only; one in this request was not, so nothing was read or written."
)


class AnalyticsFieldRefused(ValueError):
    """A field name a request carries (a `value_filters` key, a dimension's or a histogram's
    `field`, a trend's `group_by` or `measure_field`, a geocode's `property`, an `amount_property`)
    that is not a plain identifier: refused before any SQL is built, since a field name is
    interpolated where values are parameterised. The words are `FIELD_NAME_RULE` and do not carry
    the name sent, which may be hostile. A `ValueError`, as the adapters' guard always raised."""

    def __init__(self) -> None:
        super().__init__(FIELD_NAME_RULE)


#: Past this, a total of declared amounts is refused (ADR-133 Amendment 10): a decimal of 38 digits,
#: 9 after the point, holds less than 10^29, and a total is checked short of it.
AMOUNT_TOTAL_LIMIT = 10**28


#: What is said when a total of declared amounts is refused: the limit, never the total or an
#: amount. Every adapter refuses in these words, so the routes answer each the same way.
AMOUNT_TOTAL_RULE = (
    "A total of the declared amount reaches 10^28, past what is counted exactly, so nothing was "
    "answered. Check the amounts loaded for this case."
)


class AmountTotalOutOfRange(Exception):
    """A frequency's or an activity's total of a declared amount at or past `AMOUNT_TOTAL_LIMIT`
    (ADR-133 Amendment 10, rule 2): refused whole on every adapter, never wrapped or cut. The words
    are `AMOUNT_TOTAL_RULE`."""

    def __init__(self) -> None:
        super().__init__(AMOUNT_TOTAL_RULE)


def refuse_an_amount_total_out_of_range(*totals: float | None) -> None:
    """Raises `AmountTotalOutOfRange` if any total reaches the limit (in either direction)."""
    if any(t is not None and abs(t) >= AMOUNT_TOTAL_LIMIT for t in totals):
        raise AmountTotalOutOfRange


class TimeStepsLimitExceeded(Exception):
    """A time-steps span past `TIME_STEPS_MAX` steps (ADR-087 Amendment 1, rule 2): refused whole,
    never cut to its first steps. `would_be` is counted from the request alone (its window and its
    step), so the refusal tells nothing of the store."""

    def __init__(self, cap: int, would_be: int) -> None:
        super().__init__(
            f"The dates chosen would be {would_be:,} steps; at most {cap:,} are read at once. "
            "Choose a longer step, or fewer dates."
        )
        self.cap, self.would_be = cap, would_be


def refuse_too_many_time_steps(req: TimeStepsRequest) -> int:
    """The span's number of steps, or `TimeStepsLimitExceeded` past `TIME_STEPS_MAX`. Every
    adapter asks this before it reads anything."""
    count = req.step_count()
    if count > TIME_STEPS_MAX:
        raise TimeStepsLimitExceeded(TIME_STEPS_MAX, count)
    return count


_EPOCH = datetime(1970, 1, 1, tzinfo=UTC)


def time_step_origin(req: TimeStepsRequest) -> tuple[int, int]:
    """The span's start and the step's length, in whole microseconds since the epoch, as both
    adapters' queries number an event's step: `(at - start) // step`, the last step taking the
    span's end. A time without a zone is read as UTC, as the stores hold every time."""
    window = req.filter.window
    assert window is not None  # `TimeStepsRequest`'s own validator
    start = window.valid_from if window.valid_from.tzinfo else window.valid_from.replace(tzinfo=UTC)
    return (start - _EPOCH) // timedelta(microseconds=1), req.step_seconds * 1_000_000


def time_steps_answer(
    req: TimeStepsRequest, count: int, rows: Iterable[Sequence[object]]
) -> TimeStepsResult:
    """Every one of the span's `count` steps, in order, from `(step, id, n)` rows the adapter's
    own filtered query gave; a step with no row is answered with no counts."""
    window = req.filter.window
    assert window is not None and window.valid_to is not None
    step = timedelta(seconds=req.step_seconds)
    steps = [
        TimeStep(
            start=window.valid_from + k * step,
            end=min(window.valid_from + (k + 1) * step, window.valid_to),
            counts={},
        )
        for k in range(count)
    ]
    for k, node_id, n in rows:
        steps[int(k)].counts[str(node_id)] = int(n)  # type: ignore[call-overload]
    return TimeStepsResult(step_seconds=req.step_seconds, steps=steps)


class AnalyticsPort(Protocol):
    async def histogram(self, req: HistogramRequest, principal: Principal) -> Histogram: ...
    async def geo_bins(self, req: GeoBinRequest, principal: Principal) -> list[GeoBin]: ...

    async def list_sightings(self, req: SightingRequest, principal: Principal) -> list[Sighting]:
        """Phase 8 Stage 4f's own addition, found missing while building B18's snail trail —
        a disclosed gap. Ordered by `occurred_at` ascending; a row with
        no `lat`/`lon` is excluded, the same `lat IS NOT NULL AND lon IS NOT NULL` filter
        `geo_bins` already applies."""
        ...

    async def near_incidents(
        self, req: NearIncidentsRequest, principal: Principal
    ) -> NearIncidentsResult:
        """Who was read inside `req.boundary` within `req.tolerance_minutes` of an incident (0.7.5
        piece 6; the owner's rulings R30 and R33). `NearIncidentsRequest`'s docstring has the
        meaning. Access control is in the query: the incidents and the reads are each read
        through the same event filter and access predicate as every read here, so a read or an
        incident the principal may not see is never matched, counted or used to rank, and the
        answer equals the one over a store without it. Past the bound it raises
        `ProximityLimitExceeded`, counted from what the principal may see — never a part answer."""
        ...

    async def seen_together(
        self, req: SeenTogetherRequest, principal: Principal
    ) -> SeenTogetherResult:
        """When the two subjects were read at the same place within the tolerance of each other
        (0.7.5 piece 6). Access control as `near_incidents`: a read the principal may not see is
        never paired or counted. Past the bound it raises `ProximityLimitExceeded`."""
        ...

    async def geocode_events(
        self, req: GeocodeRequest, principal: Principal
    ) -> list[GeocodedEvent]:
        """**A1's "incidents geocode into cells" — owner rulings R9 (c) and R10, round 13cf.**
        The one containment method: which of `req.cells`' polygons covers each admitted event's
        point, recorded on the event as `properties[req.property]` and returned.
        `GeocodeRequest`'s docstring has the full contract: covering rather than strict, ties to
        the smallest ref, stale values cleared, and access applied to events and polygons alike.
        With `req.at_least`, only an event marked at or above it is read at all: the condition is
        in the adapter's own query, so a lower event is not returned, written or cleared
        (ADR-010 Amendment 2). Ordered by `event_id`."""
        ...

    async def cross_filter(
        self, req: CrossFilterRequest, principal: Principal
    ) -> dict[str, Histogram]: ...

    async def baseline(self, req: BaselineRequest, principal: Principal) -> BaselineResult: ...

    async def list_events(self, req: EventListRequest, principal: Principal) -> EventListResult:
        """A page of the events the filter describes, newest first, with the total (ADR-089).
        Access control is in the query: a hidden event is neither listed nor counted."""
        ...

    async def list_event_items(
        self, req: EventItemsRequest, principal: Principal
    ) -> EventItemsResult:
        """The items at either end of the events the filter describes, each with how many of them
        it is in (an event from an item to itself once), most first and then by id, a page with the
        total of items (UX10 point 4; the Timeline's "Only events with"). Access control is in the
        query (rule 3): the access step is in the same `WHERE` as the filter, before anything is
        grouped, counted, ordered or limited, so an item the reader may not see, or an event they
        may not see, is never listed and moves no count or total."""
        ...

    async def any_withheld(self, req: WithheldRequest, principal: Principal) -> bool:
        """Whether any event the filter names (the case's scope included) is one `principal` may
        not see: the filter and the access predicate in one `WHERE`, the predicate negated, an event
        whose re-mark is waiting left out of both. A yes or no only, never a count, a bucket or an
        id (FS6; R99; ADR-134 decision 4's accepted trace). An event the filter does not name never
        counts, so the answer tells of nothing beyond the case's own data."""
        ...

    async def trend(self, req: TrendRequest, principal: Principal) -> TrendResult:
        """Events per week or month, optionally split into series by a field, as a count or the
        sum of a numeric property (ADR-113). Access control is in the query: a hidden event moves no
        point, no total, no series and no classification. Past `max_periods` or `max_series` it
        raises `TrendLimitExceeded` — never a partial trend."""
        ...

    async def alert_trend(self, req: AlertTrendRequest, principal: Principal) -> TrendResult:
        """Alerts raised per week or month, optionally split by rule, typology, severity or outcome
        (ADR-134 decision 3), over the alert facts `load_alert_facts` keeps. Access control is in
        the query: an alert is counted only when the reader is in its audience (its case for a
        typology alert; its owner, or its owner's team when shared, for the others), it is within
        the reader's datasets, and the reader may view every handling it rests on — so an alert on
        something they may not see moves no point, no total, no series and no classification. An
        alert whose handlings are not known is counted for no one. Past `max_periods` or
        `max_series` it raises `TrendLimitExceeded`, counted from what the reader sees."""
        ...

    async def first_seen(self, req: FirstSeenRequest, principal: Principal) -> FirstSeenResult:
        """The earliest event in `req.filter` per node (either end) and per link (ADR-087). Access
        control is in the query: an event the principal may not see cannot pull a first appearance
        forward, so the answer equals the one over a corpus without that event."""
        ...

    async def time_steps(self, req: TimeStepsRequest, principal: Principal) -> TimeStepsResult:
        """The case map's Play in one read (ADR-087 Amendment 1): `req.filter.window` cut into
        steps of `req.step_seconds` from its start (`TimeStepsRequest`), and in each step, each of
        `req.filter.node_ids` that is the target of an event in it, with how many. Every step is
        answered, in order, an empty one with no counts. Past `TIME_STEPS_MAX` steps it raises
        `TimeStepsLimitExceeded` before reading anything (`refuse_too_many_time_steps`). Access
        control is in the query (rule 3): an event the principal may not see, or with an end they
        may not see, counts in no step, so the answer equals the one over a store without it."""
        ...

    async def event_frequency(self, req: FrequencyRequest, principal: Principal) -> FrequencyResult:
        """A rule's frequency and amount conditions (ADR-133 decision 1, stage (b)): for each of
        `req.filter.node_ids`, at either end of an event, the most events — and the largest total of
        `req.amount_property` — in any span of `req.span_days` days (ends included) ending at one
        of its events within the filter, and its earliest event up to the window's end. An event
        to itself counts once. Access control is in the query (rule 3): an event the principal may
        not see adds nothing to a count or a total and is never a first, so the answer equals the
        one over a store without it, and a node reached only through hidden events is absent."""
        ...

    async def account_activity(self, req: ActivityRequest, principal: Principal) -> ActivityResult:
        """An account against its own past (ADR-133 decision 2, stage (c)): for each of
        `req.filter.node_ids`, at either end of an event, its events and the total of
        `req.amount_property` within `req.filter.window` (ends included) and in the
        `req.baseline_days` days before the window's start, its first event in the window and its
        last before it. An event to itself counts once. Access control is in the query (rule 3): an
        event the principal may not see is not counted, totalled, first or last, so the answer
        equals the one over a store without it, and a node reached only through hidden events is
        absent."""
        ...

    # --- writes --------------------------------------------------------------
    #
    # Not principal-scoped writes: an ingest/gazetteer load is a backend
    # operation attributed by the caller's own audit trail (the connector or
    # recipe run), the same shape as `GraphPort.revert_elements` — never a
    # principal-scoped read. Reads take a `Principal` and are filtered by
    # `handling` exactly like every `EventFilter`-based method above.
    #
    # `load_events` mirrors `load_geometries` exactly, and exists for the
    # same reason: before this, nothing implementing `AnalyticsPort` had a
    # real write path for `EventRecord`s at all — every event that ever
    # reached a conformance test went through `analytics_duckdb/testing.py`'s
    # own bypass SQL, never the adapter or the port. `run_recipe`
    # (`services/ingest/engine.py`) already returns the `EventRecord`s a
    # load produced; this is what a caller now has to actually persist them
    # through, the same way `load_geometries` is.

    async def load_events(self, records: Sequence[EventRecord]) -> None: ...

    async def move_events_unit(self, scopes: Sequence[str], from_unit: str, to_unit: str) -> int:
        """0.7.6 item 5.2 (D-130 answer 8; ADR-145 Amendment 27): a dataset moved to another unit.
        Every event of `scopes` (the dataset's own, its loads', and its cases') whose owning unit,
        or either end's owning unit, is `from_unit` has each such unit rewritten to `to_unit`; its
        originator is kept; events set aside by a refresh move too. Run again, it changes nothing.
        How many events changed. The Conduit's own write: no principal."""
        ...

    async def move_geometries_unit(
        self, geometry_refs: Sequence[str], from_unit: str, to_unit: str
    ) -> int:
        """0.7.6 item 5.2 (D-130 answer 8; ADR-145 Amendment 27): the geometries a moved dataset's
        places hold, every version, have their owning unit rewritten from `from_unit` to `to_unit`;
        the originator is kept; another unit's are not touched. Run again, it changes nothing. How
        many geometry rows changed. The Conduit's own write: no principal."""
    async def rename_unit(self, old: str, new: str) -> int:
        """0.7.6 item 5.3 (D-130 answers 10 and 11; ADR-145 Amendment 28): a unit renamed, with the
        deployment stopped. In every record of the store (events, those set aside by a refresh,
        geometries, alert facts' handlings, node end handlings and their requests) each unit column
        (owner and originator, and each end's) holding `old` is rewritten to `new`; another unit's
        values are kept. Run again, it changes nothing. How many events (set aside or not) changed.
        The offline migration's own write: no principal."""
        ...

    async def retract_load(self, load_id: str) -> int:
        """Removes every event a load wrote (ADR-127 decision 6) and returns how many. Removes
        nothing else: another load's events, and events with no `load_id`, stay. Idempotent: a
        second call, or one for a load that wrote none, removes nothing, returns 0 and raises
        nothing. Like `load_events` it is a backend write, not principal-scoped, and counts every
        event of the load whatever its marking; afterwards no read, for any principal, returns or
        counts a retracted event."""
        ...

    async def withdraw_events_by_id(self, event_ids: Sequence[str], load_id: str) -> int:
        """Sets aside exactly these events, by `event_id`, marked with `load_id`, and returns how
        many (ADR-110 Amendments 8 point 1 and 15: a full snapshot's refresh withdrawing a dropped
        row's own events, which the row's record names). Never by link: another event on the same
        link, of any load or case, stays. Afterwards no read, for any principal, returns or counts
        one of them. An id no event holds is not counted; an event already set aside stays with the
        load that set it aside. Idempotent; no ids set aside nothing. A backend write, not
        principal-scoped, like `retract_load`. `retract_load` of the load that wrote an event
        removes it wherever it is, set aside included."""
        ...

    async def restore_withdrawn_events(self, load_id: str) -> int:
        """Puts back exactly the events `load_id` set aside, as they were, and returns how many
        (the revert of the refresh). Idempotent: a second call, or one for a load that set none
        aside, puts back nothing and returns 0."""
        ...

    async def events_of_load_among(self, load_id: str, event_ids: Sequence[str]) -> set[str]:
        """Which of `event_ids` are events `load_id` wrote, **whatever the marking and whatever the
        caller may read**: no principal, no access step. For the revert alone (ADR-127 Amendment 8),
        to close the alerts that cite an event it is about to retract, asking about the ids the
        alerts name and never listing a load's events. A route must never call it
        (`tests/test_unfiltered_node_lookup_confined.py`). An id no event holds, and an event of
        another load or of none, are absent from the answer; no ids give the empty set."""
        ...

    async def request_end_handling(
        self, requests: Sequence[tuple[NodeId, Handling | None]]
    ) -> None:
        """Records that each node's stored handling is now the one given (`None`: not known), for
        `apply_end_handling_requests` to carry to the events naming it (ADR-010 Amendment 3 decision
        7, D445 decision 7: in the background). Durable: a row in the analytics store, so a restart
        loses none. Changes no event's columns, but from the moment it is recorded every event
        naming the node is read by no one until the request is applied (fail closed: never at the
        looser marking). A backend write, not principal-scoped."""
        ...

    async def apply_end_handling_requests(self) -> EndHandlingPass:
        """One pass. First, carries each requested node's latest handling to every event naming it
        as source or target, set aside included, records it as the node's marking, then removes the
        requests applied. Then reconciles: every event whose end differs from its node's recorded
        marking (written after the re-mark was applied, by a writer that captured the end before it)
        takes the join of the two, never lower. Each node is carried and reconciled on its own: one
        that fails is reported in `failed`, keeps (or is given) a request, so its events stay read
        by no one, and is tried again by the next pass; the others are done all the same.
        Idempotent: a second pass with nothing new applies and reconciles nothing. A request
        recorded while this runs is kept for the next pass. A backend write, not
        principal-scoped."""
        ...

    async def load_alert_facts(self, facts: Sequence[AlertFact]) -> None:
        """Keeps these alerts for alert trends, each replacing whatever was kept for the same
        `alert_id` (its fact and its handlings), so an alert written twice is counted once. A
        backend write like `load_events`, not principal-scoped."""
        ...

    async def load_geometries(self, records: Sequence[GeometryRecord]) -> None: ...

    async def retract_geometries(self, geometry_refs: Sequence[str], *, version: int) -> int:
        """Removes the rows of these refs at this partition version (ADR-127 decision 6: a revert
        takes back the points its load inserted, which its record lists) and returns how many.
        Removes nothing else: another ref, and the same ref at another version, stay. Idempotent:
        a ref already gone, or never written, removes nothing and raises nothing; no refs remove
        nothing. A backend write, not principal-scoped, like `load_geometries`: it counts and
        removes a row whatever its marking; afterwards no read, for any principal, returns it."""
        ...

    async def get_geometry(
        self, geometry_ref: str, principal: Principal, *, version: int | None = None
    ) -> GeometryRecord | None: ...

    async def get_geometries(
        self, geometry_refs: Sequence[str], principal: Principal, *, version: int | None = None
    ) -> list[GeometryRecord]: ...

    async def list_boundaries(
        self, principal: Principal, *, version: int | None = None
    ) -> list[GeometryRecord]:
        """The "select an existing boundary" read path,
        a disclosed gap: every stored
        `GeometryKind.POLYGON` row at the resolved partition version — the
        server-backed counterpart to the transient, browser-only drawn-
        boundary filter (`apps/workspace/src/map/BoundaryFilterTool.tsx`).
        Access-filtered exactly like `get_geometry`/`get_geometries`: a
        boundary the given `principal` cannot view must not appear, count,
        or otherwise be detectable."""
        ...
