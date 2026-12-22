"""`ospreyflow people add-admin <user ID> [--unit <unit>]` and `ospreyflow people list-admins`
(D-216, hand-off 059 point 4), run in the Conduit's container as `python -m
services.api.people_admin`: the lockout's way back in, with no HTTP route. They work where the
sign-in type keeps its people in the Conduit's people store (Entra ID; access-token sign-in,
ADR-159); on the deployment's own Keycloak they are refused (Admin › People invites people there,
and its first administrator is the install's). A user ID is taken from the operator's command line
and never printed: `list-admins` says a display name and a short hash of each ID, and every line
said leaves the ID out.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import sys
from collections.abc import Sequence
from typing import Any

from principal_auth import ClaimMapping, access_token_person_id, is_object_id

#: The audit action of a person made an administrator by the command (`audit_section`'s People and
#: roles).
ACTION = "admin_added_by_server_command"
#: Who ran it, as `access_sources_admin` records the command line.
COMMAND_LINE = "command-line:"
REFUSED_HERE = (
    "people add-admin and people list-admins are for Entra ID and access-token sign-in, whose "
    "people "
    "the Conduit keeps; on this deployment's own sign-in, Admin › People invites people. Nothing "
    "was changed."
)


def parser() -> argparse.ArgumentParser:
    made = argparse.ArgumentParser(prog="python -m services.api.people_admin")
    verbs = made.add_subparsers(dest="verb", required=True)
    add = verbs.add_parser("add-admin", help="add or upgrade this person to administrator")
    add.add_argument("user_id", help="their user ID at the sign-in provider")
    add.add_argument("--unit", help="their unit (default: theirs, else administration)")
    add.add_argument("--by", default="operator", help="who ran the command (recorded)")
    verbs.add_parser("list-admins", help="the administrators, by display name and a short hash")
    return made


def short_hash(person: str) -> str:
    """Eight hex characters of the SHA-256 of a person's id: enough to tell two apart, never the
    id."""
    return hashlib.sha256(person.encode("utf-8")).hexdigest()[:8]


def _person(mapping: ClaimMapping, user: str) -> str:
    if mapping.is_access_token:
        return access_token_person_id(user)
    if not is_object_id(user.strip().lower()):
        raise ValueError("not an Entra object id")
    return user.strip().lower()


async def run_command(
    store: Any, audit: Any, mapping: ClaimMapping | None, argv: Sequence[str], clearance: str | None
) -> tuple[int, str]:
    """(exit status, what to say). `store` is the deployment's people store, or None where the
    sign-in type keeps none; `clearance` is what a person added gets (the scheme's lowest)."""
    try:
        asked = parser().parse_args(list(argv))
    except SystemExit as stopped:
        return int(stopped.code or 2), "the command was not understood; nothing was changed"
    if store is None or mapping is None or not mapping.holds_people:
        return 2, REFUSED_HERE
    if asked.verb == "list-admins":
        held = await store.administrators()
        if not held:
            return 0, "No administrator is recorded."
        return 0, "\n".join(f"{name or '(no name yet)'}  {short_hash(oid)}" for oid, name in held)
    try:
        person = _person(mapping, asked.user_id)
    except ValueError:
        return 2, "that is not a user ID of this deployment's sign-in; nothing was changed"
    by = COMMAND_LINE + (asked.by or "operator")
    added, unit = await store.add_administrator(
        person, asked.unit, by=by, clearance=clearance, audit=audit, action=ACTION
    )
    what = "added as an administrator" if added else "made an administrator"
    return 0, f"The person {short_hash(person)} was {what}, in {unit}. Recorded in the audit."


async def _from_environment() -> tuple[Any, Any, ClaimMapping | None, str | None, list[Any]]:
    from services.api.audit import AuditWriter
    from services.api.config import ApiConfig
    from services.api.entra_people import EntraPeopleStore

    from ontology.handling import load_uk_le_scheme

    try:
        mapping = ClaimMapping.from_env()
    except ValueError:
        return None, None, None, None, []
    if not mapping.holds_people or not mapping.people_namespace:
        return None, None, mapping, None, []
    config = ApiConfig.from_env()
    store = await EntraPeopleStore.connect(config.postgres.dsn, mapping.people_namespace)
    audit = await AuditWriter.connect(config.postgres.dsn)
    scheme = load_uk_le_scheme()
    lowest = scheme.classification[0] if scheme.classification else None
    return store, audit, mapping, lowest, [store, audit]


def main(argv: Sequence[str] | None = None) -> int:
    async def run() -> int:
        store, audit, mapping, lowest, opened = await _from_environment()
        try:
            status, said = await run_command(
                store, audit, mapping, list(argv if argv is not None else sys.argv[1:]), lowest
            )
        finally:
            for each in opened:
                await each.close()
        print(said, file=sys.stdout if status == 0 else sys.stderr)
        return status

    return asyncio.run(run())


if __name__ == "__main__":
    raise SystemExit(main())
