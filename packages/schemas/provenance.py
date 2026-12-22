"""Load data's provenance report per dataset (FC15; the prototype of 5 December 2026, `provrep`):
where a dataset's items come from, by source, and the runs of a period. Counts only, each the
graph's as the reader (`GraphPort.dataset_items_by_load`): no item, id, label or property, and no
pipeline the reader's own listing does not hold, by name or id (rule 3). What changed through
submitted data is the promotions route's own answer, which the page reads beside this."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from schemas.admin import ScheduleRunView

#: The report's periods: the last 7 days, the last 30, or since the dataset was made.
ProvenancePeriod = Literal["7d", "30d", "all"]


class ItemsFromSource(BaseModel):
    """One row of *Where the items come from*. `kind`: a pipeline the reader may see (`name` its
    name), what was merged from analysts' cases, other loads (a pipeline the reader's listing does
    not hold, a gazetteer, a site's grid: never named), or what no load wrote (drawn or typed).
    `last_loaded`: a pipeline's latest finished run, else none."""

    model_config = ConfigDict(extra="forbid")

    kind: Literal["pipeline", "merged", "other", "none"]
    name: str | None = None
    items: int
    last_loaded: datetime | None = None


class ProvenanceRun(BaseModel):
    """A run of the period: its pipeline's name, and the run as the run ledger shows it to the
    reader (counts withheld where they may not view its source)."""

    model_config = ConfigDict(extra="forbid")

    pipeline: str
    run: ScheduleRunView


class DatasetProvenance(BaseModel):
    """`GET /v1/datasets/{id}/provenance`."""

    model_config = ConfigDict(extra="forbid")

    period: ProvenancePeriod
    #: The period's start; none for since the dataset was made.
    since: datetime | None = None
    sources: list[ItemsFromSource]
    total_items: int
    runs: list[ProvenanceRun]


#: What happened to an item (FC4's per-item history; the owner's ruling of 6 December 2026, 09:09):
#: the four a load writes, never with fields, and a correction, a merge from a case and a hand-added
#: item.
ItemEvent = Literal[
    "added", "matched", "links_updated", "withdrawn", "changed", "merged_from_case", "hand_added"
]


class HistoryItem(BaseModel):
    """The item the history is of: its current id, its label and its type."""

    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    entity_type: str


class ItemHistoryEntry(BaseModel):
    """One thing that happened to the item, in order (`revision`, from 1). `pipeline` is named only
    where the reader's own listing holds it, else null ("another load", never named); `case` only
    where the reader may see the case; `by` a person's id or "the schedule"; `fields`, for a
    correction alone, the names of the fields it changed, never their values."""

    model_config = ConfigDict(extra="forbid")

    revision: int
    at: datetime
    event: ItemEvent
    pipeline: str | None = None
    case: str | None = None
    by: str | None = None
    fields: list[str] = []


class ItemHistory(BaseModel):
    """`GET /v1/datasets/{dataset_id}/items/{item_id}/provenance` (0.7.6 item 5.15; FC4's per-item
    route to B1's shape of 6 December 2026, 08:20). `withheld`: something of its history the reader
    may not read was left out, a yes or no, never how many (rule 7)."""

    model_config = ConfigDict(extra="forbid")

    item: HistoryItem
    history: list[ItemHistoryEntry]
    withheld: bool


ALL_MODELS: tuple[type[BaseModel], ...] = (
    ItemsFromSource,
    ProvenanceRun,
    DatasetProvenance,
    HistoryItem,
    ItemHistoryEntry,
    ItemHistory,
)
