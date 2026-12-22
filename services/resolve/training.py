"""Training a dataset's probable-match weights (0.7.6 item P.C; `06_DECISIONS.md` ADR-021 Amendment
2, which supersedes the addendum of 18 September 2026, "no m/u training").

Pure with respect to the graph, as `resolver.py` is: `Node`s in, a trained model out. The library's
own estimation, at the pinned 3.9.9 (seat 2's P.C proof of 18 December 2026):

1. the prior, from a strict deterministic rule (every compared field equal);
2. u, by random sampling (seeded, so a training is repeatable);
3. m, by expectation-maximisation, once per blocking rule.

**The floor** (the owner's Q1): 500 records of the type in the dataset and 10,000 compared pairs,
below which training is refused in words, saying how many there are of how many needed (told only
to a person who may see every record, which the caller judges first).

`impact` counts the links a trained version would add and take away at the Balanced threshold
(0.95) over the same records, against the default weights: what the publisher is shown before
publishing (Q2).
"""

from __future__ import annotations

import json
import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from splink import Linker
from splink.backends.duckdb import DuckDBAPI

from schemas.domain import EntityTypeDef, Node

from . import duckdb_setup
from .resolver import _nodes_to_dataframe
from .splink_config import blocking_columns, build_settings, comparison_columns

#: The owner's Q1: a fixed floor, shown to the data engineer and the admin.
MIN_RECORDS = 500
MIN_PAIRS = 10_000
#: `01_DOMAIN_MODEL.md` §4's Balanced detent: the threshold the impact is counted at.
BALANCED = 0.95
_SEED = 76


class TrainingRefused(ValueError):
    """Training that cannot be done, in words."""


@dataclass(frozen=True)
class LevelEstimate:
    label: str
    m: float | None
    u: float | None


@dataclass(frozen=True)
class FieldEstimate:
    """One compared field's trained levels: what the publisher reads before publishing."""

    name: str
    levels: list[LevelEstimate] = field(default_factory=list)


@dataclass(frozen=True)
class Trained:
    model: dict[str, Any]
    records: int
    pairs: int
    prior: float
    fields: list[FieldEstimate]


def floor_words(records: int, pairs: int | None = None) -> str:
    """ "This dataset has 212 of the 500 records needed", and the pairs where they are short."""
    said = []
    if records < MIN_RECORDS:
        said.append(f"This dataset has {records} of the {MIN_RECORDS} records needed to train.")
    if pairs is not None and pairs < MIN_PAIRS:
        said.append(f"Its records give {pairs} compared pairs of the {MIN_PAIRS} needed to train.")
    return " ".join(said)


def _frame(nodes: Sequence[Node], entity_type: EntityTypeDef) -> Any:
    columns = list(
        dict.fromkeys([*blocking_columns(entity_type), *comparison_columns(entity_type)])
    )
    types = {p.name: p.type for p in entity_type.properties}
    frame, _skipped = _nodes_to_dataframe(nodes, columns, types)
    return frame


def _predicted(frame: Any, settings: dict[str, Any] | str) -> set[frozenset[str]]:
    con = duckdb_setup.new_connection()
    try:
        linker = Linker(DuckDBAPI(connection=con).register(frame), settings)
        rows = linker.inference.predict(threshold_match_probability=BALANCED).as_pandas_dataframe()
        return {frozenset((r.unique_id_l, r.unique_id_r)) for r in rows.itertuples()}
    finally:
        con.close()


def train(nodes: Sequence[Node], entity_type: EntityTypeDef) -> Trained:
    """The type's weights trained on these records, with the type's rules (`resolution`, the
    dataset's own where it has them). Refused in words below the floor, or where the library
    cannot estimate them (a rule set whose every comparison is also blocked on, say)."""
    if len(nodes) < MIN_RECORDS:
        raise TrainingRefused(floor_words(len(nodes)))
    frame = _frame(nodes, entity_type)
    settings = build_settings(entity_type)
    con = duckdb_setup.new_connection()
    try:
        linker = Linker(DuckDBAPI(connection=con).register(frame), settings)
        pairs = len(linker.inference.predict().as_pandas_dataframe())
        if pairs < MIN_PAIRS:
            raise TrainingRefused(floor_words(len(nodes), pairs))
        columns = comparison_columns(entity_type)
        strict = " and ".join(f"l.{c} = r.{c}" for c in columns)
        try:
            linker.training.estimate_probability_two_random_records_match([strict], recall=0.7)
            prior = float(linker._settings_obj._probability_two_random_records_match)  # noqa: SLF001
            if not math.isfinite(prior) or prior <= 0:
                raise TrainingRefused(
                    "No two records of this type in the dataset agree on every compared field, so "
                    "how often two records are the same thing cannot be estimated. Training needs "
                    "some records that are plainly the same."
                )
            linker.training.estimate_u_using_random_sampling(max_pairs=200_000, seed=_SEED)
            for rule in settings["blocking_rules_to_generate_predictions"]:
                sql = rule if isinstance(rule, str) else rule["blocking_rule"]
                linker.training.estimate_parameters_using_expectation_maximisation(sql)
        except TrainingRefused:
            raise
        except Exception as failed:  # noqa: BLE001 - the library's own refusal, said in words
            raise TrainingRefused(
                "The matching library could not estimate weights with these rules: "
                f"{type(failed).__name__}. Compare at least one field that no rule blocks on."
            ) from failed
        model = linker.misc.save_model_to_json()
    finally:
        con.close()
    return Trained(
        model=json.loads(json.dumps(model, default=str)),
        records=len(nodes),
        pairs=pairs,
        prior=float(model.get("probability_two_random_records_match") or 0.0),
        fields=_estimates(model),
    )


def _estimates(model: dict[str, Any]) -> list[FieldEstimate]:
    found: list[FieldEstimate] = []
    for comparison in model.get("comparisons", []):
        levels = [
            LevelEstimate(
                label=str(level.get("label_for_charts") or level.get("sql_condition")),
                m=_finite(level.get("m_probability")),
                u=_finite(level.get("u_probability")),
            )
            for level in comparison.get("comparison_levels", [])
            if not level.get("is_null_level")
        ]
        found.append(FieldEstimate(name=str(comparison.get("output_column_name")), levels=levels))
    return found


def _finite(value: Any) -> float | None:
    return float(value) if isinstance(value, int | float) and math.isfinite(value) else None


def impact(
    nodes: Sequence[Node], entity_type: EntityTypeDef, model: dict[str, Any]
) -> tuple[int, int]:
    """The links the trained model would add and take away at Balanced, against the default
    weights, over these records."""
    frame = _frame(nodes, entity_type)
    before = _predicted(frame, build_settings(entity_type))
    after = _predicted(frame, model)
    return len(after - before), len(before - after)
