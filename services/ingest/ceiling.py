"""The deployment's marking ceiling (ADR-148 decision 10, L1.10): `osprey.yaml`'s
`deployment.highest_marking`, rendered as `OSPREY_HIGHEST_MARKING`, defaulting to the handling
scheme's highest. A load marked above it is refused before anything is written, in words that say
the deployment's limit and never the item's content.

**Unset** means the profile's own ceiling where it has one (`PROFILE_CEILINGS`: the cloud-platform
profile's is OFFICIAL-SENSITIVE, ADR-148 decision 10 and Amendment 5), read from `OSPREY_PROFILE`;
only a profile with none, or no profile, takes the scheme's highest. A rendered deployment always
has the ceiling rendered; this is for a Conduit or script that runs without it.

The ingest engine reads it here (`engine.run_recipe` judges every load through it), and so does the
Conduit: an unknown value stops the Conduit's start rather than guess a limit (as an unknown grading
scheme does), since a guessed ceiling would let through what the deployment may not hold.
"""

from __future__ import annotations

import functools
import os
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

from ontology.handling import HandlingScheme, load_uk_le_scheme
from schemas.deployment import PROFILE_CEILINGS, Profile

from .recipe_rules import RecipeRuleError, handling_bindings, literal_handling, template_elements

if TYPE_CHECKING:
    from schemas.domain import Handling
    from schemas.ingest import Recipe


class _Marked(Protocol):
    @property
    def handling(self) -> Handling: ...


#: The rendered `deployment.env` line the Conduit and the ingest service read.
CEILING_ENV = "OSPREY_HIGHEST_MARKING"


#: The rendered `deployment.env` line that names the deployment's profile.
PROFILE_ENV = "OSPREY_PROFILE"


def profile_ceiling(profile: str | None) -> str:
    """The ceiling a profile holds of its own (`PROFILE_CEILINGS`), or "" where it has none or is
    not a profile this build knows."""
    try:
        return PROFILE_CEILINGS.get(Profile((profile or "").strip()), "")
    except ValueError:
        return ""


def configured_marking(environ: Mapping[str, str] | None = None) -> str:
    """The ceiling the environment names: `OSPREY_HIGHEST_MARKING` where it is set, else the
    profile's own (`OSPREY_PROFILE`), else "" (the scheme's highest, `DeploymentCeiling.of`)."""
    env = os.environ if environ is None else environ
    return (env.get(CEILING_ENV) or "").strip() or profile_ceiling(env.get(PROFILE_ENV))


#: The deployment's markings mode and its one marking's label (D-217, D-219), rendered as these
#: two lines.
MODE_ENV = "OSPREY_MARKINGS_MODE"
LABEL_ENV = "OSPREY_MARKING_LABEL"


def off_mode_label(environ: Mapping[str, str] | None = None) -> str:
    """With markings off (D-219) every item is at the one label (default OFFICIAL): that label,
    else "".
    It is the ceiling itself, so a custom label the scheme does not know (PROTECT) is not above it
    (065, D-236). With markings on, "": nothing changes."""
    env = os.environ if environ is None else environ
    if (env.get(MODE_ENV) or "").strip() != "off":
        return ""
    return (env.get(LABEL_ENV) or "").strip() or "OFFICIAL"


class CeilingUnknown(ValueError):
    """`OSPREY_HIGHEST_MARKING` names no classification of the handling scheme: the Conduit does
    not start, rather than guess the deployment's limit."""


#: The words for each kind of refusal (ADR-148 decision 10): the deployment's limit, never the
#: item's content.
_WORDS: dict[str, str] = {
    "load": (
        "This load would write rows marked above this deployment's highest marking, {c}, so "
        "nothing was loaded. Mark the source no higher than {c}, or load it into a deployment "
        "cleared to hold it."
    ),
    "unreadable": (
        "Some rows' classification cannot be read, and such a row is held at the handling "
        "scheme's highest marking, above this deployment's highest, {c}, so nothing was loaded. "
        "Correct the source's classification column, or mark it no higher than {c}."
    ),
    "import": (
        "This file is marked above this deployment's highest marking, {c}, so it was not added. "
        "Mark it no higher than {c}."
    ),
    "write": (
        "This would write something marked above this deployment's highest marking, {c}, so "
        "nothing was written."
    ),
}


