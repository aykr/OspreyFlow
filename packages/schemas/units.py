"""A person's units, and the one check every unit test goes through (the owner's rulings R89,
5 December 2026, and R92 as D-130 settled it, 18 December 2026; `06_DECISIONS.md` ADR-145
Amendments 21 and 26).

**A person may be in more than one unit** (R92, 0.7.6), and reads the union of their units' cases,
datasets and restricted records. Every check asking "is this record's unit one of this
person's units?" (a case's, a dataset's, a restricted record's owning unit or originator, an alert
routed to a unit) goes through `unit_among`, or, where the check is built into a store's own query
(rule 3), through the list `units_of` gives (`principal.units`), bound as a list (`= ANY(...)`).
`test_units.py` holds the files to it.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol


class HoldsAUnit(Protocol):
    """Anything that carries a person's first unit as `org_unit` (and, for a `Principal`, all of
    them as `org_units`): a `Principal`, or a person's directory record."""

    @property
    def org_unit(self) -> str | None: ...


class UnitsNotOneError(ValueError):
    """A person given no unit, or one unit twice: a person is in at least one unit (R92)."""


def held_as_units(units: Sequence[str]) -> list[str]:
    """`units` as stored: at least one unit, each name trimmed, none empty and none twice (ignoring
    case and spacing, as the organisation's list compares names). Anything else is refused, so no
    store ever holds a person with no unit. The first is the person's first unit (R92)."""
    cleaned = [unit.strip() for unit in units]
    if not cleaned or not all(cleaned):
        raise UnitsNotOneError("a person is in at least one unit")
    seen = {" ".join(u.casefold().split()) for u in cleaned}
    if len(seen) != len(cleaned):
        raise UnitsNotOneError("a person is in each unit once")
    return cleaned


class UnitNotDeclaredError(Exception):
    """R89 (pen-test finding S-10): nothing is made under a unit not on the organisation's declared
    list. Raised by a store asked to make a case or a dataset for a person with no declared unit
    (`units_of` empty), so a route that forgets the check still makes nothing (rule 3)."""


def units_of(person: HoldsAUnit) -> list[str]:
    """The person's units, their first first: every one (`Principal.org_units`), or their one
    `org_unit` for a record with no list, or none when they have none, or when none of their units
    is on the organisation's declared list (`Principal.org_unit_declared`, which `get_principal`
    sets, keeping only the declared units): such a person opens nothing (the owner's answer to
    Q5)."""
    if not getattr(person, "org_unit_declared", True):
        return []
    unit = person.org_unit
    units = getattr(person, "org_units", None)
    # The list holds the first unit first (`Principal`'s validator). A copy that changed `org_unit`
    # alone (`model_copy` does not validate) left a list that no longer starts with it: that list is
    # stale, so only `org_unit` is read, never a unit the copy meant to take away (fail narrow).
    if units and unit and units[0] == unit:
        return list(units)
    return [unit] if unit else []


def unit_among(record_unit: str | None, person: HoldsAUnit) -> bool:
    """The one check: the record's unit is among the person's units. A record with no unit is in
    nobody's."""
    return record_unit is not None and record_unit in units_of(person)
