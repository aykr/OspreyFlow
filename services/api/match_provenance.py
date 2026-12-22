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
                f"{f.name} agreed {f.agreed}"
                + ("" if f.weight is None else f" (weight {f.weight:+.2f})")
                for f in fields
            )
            + "."
        )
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
