"""Admin › API reference's document (0.7.6 hand-off 015, API-1; the owner's rulings D-184, D-186).

The Conduit's own OpenAPI document with each operation's right beside it as `x-osprey-right`: the
right its route declares through `require_right` (the dependency's `required_right`, the attribute
`test_route_rights.py`'s `_declared` reads), or `None` for a route with no right of its own. Nothing
else is read for it: not the route's name, its path or its body, so the reference can never say a
right the route does not ask. A route left out of the schema is not described.

The document passed in is copied, never changed: `app.openapi()` caches its answer, and
`GET /v1/openapi.json` publishes that answer without the field.
"""

from __future__ import annotations

import copy
from collections.abc import Iterable
from typing import Any

from fastapi.routing import APIRoute
from starlette.routing import BaseRoute

FIELD = "x-osprey-right"


def declared_right(route: APIRoute) -> str | None:
    """The right `route` declares in its decorator (`require_right`), or `None`."""
    for dependency in route.dependant.dependencies:
        right = getattr(dependency.call, "required_right", None)
        if right is not None:
            return str(right)
    return None


def with_rights(document: dict[str, Any], routes: Iterable[BaseRoute]) -> dict[str, Any]:
    """A copy of `document`, `x-osprey-right` on every operation a route in `routes` describes."""
    described = copy.deepcopy(document)
    paths = described.get("paths", {})
    for route in routes:
        if not isinstance(route, APIRoute) or not route.include_in_schema:
            continue
        item = paths.get(route.path_format)
        if item is None:
            continue
        right = declared_right(route)
        for method in route.methods or ():
            operation = item.get(method.lower())
            if operation is not None:
                operation[FIELD] = right
    return described
