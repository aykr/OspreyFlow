"""Seeds Public money (the council counter-fraud demonstration, 0.7.7 DEMO-P, D-391) into a real
Conduit's stores, under a real investigation's scope: run through `scripts.seed_internal
public-money` (`ospreyflow demo add public-money`), inside the deployment's own network.

What lands, and which surface it feeds: the dataset's own model, version 1 live (FIBO's
accounts, and
a link type `APPROVED` the data engineer would add on the Model tab); the recipes' items and
links through the real engine (`demo_fixtures.public_money_graph`), the money as temporal
`TRANSACTED`
links whose events feed the timeline; the tip-off and the declarations as documents; and the three
spellings' probable-match links. The pack's files are written beside the dataset in the ingest
folder (`uploaded/public-money/`), so Load data lists them; next month's two wait under `incoming/`
until released. Two mid-demo commands copy files only, so the Conduit stays up:

    python -m scripts.seed_internal public-money --release-next-month
    python -m scripts.seed_internal public-money --reset-next-month

The step-6 and step-7 rules are not deployed here: the presenter makes them in the rule editor,
which
is the act (the guide's section has the settings).
"""

from __future__ import annotations

import argparse
import asyncio
import os
import shutil
import sys
from pathlib import Path
from typing import cast

import duckdb
from scripts.case_seed import (
    add_case_arguments,
    check_case_arguments,
    counting,
    record_seed_load,
    scope_for,
)
from scripts.seed_support import KNOWN_STRAY_ADVICE, report_ids_stored_twice
from services.api.config import PostgresConfig
from services.api.dataset_ontology import with_extensions
from services.api.dataset_scope import stamping
from services.api.ingest_sources import UPLOAD_SUBDIR, ingest_root
from services.api.media_store import open_media_store
from services.api.rule_evaluation import transaction_key
from services.api.target_models import PostgresTargetModelStore, core_types_of

from adapters.analytics_duckdb.adapter import AnalyticsDuckDBAdapter
from adapters.graph_arcadedb.adapter import GraphArcadeDBAdapter
from adapters.graph_arcadedb.client import ArcadeDBClient, ArcadeDBConfig
from adapters.graph_arcadedb.gremlin_literals import groovy_identifier
from adapters.graph_arcadedb.naming import physical_type_name
from demo_fixtures import public_money
from demo_fixtures.datasets import PUBLIC_MONEY
from demo_fixtures.public_money_graph import (
    build_public_money_graph,
    model_extensions,
    write_probable_matches,
)
from ontology.handling import load_uk_le_scheme
from ontology.loader import load_default_ontology
from ontology.packs import load_deployment_ontology
from ports.analytics import AnalyticsPort
from ports.graph import GraphPort
from schemas.analytics import EventFilter, EventListRequest
from schemas.dataset_model import TargetModel, TargetModelDraftInput
from schemas.deployment import PUBLIC_MONEY_UNIT
from schemas.domain import OntologySchema, Principal

MID_DEMO_STEPS = ("--release-next-month", "--reset-next-month")


class SeedRefusal(Exception):
    """A mid-demo step refused, in words, before anything was copied."""


def listed_folder(root: Path) -> Path:
    """The dataset's folder the Studio lists: `<root>/uploaded/public-money/`."""
    return root / UPLOAD_SUBDIR / PUBLIC_MONEY.id


def incoming_folder(root: Path) -> Path:
    return listed_folder(root) / public_money.INCOMING


def _next_names() -> list[str]:
    return [public_money.FILES[k] for k in public_money.NEXT_MONTH]


def release_next_month(root: Path) -> str:
    """Next month's applications and invoices from `incoming/` into the listed folder."""
    names = _next_names()
    missing = [n for n in names if not (incoming_folder(root) / n).is_file()]
    if missing:
        raise SeedRefusal(
            f"{', '.join(missing)} not at {incoming_folder(root)}: seed the dataset first "
            "(`ospreyflow demo add public-money`)"
        )
    for name in names:
        shutil.copyfile(incoming_folder(root) / name, listed_folder(root) / name)
    return f"released {' and '.join(names)} into {listed_folder(root)}"


