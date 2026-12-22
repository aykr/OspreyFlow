"""The search service's request and response (ADR-149;
`process/lanes/studio/SEARCH_RESPONSE_SHAPE.md`, frozen at ee7a16d):
`POST /v1/investigations/{id}/search`. TypeScript types are generated from these
(`generate_ts.py`); the results page (the case lane's step 3e′) is built against them."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from .domain import Node

#: Rule 2: a longer query is refused, not cut. It also bounds the one variable band (some words of
#: a mention, a point a word) below the band above it (ADR-149 decision 3).
MAX_QUERY_CHARS = 200


class SearchFilters(BaseModel):
    #: Only the case's own datasets; another is refused (422).
    datasets: list[str] | None = Field(default=None, max_length=200)
    date_from: date | None = None
    date_to: date | None = None
    #: The prototype's "Where from": `everything`, `dataset` (what the dataset holds, without what
    #: this case has added to it and the dataset has not yet merged) or `added` (that alone).
    where: Literal["everything", "dataset", "added"] = "everything"


class SearchPageRequest(BaseModel):
    """Today's request (`query`, `limit`), with the results page's fields beside it."""

    query: str = Field(min_length=1, max_length=MAX_QUERY_CHARS)
    #: Today's field: the page's size when `page_size` is not given.
    limit: int = Field(default=20, ge=1, le=100)
    #: `None` is All; an entity type's name; or `"mentions"`.
    group: str | None = Field(default=None, max_length=100)
    #: The types ticked in the results screen's "Show" (a type, or `mentions`); with `group` given
    #: too, both must hold. Absent: every type.
    groups: list[str] | None = Field(default=None, max_length=40)
    filters: SearchFilters = Field(default_factory=SearchFilters)
    page: int = Field(default=1, ge=1)
    page_size: int | None = Field(default=None, ge=1, le=50)
    #: 0.7.6 item S.2: how records probably the same person are grouped. `case` is the case's own
    #: strictness (Strict, or Balanced, a Broad case's too); the reader may ask for another.
    strictness: Literal["case", "strict", "balanced", "none"] = "case"


class PassagePart(BaseModel):
    text: str
    match: bool


class SearchMatch(BaseModel):
    band: Literal[
        "identifier",
        "name_exact",
        "name_words",
        "name_sounds",
        "name_typo",
        "mention_phrase",
        "mention_words",
        "mention_some",
    ]
    #: The Conduit's words, ready to show.
    why: str
    #: The property it matched, by its name; `None` for a mention, or where no one property did.
    field: str | None = None


class SearchResult(BaseModel):
    #: Every visible record this result stands for (a merged entity's visible members).
    node_ids: list[str]
    type: str
    match: SearchMatch
    #: A document's text match only; otherwise empty.
    passage: list[PassagePart] = Field(default_factory=list)
    date: str | None = None
    datasets: list[str] = Field(default_factory=list)
    is_document: bool
    #: The result's handling classification (the lead record's; a code and a legal basis are not
    #: said), as the reader holds it.
    marking: str
    #: Whether the record is on the case's graph: `yes` (the case's working set holds it), `added`
    #: (it was added in this case and is not yet in the dataset), or `no`. Set by the route, which
    #: asks the working set and the submissions as the reader; `no` until it has.
    on_graph: Literal["yes", "no", "added"] = "no"
    #: Whether the case's working set holds the record: what "Show" and "Add to the graph" turn on.
    held: bool = False
    #: 0.7.6 item S.2: for records grouped as probably the same person, how sure the weakest match
    #: among them is (0 to 1); `None` for a record alone.
    how_sure: float | None = Field(default=None, ge=0, le=1)


class SearchGroup(BaseModel):
    key: str
    label: str
    count: int


class DatasetFilter(BaseModel):
    id: str
    name: str
    #: `None` on the fallback, which cannot count beyond what it returned.
    count: int | None


class DateSpan(BaseModel):
    earliest: str | None
    latest: str | None


class OfferedFilters(BaseModel):
    datasets: list[DatasetFilter]
    dates: DateSpan | None


class SearchPageResponse(BaseModel):
    """Today's response (`nodes`, the Node records), with the results page's fields."""

    nodes: list[Node]
    query: str
    source: Literal["index", "fallback"]
    limited: bool
    limited_reason: str | None
    total: int
    counts_exact: bool
    groups: list[SearchGroup]
    filters: OfferedFilters
    page: int
    page_size: int
    more: bool
    results: list[SearchResult]
    #: 0.7.6 item S.2: the strictness the results were grouped at.
    strictness: Literal["strict", "balanced", "none"] = "none"


class EverythingSearchRequest(BaseModel):
    """0.7.6 item S.1: Home's search and Search results' "Everything you can open": one search over
    people, phones, vehicles, places and cases, across every case the reader may open (it replaces
    R93's search of case names alone). Records probably the same person are grouped at the
    request's strictness (D-113: across cases there is no one case to take it from)."""

    query: str = Field(min_length=1, max_length=MAX_QUERY_CHARS)
    #: The types ticked in "Show" (a type, or `mentions`); absent, every type.
    groups: list[str] | None = Field(default=None, max_length=40)
    page: int = Field(default=1, ge=1)
    page_size: int | None = Field(default=None, ge=1, le=50)
    strictness: Literal["strict", "balanced", "none"] = "balanced"


class CaseNameMatch(BaseModel):
    """A case the reader may open: one whose name holds the words, or one a record is in."""

    id: str
    name: str
    #: The reader's own level on it ("viewer", "editor", "author"): the v8 page's "You are the
    #: Author".
    level: str | None = None
    #: The names of the datasets it reads that the reader may see: the page's "reads ...".
    reads: list[str] = Field(default_factory=list)


class HelpTopicMatch(BaseModel):
    """A help topic the words find (S.7, F1, builds the help index; none is offered until then)."""

    slug: str
    title: str


class EverythingSearchResponse(BaseModel):
    """`records` is the records' page, read as the reader across the datasets of every case they may
    open, with their counts; `cases` the cases they may open whose names hold the words. Nothing of
    a case they may not open is found, named or counted (rule 7)."""

    query: str
    strictness: Literal["strict", "balanced", "none"]
    #: How many cases the reader may open: the search's reach, said as it is.
    cases_searched: int
    cases: list[CaseNameMatch]
    records: SearchPageResponse
    #: Which of the reader's own cases each returned record is in (the v8 page's "· in Fenwick Moor
    #: throw-overs"), by node id: only records in `records`, only cases the reader may open.
    record_cases: dict[str, list[CaseNameMatch]] = Field(default_factory=dict)
    #: S.7's slot: empty, and `help_searched` false, until the help index exists.
    help: list[HelpTopicMatch] = Field(default_factory=list)
    help_searched: bool = False


ALL_MODELS: list[type[BaseModel]] = [
    SearchFilters,
    SearchPageRequest,
    PassagePart,
    SearchMatch,
    SearchResult,
    SearchGroup,
    DatasetFilter,
    DateSpan,
    OfferedFilters,
    SearchPageResponse,
    EverythingSearchRequest,
    CaseNameMatch,
    HelpTopicMatch,
    EverythingSearchResponse,
]
