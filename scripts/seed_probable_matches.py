"""Seeds the probable-match examples (0.7.6 hand-off 009;
`packages/demo_fixtures/probable_matches.py` has what they are). Synthetic only (rule 9).

Run with Fixture Corp, the record-matching demo pack (`ospreyflow demo add fixture-corp`, through
`scripts.seed_fixture_corp`, which calls `seed_probable_matches` after its own data), or alone:

    PYTHONPATH=.:packages python -m scripts.seed_probable_matches --grant ACCOUNT=LEVEL ...

inside the deployment's network, where the stores are. What it does, each step safe to run again:

1. **The cases**: "Probable matches (synthetic demo)" and "Property seizures review (synthetic
   demo)", each reading the large dataset, and "Probable matches, small dataset (synthetic demo)",
   reading the small one (`scripts.case_seed`, as every seed makes its case).
2. **The large dataset's own domain model**, the core with the address it adds to Person (hand-off
   011; ADR-021 Amendment 3), made live once, as the Domain model screen makes a version live. No
   other dataset's model is touched.
   **Then its own probable-match rules** (ADR-021 Amendment 1), written as their editor would write
   them (Edit matching rules, scoped to the dataset), once, checked against Person as that model
   holds it.
3. **The records**, each stamped with its dataset (`stamping`), under the seed's load id.
4. **The probable matches**, as the resolution engine scores them: the large dataset's pairs by its
   own rules, the small one's by the ontology's, each link keeping where, how and with what
   (ADR-021 Amendment 1). Through `write_same_as_edges`, the engine's one write path.
5. **The two decisions**, in the first case's analyst layer, as an analyst's Resolve writes them:
   a Same as, added by one analyst and verified by a second (submitted data's two-person rule,
   R94), and a Not the same, its reason in the audit as the split route records it.

No resolution job is queued: the links are written here once, as the engine would write them.
"""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
from dataclasses import dataclass
from typing import cast

from scripts.case_seed import case_from_arguments
from services.api.config import PostgresConfig
from services.api.dataset_scope import stamping
from services.api.matching_rules import (
    PostgresMatchingRulesStore,
    StoredRules,
    with_model_properties,
)
from services.api.target_models import PostgresTargetModelStore, core_types_of
from services.resolve.same_as_writer import write_same_as_edges
from services.resolve.trigger import _scored

from adapters.graph_arcadedb.adapter import GraphArcadeDBAdapter
from adapters.graph_arcadedb.client import ArcadeDBClient, ArcadeDBConfig
from conduit_common.identity import now_utc
from demo_fixtures.datasets import (
    PROBABLE_MATCHES,
    PROBABLE_MATCHES_SECOND_CASE,
    PROBABLE_MATCHES_SMALL,
)
from demo_fixtures.probable_matches import ADDRESS_EXTENSION, RULES, World, generate, person
from ontology.handling import HandlingScheme, load_uk_le_scheme
from ontology.loader import load_default_ontology
from ports.graph import GraphPort
from schemas.dataset_model import TargetModel, TargetModelDraftInput
from schemas.domain import (
    EdgeWrite,
    Node,
    NodeWrite,
    Principal,
    Provenance,
    ProvenanceState,
    SourceRef,
)
from schemas.matching_rules import ProbableMatchRulesInput

CREATED_BY = "probable-matches-seed"
REASON = "The demo's own rules: an initial still counts, and so does the address."
LOAD_ID = "probable-matches-seed"
#: The two analysts of the confirmed Same as (synthetic ids, the demo's own).
FIRST_ANALYST = os.environ.get("OSPREY_PM_FIRST_ANALYST", "demo-analyst")
SECOND_ANALYST = os.environ.get("OSPREY_PM_SECOND_ANALYST", "demo-analyst-2")


@dataclass(frozen=True)
class Seeded:
    cases: dict[str, str]
    records: int
    links: int
    decisions: int


def _write(node: Node) -> NodeWrite:
    return NodeWrite(
        id=node.id, type=node.type, properties=node.properties, provenance=node.provenance,
        handling=node.handling, created_by=CREATED_BY, created_at=now_utc(), load_id=LOAD_ID,
    )  # fmt: skip


