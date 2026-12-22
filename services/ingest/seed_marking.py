"""A single-marking deployment's seeds at its one marking (D-219 question 2 (a), hand-off 062;
ADR-157 Amendment 5 point 7).

In a deployment with `markings.mode: off` the demo and review seeds put every item, person and
source at the single marking: the seed's own data, relabelled as it is written, never a filter. Two
things together turn it on: the seed's own switch (`OSPREY_SEED_AT_SINGLE_MARKING=1`, which
`scripts.seed_internal` passes to its one-shot containers, and which the Conduit never has) and the
deployment's mode (`OSPREY_MARKINGS_MODE=off`, with its `OSPREY_MARKING_LABEL`). Either alone
changes nothing, so a deployment of several markings, a test and the Conduit's own writes keep
every marking as given, and the store's enforcement stays as ADR-157 built it.

Three places a seed writes a marking take it from here:
- the dataset-stamping graph (`services.api.dataset_scope`), for a write that names its dataset (a
  seed's; a request's write names none and is never relabelled): every node and link;
- a recipe run by a seed (`engine.run_recipe`): its default and its literal markings, so the items
  it loads and the source it records are at the one marking (a marking bound to a column is only
  recorded, D-213, and stays bound);
- the analytics store a seed loads events into (`scripts.seed_analytics`): each event's, and each
  of its ends', marking.
"""

from __future__ import annotations

import os
from collections.abc import Iterator, Mapping, Sequence
from typing import Any

from pydantic import BaseModel

from schemas.domain import Handling

#: The seed's own switch: set only on a seed's one-shot container (`seed_internal._switch_args`).
SEED_SWITCH = "OSPREY_SEED_AT_SINGLE_MARKING"


def seed_marking(environ: Mapping[str, str] | None = None) -> str | None:
    """The single marking a seed writes at, or None: the seed's switch and the deployment's `off`
    mode, together."""
    env = os.environ if environ is None else environ
    if (env.get(SEED_SWITCH) or "").strip() != "1":
        return None
    if (env.get("OSPREY_MARKINGS_MODE") or "").strip() != "off":
        return None
    return (env.get("OSPREY_MARKING_LABEL") or "").strip() or "OFFICIAL"


def relabelled[Model: BaseModel](model: Model, label: str) -> Model:
    """`model` with each of its own `Handling` fields at `label`, the rest of each handling as
    written; a field that is None (an end not known) stays None."""
    update = {
        name: value.model_copy(update={"classification": label})
        for name, value in ((n, getattr(model, n)) for n in type(model).model_fields)
        if isinstance(value, Handling)
    }
    return model.model_copy(update=update) if update else model


def relabel_all[Model: BaseModel](models: Sequence[Model], label: str | None) -> list[Model]:
    return list(models) if label is None else [relabelled(m, label) for m in models]


def handlings_in(value: Any) -> Iterator[dict[str, Any]]:
    """Every `handling` mapping in a recipe's dump, its defaults' first, in order."""
    if isinstance(value, Mapping):
        for key, inner in value.items():
            if key == "handling" and isinstance(inner, dict):
                yield inner
            else:
                yield from handlings_in(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from handlings_in(inner)


def recipe_at[Model: BaseModel](recipe: Model, label: str | None) -> Model:
    """A recipe with its default and literal markings at `label`; a marking bound to a column is
    left bound. None: the recipe itself."""
    if label is None:
        return recipe
    dumped = recipe.model_dump(mode="json")
    for handling in handlings_in(dumped):
        if isinstance(handling.get("classification"), str):
            handling["classification"] = label
    return type(recipe).model_validate(dumped)


class _AtTheSeedMarking:
    """An analytics store whose loads are at the seed's marking; the rest is the store's own."""

    def __init__(self, inner: Any, label: str) -> None:
        self._inner = inner
        self._label = label

    async def load_events(self, records: Sequence[BaseModel]) -> None:
        await self._inner.load_events(relabel_all(records, self._label))

    async def load_geometries(self, records: Sequence[BaseModel]) -> None:
        await self._inner.load_geometries(relabel_all(records, self._label))

    async def load_alert_facts(self, facts: Sequence[BaseModel]) -> None:
        await self._inner.load_alert_facts(relabel_all(facts, self._label))

    def __getattr__(self, name: str) -> Any:
        return getattr(self._inner, name)


def at_the_seed_marking(analytics: Any, label: str | None) -> Any:
    """The analytics store a seed loads into, at `label`; with none, the store itself."""
    return analytics if label is None else _AtTheSeedMarking(analytics, label)
