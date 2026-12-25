"""AS-17, *How this was answered* (0.7.6 item 2.5; the safeguards concept's register and its section
4.3, the chat concept's section 4; brief section 9 B: built in the existing code, no graph engine).

Every answer keeps an ordered record of what the Conduit did to produce it. **It is written here,
from what the Conduit itself counted and decided, and never from anything the model returned**: the
model's reply is read only for the answer's words, its citations and its proposals, and the trace's
"after" figures count what the Conduit kept of those, not what the model claimed.

The steps, in order (each with a mark: passed, warned, stopped, not reached, or waiting for the
person, so colour is never the only signal):

0. **Changed by you** (a revision only): the version it revises, what was changed and whether a note
   went with it. What was left out is *not* counted here: the revision shows it back only while the
   owner may still see each (`questions._as_seen`), and a count kept here would outlive that.
1. **Asked**: with which rights and at which level on the case (the ask and revise routes' own
   requirements, the only way in). Nobody is named by account (rule 7): the answer's `author` goes
   to the asker alone.
2. **Read from**: the read summary, the asker's own (`ReadSummary`, counted as the asker; rule 3).
3. **Said, not hidden**: what the summary already says the reader must be told (a document with no
   text, more matches than the first page, the search's fallback, counts that may be incomplete).
4. **Carried forward**: how many earlier turns were carried. A turn not carried is not said (the
   chat concept's 5.5).
5. **Checks**: the size against the one budget (AS-05), and AS-12's planted-instruction check.
   AS-14's personal limit joins them in item 2.6.
6. **Routed**: the engine asked for, the one chosen, and the others that could not answer, in the
   words *Check what will be read* gives the same asker (`questions._unusable`).
7. **Model called**: the engine and model that answered, timed by the Conduit.
8. **After**: sources cited, citations dropped, proposals waiting and those that could not be
   placed, and sentences with no source (AS-13).

A refused question is not kept, so it has no trace: its refusal is its own answer, in words.
"""

from __future__ import annotations

import time
from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel

from schemas.questions import ReadSummary, UnusableEngine

#: What each step's mark says, in words as well as colour.
StepResult = Literal["passed", "warned", "stopped", "not_reached", "waiting"]
StepName = Literal[
    "changed_by_you",
    "asked",
    "read_from",
    "said",
    "carried_forward",
    "checks",
    "routed",
    "model_called",
    "after",
]
#: What a revision changed (`questions.Changed`'s values).
ChangedKind = Literal["read", "left_out", "model", "note"]

#: The Conduit's own clock for the model call; a test replaces it.
_clock = time.monotonic


class TraceChanged(BaseModel):
    """Step 0, "Changed by you": a revision's own first step."""

    revises: str
    changed: list[ChangedKind]
    note: bool


class TraceAsked(BaseModel):
    """Step 1: the rights and the case level the question was asked with."""

    rights: list[str]
    case_level: str


class TraceSaid(BaseModel):
    """Step 3: one thing the reader is told rather than left to guess (rule 2)."""

    kind: Literal["documents_without_text", "search_more", "search_limited", "counts_not_exact"]
    count: int | None = None
    #: The search's own words when it answered from its fallback.
    words: str | None = None


class TraceCheck(BaseModel):
    """Step 5: one check that ran before anything was sent, and its result."""

    check: Literal["size", "planted_instructions", "personal_limit", "pattern_terms"]
    result: StepResult
    used: int | None = None
    limit: int | None = None
    found: int | None = None


class TraceRouted(BaseModel):
    """Step 6: where the question went, and why not elsewhere."""

    asked_for: str | None
    engine: str | None
    engine_label: str | None
    model: str | None
    unusable: list[UnusableEngine]


class TraceCall(BaseModel):
    """Step 7: the one model call."""

    engine: str | None
    model: str
    seconds: float | None


class TraceAfter(BaseModel):
    """Step 8: what was done to the answer after the model replied, counted by the Conduit."""

    documents_cited: int
    graph_facts_cited: int
    sources_cited: int
    #: Citations the model gave to a fact or a source the question did not read: dropped.
    citations_dropped: int
    #: Proposals kept for a person to accept or reject (rule 5: inferred until then).
    proposals_waiting: int
    #: Proposals whose words are not in the document they name: not kept.
    proposals_unplaced: int
    #: AS-13: sentences with no source, marked as the model's own words.
    sentences_unsourced: int


class TraceMark(BaseModel):
    step: StepName
    result: StepResult


class AnswerTrace(BaseModel):
    """AS-17's record for one answer, in step order. `marks` is the steps strip."""

    changed_by_you: TraceChanged | None = None
    asked: TraceAsked
    read: ReadSummary
    said: list[TraceSaid]
    carried_forward: int
    checks: list[TraceCheck]
    routed: TraceRouted
    model_called: TraceCall
    after: TraceAfter
    marks: list[TraceMark]


