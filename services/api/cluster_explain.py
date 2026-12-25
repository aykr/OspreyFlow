"""*Explain the cluster* (0.7.6 item S.5; `06_DECISIONS.md` ADR-098 Amendment 15, approved under the
owner's D-134; the five points agreed in the build adviser's hand-off 016, D-113).

The graph's probable-match drawer shows a cluster's records, each with where it came from and how
sure the match is, then **"In plain words"**, and, when the person asks, **an AI line**, marked AI.

1. **What is read is the cluster as the reader may see it.** `WorkingSetService.cluster_as_seen` is
   the store's own read as the reader (`narrow_to_visible`, the adapter's access step): a member
   they may not see, and a link to one, are in neither its records nor its matches, so a hidden
   record is left out and not counted (rule 3). A source is named only where the store names the
   case's datasets to this reader (ADR-099 Amendment 11).
2. **The plain words are the Conduit's**, from P.B's provenance of each match (the fields compared,
   how each agreed, and their weights), never from a model, and given whether or not AI is asked.
   They hold no record's value.
3. **The AI line comes only when asked**, under every Ask safeguard: routed as Ask the case (role
   `ask`, the shared handling of what it reads, the case's datasets, ADR-136); AS-14's limit
   checked before anything is read; AS-08's `model_call` row (job `ask`, the route's
   `model_calls.attributed`); AS-12's fence and check over everything it reads; AS-07, a record it
   did not read is no source; AS-13, each sentence marked; and AS-17's trace.
4. **Never acted on and never kept** (rule 5). It changes no match and no score, and it is kept
   nowhere, so each press asks again. Confirm or *Not the same* stays the person's own.
5. **Who may ask:** `ask_model` and `investigate`, at Viewer, as the drawer is read (the routes).
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any, Literal, Protocol

from pydantic import BaseModel, Field

from ports.model import ModelPort
from schemas.domain import Node, Principal, ProvenanceState
from schemas.matching_rules import MatchProvenance
from schemas.model import ExtractionRequest

from . import ask_trace, planted
from .access import VisibilityResult
from .match_provenance import provenance_of
from .model_routing import LOCAL, LOCAL_LABEL, ModelEgressRefused, RoutedModel
from .personal_limits import PersonalLimits
from .questions import (
    QUESTIONS_MAX_CHARS,
    EngineDatasets,
    FlaggedMaterial,
    PlantedInstructionsError,
    QuestionsTooLargeError,
    canvas_label,
    egress_words,
    shared_handling,
    unusable_engines,
)
from .sentences import AnswerSentence, mark_sentences

#: The mark the AI line always carries, and its words (the prototype's).
AI_MARK = "Suggested by AI."
AI_CHECK = "Check against the records before you rely on it."

_SAME_AS = "SAME_AS"
_RECORD_CITATION = re.compile(r"\[R-(\d+)(?:\s*,\s*R-(\d+))*\]")
_RECORD_NUMBER = re.compile(r"R-(\d+)")


class ClusterReader(Protocol):
    """The store's read of a cluster as the reader (`WorkingSetService.cluster_as_seen`)."""

    async def cluster_as_seen(
        self, investigation_id: str, cluster_id: str, principal: Principal
    ) -> VisibilityResult: ...


class ClusterRecord(BaseModel):
    """One record of the cluster as the reader may see it, numbered `R-n` in the order of their
    ids. `sources`: the names of its datasets the store tells this reader, never one it does not.
    `score`: the highest score of a probable match they may see joining it to another member (none
    where only an analyst's links join it)."""

    number: int
    label: str
    node_id: str
    type: str
    name: str
    sources: list[str]
    score: float | None


class ClusterMatch(BaseModel):
    """A link between two of the reader's records: a probable match with P.B's provenance, or a
    mark that they are not the same."""

    link_id: str
    record_a: int
    record_b: int
    kind: Literal["same_as", "not_same_as"]
    provenance: MatchProvenance | None


