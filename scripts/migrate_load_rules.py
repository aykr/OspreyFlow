"""Gives every dataset its load rules, from its sources' own settings (`06_DECISIONS.md` ADR-140
Amendment 31, 0.7.6 item 8.13; the owner's word of 17 December 2026 on Q2 to Q4).

Run inside the deployment, where Postgres is reachable; the Conduit may keep running:

    python -m scripts.migrate_load_rules --dry-run   # says what it would do; writes nothing
    python -m scripts.migrate_load_rules             # does it

Until 0.7.6 what a full snapshot did with a row it no longer carried was each source's own setting
(`refresh.dropped_rows`, ADR-110 Amendment 8): `keep` or `withdraw`. It is now the dataset's rule,
and a source keeps its own only as an override. For each source dataset (a composite or an analyst
layer is never loaded, and gets none) with no load rules stored yet:

1. **Its rule for rows that disappear** is taken from its sources: every source `withdraw`, then
   `withdraw`; every one `keep`, or none, then `keep_and_mark` ("keep" now marks, Q3).
2. **Where its sources disagree** the dataset takes `keep_and_mark`, and each source set to
   `withdraw` keeps it as its own override (Q2). Every other source of the dataset follows the
   dataset from now (its setting cleared).
3. **No change limit** (Q4): no existing schedule stops on upgrade. Rows that don't fit are refused
   and listed, as before; match strictness is Balanced, the session default it already had.

**Idempotent.** A dataset with rules stored is left as it is, sources and all, so a second run
changes nothing. Each dataset is one transaction (its rules and its sources together), so a failure
part-way leaves it wholly as it was, for the next run.

**The dry run writes nothing,** and never opens the load rules store, whose `connect` makes its
table: it reads with plain `SELECT`s. It says per dataset what it would set and which sources would
keep an override, by their ids: **never a source's location** (rule 7's spirit: a location is the
server's).
"""

from __future__ import annotations

import argparse
import asyncio
import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime

import asyncpg
from services.api.config import PostgresConfig
from services.api.load_rules import PostgresLoadRulesStore

ACTOR = "migrate-load-rules"
REASON = "Taken from the sources' own settings when load rules came in (0.7.6)."


@dataclass(frozen=True)
class Source:
    id: str
    dataset_id: str
    #: The source's own `refresh.dropped_rows` as stored: `keep`, `withdraw`, or `None` (follows).
    dropped_rows: str | None


@dataclass
class DatasetPlan:
    dataset_id: str
    vanished_rows: str
    #: Sources that keep their own setting as an override, with it.
    overrides: dict[str, str] = field(default_factory=dict)
    #: Sources that follow the dataset from now (their own setting cleared).
    follow: list[str] = field(default_factory=list)

    def words(self) -> str:
        rule = "keep and mark" if self.vanished_rows == "keep_and_mark" else "withdraw"
        said = (
            f"dataset {self.dataset_id}: rows that disappear from a full snapshot: {rule}; "
            f"no change limit; {len(self.follow)} source(s) follow the dataset"
        )
        if self.overrides:
            kept = ", ".join(f"{s} ({v})" for s, v in sorted(self.overrides.items()))
            said += f"; {len(self.overrides)} keep their own: {kept}"
        return said


def plan(dataset_ids: Sequence[str], sources: Sequence[Source]) -> list[DatasetPlan]:
    """What each dataset would be given (the module docstring has the rule). Pure."""
    plans: list[DatasetPlan] = []
    for dataset_id in dataset_ids:
        own = [s for s in sources if s.dataset_id == dataset_id]
        settings = {s.dropped_rows or "keep" for s in own}
        if settings == {"withdraw"}:
            plans.append(DatasetPlan(dataset_id, "withdraw", follow=[s.id for s in own]))
            continue
        made = DatasetPlan(dataset_id, "keep_and_mark")
        for s in own:
            if s.dropped_rows == "withdraw":
                made.overrides[s.id] = "withdraw"
            else:
                made.follow.append(s.id)
        plans.append(made)
    return plans