class AboveTheDeploymentCeiling(RecipeRuleError):
    """A load, an import or a write is refused whole, before anything is written, because it
    would hold a marking above the deployment's highest (or one that cannot be read). A
    `RecipeRuleError`, so every caller (a run, the run ledger, the Studio's routes) already
    handles it. Its words say the limit, never the content."""

    def __init__(self, ceiling: str, kind: str = "load") -> None:
        super().__init__([_WORDS[kind].format(c=ceiling)])
        self.ceiling = ceiling
        self.kind = kind


@dataclass(frozen=True)
class DeploymentCeiling:
    """The highest classification this deployment may hold, in the scheme it is judged by."""

    marking: str
    scheme: HandlingScheme
    #: With markings off, the one label every item is at (`off_mode_label`): it is the ceiling
    #: itself, so it is never above it, known to the scheme or not. "" with markings on.
    single_label: str = ""

    @classmethod
    def from_env(cls, scheme: HandlingScheme | None = None) -> DeploymentCeiling:
        """The rendered setting, in the scheme the Conduit loads (UK law enforcement,
        `services/api/run_resources.py`). Nothing set is the profile's own ceiling, else the
        scheme's highest: no ceiling (`configured_marking`). With markings off, the one label is
        within it (`off_mode_label`)."""
        return cls.of(
            configured_marking(), scheme or load_uk_le_scheme(), single_label=off_mode_label()
        )

    @classmethod
    def of(cls, raw: str, scheme: HandlingScheme, single_label: str = "") -> DeploymentCeiling:
        """The ceiling a value names: none is the scheme's highest (a caller reading the
        environment passes `configured_marking()`, which has applied the profile's own first); an
        unknown one is refused. With markings off (`single_label`) the ceiling is the one label,
        whatever `raw` says (035, D-237: an install rendered before the label was the ceiling line
        names its profile's top, which the one-marking scheme does not list). No ceiling named at
        all is still none (a script, CI), as before."""
        if single_label and raw:
            return cls(marking=single_label, scheme=scheme, single_label=single_label)
        if not raw:
            return cls(marking=scheme.classification[-1], scheme=scheme, single_label=single_label)
        if raw not in scheme.classification:
            raise CeilingUnknown(
                f"{CEILING_ENV} {raw!r} is not a classification of the {scheme.name} handling "
                f"scheme: use one of {', '.join(scheme.classification)}"
            )
        return cls(marking=raw, scheme=scheme, single_label=single_label)

    def above(self, classification: str) -> bool:
        """Whether `classification` is above the ceiling. One the scheme does not know is treated
        as above it: the ceiling fails closed. With markings off every classification is the one
        label, which is the ceiling, so none is above it."""
        if self.single_label:
            return False  # markings off (038, D-246): every classification reads as the one label
        if classification not in self.scheme.classification:
            return True
        # A one-marking label the scheme does not list stands at the scheme's lowest rank.
        listed = self.marking in self.scheme.classification
        ceiling = self.scheme.classification.index(self.marking) if listed else 0
        return self.scheme.classification.index(classification) > ceiling

    @property
    def is_the_scheme_s_highest(self) -> bool:
        return self.marking == self.scheme.classification[-1]


def refuse_fixed_markings_above_the_ceiling(recipe: Recipe, ceiling: DeploymentCeiling) -> None:
    """What can be judged without a row: a marking no column sets (the recipe's defaults where an
    element binds nothing, or an element's own literal marking), and the floor a bound element
    falls back to on an empty cell, which no cell can lower. Asked before a staged pipeline writes
    its step tables, and again by `run_recipe`."""
    if ceiling.is_the_scheme_s_highest:
        return
    defaults = recipe.defaults.handling
    elements = template_elements(recipe.row_template)
    fixed: list[str] = []
    for element in elements:
        # A bound element's literal holds no classification, so its floor is the defaults'.
        literal = literal_handling(element.handling) or {}
        fixed.append(str(literal.get("classification") or defaults.get("classification") or ""))
    if not elements:
        fixed.append(str(defaults.get("classification") or ""))
    if any(c and ceiling.above(c) for c in fixed):
        raise AboveTheDeploymentCeiling(ceiling.marking)


