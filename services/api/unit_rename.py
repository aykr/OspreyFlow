"""Renaming a unit, in Postgres (0.7.6 item 5.3; the owner's agreement D-130 of 18 December 2026,
answers 10 and 11; `06_DECISIONS.md` ADR-145 Amendment 28).

A unit is stored by its name (Amendment 21), so a rename rewrites the name in **every** record that
holds it, here for Postgres, in one transaction with the list itself: each column holding a unit
(`RENAMED_COLUMNS`), each array of units (`RENAMED_ARRAYS`), each handling kept as JSON, as owner
and as originator alike (`RENAMED_HANDLINGS`, `RENAMED_HANDLING_ARRAYS`), and a dossier's entries.
Only a value that is the old name changes. The audit log keeps the name each row was written under
(D-130 answer 10), and the installer's record of its starting units is history (`KEPT_COLUMNS`).

Every column the Conduit's SQL makes that names a unit, and every handling it keeps as JSON, is in
one of these lists or in `KEPT_COLUMNS`: `test_unit_rename_store.py`'s
`test_every_unit_column_is_renamed_or_kept` reads the source and fails for one that is in none.

The graph store, the analytics store, the identity provider and the search index are renamed by
their own ports and steps (`scripts.rename_unit`), before this, each safe to repeat.
"""

from __future__ import annotations

import asyncpg
from services.api.org_units import NAME_MAX, unit_key

#: `(table, column)`: a unit's name, rewritten where it is the old one.
RENAMED_COLUMNS: tuple[tuple[str, str], ...] = (
    ("access_sources", "default_unit"),
    ("assumptions", "owning_unit"),
    ("dataset_loads", "owning_unit"),
    ("datasets", "owning_unit"),
    ("document_texts", "owning_unit"),
    ("entra_dashboards", "org_unit"),
    ("entra_people", "org_unit"),
    ("entra_people", "admin_org_unit"),
    ("extraction_candidates", "owning_unit"),
    ("held_rows", "originator"),
    ("held_rows", "owning_unit"),
    ("intelligence_gaps", "owning_unit"),
    ("investigations", "owning_unit"),
    ("judgements", "owning_unit"),
    ("link_type_proposals", "owning_unit"),
    ("promotion_overdue_alerts", "dataset_unit"),
    ("promotions", "unit"),
    ("recipe_runs", "owning_unit"),
    ("screening_list_update_units", "org_unit"),
    ("sites", "owning_unit"),
    ("studio_recipes", "owning_unit"),
)

#: `(table, column)`: an array of units' names, the old one replaced in place.
RENAMED_ARRAYS: tuple[tuple[str, str], ...] = (
    ("entra_people", "org_units"),
    ("entra_people", "admin_org_units"),
)

#: `(table, column)`: one handling kept as JSON (or JSON text), its owner and originator renamed.
RENAMED_HANDLINGS: tuple[tuple[str, str], ...] = (
    ("extraction_candidates", "handling"),
    ("held_rows", "handling"),
    ("ingest_sources", "handling"),
    ("promotion_copies", "handling"),
    ("promotion_matches", "handling"),
    ("recipe_runs", "source_handling"),
)

#: `(table, column)`: a JSON array of handlings, each element's owner and originator renamed.
RENAMED_HANDLING_ARRAYS: tuple[tuple[str, str], ...] = (
    ("alerts", "handlings"),
    ("case_questions", "event_handlings"),
    ("recipe_runs", "row_markings"),
    ("submission_states", "handlings"),
)

#: `(table, column)`: handlings nested in their own shape, each renamed by its own statement
#: (`_NESTED`): an alert's handlings split by its core and each citation (`{"core", "citations"}`).
RENAMED_NESTED: tuple[tuple[str, str], ...] = (("alerts", "cited_handlings"),)

#: `(table, column)`: holding a unit's name, and kept as written, with the reason.
KEPT_COLUMNS: dict[tuple[str, str], str] = {
    ("audit_log", "org_unit"): "D-130 answer 10: an audit row keeps the name it was written under",
    ("org_units_given", "units"): "the installer's starting units, given once: a record of then",
}


class UnitRenameRefused(Exception):
    """A rename refused before anything is written, in words, with its code."""

    def __init__(self, error: str, words: str) -> None:
        super().__init__(words)
        self.error = error
        self.words = words


def _renamed(h: str) -> str:
    """The handling `h` with its owner and originator each renamed where it is the old name."""
    owner = (
        f"(CASE WHEN {h}->>'owning_unit' = $1 "
        f"THEN jsonb_set({h}, '{{owning_unit}}', to_jsonb($2::text)) ELSE {h} END)"
    )
    return (
        f"(CASE WHEN {h}->>'originator' = $1 "
        f"THEN jsonb_set({owner}, '{{originator}}', to_jsonb($2::text)) ELSE {owner} END)"
    )


def _holds(h: str) -> str:
    return f"({h}->>'owning_unit' = $1 OR {h}->>'originator' = $1)"


def _renamed_array(array: str) -> str:
    return (
        f"(SELECT jsonb_agg({_renamed('h')} ORDER BY n) "
        f"FROM jsonb_array_elements({array}) WITH ORDINALITY AS t(h, n))"
    )


