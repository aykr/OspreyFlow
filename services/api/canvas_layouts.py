"""A person's own canvas layouts, on the server (0.7.6 item UX-1): positions per canvas, divider
sizes per divider group, per person, per dataset or case.

**A person reads and writes only their own (rule 3).** Their id is in every read's `WHERE` and in
every write's key: another person's layout of the same canvas is never read, counted or changed. The
scope (a dataset or a case) is the route's, judged there before the store is asked (the dataset's
gate, the case's level); the store keeps each scope's apart. **The scope's right is asked again
here** (hand-off 011): a dataset's canvases are Load data's, kept for a holder of `edit_pipelines`
(the right of the dataset map's own reads); a case's Graph and Map are its working set, kept for a
holder of `investigate` (R103). Without it, the read and the write are refused and nothing is kept.

**Graph and Map share one set of divider sizes** (the owner's word): their dividers are kept under
one group, `graph-map`, and so are their panels (0.7.6 item S.9: the Analyse panel's width, the
side panels' state); every other canvas's dividers and panels are its own (a pipeline's canvas by
its kind, `pipeline`, so every pipeline canvas keeps the person's one sizing). Positions are each
canvas's own.

**Each person's view of each canvas** (hand-off 013 item 2, the adviser's D-190): the zoom and the
centre, kept under the canvas's own name (`view:<canvas>`), never its divider group, so Graph's and
Map's are apart and each board (`board:<id>`) and each pipeline keeps its own. Read and written as
the rest is: the person's id in the read's `WHERE` and in the write's key, so another's is never
read or changed.

The in-memory store answers as the Postgres one (rule 15).
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any, Protocol

import asyncpg

from schemas.canvas_layouts import (
    CanvasLayout,
    CanvasLayoutInput,
    CanvasPosition,
    CanvasView,
    PanelState,
    ScopeKind,
)
from schemas.domain import Principal
from schemas.rights import Right, rights_for

#: The canvases whose dividers are one set (the owner's word of 16 December 2026).
_SHARED_DIVIDERS = {"graph": "graph-map", "map": "graph-map"}


#: The right each scope's layouts are kept for (hand-off 011; R103).
SCOPE_RIGHT: dict[str, Right] = {"dataset": Right.EDIT_PIPELINES, "case": Right.INVESTIGATE}


class LayoutRightRequired(PermissionError):
    """The person does not hold the right the scope's layouts are kept for; nothing read or kept."""

    def __init__(self, right: Right) -> None:
        super().__init__(right.value)
        self.right = right


def _may_keep(principal: Principal, scope_kind: ScopeKind) -> None:
    right = SCOPE_RIGHT[scope_kind]
    if right not in rights_for(principal.roles):
        raise LayoutRightRequired(right)


def view_part(canvas: str) -> str:
    """D-190: the part a canvas's view is kept under: its own name, never shared as dividers are."""
    return f"view:{canvas}"


def divider_group(canvas: str) -> str:
    """The group a canvas's dividers are kept under: Graph's and Map's one, else its own kind."""
    kind = canvas.split(":", 1)[0]
    return _SHARED_DIVIDERS.get(kind, kind)


class CanvasLayouts(Protocol):
    async def read(
        self, principal: Principal, scope_kind: ScopeKind, scope_id: str, canvas: str
    ) -> CanvasLayout: ...

    async def write(
        self,
        principal: Principal,
        scope_kind: ScopeKind,
        scope_id: str,
        canvas: str,
        layout: CanvasLayoutInput,
    ) -> CanvasLayout: ...


def _positions(raw: dict[str, Any]) -> dict[str, CanvasPosition]:
    return {k: CanvasPosition.model_validate(v) for k, v in raw.items()}


def _panels(raw: dict[str, Any]) -> dict[str, PanelState]:
    return {k: PanelState.model_validate(v) for k, v in raw.items()}


def _view(raw: dict[str, Any] | None) -> CanvasView | None:
    return None if raw is None else CanvasView.model_validate(raw)


