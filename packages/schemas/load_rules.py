"""A dataset's load rules (0.7.6 item 8.13; `06_DECISIONS.md` ADR-140 Amendment 31): what every
pipeline of a dataset does with rows that don't fit, how strictly a case reading it starts out
treating two records as the same thing, what happens to a row that disappears from a full snapshot,
and how many rows one run may change before it stops and asks.

One record per dataset, versioned: each save is a new version, kept, with who set it and when. A
dataset with none stored reads as a dataset that existed before the rules (`UPGRADE_DEFAULTS`): no
change limit, so no schedule stops on upgrade (the owner's Q4). A dataset made since is given
`NEW_DATASET_DEFAULTS` when it is made: the page's 500.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

#: Rows that don't fit: refused and listed in the run (the default), or held for a reviewer in the
#: dataset's held rows (the owner's Q1).
UnfitRows = Literal["refuse", "hold"]
#: Match strictness: the starting collapse threshold of a case reading the dataset (Q5). Stored
#: `SAME_AS` links are never rewritten (rule 6).
MatchStrictness = Literal["strict", "balanced", "broad"]
#: A row that disappears from a full snapshot: the item kept and marked "no longer in the source"
#: (the default; what "keep" became on upgrade, Q3), or its events withdrawn (ADR-110 Amendment 15).
VanishedRows = Literal["keep_and_mark", "withdraw"]

#: `01_DOMAIN_MODEL.md` §4's three detents.
STRICTNESS_THRESHOLD: dict[str, float] = {"strict": 0.99, "balanced": 0.95, "broad": 0.80}
#: The page's default: a bigger run stops and asks first.
NEW_DATASET_CHANGE_LIMIT = 500
MAX_CHANGE_LIMIT = 10_000_000


class DatasetLoadRulesInput(BaseModel):
    """What a holder of `edit_pipelines` sets. `change_limit` `None` is no limit."""

    model_config = ConfigDict(extra="forbid")

    unfit_rows: UnfitRows = "refuse"
    match_strictness: MatchStrictness = "balanced"
    vanished_rows: VanishedRows = "keep_and_mark"
    change_limit: int | None = Field(default=None, ge=1, le=MAX_CHANGE_LIMIT)
    #: Why, for the audit and the versions' list; optional.
    reason: str | None = Field(default=None, max_length=500)


class DatasetLoadRules(BaseModel):
    """A dataset's load rules as read. `version` 0, `set_by` and `set_at` `None`: none stored (a
    dataset from before the rules, read with `UPGRADE_DEFAULTS`)."""

    dataset_id: str
    unfit_rows: UnfitRows = "refuse"
    match_strictness: MatchStrictness = "balanced"
    vanished_rows: VanishedRows = "keep_and_mark"
    change_limit: int | None = None
    version: int = 0
    set_by: str | None = None
    set_at: datetime | None = None
    reason: str | None = None

    @property
    def threshold(self) -> float:
        return STRICTNESS_THRESHOLD[self.match_strictness]


def upgrade_defaults(dataset_id: str) -> DatasetLoadRules:
    """A dataset with no rules stored: one that existed before them (Q3 and Q4)."""
    return DatasetLoadRules(dataset_id=dataset_id)


NEW_DATASET_DEFAULTS = DatasetLoadRulesInput(change_limit=NEW_DATASET_CHANGE_LIMIT)


ALL_MODELS: list[type[BaseModel]] = [DatasetLoadRulesInput, DatasetLoadRules]