async def snapshot(conn: asyncpg.Connection) -> tuple[list[str], list[Source]]:
    """The source datasets with no load rules stored, and their sources. Plain `SELECT`s; the load
    rules table may not exist yet (a dry run before the Conduit has made it)."""
    has_rules = await conn.fetchval("SELECT to_regclass('dataset_load_rules') IS NOT NULL")
    unstored = (
        " AND NOT EXISTS (SELECT 1 FROM dataset_load_rules r WHERE r.dataset_id = d.id)"
        if has_rules
        else ""
    )
    datasets = [
        r["id"]
        for r in await conn.fetch(
            f"SELECT d.id FROM datasets d WHERE d.kind = 'source'{unstored} ORDER BY d.id"
        )
    ]
    rows = await conn.fetch(
        "SELECT id, dataset_id, refresh ->> 'dropped_rows' AS dropped_rows FROM ingest_sources "
        "WHERE dataset_id = ANY($1::text[]) ORDER BY id",
        datasets,
    )
    return datasets, [Source(r["id"], r["dataset_id"], r["dropped_rows"]) for r in rows]


async def apply(conn: asyncpg.Connection, made: DatasetPlan) -> bool:
    """One dataset, in one transaction: its rules (only while none is stored, read again under its
    lock) and its sources. False: rules were stored meanwhile, and nothing was changed."""
    async with conn.transaction():
        await conn.execute(
            "SELECT pg_advisory_xact_lock(hashtext($1))", f"load-rules:{made.dataset_id}"
        )
        inserted = await conn.fetchval(
            "INSERT INTO dataset_load_rules (dataset_id, version, unfit_rows, match_strictness, "
            "vanished_rows, change_limit, reason, set_by, set_at) "
            "SELECT $1, 1, 'refuse', 'balanced', $2, NULL, $3, $4, $5 "
            "WHERE NOT EXISTS (SELECT 1 FROM dataset_load_rules WHERE dataset_id = $1) "
            "RETURNING dataset_id",
            made.dataset_id, made.vanished_rows, REASON, ACTOR, datetime.now(UTC),
        )  # fmt: skip
        if inserted is None:
            return False
        if made.follow:
            await conn.execute(
                "UPDATE ingest_sources SET refresh = jsonb_set(refresh, '{dropped_rows}', "
                "'null'::jsonb) WHERE dataset_id = $1 AND id = ANY($2::text[])",
                made.dataset_id,
                made.follow,
            )
        for source_id, value in made.overrides.items():
            await conn.execute(
                "UPDATE ingest_sources SET refresh = jsonb_set(refresh, '{dropped_rows}', "
                "$3::jsonb) WHERE dataset_id = $1 AND id = $2",
                made.dataset_id,
                source_id,
                json.dumps(value),
            )
    return True


async def run(dsn: str, *, dry_run: bool) -> list[str]:
    """Every dataset without rules, given them (or, in a dry run, said). Returns what it said."""
    if not dry_run:
        # Makes the table if the Conduit has not yet; never on a dry run.
        store = await PostgresLoadRulesStore.connect(dsn)
        await store.close()
    conn = await asyncpg.connect(dsn)
    said: list[str] = []
    try:
        datasets, sources = await snapshot(conn)
        for made in plan(datasets, sources):
            if dry_run:
                said.append(f"would set {made.words()}")
            elif await apply(conn, made):
                said.append(f"set {made.words()}")
            else:
                said.append(f"dataset {made.dataset_id}: rules were set meanwhile; left as it is")
    finally:
        await conn.close()
    if not said:
        said.append("every dataset has its load rules; nothing to do")
    return said


def _parse(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--dry-run", action="store_true", help="say what it would do; write nothing"
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = _parse(argv)
    for line in asyncio.run(run(PostgresConfig.from_env().dsn, dry_run=args.dry_run)):
        print(line)


if __name__ == "__main__":
    main()