class InMemoryCanvasLayouts:
    def __init__(self) -> None:
        #: (person, scope kind, scope, "positions:<canvas>" or "dividers:<group>") -> the saved map.
        self._kept: dict[tuple[str, str, str, str], dict[str, Any]] = {}

    async def read(
        self, principal: Principal, scope_kind: ScopeKind, scope_id: str, canvas: str
    ) -> CanvasLayout:
        _may_keep(principal, scope_kind)
        key = (principal.id, scope_kind, scope_id)
        return CanvasLayout(
            canvas=canvas,
            positions=_positions(self._kept.get((*key, f"positions:{canvas}"), {})),
            dividers=dict(self._kept.get((*key, f"dividers:{divider_group(canvas)}"), {})),
            panels=_panels(self._kept.get((*key, f"panels:{divider_group(canvas)}"), {})),
            view=_view(self._kept.get((*key, view_part(canvas)))),
        )

    async def write(
        self,
        principal: Principal,
        scope_kind: ScopeKind,
        scope_id: str,
        canvas: str,
        layout: CanvasLayoutInput,
    ) -> CanvasLayout:
        _may_keep(principal, scope_kind)
        key = (principal.id, scope_kind, scope_id)
        if layout.positions is not None:
            self._kept[(*key, f"positions:{canvas}")] = {
                k: v.model_dump() for k, v in layout.positions.items()
            }
        if layout.dividers is not None:
            self._kept[(*key, f"dividers:{divider_group(canvas)}")] = dict(layout.dividers)
        if layout.panels is not None:
            self._kept[(*key, f"panels:{divider_group(canvas)}")] = {
                k: v.model_dump() for k, v in layout.panels.items()
            }
        if layout.view is not None:
            self._kept[(*key, view_part(canvas))] = layout.view.model_dump()
        return await self.read(principal, scope_kind, scope_id, canvas)


_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS canvas_layouts (
    principal_id TEXT NOT NULL,
    scope_kind TEXT NOT NULL CHECK (scope_kind IN ('dataset', 'case')),
    scope_id TEXT NOT NULL,
    part TEXT NOT NULL,
    content JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (principal_id, scope_kind, scope_id, part)
);
"""


class PostgresCanvasLayouts:
    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        self._owns_pool = owns_pool

    @classmethod
    async def connect(cls, dsn: str, *, pool: asyncpg.Pool | None = None) -> PostgresCanvasLayouts:
        # 005 B5-1: a Conduit lends its audit pool, as AccessSourcesStore's does (hand-off 090): its
        # own pool took one Conduit past CONDUIT_POOL_CEILING (0.7.6 added three stores of 4). A
        # command run on its own, outside a Conduit, opens a pool of its own.
        owns = pool is None
        if pool is None:
            pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool, owns_pool=owns)

    async def close(self) -> None:
        if self._owns_pool:
            await self._pool.close()

    async def read(
        self, principal: Principal, scope_kind: ScopeKind, scope_id: str, canvas: str
    ) -> CanvasLayout:
        _may_keep(principal, scope_kind)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT part, content FROM canvas_layouts WHERE principal_id = $1 "
                "AND scope_kind = $2 AND scope_id = $3 AND part = ANY($4::text[])",
                principal.id, scope_kind, scope_id,
                [f"positions:{canvas}", f"dividers:{divider_group(canvas)}",
                 f"panels:{divider_group(canvas)}", view_part(canvas)],
            )  # fmt: skip
        kept = {
            r["part"].split(":", 1)[0]: (
                json.loads(r["content"]) if isinstance(r["content"], str) else r["content"]
            )
            for r in rows
        }
        return CanvasLayout(
            canvas=canvas,
            positions=_positions(kept.get("positions", {})),
            dividers=dict(kept.get("dividers", {})),
            panels=_panels(kept.get("panels", {})),
            view=_view(kept.get("view")),
        )

    async def write(
        self,
        principal: Principal,
        scope_kind: ScopeKind,
        scope_id: str,
        canvas: str,
        layout: CanvasLayoutInput,
    ) -> CanvasLayout:
        _may_keep(principal, scope_kind)
        parts: list[tuple[str, str]] = []
        if layout.positions is not None:
            positions = {k: v.model_dump() for k, v in layout.positions.items()}
            parts.append((f"positions:{canvas}", json.dumps(positions)))
        if layout.dividers is not None:
            parts.append((f"dividers:{divider_group(canvas)}", json.dumps(layout.dividers)))
        if layout.panels is not None:
            panels = {k: v.model_dump() for k, v in layout.panels.items()}
            parts.append((f"panels:{divider_group(canvas)}", json.dumps(panels)))
        if layout.view is not None:
            parts.append((view_part(canvas), json.dumps(layout.view.model_dump())))
        now = datetime.now(UTC)
        async with self._pool.acquire() as conn, conn.transaction():
            for part, content in parts:
                await conn.execute(
                    "INSERT INTO canvas_layouts (principal_id, scope_kind, scope_id, part, "
                    "content, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6) "
                    "ON CONFLICT (principal_id, scope_kind, scope_id, part) "
                    "DO UPDATE SET content = EXCLUDED.content, updated_at = EXCLUDED.updated_at",
                    principal.id, scope_kind, scope_id, part, content, now,
                )  # fmt: skip
        return await self.read(principal, scope_kind, scope_id, canvas)