_ENTRY_HANDLINGS = "e->'handlings'"
#: A dossier's entries keep the handlings of the items they cite (FS2): each renamed as the item.
_DOSSIERS = (
    "UPDATE dossier_versions v SET content = jsonb_set(v.content::jsonb, '{entries}', "
    "(SELECT jsonb_agg(CASE WHEN jsonb_typeof(e->'handlings') = 'array' "
    "AND jsonb_array_length(e->'handlings') > 0 "
    f"THEN jsonb_set(e, '{{handlings}}', {_renamed_array(_ENTRY_HANDLINGS)}) "
    "ELSE e END ORDER BY m) FROM jsonb_array_elements(v.content::jsonb->'entries') "
    "WITH ORDINALITY AS u(e, m))) "
    "WHERE jsonb_typeof(v.content::jsonb->'entries') = 'array' "
    "AND jsonb_array_length(v.content::jsonb->'entries') > 0 "
    "AND v.content::text LIKE '%' || $1 || '%'"
)


_CITED = "cited_handlings::jsonb"
_CORE = "cited_handlings::jsonb -> 'core'"
_NESTED = {
    ("alerts", "cited_handlings"): (
        "UPDATE alerts SET cited_handlings = jsonb_build_object("
        f"'core', COALESCE({_renamed_array(_CORE)}, '[]'::jsonb), "
        "'citations', COALESCE((SELECT jsonb_agg(COALESCE("
        f"{_renamed_array('g')}, '[]'::jsonb) ORDER BY k) "
        f"FROM jsonb_array_elements({_CITED} -> 'citations') WITH ORDINALITY AS c(g, k)), "
        "'[]'::jsonb)) "
        "WHERE cited_handlings IS NOT NULL AND cited_handlings LIKE '%' || $1 || '%' "
        f"AND jsonb_typeof({_CITED}) = 'object'"
    ),
}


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


async def check(conn: asyncpg.Connection, old: str, new: str) -> str:
    """The rename's refusals, before anything is written (D-130 answer 11): the old name must be
    on the list, and the new one a name no other unit holds, ignoring case and spacing. A change of
    case or spacing alone renames the unit to itself. The new name, cleaned, is returned. Says
    `already_renamed` for a rename already made (the old name gone, the new one listed), so a run
    cut short after its list changed is finished by asking again."""
    cleaned = " ".join(new.split())
    if not cleaned or len(cleaned) > NAME_MAX:
        raise UnitRenameRefused(
            "unit_name_invalid", f"A unit's name is 1 to {NAME_MAX} characters."
        )
    listed = await conn.fetchval("SELECT 1 FROM org_units WHERE name = $1", old)
    if listed is None:
        if await conn.fetchval("SELECT 1 FROM org_units WHERE name = $1", cleaned) is not None:
            raise UnitRenameRefused("already_renamed", f"{old} is already renamed {cleaned}.")
        raise UnitRenameRefused("unit_not_found", f"{old} is not one of the organisation's units.")
    taken = await conn.fetchval(
        "SELECT name FROM org_units WHERE name_key = $1 AND name <> $2", unit_key(cleaned), old
    )
    if taken is not None:
        raise UnitRenameRefused(
            "unit_taken",
            f"{taken} is already one of the organisation's units: a rename cannot merge two units.",
        )
    if cleaned == old:
        raise UnitRenameRefused("same_name", f"The unit is already called {old}.")
    return cleaned


async def rename(conn: asyncpg.Connection, old: str, new: str) -> dict[str, int]:
    """Every Postgres record holding the unit's old name rewritten to `new`, and the list's own row,
    inside the caller's transaction; how many rows each table changed. `check` first."""
    changed: dict[str, int] = {}

    async def run(key: str, sql: str) -> None:
        status = await conn.execute(sql, old, new)
        changed[key] = changed.get(key, 0) + int(status.split()[-1])

    for table, column in RENAMED_COLUMNS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            await run(table, f"UPDATE {table} SET {column} = $2 WHERE {column} = $1")
    for table, column in RENAMED_ARRAYS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            await run(
                f"{table}.{column}",
                f"UPDATE {table} SET {column} = array_replace({column}, $1, $2) "
                f"WHERE $1 = ANY({column})",
            )
    for table, column in RENAMED_HANDLINGS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            held = f"{column}::jsonb"
            await run(
                f"{table}.{column}",
                f"UPDATE {table} SET {column} = {_renamed(held)} "
                f"WHERE jsonb_typeof({held}) = 'object' AND {_holds(held)}",
            )
    for table, column in RENAMED_HANDLING_ARRAYS:
        if await _kept(conn, table) and await _has_column(conn, table, column):
            held = f"{column}::jsonb"
            await run(
                f"{table}.{column}",
                f"UPDATE {table} SET {column} = {_renamed_array(held)} "
                f"WHERE jsonb_typeof({held}) = 'array' AND EXISTS (SELECT 1 FROM "
                f"jsonb_array_elements({held}) AS x WHERE {_holds('x')})",
            )
    for (table, column), sql in _NESTED.items():
        if await _kept(conn, table) and await _has_column(conn, table, column):
            await run(f"{table}.{column}", sql)
    if await _kept(conn, "dossier_versions"):
        await run("dossier_versions", _DOSSIERS)
    status = await conn.execute(
        "UPDATE org_units SET name = $2, name_key = $3 WHERE name = $1", old, new, unit_key(new)
    )
    changed["org_units"] = int(status.split()[-1])
    return changed


async def counts(conn: asyncpg.Connection, old: str, new: str) -> dict[str, int]:
    """What `rename` would change, counted and nothing written: its transaction rolled back."""
    tx = conn.transaction()
    await tx.start()
    try:
        return await rename(conn, old, new)
    finally:
        await tx.rollback()


__all__ = [
    "KEPT_COLUMNS",
    "RENAMED_ARRAYS",
    "RENAMED_COLUMNS",
    "RENAMED_HANDLINGS",
    "RENAMED_HANDLING_ARRAYS",
    "RENAMED_NESTED",
    "UnitRenameRefused",
    "check",
    "counts",
    "rename",
]