class ClusterExplained(BaseModel):
    """`GET …/clusters/{cluster}/explained`: the records, the matches and the plain words."""

    cluster_id: str
    records: list[ClusterRecord]
    matches: list[ClusterMatch]
    plain_words: str


class ClusterAIRequest(BaseModel):
    """The engine to ask, as Ask the case takes it (ADR-135); none is the routing's own choice."""

    engine: str | None = Field(default=None, max_length=200)


class RecordCitation(BaseModel):
    """A record the AI line cites, `[R-n]`, and the item it is on the canvas."""

    number: int
    label: str
    node_id: str


class ClusterAIExplanation(BaseModel):
    """`POST …/clusters/{cluster}/explained/ai`: the AI line, marked as AI, with its sentences,
    the records it cites, any planted line named (AS-12), the engine and model, and the trace.
    Kept nowhere."""

    cluster_id: str
    mark: str = AI_MARK
    check: str = AI_CHECK
    words: str
    sentences: list[AnswerSentence]
    citations: list[RecordCitation]
    flagged: list[FlaggedMaterial]
    engine: str | None
    model: str
    trace: ask_trace.ClusterTrace


# --- the plain words ------------------------------------------------------------------------------


def _field(name: str) -> str:
    return name.replace("_", " ")


def _listed(names: Sequence[str]) -> str:
    words = [_field(n) for n in names]
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def _matches_word(n: int) -> str:
    return "match" if n == 1 else "matches"


def plain_words(records: Sequence[ClusterRecord], matches: Sequence[ClusterMatch]) -> str:
    """The drawer's "In plain words", from the matches' recorded fields, agreements and weights
    alone: no value of any record, and no model."""
    same = [m for m in matches if m.kind == "same_as" and m.provenance is not None]
    if not same:
        return "No probable match between these records is one you may see."
    out: list[str] = []
    engine = [m for m in same if m.provenance and m.provenance.where != "analyst"]
    recorded = [m for m in engine if m.provenance and m.provenance.fields]
    agreement: dict[str, list[str]] = {}
    for m in recorded:
        for f in m.provenance.fields if m.provenance else []:
            agreement.setdefault(f.name, []).append(f.agreed)
    exact = sorted(n for n, a in agreement.items() if all(x == "exactly" for x in a))
    if exact:
        out.append(
            f"The two records agree exactly on {_listed(exact)}."
            if len(records) == 2 and len(recorded) == 1
            else f"The records agree exactly on {_listed(exact)} in every match that recorded "
            "its fields."
        )
    for name in sorted(agreement):
        given = agreement[name]
        of = len(given)
        for kind, says in (
            ("partly", "agrees only in part in"),
            ("not", "differs in"),
            ("no value", "has no value to compare in"),
        ):
            k = given.count(kind)
            if k:
                out.append(f"{_field(name).capitalize()} {says} {k} of {of} {_matches_word(of)}.")
    scored = [m for m in engine if m.provenance and m.provenance.score is not None]
    if scored:
        best = max(scored, key=lambda m: (m.provenance.score or 0.0, -m.record_a, -m.record_b))  # type: ignore[union-attr]
        line = (
            f"The strongest match is R-{best.record_a} with R-{best.record_b} "
            f"(score {best.provenance.score:.2f})"  # type: ignore[union-attr]
        )
        weighted = [f for f in best.provenance.fields if f.weight is not None]  # type: ignore[union-attr]
        if weighted:
            top = max(weighted, key=lambda f: (f.weight or 0.0, f.name))
            if (top.weight or 0.0) > 0:
                line += f", where {_field(top.name)} weighs most"
        out.append(line + ".")
    older = len(engine) - len(recorded)
    if older:
        out.append(
            f"{older} {_matches_word(older)} "
            f"{'was' if older == 1 else 'were'} made before "
            f"{'its fields were' if older == 1 else 'their fields were'} recorded; only "
            f"{'its score is' if older == 1 else 'their scores are'} known."
        )
    # 019 (a′): a match whose fields came from its vector carries no weight: made before its weights
    # were kept.
    unweighted = [
        m
        for m in recorded
        if all(f.weight is None for f in m.provenance.fields)  # type: ignore[union-attr]
    ]
    if unweighted:
        n = len(unweighted)
        out.append(
            f"{n} {_matches_word(n)} {'was' if n == 1 else 'were'} made before "
            f"{'its weights were' if n == 1 else 'their weights were'} recorded; only "
            + (
                "its score and the fields it compared are"
                if n == 1
                else "their scores and the fields they compared are"
            )
            + " known."
        )
    for m in same:
        if m.provenance and m.provenance.where == "analyst":
            out.append(
                f"R-{m.record_a} and R-{m.record_b} were linked by an analyst, with Resolve."
            )
    for m in matches:
        if m.kind == "not_same_as":
            out.append(f"R-{m.record_a} and R-{m.record_b} are marked as not the same.")
    direct = {(m.record_a, m.record_b) for m in same}
    numbers = [r.number for r in records]
    for i, a in enumerate(numbers):
        for b in numbers[i + 1 :]:
            if (a, b) not in direct and (b, a) not in direct:
                out.append(
                    f"R-{a} and R-{b} are not matched directly; they are joined through another "
                    "record."
                )
    return " ".join(out)


