"""Where, how and with what a probable-match link was made (0.7.6 item P.B; the owner's word of 18
December 2026; `06_DECISIONS.md` ADR-021 Amendment 1), for the item's provenance on the right (F2).

The link is read through the graph as the reader (`GraphPort.get_edges`: the link and both its ends
must pass the access step, rule 3), so a link they may not see is answered as none, the same as one
that does not exist. What is answered is the link's own record, never either record's values:

- **where**: a pipeline's fuzzy-match step at load (its `model_version` is the staging step's), a
  pipeline's gazetteer match (its source is the geocoder's), an analyst's Resolve (asserted, by
  hand), or the resolution engine across the store;
- **how**: the score, and, where the link recorded them, each compared field: agreed exactly,
  partly, not, or no value, and its weight in the score;
- **with what**: the matching library and version, the default weights or a trained version, and
  the rules (the ontology's, or a dataset's version N).

A link made before 0.7.6 recorded no fields: it says so, from what it did record (its score and
model version), never silently (rule 2).
"""

from __future__ import annotations

import json
from typing import Any, Literal

from schemas.domain import Edge, ProvenanceState
from schemas.matching_rules import FieldAgreement, MatchedField, MatchedWhere, MatchProvenance

_WHERE_WORDS: dict[MatchedWhere, str] = {
    "pipeline_step": "Matched at load, by a pipeline's matching step",
    "resolution_engine": "Matched across the store, by the resolution engine",
    "analyst": "Linked by an analyst, with Resolve",
}


def _where(edge: Edge) -> MatchedWhere:
    sources = [s.document_id for s in edge.provenance.sources]
    version = str(edge.properties.get("model_version") or "")
    if edge.provenance.state == ProvenanceState.ASSERTED or any(
        s.startswith("manual:") for s in sources
    ):
        return "analyst"
    if "staging-fuzzy" in version or any(s.startswith("geocoder:") for s in sources):
        return "pipeline_step"
    return "resolution_engine"


def _agreement(level: Any, top: Any) -> FieldAgreement:
    if level is None or int(level) < 0:
        return "no value"
    if int(level) == 0:
        return "not"
    return "exactly" if top is not None and int(level) >= int(top) else "partly"


def _library(version: str) -> str | None:
    """ "splink-3.9.9-config-1" -> "Splink 3.9.9"."""
    parts = version.split("-")
    return f"Splink {parts[1]}" if len(parts) > 1 and parts[0] == "splink" else None


def _from_vector(raw: Any) -> list[MatchedField]:
    """019 (a′): the fields a link with no `match_provenance` compared, from its
    `comparison_vector` in its writer's own shape, with what their levels say and no weight (none
    was kept). The resolution engine before 18 December 2026 wrote `match_weight` and each field's
    `gamma_<field>` level: "not" at 0, "no value" below it, and above it "not recorded", since the
    field's top level was not kept to tell "exactly" from "partly". The ingest's fuzzy links write
    the comparisons as configured (`compare`: each a column of each table): those columns, each
    "not recorded". Any other shape, or none, gives no field."""
    try:
        vector = json.loads(raw) if isinstance(raw, str) and raw else None
    except ValueError:
        return []
    if not isinstance(vector, dict):
        return []
    named: dict[str, FieldAgreement] = {}
    compare = vector.get("compare")
    if isinstance(compare, list):
        for c in compare:
            if isinstance(c, dict) and isinstance(c.get("left"), str):
                right = c.get("right")
                name = c["left"] if right in (None, c["left"]) else f"{c['left']} and {right}"
                named.setdefault(name, "not recorded")
        return [MatchedField(name=n, agreed=named[n], weight=None) for n in named]
    for key, level in vector.items():
        if not key.startswith("gamma_") or isinstance(level, bool):
            continue
        if isinstance(level, int | float):
            named[key.removeprefix("gamma_")] = (
                "no value" if level < 0 else "not" if level == 0 else "not recorded"
            )
        else:
            named[key.removeprefix("gamma_")] = "not recorded"
    return [MatchedField(name=n, agreed=named[n], weight=None) for n in sorted(named)]


def provenance_of(edge: Edge) -> MatchProvenance:
    where = _where(edge)
    score = edge.properties.get("score")
    version = str(edge.properties.get("model_version") or "")
    raw = edge.properties.get("match_provenance")
    kept: dict[str, Any] = json.loads(raw) if isinstance(raw, str) and raw else {}
    fields = [
        MatchedField(
            name=name,
            agreed=_agreement(given.get("level"), given.get("top")),
            weight=None if given.get("weight") is None else round(float(given["weight"]), 3),
        )
        for name, given in sorted((kept.get("fields") or {}).items())
    ]
    # 019 (a′): no provenance kept: the fields its vector names, with no weight.
    from_vector = not kept and where != "analyst"
    if from_vector:
        fields = _from_vector(edge.properties.get("comparison_vector"))
    library = kept.get("library") or (None if where == "analyst" else _library(version))
    weights: Literal["default", "trained"] | None = (
        "trained" if kept.get("weights") == "trained" else None if where == "analyst" else "default"
    )
    rules = kept.get("rules")
    words = [_WHERE_WORDS[where] + "."]
    if score is not None and where != "analyst":
        words.append(f"Score {float(score):.2f}.")
    if fields:
        words.append(
            "Compared: "
            + "; ".join(
                (
                    f"{f.name}, how it compared not recorded"
                    if f.agreed == "not recorded"
                    else f"{f.name} agreed {f.agreed}"
                )
                + ("" if f.weight is None else f" (weight {f.weight:+.2f})")
                for f in fields
            )
            + "."
        )
        if from_vector:
            words.append("Each field's weight was not recorded when it was made.")
    elif where != "analyst":
        words.append("The fields it compared were not recorded when it was made.")
    if library:
        words.append(
            f"With {library}, "
            + (
                f"trained weights (version {kept.get('trained_version')})"
                if weights == "trained"
                else "default weights"
            )
            + (f", {rules}" if rules else "")
            + "."
        )
    return MatchProvenance(
        link_id=edge.id,
        where=where,
        where_words=_WHERE_WORDS[where],
        score=None if score is None else float(score),
        fields=fields,
        library=library,
        weights=weights,
        trained_version=kept.get("trained_version"),
        rules=rules,
        words=" ".join(words),
    )
