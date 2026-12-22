"""Records grouped as probably the same person (0.7.6 item S.2; the owner's word of 18 December).

A reading of the resolution engine's scored `SAME_AS` links at a strictness, never a write: nothing
is merged (rule 6). The search in a case, the search across cases (S.1) and the person page (S.3)
give their records in these groups. TypeScript types are generated from these (`generate_ts.py`)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

#: Strict (0.99) or Balanced (0.95), or none: each record alone. A case at Broad (0.80) groups at
#: Balanced, since the possible band (80% to 95%) is what search alone finds (hand-off 012).
Strictness = Literal["strict", "balanced", "none"]
STRICTNESS_TAU: dict[str, float] = {"strict": 0.99, "balanced": 0.95}


class ProbableMember(BaseModel):
    node_id: str
    #: Its best link to another member of its group, 0 to 1; `None` for a record alone.
    how_sure: float | None = Field(default=None, ge=0, le=1)


class ProbableGroup(BaseModel):
    #: The first member in the caller's order (a search's best hit).
    lead: str
    #: In the caller's order; only records the reader's own read gave.
    members: list[ProbableMember]
    #: The weakest member's `how_sure`; `None` for a record alone.
    how_sure: float | None = Field(default=None, ge=0, le=1)


class ProbableGroups(BaseModel):
    strictness: Strictness
    groups: list[ProbableGroup]


ALL_MODELS: list[type[BaseModel]] = [ProbableMember, ProbableGroup, ProbableGroups]
