"""The Ask safeguards' assurance report (0.7.6 item 4.3; `06_DECISIONS.md` ADR-158 Amendment 5; the
owner's ruling of 18 December 2026: "Holders of the Ask watch right make the report; names are
left out unless asked; it is JSON only, and the Admin page draws and prints it").

A report for a period, for the organisation's assurers (the Ask concept, section 3.4; the safeguards
concept, section 11): the register with each safeguard's state in this deployment, what each did in
the period as counts, the models that answered, the watch's alerts, the people only when asked, and
what the safeguards do not do (the safeguards concept, section 9, worded as there).

**Counts across cases only** (rule 7 as `/v1/admin/models/usage` reads it): every figure is the
watch store's own SQL over `audit_log` and its own tables (`ask_watch.PeriodFigures`); no case id,
no question id and no question's or answer's words are in the report. With names not asked, no
person, account id or name is in it either; the people are not even read.

**The register is extensible in one place.** Each row is a `Safeguard`: its id, name, one-line
statement and the reader of its state from the deployment (`Deployment`). AS-14, AS-17, AS-18 and
AS-19 are built as other work; each joins `REGISTER` with its own row and reader (and, where its
reader needs one, a field of `Deployment`) at the combining merge. None is listed here before then.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime

from pydantic import BaseModel

from schemas.domain import Principal

from .ask_watch import AskWatchStore, Watch, WatchSetting
from .planted import PlantedPolicy

# --- each safeguard's state ----------------------------------------------------------------------


class SafeguardState(BaseModel):
    """A safeguard's state in this deployment, in words and, where a deployment sets it, as values:
    `fixed` is a safeguard that is always on and that no deployment can change."""

    fixed: bool
    says: str
    #: AS-12: what a flagged document does, answered with a notice or the question refused.
    policy: PlantedPolicy | None = None
    #: AS-15: the watches that are on, by name.
    watches_on: list[Watch] | None = None
    #: AS-16: whether anyone who can sign in holds `watch_ask`; `None` when it could not be read.
    held: bool | None = None


@dataclass(frozen=True)
class Deployment:
    """What the state readers read, gathered once for a report."""

    planted_policy: PlantedPolicy
    watches: list[WatchSetting]
    #: `None`: the people directory could not be read.
    held: bool | None


@dataclass(frozen=True)
class Safeguard:
    id: str
    name: str
    statement: str
    state: Callable[[Deployment], SafeguardState]


def _always_on(_: Deployment) -> SafeguardState:
    return SafeguardState(fixed=True, says="Always on.")


def _planted(d: Deployment) -> SafeguardState:
    says = {
        "notice": "On. A question that reads a flagged document is answered with a notice "
        "naming it.",
        "refuse": "On. A question that reads a flagged document is refused, and nothing is "
        "sent.",
    }[d.planted_policy]
    return SafeguardState(fixed=False, says=says, policy=d.planted_policy)


_WATCH_WORDS = {
    Watch.VOLUME: "volume", Watch.BREADTH: "breadth", Watch.REFUSALS: "refusals",
    Watch.FLAGGED_MATERIAL: "flagged material", Watch.LISTED_WORD: "listed word",
    Watch.HOSTED_USE: "hosted use",
}  # fmt: skip


def _watches(d: Deployment) -> SafeguardState:
    on = [s.watch for s in d.watches if s.active]
    if not on:
        says = f"No watch is on (0 of {len(d.watches)})."
    else:
        names = ", ".join(_WATCH_WORDS[w] for w in on)
        says = f"{len(on)} of {len(d.watches)} watch{'' if len(on) == 1 else 'es'} on: {names}."
    return SafeguardState(fixed=False, says=says, watches_on=on)


def _held(d: Deployment) -> SafeguardState:
    if d.held is None:
        says = "Not known: the people directory could not be read."
    elif d.held:
        says = "The Ask watch right is held."
    else:
        says = "The Ask watch right is held by nobody: the watch's alerts are not read."
    return SafeguardState(fixed=False, says=says, held=d.held)


#: The register (the safeguards concept, section 4), the safeguards this build has, in order.
REGISTER: tuple[Safeguard, ...] = (
    Safeguard(
        "AS-01", "Reader's eyes only",
        "The model is sent only what the person asking may see.", _always_on,
    ),
    Safeguard(
        "AS-02", "No hands",
        "The model cannot search, write to a case or send anything; it proposes, and a person "
        "decides.", _always_on,
    ),
    Safeguard(
        "AS-03", "Vocabulary only",
        "For a search the model is given only the case's types, links and property names; "
        "anything outside is refused.", _always_on,
    ),
    Safeguard(
        "AS-04", "No identifiers",
        "The model never sees a node id, a link id, a graph query or a source identifier.",
        _always_on,
    ),
    Safeguard(
        "AS-05", "Whole or refused",
        "Material too large for the model is refused by name and size, never cut.", _always_on,
    ),
    Safeguard(
        "AS-06", "Local unless allowed",
        "A hosted engine is asked only when the handling and every dataset of the case allow it; "
        "otherwise the local model answers.", _always_on,
    ),
    Safeguard(
        "AS-07", "Sources must exist",
        "A source number the model was never given is dropped and counted.", _always_on,
    ),
    Safeguard(
        "AS-08", "Every call recorded",
        "Each model call writes one audit row; if it cannot be written, no answer is given.",
        _always_on,
    ),
    Safeguard(
        "AS-09", "Right and level",
        "Asking needs the right to ask the model and Editor level on the case.", _always_on,
    ),
    Safeguard(
        "AS-10", "Plain text only",
        "An answer is drawn as text; a link, image or script in it is never fetched or run.",
        _always_on,
    ),
    Safeguard(
        "AS-11", "Engine limits",
        "Each engine has a rate and a token budget, applied by the gateway.", _always_on,
    ),
    Safeguard(
        "AS-12", "Material is data",
        "Documents are passed inside a marked fence and checked for planted instructions; a match "
        "is recorded and the answer carries a notice, or the question is refused.", _planted,
    ),
    Safeguard(
        "AS-13", "Unsourced sentences marked",
        "Any sentence of an answer with no source number is marked as the model's own words.",
        _always_on,
    ),
    Safeguard(
        "AS-15", "Ask watch",
        "Watches read the audit rows and the word list's matches and raise an alert in Admin when "
        "a threshold is passed.", _watches,
    ),
    Safeguard(
        "AS-16", "The watch is itself controlled",
        "Only a holder of the Ask watch right sees alerts and per-person counts; nobody closes an "
        "alert about themselves.", _held,
    ),
)  # fmt: skip


class RegisterRow(BaseModel):
    id: str
    name: str
    statement: str
    state: SafeguardState


def register(deployment: Deployment) -> list[RegisterRow]:
    return [
        RegisterRow(id=s.id, name=s.name, statement=s.statement, state=s.state(deployment))
        for s in REGISTER
    ]


# --- what the safeguards do not do (the safeguards concept, section 9, worded as there) -----------


class Limit(BaseModel):
    title: str
    words: str


DOES_NOT_DO: tuple[Limit, ...] = (
    Limit(title="They do not make an answer correct.",
          words="A local model can misread a document it was properly given. AS-07 and AS-13 show "
                "the reader what is sourced; the reader still checks the source."),
    Limit(title="AS-12 lowers the risk from planted instructions and does not remove it.",
          words="A pattern check can be evaded by careful wording, and a fence is advice to the "
                "model. The lasting protection is AS-02: whatever a document persuades the model "
                "to say, the model can do nothing, and a person decides."),
    Limit(title="The Ask watch sees patterns after the event.",
          words="It tells a person; it does not stop a question, apart from the personal limit."),
    Limit(title="A word list catches listed words.",
          words="It does not understand meaning, and a match in an answer may only repeat what a "
                "document says."),
    Limit(title="Model quality is measured only for Ask to search today",
          words="(the golden set of ADR-129). Ask the case has no measured floor. That is a gap "
                "this proposal does not close."),
)  # fmt: skip


# --- the report ----------------------------------------------------------------------------------


class AssuranceActivity(BaseModel):
    """What the safeguards did in the period, counted across every person and case."""

    #: AS-08: Ask calls (Ask the case, its revisions, Ask to search) answered, and refused.
    ask_answered: int
    ask_refused: int
    #: AS-12: questions that read flagged material and were answered with a notice; and refused.
    flagged_answered: int
    flagged_refused: int
    #: Revisions of an answer (ADR-098 Amendment 12), each kept beside the one it revises.
    revisions: int
    #: AS-06: Ask calls answered by a hosted engine.
    hosted_answers: int
    #: AS-15: listed words found in questions and in answers (kept only while that watch is on).
    words_in_questions: int
    words_in_answers: int


class ModelUsed(BaseModel):
    engine: str | None
    model: str | None
    answered: int


class WatchAlerts(BaseModel):
    """Alerts raised in the period by one watch, and of those, how many are closed and still open
    when the report is made."""

    watch: Watch
    raised: int
    closed: int
    open: int


class WatchCount(BaseModel):
    watch: Watch
    alerts: int


class PersonAlerts(BaseModel):
    """Only when names are asked: a person alerts in the period were about, by account id and
    display name (none when the directory has none), with their alerts by watch."""

    person: str
    name: str | None
    alerts: list[WatchCount]


class AssuranceReport(BaseModel):
    """The report, JSON only; the Admin page draws and prints it."""

    start: date
    end: date
    made_at: datetime
    names: bool
    safeguards: list[RegisterRow]
    activity: AssuranceActivity
    models: list[ModelUsed]
    alerts: list[WatchAlerts]
    #: `None` unless names were asked.
    people: list[PersonAlerts] | None
    does_not_do: list[Limit]


async def make_report(
    store: AskWatchStore,
    deployment: Deployment,
    start: date,
    end: date,
    *,
    reader: Principal,
    names: bool,
    display_names: Callable[[Iterable[str]], Awaitable[dict[str, str]]],
) -> AssuranceReport:
    """The report for whole UTC days `start` to `end`, made for `reader`, whom the store refuses
    without `watch_ask` (`ask_watch.holder`). The people are read only when names are asked; a
    period backwards or too long is the store's refusal (`WatchValueRefused`)."""
    f = await store.period_figures(start, end, reader=reader)
    people: list[PersonAlerts] | None = None
    if names:
        counted = await store.period_people(start, end, reader=reader)
        ids = sorted({p for p, _, _ in counted})
        known = await display_names(ids) if ids else {}
        people = [
            PersonAlerts(person=p, name=known.get(p),
                         alerts=[WatchCount(watch=w, alerts=n) for q, w, n in counted if q == p])
            for p in ids
        ]  # fmt: skip
    return AssuranceReport(
        start=start, end=end, made_at=datetime.now(UTC), names=names,
        safeguards=register(deployment),
        activity=AssuranceActivity(
            ask_answered=f.answered, ask_refused=f.refused, flagged_answered=f.flagged_answered,
            flagged_refused=f.flagged_refused, revisions=f.revisions, hosted_answers=f.hosted,
            words_in_questions=f.words_question, words_in_answers=f.words_answer,
        ),
        models=[ModelUsed(engine=e, model=m, answered=n) for e, m, n in f.models],
        alerts=[
            WatchAlerts(watch=w, raised=r, closed=c, open=r - c)
            for w in Watch for r, c in [f.alerts.get(w, (0, 0))]
        ],
        people=people,
        does_not_do=list(DOES_NOT_DO),
    )  # fmt: skip
