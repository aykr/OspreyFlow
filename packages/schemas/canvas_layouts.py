"""A person's own canvas layout (0.7.6 item UX-1, the owner's word of 16 December 2026): where they
put each item on a canvas, and how they sized its dividers, kept on the server per person, per
dataset or case, per canvas. Graph and Map share one set of divider sizes. 0.7.6 item S.9: with
them, each person's panels: the Analyse panel's width and the side panels' state (open, narrow or
hidden, as the v8 prototype's side column), kept and shared as the dividers are.

Bounded so a layout cannot grow without end: at most 5,000 positions and 20 dividers; a position is
two finite numbers; a divider is a fraction of its space, 0 to 1. A canvas is named by a short slug,
with the item it is of after a colon (`pipeline:<id>`, `board:<id>`).

The saved view (hand-off 013 item 2, the adviser's D-190): each canvas's zoom and centre as the
person left it, kept per person and per canvas (Graph's and Map's apart), never among the positions
and never filtered with them. The zoom is the canvas's camera's percentage
(`apps/pages/modules/canvas-camera.ts`, `Camera.percent()`); the centre is in the canvas's own
drawing coordinates. Bounded loosely, so every camera's own limits fit inside: the shared camera's
25% to 400%, Sigma's (100 / its ratio) and MapLibre's (levels 0 to 24, as 100 * 2^level, up to
about 1.7e9); so the zoom is more than 0.001% and at most 2e9%, a coordinate at most 1e9 either
way, each a finite number, never a string or a bool.
"""

from __future__ import annotations

import math
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

#: A canvas's name: `dataset-map`, `graph`, `map`, `board`, or `pipeline:<id>`.
CANVAS_NAME = r"^[a-z][a-z0-9-]{0,40}(:[A-Za-z0-9_-]{1,64})?$"
MAX_POSITIONS = 5000
MAX_DIVIDERS = 20
MAX_PANELS = 20
#: A panel's width in pixels, when the person has dragged it (S.9).
MIN_PANEL_WIDTH, MAX_PANEL_WIDTH = 160, 2000
#: A saved view's zoom, in percent, and its centre's reach either way (D-190).
MIN_VIEW_ZOOM, MAX_VIEW_ZOOM = 0.001, 2e9
MAX_VIEW_COORDINATE = 1e9

ScopeKind = Literal["dataset", "case"]
_Key = Annotated[str, StringConstraints(min_length=1, max_length=200)]
_DividerName = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9-]{0,40}$")]


class CanvasPosition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    x: float
    y: float

    @field_validator("x", "y")
    @classmethod
    def _finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("a position is two finite numbers")
        return value


class PanelState(BaseModel):
    """0.7.6 item S.9: a panel as the person left it: open, narrow or hidden, and its width in
    pixels if they dragged it."""

    model_config = ConfigDict(extra="forbid")

    state: Literal["open", "narrow", "hidden"]
    width: int | None = Field(default=None, ge=MIN_PANEL_WIDTH, le=MAX_PANEL_WIDTH)


def _view_number(lo: float, hi: float) -> Any:
    """A finite number within `lo` and `hi`, never a string or a bool (strict)."""
    return Field(strict=True, allow_inf_nan=False, ge=lo, le=hi)


class CanvasView(BaseModel):
    """Hand-off 013 item 2 (D-190): a canvas's view as the person left it: its zoom, in percent
    (the camera's `percent()`), and the drawing's point at the view's middle."""

    model_config = ConfigDict(extra="forbid")

    zoom: float = _view_number(MIN_VIEW_ZOOM, MAX_VIEW_ZOOM)
    x: float = _view_number(-MAX_VIEW_COORDINATE, MAX_VIEW_COORDINATE)
    y: float = _view_number(-MAX_VIEW_COORDINATE, MAX_VIEW_COORDINATE)


class CanvasLayoutInput(BaseModel):
    """What a person saves of a canvas: its positions, its dividers, its panels, its view, or any
    of them. What is left out is kept as it was."""

    model_config = ConfigDict(extra="forbid")

    positions: dict[_Key, CanvasPosition] | None = Field(default=None, max_length=MAX_POSITIONS)
    dividers: dict[_DividerName, Annotated[float, Field(ge=0, le=1)]] | None = Field(
        default=None, max_length=MAX_DIVIDERS
    )
    panels: dict[_DividerName, PanelState] | None = Field(default=None, max_length=MAX_PANELS)
    view: CanvasView | None = None


class CanvasLayout(BaseModel):
    """A person's own layout of one canvas, as they saved it; empty when they have saved none."""

    model_config = ConfigDict(extra="forbid")

    canvas: str
    positions: dict[str, CanvasPosition] = Field(default_factory=dict)
    dividers: dict[str, float] = Field(default_factory=dict)
    panels: dict[str, PanelState] = Field(default_factory=dict)
    #: The person's own view of this canvas (D-190); none until they save one.
    view: CanvasView | None = None


ALL_MODELS: list[type[BaseModel]] = [
    CanvasPosition,
    PanelState,
    CanvasView,
    CanvasLayoutInput,
    CanvasLayout,
]
