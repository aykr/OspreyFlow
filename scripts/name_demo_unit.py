"""The demo's unit given a realistic synthetic display name before a pack is seeded (the owner's
ruling D-191: "give the demo's unit a realistic synthetic display name (no real place or
organisation)"; it replaces 0.7.6 item 8.10's rename). Run by `scripts.seed_internal` inside the
deployment's Conduit image, with its settings:

    python -m scripts.name_demo_unit

The demo's unit (`schemas.deployment.DEMO_UNIT`, the key every demo record and account holds)
is shown as `DEMO_UNIT_SHOWN`, the name the frozen prototype draws. Only a unit on the list with
no display name is named: an administrator's own choice is never overwritten, and the key never
changes. Audited as `unit_display_named` by the seed, never a person."""

from __future__ import annotations

import asyncio
import sys
from collections.abc import Sequence

from services.api.audit import AuditWriter
from services.api.config import PostgresConfig
from services.api.org_units import OrgUnitStore, UnitTakenError

from schemas.deployment import DEMO_UNIT as SCHEMAS_DEMO_UNIT
from schemas.domain import Principal

#: The demo's unit, as the seed and the installer's demo accounts hold it: the one constant
#: (`schemas.deployment.DEMO_UNIT`, which `seed_internal.DEMO_UNIT` is too), never a copy. Not read
#: from `seed_internal`: that imports `harness`, which the api image this runs in does not carry.
DEMO_UNIT = SCHEMAS_DEMO_UNIT
#: What people read for it: synthetic, no real place or organisation (the prototype's own
#: name for it).
DEMO_UNIT_SHOWN = "Intelligence unit, North"
#: Who the audit names: the seed, never a person.
SEED_PRINCIPAL = Principal(id="demo-pack-seed", clearance="", org_unit="system")


async def name(dsn: str) -> bool:
    """Whether the demo's unit was named now: False when it is not on the list, already has a
    display name, or another unit is already called so."""
    units = await OrgUnitStore.connect(dsn)
    audit = await AuditWriter.connect(dsn)
    try:
        held = next((u for u in await units.listed() if u.name == DEMO_UNIT), None)
        if held is None or held.display_name is not None:
            return False
        try:
            await units.set_display_name(DEMO_UNIT, DEMO_UNIT_SHOWN, SEED_PRINCIPAL, audit)
        except UnitTakenError:
            # Another unit is already called so: the demo's keeps showing its key.
            return False
        return True
    finally:
        await units.close()
        await audit.close()


def main(argv: Sequence[str] | None = None) -> int:
    del argv
    if asyncio.run(name(PostgresConfig.from_env().dsn)):
        print(f"The demo's unit {DEMO_UNIT} now shows as {DEMO_UNIT_SHOWN}.")
    else:
        print(
            f"The demo's unit {DEMO_UNIT} is not on the list, or already has a display name: "
            "nothing changed."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
