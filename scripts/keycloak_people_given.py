"""Whether the install's people on the deployment's own Keycloak were given, and the record that
they were (D-222, hand-off 063). Run by `harness.keycloak_people` in a one-shot of the Conduit's
image, so the record is in the deployment's own store.

    python -m scripts.keycloak_people_given --check         # exit 0: given; 3: not
    python -m scripts.keycloak_people_given --record <n>    # mark given, and audit n people added

The mark is D-216's (`initial_people_given`, keyed here `keycloak`), so the list is applied once
ever. The audit entry (`people_added_at_install`) says how many people the install added and
nobody's name: the usernames are never logged. Mark and entry are written in one transaction.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections.abc import Sequence

from schemas.domain import Principal

#: The mark's key in `initial_people_given` (D-216's Entra and access-token people key their own).
KEY = "keycloak"
ACTION = "people_added_at_install"
#: Who the entry is recorded as: the install, not a person (as D-216's people are).
BY = Principal(id="install", clearance="", org_unit="system")

_TABLE = (
    "CREATE TABLE IF NOT EXISTS initial_people_given (tenant_id TEXT PRIMARY KEY, "
    "given_at TIMESTAMPTZ NOT NULL, people INTEGER NOT NULL)"
)


async def given(dsn: str) -> bool:
    import asyncpg

    conn = await asyncpg.connect(dsn)
    try:
        await conn.execute(_TABLE)
        return bool(
            await conn.fetchval("SELECT 1 FROM initial_people_given WHERE tenant_id = $1", KEY)
        )
    finally:
        await conn.close()


async def record(dsn: str, people: int) -> bool:
    """Marks the list given and audits how many were added; False if it was marked already."""
    import asyncpg
    from services.api.audit import AuditWriter

    audit = await AuditWriter.connect(dsn)
    conn = await asyncpg.connect(dsn)
    try:
        async with conn.transaction():
            await conn.execute(_TABLE)
            marked = await conn.fetchval(
                "INSERT INTO initial_people_given (tenant_id, given_at, people) "
                "VALUES ($1, now(), $2) ON CONFLICT (tenant_id) DO NOTHING RETURNING tenant_id",
                KEY,
                people,
            )
            if marked is None:
                return False
            await audit.record(
                principal=BY,
                action=ACTION,
                resolved_query={"people": people},
                result_cardinality=people,
                justification=f"{people} people added at install (D-222).",
                conn=conn,
            )
        return True
    finally:
        await conn.close()
        await audit.close()


def main(argv: Sequence[str] | None = None) -> int:
    from services.api.config import PostgresConfig

    parser = argparse.ArgumentParser(prog="python -m scripts.keycloak_people_given")
    which = parser.add_mutually_exclusive_group(required=True)
    which.add_argument("--check", action="store_true")
    which.add_argument("--record", type=int, metavar="N")
    args = parser.parse_args(argv if argv is not None else sys.argv[1:])
    dsn = PostgresConfig.from_env().dsn
    if args.check:
        return 0 if asyncio.run(given(dsn)) else 3
    if args.record < 0:
        print("--record takes how many people were added", file=sys.stderr)
        return 2
    if not asyncio.run(record(dsn, args.record)):
        print("The install's people were marked given already; nothing was recorded.")
        return 0
    print(f"{args.record} people added at install.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