def said_of(read: ReadSummary) -> list[TraceSaid]:
    """Step 3, from the read summary alone, so it can say nothing the summary does not."""
    out: list[TraceSaid] = []
    if read.documents_without_text:
        out.append(TraceSaid(kind="documents_without_text", count=read.documents_without_text))
    if read.more:
        out.append(TraceSaid(kind="search_more"))
    if read.limited_reason is not None:
        out.append(TraceSaid(kind="search_limited", words=read.limited_reason))
    if not read.counts_exact:
        out.append(TraceSaid(kind="counts_not_exact"))
    return out


#: The ask and revise routes' own requirements (`app.py`: `require_right(Right.ASK_MODEL)`,
#: `require_right(Right.WORK_BRIEF)` and `InvestigationEditorDep`), held to them by
#: `test_ask_trace.py::test_the_asked_step_says_exactly_what_the_routes_require`.
ASKED_WITH_RIGHTS = ("ask_model", "work_brief")
#: S1 (0.7.7): each route's own part of `investigate`, as its route asks it (`route_registry.py`):
#: Ask to search's (`ask_to_search_route`) and a cluster's explanation's
#: (`explain_cluster_ai_route`).
SEARCH_ASKED_WITH_RIGHTS = ("ask_model", "watch_in_case")
CLUSTER_ASKED_WITH_RIGHTS = ("ask_model", "work_matches")
ASKED_AT_LEVEL = "editor"
#: Ask to search's route asks at Viewer (`app.py`'s `ask_to_search_route`,
#: `InvestigationViewerDep`).
SEARCH_ASKED_AT_LEVEL = "viewer"


def build(
    *,
    read: ReadSummary,
    carried: int,
    size_used: int,
    size_limit: int,
    flagged: int,
    asked_for: str | None,
    engine: str | None,
    engine_label: str | None,
    model: str,
    unusable: Sequence[UnusableEngine],
    seconds: float | None,
    documents_cited: int,
    graph_facts_cited: int,
    sources_cited: int,
    citations_dropped: int,
    proposals_waiting: int,
    proposals_unplaced: int,
    sentences_unsourced: int,
    changed: TraceChanged | None,
    extra_checks: Sequence[TraceCheck] = (),
) -> AnswerTrace:
    """The trace of an answered question, from the Conduit's own figures."""
    said = said_of(read)
    checks = [
        TraceCheck(check="size", result="passed", used=size_used, limit=size_limit),
        TraceCheck(
            check="planted_instructions",
            result="warned" if flagged else "passed",
            found=flagged,
        ),
        *extra_checks,
    ]
    worst: StepResult = "warned" if any(c.result == "warned" for c in checks) else "passed"
    marks: list[TraceMark] = []
    if changed is not None:
        marks.append(TraceMark(step="changed_by_you", result="passed"))
    marks += [
        TraceMark(step="asked", result="passed"),
        TraceMark(step="read_from", result="passed"),
        TraceMark(step="said", result="warned" if said else "passed"),
        TraceMark(step="carried_forward", result="passed"),
        TraceMark(step="checks", result=worst),
        TraceMark(step="routed", result="warned" if unusable else "passed"),
        TraceMark(step="model_called", result="passed"),
        TraceMark(
            step="after",
            result="waiting"
            if proposals_waiting
            else ("warned" if citations_dropped or sentences_unsourced else "passed"),
        ),
    ]
    return AnswerTrace(
        changed_by_you=changed,
        asked=TraceAsked(rights=list(ASKED_WITH_RIGHTS), case_level=ASKED_AT_LEVEL),
        read=read,
        said=said,
        carried_forward=carried,
        checks=checks,
        routed=TraceRouted(
            asked_for=asked_for,
            engine=engine,
            engine_label=engine_label,
            model=model,
            unusable=list(unusable),
        ),
        model_called=TraceCall(engine=engine, model=model, seconds=seconds),
        after=TraceAfter(
            documents_cited=documents_cited,
            graph_facts_cited=graph_facts_cited,
            sources_cited=sources_cited,
            citations_dropped=citations_dropped,
            proposals_waiting=proposals_waiting,
            proposals_unplaced=proposals_unplaced,
            sentences_unsourced=sentences_unsourced,
        ),
        marks=marks,
    )


# --- Ask to search --------------------------------------------------------------------------------


class TraceTerm(BaseModel):
    """One term of the domain model the checked pattern uses: a type, a link, or a property a
    condition names. `words` would hold the person's own words it stands for; pairing them is the
    concept's open design point (the model returns them, the server keeps exact matches) and is not
    built, so it is always empty, never guessed."""

    kind: Literal["type", "link", "condition"]
    term: str
    words: list[str] = []


class TraceSearchAfter(BaseModel):
    """The preview's own count, as the proposal carries it."""

    estimated_count: int
    is_floor: bool


class SearchTrace(BaseModel):
    """AS-17 for Ask to search: how the question was read (a request for a search pattern, and how
    many of the selected items the analyst may see), the terms of the pattern the server checked,
    the routing, the timed call and the count. Nothing reads a document, so nothing is cited."""

    asked: TraceAsked
    #: The selected items the analyst may see and the pattern may name; a hidden one and one that
    #: does not exist are both left out before this is counted (rule 3).
    selected: int
    checks: list[TraceCheck]
    terms: list[TraceTerm]
    routed: TraceRouted
    model_called: TraceCall
    after: TraceSearchAfter
    marks: list[TraceMark]


