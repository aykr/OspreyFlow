"""A dataset's probable-match rules, and where each probable match came from (0.7.6 item P.B;
`06_DECISIONS.md` ADR-021 Amendment 1, the owner's word of 18 December 2026).

On screen these are "Probable-match rules"; "Matching rule" stays the domain model's identity match
at load (`dataset_model.MatchingRule`). The matching library is named with its version wherever the
matching is described (the owner, 18 December 2026: "Splink" and its version, for transparency).

A rule set is per dataset and entity type: blocking and comparisons, each a call of a function in
the closed registry (`packages/ontology/resolution_functions.py`) on one of the type's own
properties, never an expression (rule 8). Versioned: every save is a new version; version 0 is the
ontology's own `resolution` block, the default where none is stored.
"""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

_Call = Annotated[str, StringConstraints(min_length=3, max_length=120)]


class ProbableMatchRulesInput(BaseModel):
    """What a holder of Edit matching rules saves for one entity type of a dataset."""

    model_config = ConfigDict(extra="forbid")

    blocking: list[_Call] = Field(min_length=1, max_length=10)
    comparisons: list[_Call] = Field(min_length=1, max_length=20)
    reason: str | None = Field(default=None, max_length=500)


class ProbableMatchRules(BaseModel):
    """One entity type's probable-match rules in a dataset, as read. `version` 0: the ontology's
    own (none stored for the dataset)."""

    dataset_id: str
    entity_type: str
    blocking: list[str]
    comparisons: list[str]
    version: int = 0
    set_by: str | None = None
    set_at: datetime | None = None
    reason: str | None = None
    #: The matching library and its version, as the screens name it: "Splink 3.9.9".
    library: str


class ProbableMatchRulesList(BaseModel):
    """Every resolvable entity type's rules in a dataset, and the registry an edit chooses from."""

    rules: list[ProbableMatchRules] = Field(default_factory=list)
    blocking_functions: list[str] = Field(default_factory=list)
    comparison_functions: list[str] = Field(default_factory=list)
    library: str


class ProbableMatchRulesSaved(BaseModel):
    """A save's answer: the new version, and the resolution job that scores the type again with
    it, in the background."""

    rules: ProbableMatchRules
    resolution_job_id: str
    words: str


class TrainedLevel(BaseModel):
    """One agreement level of a trained field: how often records that are the same thing agree so
    (m) and how often two random records do (u). The library's own estimates."""

    label: str
    m: float | None = None
    u: float | None = None


class TrainedField(BaseModel):
    name: str
    levels: list[TrainedLevel] = Field(default_factory=list)


TrainedStatus = Literal["trained", "published", "superseded"]


class TrainedVersion(BaseModel):
    """A trained version of a dataset's probable-match weights for one type (0.7.6 item P.C;
    ADR-021 Amendment 2), with its diagnostics, shown before it is published. Never the records."""

    dataset_id: str
    entity_type: str
    version: int
    status: TrainedStatus
    records: int
    pairs: int
    prior: float
    fields: list[TrainedField] = Field(default_factory=list)
    blocking: list[str]
    comparisons: list[str]
    trained_by: str
    trained_at: datetime
    published_by: str | None = None
    published_at: datetime | None = None
    library: str


class TrainingView(BaseModel):
    """A type's trained versions in a dataset, and where it stands against the floor: in words with
    the count only for a reader who may see every record of the type in the dataset (the owner's
    Q1), else without it."""

    entity_type: str
    versions: list[TrainedVersion] = Field(default_factory=list)
    min_records: int
    min_pairs: int
    floor: str
    library: str


class TrainingImpact(BaseModel):
    """What publishing a trained version would change, at the Balanced threshold, over the dataset's
    records (the owner's Q2: shown before publishing)."""

    version: int
    links_added: int
    links_removed: int
    words: str


class TrainingPublished(BaseModel):
    version: int
    resolution_job_id: str
    words: str


class MatchesUpdated(BaseModel):
    """A case's one line (the owner's Q2): when probable matches in a dataset it reads were last
    scored with newly published weights; `None` when never."""

    updated_at: datetime | None = None
    words: str | None = None


MatchedWhere = Literal["pipeline_step", "resolution_engine", "analyst"]
FieldAgreement = Literal["exactly", "partly", "not", "no value"]


class MatchedField(BaseModel):
    """One compared field of a probable match: whether the two records agreed on it, and the weight
    it gave the score. Never either record's value."""

    name: str
    agreed: FieldAgreement
    #: The field's weight in the score (log2 of its Bayes factor); `None` where not recorded.
    weight: float | None = None


class MatchProvenance(BaseModel):
    """Where, how and with what a probable-match link was made (the owner's word of 18 December
    2026), for the item's provenance (F2). Read through the graph as the reader (rule 3): a link
    they may not see, or one whose ends they may not both see, is answered as none."""

    link_id: str
    #: Where: a pipeline's fuzzy-match step at load, the resolution engine across the store, or an
    #: analyst's Resolve.
    where: MatchedWhere
    where_words: str
    #: How: the score, and each compared field.
    score: float | None = None
    fields: list[MatchedField] = Field(default_factory=list)
    #: With what: the library and version, the default or a trained version's weights, and the
    #: rules version ("the ontology's rules" or the dataset's version N).
    library: str | None = None
    weights: Literal["default", "trained"] | None = None
    trained_version: str | None = None
    rules: str | None = None
    #: The whole in words, as the panel says it.
    words: str


ALL_MODELS: list[type[BaseModel]] = [
    ProbableMatchRulesInput,
    ProbableMatchRules,
    ProbableMatchRulesList,
    ProbableMatchRulesSaved,
    MatchedField,
    MatchProvenance,
    TrainedLevel,
    TrainedField,
    TrainedVersion,
    TrainingView,
    TrainingImpact,
    TrainingPublished,
    MatchesUpdated,
]