async def _model(seeder: Principal) -> TargetModel:
    """The large dataset's own domain model with Person's address (ADR-021 Amendment 3), made live
    once: a draft from the live version (or the core's first), the address added in the draft's
    own version, made live. A live model that holds it already is left as it is."""
    core = load_default_ontology()
    store = await PostgresTargetModelStore.connect(
        PostgresConfig.from_env().dsn,
        core_types=core_types_of([e.name for e in core.entity_types],
                                 [e.name for e in core.edge_types]),
    )  # fmt: skip
    try:
        live = await store.live(PROBABLE_MATCHES.id)
        held = [] if live is None else live.extensions
        if any(e.kind == "property" and e.on_type == "Person" and e.name == "address"
               and e.retired_in is None for e in held):  # fmt: skip
            assert live is not None
            return live
        modeller = seeder.model_copy(update={"datasets": [PROBABLE_MATCHES.id]})
        draft = await store.open_draft(PROBABLE_MATCHES.id, modeller)
        await store.save_draft(
            PROBABLE_MATCHES.id,
            TargetModelDraftInput(
                packs=dict(draft.packs), reference_lists=list(draft.reference_lists),
                extensions=[*draft.extensions,
                            ADDRESS_EXTENSION.model_copy(update={"added_in": draft.version})],
            ),
            modeller, expected_version=draft.version, expected_revision=draft.revision,
        )  # fmt: skip
        made, _before = await store.make_live(PROBABLE_MATCHES.id, draft.version, modeller)
        return made
    finally:
        await store.close()


async def _rules(seeder: Principal, model: TargetModel) -> StoredRules:
    """The large dataset's own rules, written once as their editor would (ADR-021 Amendment 1),
    over Person as its own model holds it (Amendment 3). Rules held already are kept when they are
    these; other rules (an earlier seed's, without the address) get a new version."""
    store = await PostgresMatchingRulesStore.connect(PostgresConfig.from_env().dsn)
    try:
        held = [s for s in await store.stored_for_type("Person")
                if s.dataset_id == PROBABLE_MATCHES.id and s.version > 0]  # fmt: skip
        if held and (list(held[0].blocking), list(held[0].comparisons)) == (
            RULES.blocking,
            RULES.comparisons,
        ):
            return held[0]
        editor = seeder.model_copy(
            update={"roles": ["right:edit_matching_rules"], "datasets": [PROBABLE_MATCHES.id]}
        )
        made = await store.write(
            PROBABLE_MATCHES.id, "Person",
            ProbableMatchRulesInput(blocking=RULES.blocking, comparisons=RULES.comparisons,
                                    reason=REASON),
            editor, with_model_properties(load_default_ontology(), model),
        )  # fmt: skip
        return StoredRules(PROBABLE_MATCHES.id, made.version, tuple(made.blocking),
                           tuple(made.comparisons))  # fmt: skip
    finally:
        await store.close()


async def _records_and_links(
    graph: GraphPort, nodes: list[Node], rules: StoredRules | None, scheme: HandlingScheme
) -> int:
    async def stored(entity_type: str) -> list[StoredRules]:
        return [rules] if rules is not None else []

    outcome = await _scored(nodes, person(), stored)
    tx = await graph.begin_transaction()
    await graph.upsert_nodes([_write(n) for n in nodes], tx)
    ids = await write_same_as_edges(
        graph, outcome.candidates, {n.id: n for n in nodes}, created_by=CREATED_BY, tx=tx,
        scheme=scheme,
    )  # fmt: skip
    await graph.commit_transaction(tx)
    return len(ids)


async def _decisions(
    graph: GraphPort, world: World, case_id: str, layer: str, scheme: HandlingScheme
) -> int:
    """The two decisions, as an analyst's Resolve writes them: asserted, in the case's layer."""
    from services.api.audit import AuditWriter
    from services.api.submissions import PostgresSubmissionStore

    by_id = {n.id: n for n in world.large}
    writes = [
        EdgeWrite(
            id=f"pm-decision-{d.label}", type="SAME_AS" if d.kind == "same" else "NOT_SAME_AS",
            source=d.a, target=d.b, properties={},
            provenance=Provenance(
                state=ProvenanceState.ASSERTED, first_seen=now_utc(),
                sources=[SourceRef(document_id=f"manual:{d.a}:{d.b}", locator=FIRST_ANALYST,
                                   excerpt_hash="")],
            ),
            handling=by_id[d.a].handling, created_by=FIRST_ANALYST, created_at=now_utc(),
            datasets=[layer],
        )
        for d in world.decisions
    ]  # fmt: skip
    tx = await graph.begin_transaction()
    await graph.upsert_edges(writes, tx)
    await graph.commit_transaction(tx)
    dsn = PostgresConfig.from_env().dsn
    submissions = await PostgresSubmissionStore.connect(dsn)
    audit = await AuditWriter.connect(dsn)
    try:
        for decision in world.decisions:
            item = f"pm-decision-{decision.label}"
            analyst = Principal(id=FIRST_ANALYST, clearance="OFFICIAL", org_unit="demo-unit")
            if decision.kind == "same":
                if await submissions.state_of(item) is None:
                    await submissions.add(
                        item, case_id=case_id, dataset_id=PROBABLE_MATCHES.id, by=FIRST_ANALYST,
                        handlings=[by_id[decision.a].handling],
                    )  # fmt: skip
                    await submissions.verify(item, by=SECOND_ANALYST, comment=decision.reason)
            await audit.record(
                principal=analyst,
                action="manual_link" if decision.kind == "same" else "manual_split",
                investigation_id=case_id,
                resolved_query={"node_a": decision.a, "node_b": decision.b},
                result_cardinality=1, justification=decision.reason,
            )  # fmt: skip
    finally:
        await submissions.close()
        await audit.close()
    return len(writes)


