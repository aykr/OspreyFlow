"""A demo pack's markings profile, applied to the deployment's markings list before the pack
is seeded (0.7.6 item UX20 M7b; the owner's ruling D-175: "a demo pack names its profile and
applying it only adds"). Run by `scripts.seed_internal` inside the deployment's Conduit image,
with its settings:

    python -m scripts.apply_markings_profile --profile uk-law-enforcement

Each marking of the profile the list does not hold is added (`MarkingStore.apply_profile`:
nothing listed moves, nothing is placed below the lowest, a label another marking holds refuses
it whole), and audited as `markings_profile_applied` by the seed. A list holding them all is
left as it is. A list not yet seeded (a Conduit never started) is seeded first, as the Conduit
would seed it (`markings.starting_markings`). An unknown profile changes nothing and says so
(exit 2)."""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
from collections.abc import Sequence

from services.api import markings as markings_module
from services.api.audit import AuditWriter
from services.api.config import PostgresConfig

from ontology.handling import load_uk_le_scheme
from schemas.domain import Principal

#: Who the audit names for a pack's profile: the seed, never a person.
SEED_PRINCIPAL = Principal(id="demo-pack-seed", clearance="", org_unit="system")


async def apply(dsn: str, profile: str, environ: dict[str, str] | None = None) -> list[str]:
    """The codes the profile added to the deployment's markings list, in order; empty when the list
    already held them all."""
    if profile not in markings_module.PROFILES:
        raise markings_module.MarkingRefused(
            "profile_not_found", f"There is no starting profile {profile}."
        )
    starting, used = markings_module.starting_markings(
        dict(os.environ if environ is None else environ), load_uk_le_scheme()
    )
    audit = await AuditWriter.connect(dsn)
    store = await markings_module.MarkingStore.connect(dsn, starting=starting, used=used)
    try:
        return await store.apply_profile(profile, principal=SEED_PRINCIPAL, audit=audit)
    finally:
        await store.close()
        await audit.close()


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.apply_markings_profile")
    parser.add_argument("--profile", required=True, help="the starting profile the pack names")
    args = parser.parse_args(argv)
    # D-219 question 2 (a): a single-marking deployment keeps its one marking; a pack's profile adds
    # nothing to it (the pack's seed writes its items at it, `services.ingest.seed_marking`).
    if (os.environ.get("OSPREY_MARKINGS_MODE") or "").strip() == "off":
        print(
            f"This deployment has one marking, so the pack's markings ({args.profile}) were not "
            "added."
        )
        return 0
    try:
        added = asyncio.run(apply(PostgresConfig.from_env().dsn, args.profile))
    except markings_module.MarkingRefused as refused:
        print(f"The pack's markings were not applied: {refused}", file=sys.stderr)
        return 2
    if added:
        print(f"Markings added for the pack ({args.profile}): {', '.join(added)}.")
    else:
        print(f"The markings list already holds the pack's ({args.profile}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
