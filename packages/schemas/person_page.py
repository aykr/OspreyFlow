"""The person page's read (0.7.6 item S.3; the owner's word of 18 December 2026): a person's records
across every case the reader may open, how sure each match is, and where each record is. Grouped by
`probable_groups` (S.2); nothing is merged (rule 6). TypeScript types are generated from these."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from .boards import Grading
from .probable_groups import Strictness


class CaseRef(BaseModel):
    id: str
    name: str


class PersonRecord(BaseModel):
    node_id: str
    type: str
    #: The record's own properties, as the reader's read gave them; never its source's identifiers
    #: or its provenance (rule 7).
    properties: dict[str, Any] = Field(default_factory=dict)
    #: The record's datasets among those the reader may read.
    datasets: list[str] = Field(default_factory=list)
    #: The cases the reader may open that read the record.
    cases: list[CaseRef] = Field(default_factory=list)
    #: Whether this case reads it: if not, *Bring into this case* is offered.
    in_this_case: bool
    #: v8's "From" (015 ruling 1): the label people gave the source it was loaded from, as Runs
    #: shows it; with no load, "Added in <case>" for a case the reader may open, else "Added by an
    #: analyst". Never an id or a document id (rule 7).
    came_from: str = ""
    #: The record the page was opened on: the prototype's *Anchor* (v8, person.html).
    anchor: bool = False
    #: How sure the match is, as v8 draws it: its own link to the anchor where it has one; else
    #: (`through_another`) its best link to another of the person's records. `None` for the anchor.
    how_sure: float | None = Field(default=None, ge=0, le=1)
    through_another: bool = False
    #: The link that score is from, for *See why* (P.B's
    #: `GET /v1/investigations/{id}/links/{link_id}/match`); `None` for the anchor.
    link_id: str | None = None
    #: Hand-off 024 point 1: this record, of another case (`in_this_case` false), has been brought
    #: into this case and its copy is live there (the board store's claim, never the copy's id).
    #: Said only on a record in the reader's own answer, so only to a reader who may read it; never
    #: on the copy, and never naming the copy or the case the record is in.
    brought_here: bool = False


class PersonLink(BaseModel):
    """v8's *Linked to*: a link of one of the person's records to an item that is not one of them,
    as the reader's read gives it (rule 3)."""

    record_id: str
    link_type: str
    inferred: bool
    other_id: str
    other_type: str
    other_properties: dict[str, Any] = Field(default_factory=dict)


class PersonPage(BaseModel):
    #: The record the page was opened on.
    node_id: str
    strictness: Strictness
    #: The records probably the same person at `strictness`, the opened one first.
    records: list[PersonRecord]
    #: Records linked at 80% or more to one of them that the strictness does not group: what
    #: search alone would find. Never a pair marked not the same.
    possible: list[PersonRecord] = Field(default_factory=list)
    #: The person's records' other links (v8's *Linked to*), not their probable matches.
    linked_to: list[PersonLink] = Field(default_factory=list)
    #: True when the page stopped at its limit, said in `limited_reason` (rule 2).
    more: bool = False
    limited_reason: str | None = None


class BringInput(BaseModel):
    """*Bring into this case* (hand-off 017): the record named in the path, copied onto the person's
    own sketch (`board_id`) and linked as the same as `anchor_id`, a record of this case; graded by
    the analyst, as every drawing is."""

    anchor_id: str = Field(min_length=1)
    board_id: str = Field(min_length=1)
    grading: Grading


class Brought(BaseModel):
    element_id: str
    item_id: str
    same_as_edge_id: str
    #: Where it came from, by the source's label alone (never a case or an id).
    came_from: str


ALL_MODELS: list[type[BaseModel]] = [CaseRef, PersonRecord, PersonLink, PersonPage, BringInput,
                                     Brought]  # fmt: skip