CANNOT_UNDO = (
    "the loads of next month's files: revert each from Load data › Runs",
    "the rules the presenter made and the alerts they raised: retire the rules in Monitoring",
)


def reset_next_month(root: Path) -> str:
    """The two files removed from the listed folder; then what it cannot undo, in words."""
    lines = []
    for name in _next_names():
        held = listed_folder(root) / name
        if held.is_file():
            held.unlink()
            lines.append(f"removed {name} from {listed_folder(root)}")
        else:
            lines.append(f"{name} was not in {listed_folder(root)}")
    lines.append("It cannot undo:")
    lines.extend(f"  - {item}" for item in CANNOT_UNDO)
    return "\n".join(lines)


def run_mid_demo(step: str, root: Path) -> str:
    if step == "--release-next-month":
        return release_next_month(root)
    if step == "--reset-next-month":
        return reset_next_month(root)
    raise SeedRefusal(f"{step} is not one of {', '.join(MID_DEMO_STEPS)}")


async def make_model(seeder: Principal) -> TargetModel:
    """The dataset's own domain model, made live once as the Model tab makes a version live: a
    draft from the live version (or the core's first), FIBO and the link type `APPROVED` in it, made
    live. A live model that holds the link type already is left as it is."""
    core = load_default_ontology()
    store = await PostgresTargetModelStore.connect(
        PostgresConfig.from_env().dsn,
        core_types=core_types_of(
            [e.name for e in core.entity_types], [e.name for e in core.edge_types]
        ),
    )
    try:
        live = await store.live(PUBLIC_MONEY.id)
        if live is not None and any(
            e.name == "APPROVED" and e.retired_in is None for e in live.extensions
        ):
            return live
        modeller = seeder.model_copy(update={"datasets": [PUBLIC_MONEY.id]})
        draft = await store.open_draft(PUBLIC_MONEY.id, modeller)
        fibo = load_deployment_ontology().packs["fibo"]
        await store.save_draft(
            PUBLIC_MONEY.id,
            TargetModelDraftInput(
                packs={**dict(draft.packs), "fibo": fibo},
                reference_lists=list(draft.reference_lists),
                extensions=[*draft.extensions, *model_extensions(draft.version)],
            ),
            modeller, expected_version=draft.version, expected_revision=draft.revision,
        )  # fmt: skip
        made, _before = await store.make_live(PUBLIC_MONEY.id, draft.version, modeller)
        return made
    finally:
        await store.close()


def _parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m scripts.seed_public_money",
        description=(
            "Seeds Public money (a council's grants, suppliers, register and invoices) into a real "
            "Conduit's stores, under a real investigation's scope."
        ),
    )
    add_case_arguments(parser)
    parser.add_argument(
        "--analytics-db-path",
        default=os.environ.get(
            "ANALYTICS_DB_PATH", "../OspreyFlow_Data/_local-runtime/analytics.duckdb"
        ),
    )
    parser.add_argument(
        "--principal-id", default=os.environ.get("OSPREY_PRINCIPAL_ID", "public-money-seed-worker")
    )
    parser.add_argument("--clearance", default=os.environ.get("OSPREY_CLEARANCE", "OFFICIAL"))
    # 046: the pack's own unit, as `scripts.seed_internal` passes it.
    parser.add_argument("--org-unit", default=os.environ.get("OSPREY_ORG_UNIT", PUBLIC_MONEY_UNIT))
    parser.add_argument("--run-as", default=None, help=argparse.SUPPRESS)
    steps = parser.add_mutually_exclusive_group()
    for step in MID_DEMO_STEPS:
        steps.add_argument(step, action="store_true")
    args = parser.parse_args(argv)
    if not mid_demo_step(args):
        check_case_arguments(parser, args)
    return args


