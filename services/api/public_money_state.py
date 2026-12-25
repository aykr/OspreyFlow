"""What registration asks the deployment before it keeps Public money's senior analyst (INT's read
of 046, B1; the owner's ruling of 24 December 2026: the account goes where no Public money case is
left):
whether a Public money case is left (a removed one is not), and whether any audit row is under the
account's subject, a sign-in included (used, so its work is kept and the account is only disabled).
Read only; nothing but the two answers is printed. Run in the Conduit's own container, as
`harness.register_sign_in` asks it:

    python -m services.api.public_money_state --senior-subject <id> --json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from collections.abc import Sequence

import asyncpg
from services.api.config import PostgresConfig

from schemas.deployment import PUBLIC_MONEY_UNIT

#: Public money's case is known by its unit (`PUBLIC_MONEY_UNIT`), never by its name, which its
#: Author may change (INT's second read of 046).


class NotAnswerable(Exception):
    """The store holds no case or audit table, so neither "no case" nor "never used" can be said."""


async def state(dsn: str, subject: str) -> dict[str, bool]:
    """`{"case_left": …, "senior_used": …}`. A case of Public money's unit is left while it is live,
    or removed and not purged (it can still be restored, so remove, register, restore keeps its
    Author). Any audit row under `subject`, a sign-in included, is use. A store without either
    table raises `NotAnswerable`."""
    conn = await asyncpg.connect(dsn)
    try:
        has_cases = await conn.fetchval("SELECT to_regclass('investigations') IS NOT NULL")
        has_audit = await conn.fetchval("SELECT to_regclass('audit_log') IS NOT NULL")
        if not (has_cases and has_audit):
            raise NotAnswerable("the store holds no case table or no audit table")
        case_left = bool(
            await conn.fetchval(
                "SELECT EXISTS (SELECT 1 FROM investigations WHERE owning_unit = $1"
                " AND (removed_at IS NULL OR purged_at IS NULL))",
                PUBLIC_MONEY_UNIT,
            )
        )
        used = bool(subject) and bool(
            await conn.fetchval(
                "SELECT EXISTS (SELECT 1 FROM audit_log WHERE principal_id = $1)", subject
            )
        )
    finally:
        await conn.close()
    return {"case_left": case_left, "senior_used": used}


def main(argv: Sequence[str] | None = None) -> int:  # pragma: no cover - needs the stores
    parser = argparse.ArgumentParser(prog="python -m services.api.public_money_state")
    parser.add_argument("--senior-subject", required=True)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    try:
        answer = asyncio.run(state(PostgresConfig.from_env().dsn, args.senior_subject))
    except NotAnswerable as missing:
        print(f"not answered: {missing}", file=sys.stderr)
        return 3
    if args.json:
        print(json.dumps(answer))
    else:
        print(f"case left: {answer['case_left']}; senior analyst used: {answer['senior_used']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
