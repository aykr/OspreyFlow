"""`python -m scripts.rename_unit OLD NEW [--yes]`: rename one of the organisation's units, with the
deployment stopped (0.7.6 item 5.3; the owner's agreement D-130 of 18 December 2026, answers 10 and
11; hand-off 020; `06_DECISIONS.md` ADR-145 Amendment 28). `ospreyflow rename-unit` runs it in the
Conduit's own image, with the stores up and nothing else.

A unit is stored by its name, so the rename rewrites the name everywhere it is held:
1. the identity provider: every Keycloak account's `org_unit` attribute (on Entra ID, the units
   Admin › People set are in Postgres, step 4);
2. the graph store: every node and link it owns or originated, each renamed node queued for the
   search index, which the Conduit feeds again when it starts;
3. the analytics store: every event, geometry and handling row;
4. Postgres, in one transaction with the list itself and the audit row (`unit_renamed`).
Each step is safe to repeat, and the list changes last, so a run cut short is finished by running it
again. The audit log keeps the name each earlier row was written under.

**Refused, in words, before anything is written:**
- while anything runs: any other session open on the Conduit's database (the Conduit, a worker, a
  job). Stop the deployment (`ospreyflow stop`) and run it again;
- while the install's claim mapping (rendered from `osprey.yaml`, the owner's) maps a group to the
  old name: change it there and render again, then rename;
- a new name another unit holds, ignoring case and spacing (no merging), a unit not on the list, the
  same name, or a name too long or blank.

**Without `--yes` it is a dry run:** what the Postgres step would change, counted, and nothing
written. **Sessions open at the time** keep the old name in their token until it is refreshed; the
old name is no longer on the list, so such a session opens nothing until the person signs in again.

Nothing secret is printed: each store is reached with the credential the Conduit itself reads.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections.abc import Sequence
from typing import Any

import asyncpg
from services.api import unit_rename
from services.api.audit import AuditWriter
from services.api.config import ApiConfig, PostgresConfig

from principal_auth import ClaimMapping
from schemas.domain import Principal

#: Who the audit row names: no person did it; the operator ran the migration.
RENAME_PRINCIPAL = Principal(id="unit-rename", clearance="", org_unit="system")
ACTION = "unit_renamed"


async def sessions_running(conn: asyncpg.Connection) -> int:
    """How many other client sessions are open on this database: anything running holds one."""
    return int(
        await conn.fetchval(
            "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
            "AND pid <> pg_backend_pid() AND backend_type = 'client backend'"
        )
    )


def mapping_groups_naming(mapping: ClaimMapping, unit: str) -> list[str]:
    """The groups the install's claim mapping maps to `unit`."""
    groups = mapping.org_unit.groups or {}
    return sorted(group for group, value in groups.items() if value == unit)


def _say(words: str) -> None:
    print(words, flush=True)


async def _refused(conn: asyncpg.Connection, old: str, new: str) -> tuple[int, str] | str:
    """`(code, words)` for a refusal, else the new name as the list will hold it."""
    running = await sessions_running(conn)
    if running:
        return 2, (
            f"Nothing was renamed: the deployment is running ({running} other session"
            f"{'' if running == 1 else 's'} open on its database). Stop it with `ospreyflow stop`, "
            "then run the rename again."
        )
    groups = mapping_groups_naming(ClaimMapping.from_env(), old)
    if groups:
        return 2, (
            f"Nothing was renamed: the sign-in mapping in osprey.yaml maps {len(groups)} group"
            f"{'' if len(groups) == 1 else 's'} to {old}. Change it to the new name there, render "
            "the deployment again, then run the rename."
        )
    try:
        return await unit_rename.check(conn, old, new)
    except unit_rename.UnitRenameRefused as refused:
        if refused.error == "already_renamed":
            return 0, f"{refused.words} Nothing more to do."
        return 2, f"Nothing was renamed: {refused.words}"


async def _rename_elsewhere(old: str, new: str) -> dict[str, int]:
    """Steps 1 to 3, each safe to repeat: the identity provider, the graph store, the analytics
    store, through the stores the Conduit itself builds (`build_run_resources`)."""
    from services.api.app import people_directory
    from services.api.run_resources import build_run_resources

    config = ApiConfig.from_env()
    resources = await build_run_resources(config)
    done: dict[str, int] = {}
    try:
        directory: Any = people_directory(resources, config)
        if hasattr(directory, "rename_unit"):
            done["identity_accounts"] = await directory.rename_unit(old, new)
            await directory.aclose()
        moved = await resources.graph.rename_unit(old, new)
        done["graph_nodes"], done["graph_edges"] = moved.nodes, moved.edges
        done["events"] = await resources.analytics.rename_unit(old, new)
    finally:
        await resources.close()
    return done


async def run(old: str, new: str, *, yes: bool, by: str | None = None) -> int:
    dsn = PostgresConfig.from_env().dsn
    conn = await asyncpg.connect(dsn=dsn)
    try:
        checked = await _refused(conn, old, new)
        if isinstance(checked, tuple):
            _say(checked[1])
            return checked[0]
        new = checked
        counts = await unit_rename.counts(conn, old, new)
        records = sum(counts.values()) - counts.get("org_units", 0)
        if not yes:
            _say(f"Dry run: renaming {old} to {new} rewrites {records} Postgres records, every "
                 "Keycloak account in it, and its records in the graph and analytics stores. The "
                 "audit log keeps the old name in its earlier rows. Sessions open now open nothing "
                 "until the person signs in again. Run again with --yes to rename.")  # fmt: skip
            return 0
    finally:
        await conn.close()
    done = await _rename_elsewhere(old, new)
    audit = await AuditWriter.connect(dsn)
    conn = await asyncpg.connect(dsn=dsn)
    try:
        async with conn.transaction():
            new = await unit_rename.check(conn, old, new)
            changed = await unit_rename.rename(conn, old, new)
            await audit.record(
                principal=RENAME_PRINCIPAL if by is None
                else RENAME_PRINCIPAL.model_copy(update={"id": f"command-line:{by}"}),
                action=ACTION,
                resolved_query={"unit_before": old, "unit_after": new, **done,
                                "postgres": {k: v for k, v in changed.items() if v}},
                result_cardinality=sum(changed.values()), conn=conn,
            )  # fmt: skip
    finally:
        await conn.close()
        await audit.close()
    _say(f"{old} is now {new}: {sum(changed.values())} Postgres records, "
         f"{done.get('identity_accounts', 0)} Keycloak accounts, {done['graph_nodes']} graph items "
         f"and {done['graph_edges']} links, {done['events']} events. Start the deployment; the "
         "search index is fed again as it starts. People signed in now sign in again.")  # fmt: skip
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m scripts.rename_unit", description=__doc__.split("\n")[0]
    )
    parser.add_argument("old", help="the unit's name now, exactly as listed")
    parser.add_argument("new", help="its new name")
    parser.add_argument("--yes", action="store_true", help="rename (without it: a dry run)")
    parser.add_argument("--by", help="who ran it, for the audit (`ospreyflow rename-unit` sets it)")
    args = parser.parse_args(argv)
    return asyncio.run(run(args.old, args.new, yes=args.yes, by=args.by))


if __name__ == "__main__":
    sys.exit(main())
