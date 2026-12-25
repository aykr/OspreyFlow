"""A person's decision on a probable match (0.7.6 item S.4; the owner's word of 18 December 2026).

*Not the same* needs a reason; it is kept per pair, in the case, with the pair's score at the time,
and the pair is shown again when a later run changes that score. Nothing is merged (rule 6). The
decision is kept apart from the `NOT_SAME_AS` link the split writes, so whether that link counts as
a step in "within N steps" (5.19, still open) can be decided either way. TypeScript types are
generated from these."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class NotTheSameInput(BaseModel):
    node_a: str = Field(min_length=1)
    node_b: str = Field(min_length=1)
    #: Required: seen by others who look at this match (v8).
    reason: str = Field(min_length=1, max_length=1000)


class ConfirmInput(BaseModel):
    """*Confirm, the same person* (015 ruling 2): both records placed on the person's own sketch
    (`board_id`), then linked there by the board's own *Same as*: Submitted data, *Added*, for a
    second analyst to verify."""

    node_a: str = Field(min_length=1)
    node_b: str = Field(min_length=1)
    #: The person's own sketch to place both on; none (M1, 0.7.7: the graph's one press) is their
    #: *Confirmed matches* sketch in the case, made on first use.
    board_id: str | None = Field(default=None, min_length=1)
    reason: str | None = Field(default=None, max_length=1000)


class PairDecision(BaseModel):
    node_a: str
    node_b: str
    decision: Literal["not_same"]
    reason: str
    #: The pair's score when the decision was made (its best visible `SAME_AS`); `None` for two
    #: items with no probable match between them, split as `resolution/split` splits them (M1,
    #: 0.7.7).
    score_at: float | None = Field(default=None, ge=0, le=1)
    decided_by: str
    decided_at: datetime
    #: Who decided it, by name, as the page names people elsewhere (008, 22 December 2026).
    decided_by_name: str | None = None
    #: The reader's own decision: only this one is "You said:"; another analyst's is shown with
    #: their name, never as the reader's (008 point 1).
    yours: bool = False
    #: The pair's score now, as the reader's read gives it; `None` when no link is left.
    current_score: float | None = Field(default=None, ge=0, le=1)
    #: A later run changed the score: the match is shown again for a new decision.
    score_changed: bool = False
    #: Whether the decision is kept, to show the match again when a run changes its score (M1,
    #: 0.7.7): only for a pair with a probable match; two items with none are split and nothing is
    #: kept.
    kept: bool = True


class PairDecisions(BaseModel):
    decisions: list[PairDecision]


ALL_MODELS: list[type[BaseModel]] = [NotTheSameInput, ConfirmInput, PairDecision, PairDecisions]
