"""What Ask & Chat reads, and who will answer (`06_DECISIONS.md` ADR-098 Amendment 7, ADR-129
Amendment 4, ADR-135 Amendment 12).

- **`ReadSummary`**: what a question read, or will read, counted by the Conduit as the asker. Under
  *Whole case* (ADR-098 Amendment 9) it also says what the case's search found and whether its
  answer was limited.
- **`ReadName`** and **`ReadNames`**: what an answer read, by name (ADR-098 Amendment 16,
  PROPOSED), for "What it read" in *How this was answered*: the first few, then how many more.
  Worked out each time the answer is sent, as the reader, from the same reads that gathered the
  material, and sent to the asker alone; never kept, never audited.
- **`UnusableEngine`**: an engine that cannot answer this question, and why, in words.
- **`WillRead`**: `POST /v1/investigations/{id}/questions/will-read`, the summary and the engine the
  routing will use on the question's own material, before anything is sent.

The Glass reads these as generated (`generated/`), and never counts what was read itself.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class ReadSummary(BaseModel):
    """What a question read, or will read (ADR-098 Amendment 7), counted as the asker from their own
    view: nothing they may not see moves a figure (rule 3). Kept with the answer, which a later
    reader is shown only if they may see every node, link and Document counted."""

    read_from: Literal["selection", "graph", "case", "help"]
    #: Documents in scope with text, every one read whole.
    documents: int
    #: Documents in scope with no text to read (an image, say): counted, never read.
    documents_without_text: int
    #: The other items in scope (every node that is not a Document).
    items: int
    links: int
    #: The events counted per month on the links in scope.
    events: int
    #: How many of the selected nodes and links the asker's view holds; 0 for *Everything on the
    #: graph*. A selected id they may not see is not counted, as one that does not exist is not.
    selected: int
    #: The first selected node's display name, for "About: <name> and N others".
    first_selected: str | None
    #: *Whole case* only (0, `None`, true and false otherwise): the records the case's search
    #: found for the question's words and the asker may see, as many as were read.
    found: int
    #: Documents the search found by their words that the reader does not open (not on the canvas):
    #: each read as its matched passage only, never whole.
    passages: int
    #: The search's own words when it answered from its fallback; `None` when the index answered.
    limited_reason: str | None
    #: False: the search's counts may be incomplete (its fallback, or records it has not caught up
    #: with yet).
    counts_exact: bool
    #: True: the search had more matches than the first page read (rule 2: said, never hidden).
    more: bool


class ReadName(BaseModel):
    """One thing a question read, as the reader may see it now (ADR-098 Amendment 16, PROPOSED)."""

    #: The item's own id in the case's graph, as `GraphCitation.node_ids` and a `Citation`'s
    #: `document_id` carry it: never a source-system identifier (rule 7). A Document's is its
    #: `document_id`.
    id: str
    #: As the canvas names it by default ("FAMILY, Given", a title, a name), never by its id.
    name: str
    #: Its type in the ontology ("Person", "Document").
    type: str


class ReadNames(BaseModel):
    """What a question read, by name (ADR-098 Amendment 16, PROPOSED): the other items first, then
    the Documents, each by name, the first `READ_NAMES_SHOWN` of them (`services/api/questions.py`),
    and how many more. Worked out each time the answer is sent, as the reader, from the reads the
    question's material came from, so an item they may not see is neither named nor counted (rule
    3), and the rest is said, never cut silently (rule 2). Never stored."""

    names: list[ReadName]
    #: How many more it read past `names`, every one of them the reader's to see.
    more: int


class UnusableEngine(BaseModel):
    """An engine the deployment has that cannot answer this question, and why, in words."""

    name: str
    label: str
    reason: str


class WillRead(BaseModel):
    """`POST …/questions/will-read`, every field always sent: what the question would read, and the
    engine that would answer it as the routing decides (ADR-135 Amendment 12), before anything is
    sent."""

    read: ReadSummary
    #: The engine and model that will answer; `None` when no engine may (`refused` says why).
    engine: str | None
    engine_label: str | None
    model: str | None
    #: The engines that exist but cannot answer this question, each with its reason.
    unusable: list[UnusableEngine]
    refused: str | None


ALL_MODELS: tuple[type[BaseModel], ...] = (
    ReadSummary,
    ReadName,
    ReadNames,
    UnusableEngine,
    WillRead,
)