def _sources(node: Node, names: dict[str, str]) -> list[str]:
    return [names[d] for d in node.datasets if d in names]


def explained_of(
    cluster_id: str, seen: VisibilityResult, names: dict[str, str]
) -> ClusterExplained:
    """The drawer's read, from the store's narrowed answer alone."""
    ordered = sorted(seen.nodes)
    number = {node_id: i for i, node_id in enumerate(ordered, start=1)}
    matches: list[ClusterMatch] = []
    best: dict[str, float] = {}
    for edge in sorted(
        seen.edges, key=lambda e: (number.get(e.source, 0), number.get(e.target, 0), e.id)
    ):
        if edge.source not in number or edge.target not in number:
            continue
        a, b = sorted((number[edge.source], number[edge.target]))
        same = edge.type == _SAME_AS
        matches.append(
            ClusterMatch(
                link_id=edge.id, record_a=a, record_b=b,
                kind="same_as" if same else "not_same_as",
                provenance=provenance_of(edge) if same else None,
            )
        )  # fmt: skip
        score = edge.properties.get("score")
        if same and score is not None and edge.provenance.state != ProvenanceState.ASSERTED:
            for end in (edge.source, edge.target):
                best[end] = max(best.get(end, 0.0), float(score))
    records = [
        ClusterRecord(
            number=number[node_id], label=f"R-{number[node_id]}", node_id=node_id,
            type=seen.nodes[node_id].type, name=canvas_label(seen.nodes[node_id]),
            sources=_sources(seen.nodes[node_id], names), score=best.get(node_id),
        )
        for node_id in ordered
    ]  # fmt: skip
    return ClusterExplained(
        cluster_id=cluster_id, records=records, matches=matches,
        plain_words=plain_words(records, matches),
    )  # fmt: skip


# --- the AI line ----------------------------------------------------------------------------------

_INSTRUCTIONS = (
    "You are helping an analyst understand why the records below were grouped as probably the "
    "same entity, and how strong each link is. Use only the material: the records, the matches "
    "between them (the fields each compared and how they agreed) and the plain words already shown "
    "to the analyst. Say which link is strongest and which is weakest, and why, in two to four "
    "short sentences. Do not decide whether they are the same; say what the analyst should check. "
    "After each sentence cite the records it rests on, as [R-n]."
)


def _schema() -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            "answer": {"type": "string"},
            "records_cited": {"type": "array", "items": {"type": "integer"}},
        },
        "required": ["answer", "records_cited"],
    }


def _value(value: Any) -> str:
    return value if isinstance(value, str) else str(value)


