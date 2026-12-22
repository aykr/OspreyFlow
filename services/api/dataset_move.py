"""Moving a dataset to another unit, in Postgres (0.7.6 item 5.2; the owner's agreement D-130 of
18 December 2026, answers 8 and 9; `06_DECISIONS.md` ADR-145 Amendment 27).

A dataset belongs to one unit, and so do the cases that read it (ADR-143 Amendment 9), their analyst
layers and its home case: moved, all of them move to the new unit, and **every record of theirs that
carries the old unit is rewritten to the new one** (D-130 answer 8), here for Postgres, in one
transaction: the dataset's own rows (loads, held rows, pipelines, runs, sources, submission rows,
extraction candidates and their documents' texts, promotions with their matches, copies and overdue
alerts) and its cases' (assessments, gaps, assumptions, link-type proposals, sites, dossier entries,
questions' cited events). Only a value that is the old unit is rewritten;
another unit's (a record another unit originated, say) is left as it is. A record's `originator`,
the unit that produced it, is kept: it is the record's history (`5.2_size_question.md`, question 1).
The graph store, the analytics store and the search index are rewritten by their own ports, after
this.

A dataset in a composite does not move alone: a composite reads datasets of one unit (5.1), so it is
refused in words (`DatasetInAComposite`) until it is taken out; a composite itself is refused too
(`composite_not_movable`): it moves only by being taken apart first (D-142). Who may move one
(`manage_organisation`), the preview and the confirmation are the route's.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import asyncpg


class DatasetNotMovable(Exception):
    def __init__(self, error: str, words: str) -> None:
        super().__init__(words)
        self.error = error
        self.words = words


class DatasetInAComposite(DatasetNotMovable):
    pass


@dataclass(frozen=True)
class DatasetMoveScope:
    """What a move touches, read before it (the preview) and again inside it."""

    dataset_id: str
    unit_before: str
    cases: tuple[str, ...]
    layers: tuple[str, ...]


#: Each table's rewrite of a unit column: `(table, column, scope)`, the scope a `WHERE` over `$1`
#: (the dataset), `$4` (its cases) and `$5` (its layers); `$2` is the new unit and `$3` the old. A
#: table or column not kept here is passed over.
_COLUMNS: tuple[tuple[str, str, str], ...] = (
    ("datasets", "owning_unit", "id = $1 OR id = ANY($5::text[])"),
    ("investigations", "owning_unit", "id = ANY($4::text[])"),
    ("dataset_loads", "owning_unit", "dataset_id = $1"),
    ("held_rows", "owning_unit", "dataset_id = $1"),
    ("studio_recipes", "owning_unit", "dataset_id = $1"),
    ("recipe_runs", "owning_unit", "dataset_id = $1"),
    ("extraction_candidates", "owning_unit", "dataset_id = $1"),
    (
        "document_texts",
        "owning_unit",
        "document_id IN (SELECT c.document_id FROM extraction_candidates c "
        "WHERE c.dataset_id = $1)",
    ),
    ("judgements", "owning_unit", "investigation_id = ANY($4::text[])"),
    ("intelligence_gaps", "owning_unit", "investigation_id = ANY($4::text[])"),
    ("assumptions", "owning_unit", "investigation_id = ANY($4::text[])"),
    ("link_type_proposals", "owning_unit", "investigation_id = ANY($4::text[]) OR dataset_id = $1"),
    ("sites", "owning_unit", "investigation_id = ANY($4::text[])"),
    ("promotions", "unit", "dataset_id = $1"),
    ("promotion_overdue_alerts", "dataset_unit", "dataset_id = $1"),
)

#: An alert raised in one of the dataset's cases, or on the dataset itself.
_ALERTED = "investigation_id = ANY($4::text[]) OR dataset_id = $1"

#: A promotion into the dataset, as a row of a promotion's own table names it.
_PROMOTED = "promotion_id IN (SELECT p.id FROM promotions p WHERE p.dataset_id = $1)"

#: A JSONB handling object's `owning_unit`, rewritten where it is the old unit.
_HANDLING_OBJECTS: tuple[tuple[str, str, str], ...] = (
    ("ingest_sources", "handling", "dataset_id = $1"),
    ("held_rows", "handling", "dataset_id = $1"),
    ("recipe_runs", "source_handling", "dataset_id = $1"),
    ("promotion_matches", "handling", _PROMOTED),
    ("promotion_copies", "handling", _PROMOTED),
    # Kept as JSON text: read as JSON, written back as its text.
    ("extraction_candidates", "handling", "dataset_id = $1"),
)

#: A JSONB array of handlings, each element's `owning_unit` rewritten where it is the old unit.
_HANDLING_ARRAYS: tuple[tuple[str, str, str], ...] = (
    ("submission_states", "handlings", "dataset_id = $1"),
    ("recipe_runs", "row_markings", "dataset_id = $1"),
    ("case_questions", "event_handlings", "investigation_id = ANY($4::text[])"),
    # Kept as JSON text.
    ("alerts", "handlings", _ALERTED),
)

#: Every statement names all five arguments, as asyncpg requires of a statement given them.
_ALL_ARGS = " AND $1::text IS NOT NULL AND $4::text[] IS NOT NULL AND $5::text[] IS NOT NULL"

#: One handling `h` with its `owning_unit` rewritten when it is the old unit (`$3` to `$2`).
_ONE = (
    "CASE WHEN h->>'owning_unit' = $3 "
    "THEN jsonb_set(h, '{owning_unit}', to_jsonb($2::text)) ELSE h END"
)


def _rewritten_array(array: str) -> str:
    """The JSONB array of handlings `array`, each rewritten (`_ONE`), in its order."""
    return (
        f"(SELECT jsonb_agg({_ONE} ORDER BY n) "
        f"FROM jsonb_array_elements({array}) WITH ORDINALITY AS t(h, n))"
    )


_CITED = "cited_handlings::jsonb"
#: An alert's handlings split by its core and each citation (`{"core", "citations"}`), each
#: rewritten.
_ALERT_SPLIT = (
    "UPDATE alerts SET cited_handlings = jsonb_build_object("
    f"'core', COALESCE({_rewritten_array(_CITED + ' -> ' + repr('core'))}, '[]'::jsonb), "
    "'citations', COALESCE((SELECT jsonb_agg(COALESCE("
    f"{_rewritten_array('g')}, '[]'::jsonb) ORDER BY k) "
    f"FROM jsonb_array_elements({_CITED} -> 'citations') WITH ORDINALITY AS c(g, k)), "
    "'[]'::jsonb)) "
    f"WHERE ({_ALERTED}) AND cited_handlings IS NOT NULL "
    f"AND jsonb_typeof({_CITED}) = 'object' AND cited_handlings LIKE '%' || $3 || '%'"
)

_ENTRY_HANDLINGS = "e->'handlings'"
#: A dossier's entries keep the handlings of the items they cite (FS2): each rewritten as the item.
_DOSSIERS = (
    "UPDATE dossier_versions v SET content = jsonb_set(v.content::jsonb, '{entries}', "
    "(SELECT jsonb_agg(jsonb_set(e, '{handlings}', "
    f"COALESCE({_rewritten_array(_ENTRY_HANDLINGS)}, '[]'::jsonb)) "
    "ORDER BY m) FROM jsonb_array_elements(v.content::jsonb->'entries') "
    "WITH ORDINALITY AS u(e, m))) "
    "FROM dossiers d WHERE d.id = v.dossier_id AND d.investigation_id = ANY($4::text[]) "
    "AND jsonb_array_length(v.content::jsonb->'entries') > 0 "
    "AND v.content::text LIKE '%' || $3 || '%'"
)


async def _kept(conn: asyncpg.Connection, table: str) -> bool:
    return await conn.fetchval("SELECT to_regclass($1)", table) is not None


async def _has_column(conn: asyncpg.Connection, table: str, column: str) -> bool:
    return bool(
        await conn.fetchval(
            "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = $1 "
            "AND column_name = $2 AND table_schema = ANY(current_schemas(false)))",
            table,
            column,
        )
    )


async def scope_of(conn: asyncpg.Connection, dataset_id: str) -> DatasetMoveScope:
    """The dataset, its unit, the cases reading it (its home case among them) and their layers. A
    dataset not held, a layer or a composite member is refused in words."""
    row = await conn.fetchrow("SELECT owning_unit, kind FROM datasets WHERE id = $1", dataset_id)
    if row is None:
        raise DatasetNotMovable("dataset_not_found", "No such dataset.")
    if row["kind"] == "analyst_layer":
        raise DatasetNotMovable(
            "layer_not_movable", "A case's layer moves with its case's dataset, never alone."
        )
    if row["kind"] == "composite":
        # A composite reads datasets of one unit and belongs to it (Amendment 26): moved alone, it
        # would read another unit's. Refused: it moves only by being taken apart first (the owner's
        # answer (a), D-142).
        raise DatasetNotMovable(
            "composite_not_movable",
            "A composite belongs to its datasets' unit and is never moved itself: take it apart "
            "first, move its datasets, then make the composite again in the new unit.",
        )
    if await _kept(conn, "composite_members") and await conn.fetchval(
        "SELECT 1 FROM composite_members WHERE member_id = $1 LIMIT 1", dataset_id
    ):
        raise DatasetInAComposite(
            "dataset_in_a_composite",
            "This dataset is in a composite, which reads datasets of one unit: take it out of the "
            "composite first.",
        )
    cases = [
        str(r["investigation_id"])
        for r in await conn.fetch(
            "SELECT investigation_id FROM investigation_datasets WHERE dataset_id = $1 "
            "UNION SELECT investigation_id FROM home_cases WHERE dataset_id = $1 ORDER BY 1",
            dataset_id,
        )
    ]
    layers = [
        str(r["id"])
        for r in await conn.fetch(
            "SELECT id FROM datasets WHERE kind = 'analyst_layer' "
            "AND layer_of = ANY($1::text[]) ORDER BY id",
            cases,
        )
    ]
    return DatasetMoveScope(dataset_id, str(row["owning_unit"]), tuple(cases), tuple(layers))


async def rewrite(
    conn: asyncpg.Connection, scope: DatasetMoveScope, to_unit: str
) -> dict[str, int]:
    """Every Postgres record of the dataset and its cases carrying the old unit, rewritten to
    `to_unit`, inside the caller's transaction; how many rows each table changed (for the audit,
    counts only)."""
    args = (scope.dataset_id, to_unit, scope.unit_before, list(scope.cases), list(scope.layers))
    changed: dict[str, int] = {}

    async def run(key: str, sql: str) -> None:
        status = await conn.execute(sql + _ALL_ARGS, *args)
        changed[key] = changed.get(key, 0) + int(status.split()[-1])

    for table, column, where in _COLUMNS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            await run(table, f"UPDATE {table} SET {column} = $2 WHERE ({where}) AND {column} = $3")
    for table, column, where in _HANDLING_OBJECTS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            await run(
                f"{table}.{column}",
                f"UPDATE {table} SET {column} = jsonb_set({column}::jsonb, '{{owning_unit}}', "
                f"to_jsonb($2::text)) WHERE ({where}) AND {column}::jsonb->>'owning_unit' = $3",
            )
    for table, column, where in _HANDLING_ARRAYS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            held = f"{column}::jsonb"
            await run(
                f"{table}.{column}",
                f"UPDATE {table} SET {column} = {_rewritten_array(held)} WHERE ({where}) "
                f"AND jsonb_typeof({held}) = 'array' AND EXISTS (SELECT 1 FROM "
                f"jsonb_array_elements({held}) AS x WHERE x->>'owning_unit' = $3)",
            )
    if await _kept(conn, "alerts") and await _has_column(conn, "alerts", "cited_handlings"):
        await run("alerts.cited_handlings", _ALERT_SPLIT)
    if await _kept(conn, "dossier_versions"):
        await run("dossier_versions", _DOSSIERS)
    return changed


async def preview_counts(conn: asyncpg.Connection, scope: DatasetMoveScope) -> dict[str, int]:
    """What `rewrite` would change, counted and nothing written (D-130 answer 9): its transaction
    rolled back."""
    tx = conn.transaction()
    await tx.start()
    try:
        return await rewrite(conn, scope, "a unit for counting only")
    finally:
        await tx.rollback()


def total(counts: dict[str, int], keys: Sequence[str] | None = None) -> int:
    return sum(v for k, v in counts.items() if keys is None or k in keys)


__all__ = [
    "DatasetInAComposite",
    "DatasetMoveScope",
    "DatasetNotMovable",
    "preview_counts",
    "rewrite",
    "scope_of",
    "total",
]
