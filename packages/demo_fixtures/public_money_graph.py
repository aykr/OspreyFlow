"""Public money's load: the committed recipes, run in dependency order through the real engine, and
the dataset's own model they need (`public_money.py` has the data and the eight steps).

**The dataset's own model** (the data engineer's work on the Model tab, written here as data, never
a product type): a link type `APPROVED` from Person to Organisation (the grants officer approved
this
applicant's grant). A company's number is kept as the Organisation's own identifier, `org_ref`.

**Step 2's probable matches.** The three spellings of one director are three records; the resolution
engine scores them from the ontology's own rules, and the SAME_AS links it would write are written
here once, as `scripts.seed_probable_matches` writes its own (post-load resolution is off for the
pack's own demos).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from services.ingest.engine import run_recipe
from services.ingest.recipe_loader import load_recipe

from ontology.handling import load_uk_le_scheme
from ports.graph import GraphPort
from ports.media import MediaStore
from schemas.analytics import EventRecord
from schemas.dataset_model import ModelExtension
from schemas.domain import OntologySchema, Principal

from .public_money import DIRECTOR_SPELLINGS, FILES, TIP_PHONE, World, generate

FIXTURES = Path(__file__).parent
SOURCE = "public-money-fixture"
INVESTIGATION_SCOPE = "public-money-fixture"
LINK_TYPE = "APPROVED"

#: The recipes the first load runs, in order: suppliers and applicants before the register that
#: names their owners, and the accounts before the payments that find them again.
RECIPES: tuple[tuple[str, str], ...] = (
    ("applications", "public_money_applications_recipe.yaml"),
    ("suppliers", "public_money_suppliers_recipe.yaml"),
    ("register", "public_money_register_recipe.yaml"),
    ("register_restricted", "public_money_register_restricted_recipe.yaml"),
    ("declarations", "public_money_declarations_recipe.yaml"),
    ("payments", "public_money_payments_recipe.yaml"),
    ("invoices", "public_money_invoices_recipe.yaml"),
)
#: What next month's files load through (the same templates; the presenter does it in Load data).
NEXT_MONTH_RECIPES = {
    "applications_next": "public_money_applications_recipe.yaml",
    "invoices_next": "public_money_invoices_recipe.yaml",
}
TIP_RECIPE = "public_money_tip_off_recipe.yaml"


def model_extensions(version: int = 1) -> list[ModelExtension]:
    """What the dataset's own model adds, as the Model tab records it."""
    return [
        ModelExtension(
            name=LINK_TYPE,
            kind="link_type",
            added_in=version,
            from_type="Person",
            to_type="Organisation",
        ),
    ]


def tip_off_rows(world: World) -> list[dict[str, str]]:
    return [
        {
            "title": "Tip-off received 14 September 2026",
            "tip_text": world.tip_off,
            "phone": TIP_PHONE,
        }
    ]


@dataclass
class PublicMoneyResult:
    events: list[EventRecord]
    rows_loaded: dict[str, int]
    same_as_written: int


async def _run(
    recipe_file: str,
    rows: list[dict[str, str]],
    *,
    graph: GraphPort,
    ontology: OntologySchema,
    principal: Principal,
    scope: str,
    load_id_prefix: str,
    media: MediaStore | None,
) -> tuple[int, list[EventRecord]]:
    recipe = load_recipe(FIXTURES / recipe_file)
    tx = await graph.begin_transaction()
    try:
        report, events = await run_recipe(
            recipe, rows, graph=graph, ontology=ontology, tx=tx, principal=principal,
            load_id=f"{load_id_prefix}-{recipe.id}", investigation_scope=scope,
            source=f"{SOURCE}:{recipe.id}", media=media, scheme=load_uk_le_scheme(),
        )  # fmt: skip
    except Exception:
        await graph.rollback_transaction(tx)
        raise
    if report.rejections:
        await graph.rollback_transaction(tx)
        raise AssertionError(f"{recipe_file} rejected rows: {report.rejections}")
    await graph.commit_transaction(tx)
    return report.rows_read, events


async def build_public_money_graph(
    *,
    graph: GraphPort,
    ontology: OntologySchema,
    principal: Principal,
    investigation_scope: str = INVESTIGATION_SCOPE,
    load_id_prefix: str = "load-public-money",
    media: MediaStore | None = None,
    world: World | None = None,
) -> PublicMoneyResult:
    """The first load: six recipes (one transaction each, committed before the next) and the
    tip-off. `ontology` is the deployment's with the dataset's own model composed in
    (`services.api.dataset_ontology.with_extensions`). The tip-off is a document: it runs only
    when a media store is given."""
    built = world or generate()
    events: list[EventRecord] = []
    loaded: dict[str, int] = {}
    for key, recipe_file in RECIPES:
        count, made = await _run(
            recipe_file, built.rows[key], graph=graph, ontology=ontology, principal=principal,
            scope=investigation_scope, load_id_prefix=load_id_prefix, media=media,
        )  # fmt: skip
        loaded[key] = count
        events.extend(made)
    if media is not None:
        count, made = await _run(
            TIP_RECIPE, tip_off_rows(built), graph=graph, ontology=ontology, principal=principal,
            scope=investigation_scope, load_id_prefix=load_id_prefix, media=media,
        )  # fmt: skip
        loaded["tip_off"] = count
        events.extend(made)
    return PublicMoneyResult(events, loaded, 0)


async def write_probable_matches(
    graph: GraphPort, principal: Principal, *, created_by: str = "public-money-seed"
) -> int:
    """Step 2: the director's three spellings scored by the ontology's own Person rules, and the
    SAME_AS links the engine would write, written once. Returns how many links."""
    from services.resolve.same_as_writer import write_same_as_edges
    from services.resolve.trigger import _scored

    from demo_fixtures.probable_matches import person
    from ontology.handling import load_uk_le_scheme

    found = []
    for _given, family in DIRECTOR_SPELLINGS:
        node = await graph.find_node("Person", "family_name", family, principal)
        if node is None:
            raise AssertionError(f"the director {family!r} is not in the graph before step 2")
        found.append(node)
    nodes = await graph.get_nodes([n.id for n in found], principal)
    outcome = await _scored(nodes, person(), None)
    tx = await graph.begin_transaction()
    ids = await write_same_as_edges(
        graph, outcome.candidates, {n.id: n for n in nodes}, created_by=created_by, tx=tx,
        scheme=load_uk_le_scheme(),
    )  # fmt: skip
    await graph.commit_transaction(tx)
    return len(ids)


__all__ = ["FILES", "build_public_money_graph", "model_extensions", "write_probable_matches"]
