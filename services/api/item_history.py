"""One item's history in a dataset, for Load data's provenance page (0.7.6 item 5.15; FC4's per-item
route, `GET /v1/datasets/{dataset_id}/items/{item_id}/provenance`, to B4's proposal and B1's answer
of 6 December 2026, 08:12 and 08:20).

**What it says.** In order, numbered from 1 (`revision`):
- each load that wrote the item: `added` where the load's record created it, else `matched`. Each
  load that withdrew a row that wrote it: `withdrawn` (the item stays: ADR-110 Amendment 15);
- each correction (`supersede_node`): `changed`, with the names of the fields that differ between
  the two revisions, never their values;
- the item's first revision drawn by hand (`provenance.drawn`): `hand_added`; or written by a
  promotion from a case (its load a `promotion-` one): `merged_from_case`. The case is not named
  (proposed: the promotion's case is not on the item, and naming it needs a read of the promotions,
  each filtered for the reader).

**Rule 3.** The reader is confined to the dataset, and the item and each revision are read through
the graph's access step (`GraphPort.node_revisions`). An item they may not read and one that is not
there are the same `ItemNotFound` (404 `no_such_item`), and so is an item outside the dataset. Each
load is answered by the run ledger's own query only where the reader may view every marking its run
recorded (`RecipeRunStore.item_loads`). A pipeline is named only where the reader's own listing
holds it (`pipelines_of`), else null, "another load". Whatever was left out sets `withheld`, never
how many (rule 7). No load, run or source id is in the answer."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Protocol

from services.api.evidence_brief import display_name
from services.api.recipe_runs import ItemLoads

from ontology.handling import HandlingScheme
from ports.graph import GraphPort
from schemas.domain import Node, Principal
from schemas.provenance import HistoryItem, ItemHistory, ItemHistoryEntry

#: The triggers a person did not start: said as "the schedule".
_UNATTENDED = {"schedule", "watch", "source_refresh", "external"}
THE_SCHEDULE = "the schedule"


class ItemNotFound(Exception):
    """The item is not one the reader may read in this dataset, or there is none: one 404."""


class _Runs(Protocol):
    async def item_loads(
        self, dataset_id: str, node_id: str, principal: Principal, scheme: HandlingScheme
    ) -> ItemLoads: ...


def _fields_changed(before: Node, after: Node) -> list[str]:
    names = set(before.properties) | set(after.properties)
    return sorted(n for n in names if before.properties.get(n) != after.properties.get(n))


async def item_history(
    *,
    dataset_id: str,
    item_id: str,
    principal: Principal,
    graph: GraphPort,
    runs: _Runs,
    pipelines: Mapping[str, Any],
    scheme: HandlingScheme,
) -> ItemHistory:
    """`pipelines`: the dataset's pipelines the reader's own listing holds, by id
    (`pipelines_of`)."""
    reader = principal.model_copy(update={"datasets": [dataset_id]})
    found = await graph.node_revisions(item_id, reader)
    if found is None or not found.revisions:
        raise ItemNotFound(item_id)
    revisions = list(found.revisions)
    first, current = revisions[0], revisions[-1]
    entries: list[tuple[Any, ItemHistoryEntry]] = []

    def add(event: str, at: Any, **more: Any) -> None:
        entry = ItemHistoryEntry(revision=0, at=at, event=event, **more)  # type: ignore[arg-type]
        entries.append((at, entry))

    if first.provenance.drawn is not None:
        add("hand_added", first.audit.created_at, by=first.audit.created_by)
    elif (first.audit.load_id or "").startswith("promotion-"):
        add("merged_from_case", first.audit.created_at, by=first.audit.created_by)
    loads = await runs.item_loads(dataset_id, current.id, principal, scheme)
    for load in loads.loads:
        named = pipelines.get(load.recipe_id)
        add(
            load.event,
            load.at,
            pipeline=None if named is None else named.label,
            by=THE_SCHEDULE if load.trigger in _UNATTENDED else load.run_as,
        )
    for before, after in zip(revisions, revisions[1:], strict=False):
        add(
            "changed",
            after.audit.created_at,
            by=after.audit.created_by,
            fields=_fields_changed(before, after),
        )
    entries.sort(key=lambda e: e[0])
    history = [e.model_copy(update={"revision": i}) for i, (_, e) in enumerate(entries, 1)]
    return ItemHistory(
        item=HistoryItem(id=current.id, label=display_name(current), entity_type=current.type),
        history=history,
        withheld=found.withheld or loads.withheld,
    )
