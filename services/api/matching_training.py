"""Training a dataset's probable-match weights, through the Conduit (0.7.6 item P.C;
`06_DECISIONS.md` ADR-021 Amendment 2; the owner's M2 and M3 of 17 December and Q1 to Q4 of 18
December 2026).

**Only someone who may see the whole dataset** trains, sees its record count, counts what a trained
version would change, or publishes one (M2). Judged by the graph's own access step (rule 3): the
records of the type in the dataset the person reads (their principal scoped to the dataset) must
include every one the resolution engine reads there (the service principal, scoped alike). Short of
that, refused in words, with no count.

**A second person publishes** (M3, Q3): the store's own `UPDATE` asks that the publisher is not
the trainer. Publishing queues the type's resolution job, which scores the dataset's pairs with the
trained version in the background (Q2).
"""

from __future__ import annotations

from services.resolve.training import Trained

from ontology.handling import HandlingScheme
from ports.graph import GraphPort
from schemas.domain import EntityTypeDef, Node, OntologySchema, Principal, ResolutionConfig
from schemas.matching_rules import TrainedField, TrainedLevel

from .matching_rules import MatchingRulesStore, RulesRefused, TrainedRecord

#: What a person who may not see every record is told, with no count (rule 7).
NOT_WHOLE = (
    "Training needs someone who may see every record of this type in the dataset, and some are "
    "marked above your clearance or restricted to another unit."
)


async def whole_dataset(
    graph: GraphPort,
    entity_type: str,
    dataset_id: str,
    principal: Principal,
    scheme: HandlingScheme,
) -> list[Node] | None:
    """The dataset's records of the type, read as `principal`, when they include every record the
    resolution engine reads there; `None` when some are hidden from them."""
    from services.resolve.trigger import _fetch_population, service_principal

    scoped = principal.model_copy(update={"datasets": [dataset_id]})
    read = await _fetch_population(graph, entity_type, scoped)
    theirs = [n for n in read if dataset_id in n.datasets]
    engine = service_principal(scheme).model_copy(update={"datasets": [dataset_id]})
    seen = {n.id for n in theirs}
    for node in await _fetch_population(graph, entity_type, engine):
        if dataset_id in node.datasets and node.id not in seen:
            return None
    return theirs


def typed_with(
    ontology: OntologySchema, entity_type: str, blocking: list[str], comparisons: list[str]
) -> EntityTypeDef:
    """The type with these rules: those a trained version was trained with."""
    typed = ontology.entity_type(entity_type)
    if typed is None or typed.resolution is None:
        raise RulesRefused(f"{entity_type} has no probable matches.")
    return typed.model_copy(
        update={"resolution": ResolutionConfig(blocking=blocking, comparisons=comparisons)}
    )


def record_of(trained: Trained, typed: EntityTypeDef) -> TrainedRecord:
    """A training's outcome, for the store, with the rules it was trained with."""
    assert typed.resolution is not None
    return TrainedRecord(
        model=trained.model,
        records=trained.records,
        pairs=trained.pairs,
        prior=trained.prior,
        fields=[
            TrainedField(
                name=f.name,
                levels=[TrainedLevel(label=lv.label, m=lv.m, u=lv.u) for lv in f.levels],
            )
            for f in trained.fields
        ],
        blocking=list(typed.resolution.blocking),
        comparisons=list(typed.resolution.comparisons),
    )


async def typed_with_rules(
    store: MatchingRulesStore, dataset_id: str, entity_type: str, ontology: OntologySchema
) -> EntityTypeDef:
    """The type with the dataset's current rules: its own where it has stored some, else the
    ontology's. The Conduit's own read; the route has judged the person and the store judges them
    again when the trained version is kept."""
    typed = ontology.entity_type(entity_type)
    if typed is None or typed.resolution is None:
        raise RulesRefused(f"{entity_type} has no probable matches to train.")
    for stored in await store.stored_for_type(entity_type):
        if stored.dataset_id == dataset_id and stored.version > 0:
            return typed.model_copy(
                update={
                    "resolution": ResolutionConfig(
                        blocking=list(stored.blocking), comparisons=list(stored.comparisons)
                    )
                }
            )
    return typed