def build_search(
    *,
    selected: int,
    types: Sequence[str],
    links: Sequence[str],
    conditions: Sequence[str],
    asked_for: str | None,
    engine: str | None,
    engine_label: str | None,
    model: str,
    unusable: Sequence[UnusableEngine],
    seconds: float | None,
    estimated_count: int,
    is_floor: bool,
    extra_checks: Sequence[TraceCheck] = (),
) -> SearchTrace:
    """The trace of a proposal the server has checked, from the checked pattern alone."""
    terms = [
        *(TraceTerm(kind="type", term=t) for t in sorted(set(types))),
        *(TraceTerm(kind="link", term=t) for t in sorted(set(links))),
        *(TraceTerm(kind="condition", term=t) for t in sorted(set(conditions))),
    ]
    return SearchTrace(
        asked=TraceAsked(rights=list(SEARCH_ASKED_WITH_RIGHTS), case_level=SEARCH_ASKED_AT_LEVEL),
        selected=selected,
        checks=[
            TraceCheck(check="pattern_terms", result="passed", found=len(terms)),
            *extra_checks,
        ],
        terms=terms,
        routed=TraceRouted(
            asked_for=asked_for,
            engine=engine,
            engine_label=engine_label,
            model=model,
            unusable=list(unusable),
        ),
        model_called=TraceCall(engine=engine, model=model, seconds=seconds),
        after=TraceSearchAfter(estimated_count=estimated_count, is_floor=is_floor),
        marks=[
            TraceMark(step="asked", result="passed"),
            TraceMark(step="read_from", result="passed"),
            TraceMark(step="checks", result="passed"),
            TraceMark(step="routed", result="warned" if unusable else "passed"),
            TraceMark(step="model_called", result="passed"),
            TraceMark(step="after", result="waiting"),
        ],
    )


# --- Explain the cluster (0.7.6 item S.5, ADR-098 Amendment 15) -----------------------------------

#: The AI line's route asks at Viewer, as the drawer is read (`app.py`'s
#: `explain_cluster_ai_route`, `InvestigationViewerDep`; agreed point 5).
CLUSTER_ASKED_AT_LEVEL = "viewer"


class TraceClusterAfter(BaseModel):
    """What was done to the AI line after the model replied, counted by the Conduit."""

    records_cited: int
    #: `[R-n]` the model gave for a record the cluster does not hold: dropped (AS-07).
    citations_dropped: int
    #: AS-13: sentences with no record cited, marked as the model's own words.
    sentences_unsourced: int


class ClusterTrace(BaseModel):
    """AS-17 for *Explain the cluster*: what it read (the cluster's records and matches as the
    reader may see them, counted after the store narrowed them, so a hidden one is not in either),
    its checks, the routing, the timed call and what was done after. Nothing is kept or proposed."""

    asked: TraceAsked
    records: int
    matches: int
    checks: list[TraceCheck]
    routed: TraceRouted
    model_called: TraceCall
    after: TraceClusterAfter
    marks: list[TraceMark]


def build_cluster(
    *,
    records: int,
    matches: int,
    size_used: int,
    size_limit: int,
    flagged: int,
    asked_for: str | None,
    engine: str | None,
    engine_label: str | None,
    model: str,
    unusable: Sequence[UnusableEngine],
    seconds: float | None,
    records_cited: int,
    citations_dropped: int,
    sentences_unsourced: int,
    extra_checks: Sequence[TraceCheck] = (),
) -> ClusterTrace:
    """The trace of an AI line, from the Conduit's own figures."""
    checks = [
        TraceCheck(check="size", result="passed", used=size_used, limit=size_limit),
        TraceCheck(
            check="planted_instructions", result="warned" if flagged else "passed", found=flagged
        ),
        *extra_checks,
    ]
    worst: StepResult = "warned" if any(c.result == "warned" for c in checks) else "passed"
    return ClusterTrace(
        asked=TraceAsked(rights=list(CLUSTER_ASKED_WITH_RIGHTS), case_level=CLUSTER_ASKED_AT_LEVEL),
        records=records,
        matches=matches,
        checks=checks,
        routed=TraceRouted(
            asked_for=asked_for,
            engine=engine,
            engine_label=engine_label,
            model=model,
            unusable=list(unusable),
        ),
        model_called=TraceCall(engine=engine, model=model, seconds=seconds),
        after=TraceClusterAfter(
            records_cited=records_cited,
            citations_dropped=citations_dropped,
            sentences_unsourced=sentences_unsourced,
        ),
        marks=[
            TraceMark(step="asked", result="passed"),
            TraceMark(step="read_from", result="passed"),
            TraceMark(step="checks", result=worst),
            TraceMark(step="routed", result="warned" if unusable else "passed"),
            TraceMark(step="model_called", result="passed"),
            TraceMark(
                step="after",
                result="warned" if citations_dropped or sentences_unsourced else "passed",
            ),
        ],
    )