async def seed_probable_matches(
    client: ArcadeDBClient, *, seeder: Principal, grant_texts: list[str]
) -> Seeded:
    scheme = load_uk_le_scheme()
    world = generate()
    cases: dict[str, str] = {}
    for name, dataset in (
        (PROBABLE_MATCHES.case_name or "", PROBABLE_MATCHES),
        (PROBABLE_MATCHES_SECOND_CASE, PROBABLE_MATCHES),
        (PROBABLE_MATCHES_SMALL.case_name or "", PROBABLE_MATCHES_SMALL),
    ):
        made = await case_from_arguments(
            name=name, seeder=seeder, grant_texts=grant_texts, dataset=dataset
        )
        cases[name] = made.id
    model = await _model(seeder)
    rules = await _rules(seeder, model)
    adapter = GraphArcadeDBAdapter(client, scheme)
    # The records are checked against Person as the large dataset's own model holds it (with the
    # address); the small dataset's carry none, so the same schema checks both.
    await adapter.apply_schema(with_model_properties(load_default_ontology(), model))
    links = 0
    for into, nodes, own in (
        (PROBABLE_MATCHES.id, world.large, rules),
        (PROBABLE_MATCHES_SMALL.id, world.small, None),
    ):
        graph = cast(GraphPort, stamping(adapter, dataset=into))
        links += await _records_and_links(graph, nodes, own, scheme)
    from services.api.datasets import PostgresDatasetStore

    first = cases[PROBABLE_MATCHES.case_name or ""]
    datasets = await PostgresDatasetStore.connect(PostgresConfig.from_env().dsn)
    try:
        layer = await datasets.ensure_layer(
            first, unit=seeder.org_unit, created_by=seeder.id,
            case_name=PROBABLE_MATCHES.case_name,
        )  # fmt: skip
    finally:
        await datasets.close()
    graph = cast(GraphPort, stamping(adapter, dataset=layer))
    decisions = await _decisions(graph, world, first, layer, scheme)
    return Seeded(cases, len(world.large) + len(world.small), links, decisions)


def _parse(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m scripts.seed_probable_matches")
    parser.add_argument("--grant", action="append", default=[], metavar="ACCOUNT=LEVEL")
    parser.add_argument("--org-unit", default=os.environ.get("OSPREY_ORG_UNIT", "unit-1"))
    parser.add_argument("--principal-id", default=os.environ.get("OSPREY_PRINCIPAL_ID", CREATED_BY))
    return parser.parse_args(argv)


async def _run(args: argparse.Namespace) -> int:
    database = os.environ.get("ARCADEDB_DATABASE", "ospreyflow")
    client = ArcadeDBClient(ArcadeDBConfig.from_env(database))
    await client.create_database_if_absent()
    seeder = Principal(id=args.principal_id, clearance="OFFICIAL", org_unit=args.org_unit)
    try:
        seeded = await seed_probable_matches(client, seeder=seeder, grant_texts=list(args.grant))
    finally:
        await client.aclose()
    print(f"Seeded {seeded.records} synthetic people, {seeded.links} probable-match links and "
          f"{seeded.decisions} decisions, in {len(seeded.cases)} cases.")  # fmt: skip
    return 0


def main(argv: list[str] | None = None) -> int:
    return asyncio.run(_run(_parse(argv if argv is not None else sys.argv[1:])))


if __name__ == "__main__":
    raise SystemExit(main())
