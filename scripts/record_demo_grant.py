"""A demo pack's single grant to the first administrator, recorded in the audit stream (0.7.6 item
8.38; D-135, the owner's ruling of 18 December 2026; ADR-051 Amendment 7). Synthetic only.

    python -m scripts.record_demo_grant --person <subject> --right author_rules --pack <pack>

Run by `scripts.seed_internal` inside the deployment, as a seed is, only when its grant was made
now (`keycloak_admin.add_roles` added the right), so a second `demo add` records nothing. The entry
names the right and the person by id, and the pack that gave it; nothing else.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections.abc import Sequence

from schemas.domain import Principal

ACTION = "demo_rule_grant"
#: Who the entry is recorded as: the demo pack's own step, not a person.
BY = "demo-pack"


async def _record(person: str, right: str, pack: str) -> None:
    from services.api.audit import AuditWriter
    from services.api.config import PostgresConfig

    audit = await AuditWriter.connect(PostgresConfig.from_env().dsn)
    try:
        await audit.record(
            principal=Principal(id=BY, clearance="OFFICIAL", org_unit="administration"),
            action=ACTION,
            resolved_query={"person": person, "right": right, "pack": pack},
            result_cardinality=1,
            justification="A demo pack seeded a case with no demo accounts (D-135).",
        )
    finally:
        await audit.close()


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.record_demo_grant")
    parser.add_argument("--person", required=True)
    parser.add_argument("--right", required=True, choices=["author_rules"])
    parser.add_argument("--pack", required=True)
    args = parser.parse_args(argv if argv is not None else sys.argv[1:])
    asyncio.run(_record(args.person, args.right, args.pack))
    print(f"recorded: {args.right} given to {args.person} by the {args.pack} demo pack")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
