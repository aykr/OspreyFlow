"""The person page's read (0.7.6 item S.3; `schemas.person_page`).

**Across every case the reader may open.** For each case they hold a level on
(`InvestigationStore.list_for`, the store's own answer), the datasets it reads (`case_reads`); the
records are then read by the graph **as a principal scoped to those datasets alone**, so the filter
is the adapter's own query (rule 3): a record of no case the reader may open, above their
clearance or under a handling code they do not hold, is never read, named or counted (rule 7).

From the record the page was opened on, the `SAME_AS` links at 80% or more are followed through
`GraphPort.expand` (filtered in the adapter, both ends) until no new record is reached, up to
`LIMIT` records: past it the page says so (rule 2). The records are grouped by `probable_groups`
at the strictness: the opened record's group is the person; the rest linked at 80% or more are
*possible*. A pair marked `NOT_SAME_AS` is never grouped. Nothing is merged (rule 6).
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from typing import Protocol

from ports.graph import GraphPort
from schemas.domain import NOT_SAME_AS, SAME_AS, ExpandRequest, Node, Principal, ProvenanceState
from schemas.person_page import CaseRef, PersonLink, PersonPage, PersonRecord
from schemas.probable_groups import Strictness

from .probable_groups import group_records

#: The possible band's floor: a link below it is never followed (ADR-021; 01_DOMAIN_MODEL.md §4).
POSSIBLE = 0.80
#: The most records one page reads before it stops and says so.
LIMIT = 200
LIMITED = (
    "This person has more linked records than one page shows ({limit}); the first {limit} found "
    "are listed."
)


class PersonNotFound(LookupError):
    """The record is not one the reader may see in this case: answered as a missing one."""


#: Each record's source as the label people gave it, by record id (015 ruling 1); a record not
#: named was loaded by no load the reader's datasets name a source for.
SourcesNamed = Callable[[Sequence[Node]], Awaitable[dict[str, str]]]


async def _no_names(nodes: Sequence[Node]) -> dict[str, str]:
    return {}


async def person_page(
    graph: GraphPort,
    node_id: str,
    principal: Principal,
    *,
    case_id: str,
    readable_cases: Sequence[tuple[str, str, list[str]]],
    strictness: Strictness,
    layers: dict[str, str] | None = None,
    sources_named: SourcesNamed = _no_names,
) -> PersonPage:
    """`principal` is the reader as this case scopes them; `readable_cases` every case they may
    open, this one among them, with what each reads."""
    if not await graph.get_nodes([node_id], principal):
        raise PersonNotFound(node_id)
    reads = sorted({d for _c, _n, ds in readable_cases for d in ds} | set(principal.datasets or ()))
    across = principal.model_copy(update={"datasets": reads})
    held: dict[str, Node] = {}
    links: dict[frozenset[str], float] = {}
    link_ids: dict[frozenset[str], str] = {}
    frontier = [node_id]
    more = False
    while frontier:
        got = await graph.expand(
            ExpandRequest(node_ids=frontier, depth=1, edge_types=[SAME_AS, NOT_SAME_AS]), across
        )
        nodes = {n.id: n for n in got.nodes}
        for i in frontier:
            if i in nodes:
                held.setdefault(i, nodes[i])
        frontier = []
        for edge in got.edges:
            score = edge.properties.get("score")
            if edge.type != SAME_AS or score is None or float(score) < POSSIBLE:
                continue
            pair = frozenset((edge.source, edge.target))
            if float(score) > links.get(pair, 0.0):
                links[pair], link_ids[pair] = float(score), edge.id
            for end in (edge.source, edge.target):
                if end in held or end in frontier or end not in nodes:
                    continue
                if len(held) + len(frontier) >= LIMIT:
                    more = True
                    continue
                frontier.append(end)
                held[end] = nodes[end]
    ordered = [held[node_id], *[n for i, n in held.items() if i != node_id]]
    grouped = await group_records(graph, ordered, across, strictness)
    (person,) = [g for g in grouped.groups if g.lead == node_id]
    members = {m.node_id for m in person.members}
    case_reads = {c: (name, set(ds)) for c, name, ds in readable_cases}
    here = set(case_reads.get(case_id, ("", set(principal.datasets or ())))[1]) | set(
        principal.datasets or ()
    )

    split = await graph.edges_among(list(held), across, edge_types=[NOT_SAME_AS])
    apart = {frozenset((e.source, e.target)) for e in split}

    named = await sources_named(list(held.values()))
    layer_case = {layer: c for c, layer in (layers or {}).items() if c in case_reads}

    def came_from(node: Node) -> str:
        """015 ruling 1: the source's label; with no load, "Added in <case>" for a case the reader
        may open, else "Added by an analyst". Never an id (rule 7)."""
        if node.id in named:
            return named[node.id]
        for dataset in node.datasets:
            if dataset in layer_case:
                return f"Added in {case_reads[layer_case[dataset]][0]}"
        return "Added by an analyst"

    def record(node: Node, among: set[str]) -> PersonRecord:
        theirs = set(node.datasets)
        anchor = node.id == node_id
        direct = frozenset((node.id, node_id))
        if anchor:
            pair = None
        elif direct in links and direct not in apart:
            pair = direct
        else:
            pair = max(
                (p for p in links if node.id in p and (p - {node.id}) <= among and p not in apart),
                key=lambda p: links[p],
                default=None,
            )
        return PersonRecord(
            node_id=node.id,
            type=node.type,
            properties=dict(node.properties),
            datasets=sorted(theirs & set(reads)),
            cases=[CaseRef(id=c, name=name) for c, (name, ds) in case_reads.items() if ds & theirs],
            in_this_case=bool(theirs & here),
            came_from=came_from(node),
            anchor=anchor,
            how_sure=None if pair is None else links[pair],
            through_another=pair is not None and pair != direct,
            link_id=None if pair is None else link_ids[pair],
        )

    possible = []
    for i, node in held.items():
        if i in members:
            continue
        found = record(node, members)
        if found.how_sure is not None:
            possible.append(found)
    around = await graph.expand(ExpandRequest(node_ids=sorted(members), depth=1), across)
    others = {n.id: n for n in around.nodes if n.id not in held}
    linked_to = [
        PersonLink(
            record_id=e.source if e.source in members else e.target,
            link_type=e.type,
            inferred=e.provenance.state == ProvenanceState.INFERRED,
            other_id=other.id,
            other_type=other.type,
            other_properties=dict(other.properties),
        )
        for e in around.edges
        if e.type not in (SAME_AS, NOT_SAME_AS)
        and (e.source in members) != (e.target in members)
        and (other := others.get(e.target if e.source in members else e.source)) is not None
    ]
    return PersonPage(
        node_id=node_id,
        strictness=strictness,
        records=[record(held[m.node_id], members) for m in person.members],
        possible=sorted(possible, key=lambda r: -(r.how_sure or 0)),
        linked_to=linked_to,
        more=more,
        limited_reason=LIMITED.format(limit=LIMIT) if more else None,
    )


class BroughtRecords(Protocol):
    """The board store's one read the person page makes (`BoardItemStore.brought_from`)."""

    async def brought_from(self, case_id: str, source_node_ids: Sequence[str]) -> set[str]: ...


async def with_brought(page: PersonPage, items: BroughtRecords, case_id: str) -> PersonPage:
    """Hand-off 024 point 1: `brought_here` on each record of another case in the answer that has
    a live copy in this case. Asked of the records the reader's own read gave (rule 3: read by the
    graph as the reader), so it is said only to a reader who may read the record; never on a record
    of this case (the copy among them), and it names neither the copy nor the other case."""
    away = [r.node_id for r in (*page.records, *page.possible) if not r.in_this_case]
    if not away:
        return page
    here = await items.brought_from(case_id, away)
    if not here:
        return page

    def marked(records: list[PersonRecord]) -> list[PersonRecord]:
        return [
            r.model_copy(update={"brought_here": True})
            if not r.in_this_case and r.node_id in here
            else r
            for r in records
        ]

    return page.model_copy(
        update={"records": marked(page.records), "possible": marked(page.possible)}
    )
