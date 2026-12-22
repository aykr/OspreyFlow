"""Records grouped as probably the same person (0.7.6 item S.2; `schemas.probable_groups`).

**The read others call.** `group_records(graph, nodes, principal, strictness)` takes records the
caller has read *for this principal through the store* (a search's hits, a person's records), and
groups them by the scored `SAME_AS` links among them at the strictness, less any pair marked
`NOT_SAME_AS`. The links are read by `GraphPort.edges_among`, filtered in the adapter (rule 3): a
link the reader may not see, or one to a record not given, is never read, so no group is made
through a hidden record, and nothing outside `nodes` is named or counted (rule 7). Nothing is merged
(rule 6). At `none`, no link is read at all.

`strictness_of(tau)` turns a case's resolution threshold into the strictness its search groups at:
Strict at 0.99 and over, else Balanced (a Broad case too: the possible band is what search alone
finds, hand-off 012), and none where the case has no threshold.
"""

from __future__ import annotations

from collections.abc import Sequence

from services.resolve.projection import compute_clusters

from ports.graph import GraphPort
from schemas.domain import NOT_SAME_AS, SAME_AS, Node, Principal
from schemas.probable_groups import (
    STRICTNESS_TAU,
    ProbableGroup,
    ProbableGroups,
    ProbableMember,
    Strictness,
)


def strictness_of(tau: float | None) -> Strictness:
    if tau is None:
        return "none"
    return "strict" if tau >= STRICTNESS_TAU["strict"] else "balanced"


async def group_records(
    graph: GraphPort, nodes: Sequence[Node], principal: Principal, strictness: Strictness
) -> ProbableGroups:
    ids = list(dict.fromkeys(n.id for n in nodes))
    if strictness == "none" or len(ids) < 2:
        return ProbableGroups(
            strictness=strictness,
            groups=[ProbableGroup(lead=i, members=[ProbableMember(node_id=i)]) for i in ids],
        )
    tau = STRICTNESS_TAU[strictness]
    links = await graph.edges_among(ids, principal, edge_types=[SAME_AS, NOT_SAME_AS])
    same = [e for e in links if e.type == SAME_AS]
    split = [e for e in links if e.type == NOT_SAME_AS]
    clusters = compute_clusters(ids, same, split, tau)
    apart = {frozenset((e.source, e.target)) for e in split}
    best: dict[str, float] = {}
    for edge in same:
        score = edge.properties.get("score")
        pair = frozenset((edge.source, edge.target))
        # A link at the threshold and not split joined its two ends' group (`compute_clusters`).
        if score is None or float(score) < tau or pair in apart:
            continue
        for end in (edge.source, edge.target):
            best[end] = max(best.get(end, 0.0), float(score))
    order: dict[str, list[str]] = {}
    for i in ids:
        order.setdefault(clusters[i], []).append(i)
    groups = []
    for members in order.values():
        alone = len(members) == 1
        sure = [best[m] for m in members if m in best]
        groups.append(
            ProbableGroup(
                lead=members[0],
                members=[
                    ProbableMember(node_id=m, how_sure=None if alone else best.get(m))
                    for m in members
                ],
                how_sure=None if alone or not sure else min(sure),
            )
        )
    return ProbableGroups(strictness=strictness, groups=groups)