def _row_classifications(
    recipe: Recipe, row: Mapping[str, str], scheme: HandlingScheme
) -> tuple[set[str], bool]:
    """The classifications one row's elements would be written at, and whether any cannot be read.
    Classification alone is judged, element by element (an element whose `when` does not hold
    writes nothing): each element's own (its literal, else the recipe's default). D-213 (hand-off
    049; ADR-127 Amendment 51): a bound cell is recorded, never the element's marking, so what a row
    states takes no load over the ceiling and a value the scheme does not define is no refusal. A
    bound column the source lacks still cannot be read: that is the pipeline's fault."""
    from .engine import _condition_holds

    defaults = recipe.defaults.handling
    found: set[str] = set()
    unreadable = False
    elements = template_elements(recipe.row_template)
    for element in elements:
        if not _condition_holds(element.when, row):
            continue
        literal = literal_handling(element.handling) or {}
        default = str(literal.get("classification") or defaults.get("classification") or "")
        found.add(default)
        column = handling_bindings(element.handling).get("classification")
        if column is None:
            continue
        if column not in row:
            unreadable = True
    if not elements:
        found.add(str(defaults.get("classification") or ""))
    return {c for c in found if c}, unreadable


def refuse_rows_above_the_ceiling(
    recipe: Recipe, rows: Iterable[Mapping[str, str]], ceiling: DeploymentCeiling
) -> None:
    """Every row's classifications (`_row_classifications`), each distinct combination of the
    columns they depend on resolved once, as the engine's own `_row_markings` keys them, not once
    per row of a million. One row above the ceiling refuses the whole load; one whose
    classification cannot be read refuses it too (the engine holds such a row's sample at the
    scheme's highest), in words that say so."""
    if ceiling.is_the_scheme_s_highest:
        return
    refuse_fixed_markings_above_the_ceiling(recipe, ceiling)
    columns: set[str] = set()
    for element in template_elements(recipe.row_template):
        bound = handling_bindings(element.handling).get("classification")
        if bound is not None:
            columns.add(bound)
        if element.when is not None:
            columns.add(element.when.field)
    ordered = sorted(columns)
    seen: set[tuple[tuple[bool, str | None], ...]] = set()
    unreadable = False
    for row in rows:
        # A column the row lacks is not the same as one it has empty (the first is unreadable).
        key = tuple((c in row, row.get(c)) for c in ordered)
        if key in seen:
            continue
        seen.add(key)
        found, cannot_read = _row_classifications(recipe, row, ceiling.scheme)
        if any(ceiling.above(c) for c in found):
            raise AboveTheDeploymentCeiling(ceiling.marking)
        unreadable = unreadable or cannot_read
    if unreadable:
        raise AboveTheDeploymentCeiling(ceiling.marking, "unreadable")


@functools.lru_cache(maxsize=8)
def _ceiling_for(raw: str, single_label: str = "") -> DeploymentCeiling:
    """The ceiling a rendered value names, read once per value (the scheme is a file)."""
    return DeploymentCeiling.of(raw, load_uk_le_scheme(), single_label=single_label)


def refuse_writes_above_the_ceiling(writes: Iterable[_Marked]) -> None:
    """The backstop (L1.10, the orchestrator's (a)): node or link writes, judged by their own
    marking before the store is reached. The dataset-stamping graph asks it of every write, so a
    path the engine's own check never sees (a demo seed writing the graph directly) cannot write
    above the ceiling either. The ceiling is the rendered setting, else the profile's own, read
    once per value."""
    ceiling = _ceiling_for(configured_marking(), off_mode_label())
    if ceiling.is_the_scheme_s_highest:
        return
    if any(ceiling.above(write.handling.classification) for write in writes):
        raise AboveTheDeploymentCeiling(ceiling.marking, "write")