def mid_demo_step(args: argparse.Namespace) -> str | None:
    for step in MID_DEMO_STEPS:
        if getattr(args, step.lstrip("-").replace("-", "_")):
            return step
    return None


async def _event_keys(
    analytics: AnalyticsPort, principal: Principal, scope: str
) -> set[tuple[object, ...]]:
    keys: set[tuple[object, ...]] = set()
    offset = 0
    while True:
        page = await analytics.list_events(
            EventListRequest(
                filter=EventFilter(investigation_scope=scope), offset=offset, limit=200
            ),
            principal,
        )
        keys.update(transaction_key(e) for e in page.events)
        offset += len(page.events)
        if not page.events or offset >= page.total:
            return keys


async def _run(args: argparse.Namespace) -> int:
    scheme = load_uk_le_scheme()
    # The deployment's ontology, and the dataset's own model composed into it, as a Load data
    # pipeline of this dataset is checked and run against.
    principal = Principal(id=args.principal_id, clearance=args.clearance, org_unit=args.org_unit)
    model = await make_model(principal)
    ontology: OntologySchema = with_extensions(load_deployment_ontology(), model.extensions)

    database = os.environ.get("ARCADEDB_DATABASE", "ospreyflow")
    client = ArcadeDBClient(ArcadeDBConfig.from_env(database))
    await client.create_database_if_absent()
    counted = counting(GraphArcadeDBAdapter(client, scheme))
    graph = cast(GraphPort, stamping(counted, dataset=PUBLIC_MONEY.id))
    await graph.apply_schema(ontology)
    scope = await scope_for(args, seeder=principal, dataset=PUBLIC_MONEY)

    world = public_money.generate()
    media = open_media_store(profile="background")
    try:
        result = await build_public_money_graph(
            graph=graph, ontology=ontology, principal=principal, investigation_scope=scope,
            media=media, world=world,
        )  # fmt: skip
        same_as = await write_probable_matches(graph, principal)
        await report_ids_stored_twice(
            client,
            edge_types=[groovy_identifier(physical_type_name(e.name)) for e in ontology.edge_types],
            say=lambda line: print(f"{line} (whole shared graph)"),
            advice=KNOWN_STRAY_ADVICE,
        )
    finally:
        await client.aclose()

    Path(args.analytics_db_path).parent.mkdir(parents=True, exist_ok=True)
    analytics_con = duckdb.connect(args.analytics_db_path)
    try:
        from adapters.analytics_duckdb.schema import create_events_table, create_geometries_table

        create_events_table(analytics_con)
        create_geometries_table(analytics_con)
        analytics: AnalyticsPort = AnalyticsDuckDBAdapter(analytics_con, scheme)
        already = await _event_keys(analytics, principal, scope)
        new_events = [e for e in result.events if transaction_key(e) not in already]
        await analytics.load_events(new_events)
    finally:
        analytics_con.close()

    root = ingest_root()
    public_money.write_files(listed_folder(root), world)
    print(
        f"Seeded Public money: {sum(result.rows_loaded.values()):,} rows through "
        f"{len(result.rows_loaded)} recipes ({len(result.events)} timeline events), "
        f"{same_as} probable-match links for the director's spellings, under "
        f"investigation_scope={scope!r}. The files are in {listed_folder(root)}; next month's two "
        f"are under {incoming_folder(root)}."
    )
    await record_seed_load(scope, PUBLIC_MONEY, seeder=principal, graph=counted,
                           added=bool(new_events))  # fmt: skip
    return 0


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv if argv is not None else sys.argv[1:])
    step = mid_demo_step(args)
    if step is not None:
        try:
            print(run_mid_demo(step, ingest_root()))
        except SeedRefusal as refused:
            print(f"refused: {refused}", file=sys.stderr)
            return 1
        return 0
    return asyncio.run(_run(args))


if __name__ == "__main__":
    raise SystemExit(main())
