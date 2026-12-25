"""Admin › API reference's document (0.7.6 hand-off 015, API-1; the owner's rulings D-184, D-186).

The Conduit's own OpenAPI document with each operation's right beside it as `x-osprey-right`: the
right its route declares through `require_right` (the dependency's `required_right`, the attribute
`test_route_rights.py`'s `_declared` reads), or `None` for a route with no right of its own. Nothing
else is read for it: not the route's name, its path or its body, so the reference can never say a
right the route does not ask. A route left out of the schema is not described.

API-2 (0.7.7; the owner's D-378): each operation also carries the register's words for its route,
from the route registry by the route's name (`route_registry.ROUTE_WORDS`), each under its own name
with no prefix: `group`, `area`, `audience`, `used_by` (a list), `reason` and `decision`, and its
one-line `summary` in place of the one FastAPI makes from the function's name. A route with no words
(one the owner's final list says goes, not yet gone) is given none, and keeps FastAPI's summary.

The document passed in is copied, never changed: `app.openapi()` caches its answer for every caller.
Since API-DOC (the owner's answer of 23 December 2026) this is the API's one document: `GET
/v1/openapi.json` is retired.
"""

from __future__ import annotations

import copy
from collections.abc import Iterable
from typing import Any

from fastapi.routing import APIRoute
from starlette.routing import BaseRoute

FIELD = "x-osprey-right"
#: API-2: the register's words, each under its own name (D-378; Admin › API register reads them).
WORDS = ("group", "area", "summary", "audience", "used_by", "reason", "decision")


def declared_right(route: APIRoute) -> str | None:
    """The right `route` declares in its decorator (`require_right`), or `None`."""
    for dependency in route.dependant.dependencies:
        right = getattr(dependency.call, "required_right", None)
        if right is not None:
            return str(right)
    return None


def words_of(route: APIRoute) -> dict[str, Any]:
    """The register's words for `route` (API-2), by its name; none for a route without them."""
    from services.api.route_registry import ROUTE_WORDS

    words = ROUTE_WORDS.get(route.name)
    if words is None:
        return {}
    given = words._asdict()
    given["used_by"] = list(words.used_by)
    return {name: given[name] for name in WORDS}


def with_rights(document: dict[str, Any], routes: Iterable[BaseRoute]) -> dict[str, Any]:
    """A copy of `document`, `x-osprey-right` and the register's words (API-2) on every operation a
    route in `routes` describes."""
    described = copy.deepcopy(document)
    paths = described.get("paths", {})
    for route in routes:
        if not isinstance(route, APIRoute) or not route.include_in_schema:
            continue
        item = paths.get(route.path_format)
        if item is None:
            continue
        right = declared_right(route)
        words = words_of(route)
        for method in route.methods or ():
            operation = item.get(method.lower())
            if operation is not None:
                operation[FIELD] = right
                operation.update(words)
    return described