def _record_text(record: ClusterRecord, node: Node) -> str:
    lines = [f"[R-{record.number}] {record.type}: {record.name}"]
    if record.sources:
        lines.append(f"  From: {', '.join(record.sources)}")
    if record.score is not None:
        lines.append(f"  Strongest match score: {record.score:.2f}")
    for key in sorted(node.properties):
        lines.append(f"  {key}: {_value(node.properties[key])}")
    return "\n".join(lines)


def _signs_of(text: str, node: Node) -> tuple[planted.Sign, ...]:
    """AS-12 over a record as it is sent, and over each of its values on its own: a value is
    sent after its key, so a line it begins (a role marker, say) would not begin a line there."""
    found = list(planted.signs(text))
    for value in node.properties.values():
        for sign in planted.signs(_value(value)):
            if sign not in found:
                found.append(sign)
    return tuple(found)


def _match_text(match: ClusterMatch) -> str:
    if match.kind == "not_same_as":
        return f"[R-{match.record_a}] with [R-{match.record_b}]: marked as not the same."
    words = match.provenance.words if match.provenance is not None else ""
    return f"[R-{match.record_a}] with [R-{match.record_b}]: {words}"


class ClusterExplainer:
    """The drawer's two reads. Holds no store: the AI line is kept nowhere (rule 5)."""

    def __init__(
        self,
        clusters: ClusterReader,
        model: ModelPort,
        datasets: EngineDatasets,
        *,
        default_model: str,
        limits: PersonalLimits,
        planted_policy: planted.PlantedPolicy = "notice",
    ) -> None:
        self._clusters = clusters
        self._model = model
        self._datasets = datasets
        self._default_model = default_model
        self._limits = limits
        self._planted_policy = planted_policy

    async def _read(
        self, investigation_id: str, cluster_id: str, principal: Principal
    ) -> tuple[ClusterExplained, VisibilityResult]:
        seen = await self._clusters.cluster_as_seen(investigation_id, cluster_id, principal)
        named = await self._datasets.of_case(investigation_id, principal)
        names = {d.id: d.name for d in named}
        return explained_of(cluster_id, seen, names), seen

    async def explained(
        self, investigation_id: str, cluster_id: str, principal: Principal
    ) -> ClusterExplained:
        explained, _ = await self._read(investigation_id, cluster_id, principal)
        return explained

    async def explain_with_ai(
        self,
        investigation_id: str,
        cluster_id: str,
        principal: Principal,
        *,
        engine: str | None,
    ) -> ClusterAIExplanation:
        # AS-14: past the asker's limit, refused before anything is read or sent.
        standing = await self._limits.check(principal.id)
        explained, seen = await self._read(investigation_id, cluster_id, principal)
        records = explained.records
        record_texts = [_record_text(r, seen.nodes[r.node_id]) for r in records]
        # AS-12: everything the model reads is checked, each record as it is sent.
        flagged = [
            FlaggedMaterial(node_ids=[r.node_id], title=f"[R-{r.number}] {r.name}",
                            signs=list(found))
            for r, text in zip(records, record_texts, strict=True)
            if (found := _signs_of(text, seen.nodes[r.node_id]))
        ]  # fmt: skip
        if flagged and self._planted_policy == "refuse":
            raise PlantedInstructionsError(flagged)
        material = (
            "Records:\n" + "\n\n".join(record_texts)
            + "\n\nMatches:\n" + "\n".join(_match_text(m) for m in explained.matches)
            + f"\n\nIn plain words (already shown):\n{explained.plain_words}"
        )  # fmt: skip
        # AS-05: one budget, refused whole, never cut (rule 2).
        if len(material) > QUESTIONS_MAX_CHARS:
            raise QuestionsTooLargeError(
                len(material), QUESTIONS_MAX_CHARS, documents_chars=len(material)
            )
        handling = shared_handling([seen.nodes[r.node_id].handling for r in records])
        routing = self._model if isinstance(self._model, RoutedModel) else None
        unusable = (
            await unusable_engines(
                self._datasets, investigation_id, principal, routing.routes, handling
            )
            if routing is not None
            else []
        )
        started = ask_trace._clock()
        try:
            result = await self._model.extract(
                ExtractionRequest(
                    document_id=f"clusters:{investigation_id}",
                    text=(
                        f"{planted.MATERIAL_INSTRUCTIONS}\n\n{_INSTRUCTIONS}\n\n"
                        f"{planted.fenced(material)}\n\n"
                        "Question: Why are these records grouped, and how strong is each link?"
                    ),
                    json_schema=_schema(),
                    model=self._default_model,
                    # As Ask the case (ADR-135 Amendment 16; ADR-136): Ask's role, the shared
                    # handling of what it reads, and the case's datasets.
                    role="ask",
                    handling=handling,
                    engine=engine,
                    datasets=await self._datasets.ids_of_case(investigation_id),
                )
            )
        except ModelEgressRefused as refused:
            raise await egress_words(self._datasets, investigation_id, principal, refused) from None
        seconds = ask_trace._clock() - started
        answer = str(result.data.get("answer") or "").strip()
        listed = result.data.get("records_cited")
        asked_for: list[int] = []
        for m in _RECORD_CITATION.finditer(answer):
            asked_for += [int(n) for n in _RECORD_NUMBER.findall(m.group(0))]
        asked_for += [
            n for n in (listed if isinstance(listed, list) else [])
            if isinstance(n, int) and not isinstance(n, bool)
        ]  # fmt: skip
        asked_for = list(dict.fromkeys(asked_for))
        held = {r.number: r for r in records}
        citations = [
            RecordCitation(number=n, label=f"[R-{n}]", node_id=held[n].node_id)
            for n in sorted(asked_for)
            if n in held
        ]
        answer = _strip_unheld(answer, set(held))
        sentences = mark_sentences(answer)
        trace = ask_trace.build_cluster(
            records=len(records),
            matches=len(explained.matches),
            size_used=len(material),
            size_limit=QUESTIONS_MAX_CHARS,
            flagged=len(flagged),
            asked_for=engine,
            engine=result.engine,
            engine_label=(
                LOCAL_LABEL
                if result.engine in (None, LOCAL)
                else routing.routes.engines[result.engine].label
                if routing is not None and result.engine in routing.routes.engines
                else result.engine
            ),
            model=result.model,
            unusable=[u for u in unusable if u.name != result.engine],
            seconds=seconds,
            records_cited=len(citations),
            citations_dropped=len(asked_for) - len(citations),
            sentences_unsourced=sum(1 for s in sentences if not s.sourced),
            # AS-14 joined to AS-17: "Your limit: N of M this hour", this question counted.
            extra_checks=[standing.trace_check()],
        )
        return ClusterAIExplanation(
            cluster_id=cluster_id, words=answer, sentences=sentences, citations=citations,
            flagged=flagged, engine=result.engine, model=result.model, trace=trace,
        )  # fmt: skip


def _strip_unheld(answer: str, held: set[int]) -> str:
    """AS-07: an `[R-n]` for a record the cluster does not hold is no source. A bracket citing
    several keeps those held; one with none held goes, with the space before it."""

    def keep(m: re.Match[str]) -> str:
        kept = [n for n in _RECORD_NUMBER.findall(m.group(0)) if int(n) in held]
        if not kept:
            return ""
        return f"{m.group(1)}[{', '.join(f'R-{n}' for n in kept)}]"

    return re.sub(r"(\s?)\[R-\d+(?:\s*,\s*R-\d+)*\]", keep, answer)


__all__: Sequence[str] = (
    "AI_CHECK",
    "AI_MARK",
    "ClusterAIExplanation",
    "ClusterAIRequest",
    "ClusterExplained",
    "ClusterExplainer",
    "ClusterMatch",
    "ClusterRecord",
    "RecordCitation",
    "explained_of",
    "plain_words",
)
