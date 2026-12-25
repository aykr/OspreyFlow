"""The lines at the top of every install screen (0.7.7 INS-1 point 1; the owner's drawings, D-389).

One function, `top_lines`, draws them for the questions, the install, the end and a failure: the
product's name, the journey with the current part marked, one bar with its words beside it, and a
rule. The bar is never the only sign of a state: "Step 2 of 7: Build the service", "Stopped at step
5 of 7" and "All 7 steps done" are said in words next to it, and the journey marks the part with
brackets, not colour. Where the terminal cannot draw blocks the bar is drawn in plain characters.

Each line is at most 80 columns, so every screen works at 80 by 24.

Standard library only (ADR-114 decision 3): the screens draw what this returns.
"""

from __future__ import annotations

import os
import sys
from typing import Literal

from . import questions

Kind = Literal["intro", "question", "install", "stopped", "ready", "file", "plan"]

TITLE = "OspreyFlow install"
JOURNEY = ("Your answers", "Install", "Ready")
#: A cloud server's or a cluster's journey: a plan comes before anything is made (D-393).
JOURNEY_PLAN = ("Your answers", "Plan", "Install", "Ready")
#: What the bar says on the screen a cloud server or a cluster starts from (D-393).
FROM_FILE = "Read from install.yaml"
#: What the bar says on the plan screen (D-393, "The plan"; seat 1's 060).
NOTHING_MADE_YET = "Nothing has been made yet"
#: How wide the bar is, and the rule under it.
BAR_WIDTH = 26
RULE_WIDTH = 60
INDENT = "  "
#: The part of the journey each kind of screen is in (1, 2 or 3).
_PART: dict[str, int] = {
    "intro": 1, "question": 1, "install": 2, "stopped": 2, "ready": 3, "file": 1,
}  # fmt: skip
#: The same on a route whose journey has a plan (`JOURNEY_PLAN`): the plan is its second part.
_PART_WITH_PLAN: dict[str, int] = {
    "intro": 1, "question": 1, "file": 1, "plan": 2, "install": 3, "stopped": 3, "ready": 4,
}  # fmt: skip


def can_draw_blocks(encoding: str | None, term: str | None) -> bool:
    """Whether a terminal that writes `encoding`, under `term`, can be given block characters."""
    if not encoding or term == "dumb":
        return False
    try:
        "█░─".encode(encoding)
    except (LookupError, UnicodeEncodeError):
        return False
    return True


def blocks_here() -> bool:
    """`can_draw_blocks` for the terminal this command is running in."""
    return can_draw_blocks(getattr(sys.stdout, "encoding", None), os.environ.get("TERM"))


def journey(part: int, parts: tuple[str, ...] = JOURNEY) -> str:
    """ "[ Your answers ]   >   Install   >   Ready", with the `part`th (from 1) in brackets."""
    words = [f"[ {name} ]" if number == part else name for number, name in enumerate(parts, 1)]
    return INDENT + "   >   ".join(words)


def bar(progress: float, blocks: bool = True) -> str:
    """The bar, `progress` (0 to 1) of it filled."""
    filled = max(0, min(BAR_WIDTH, round(BAR_WIDTH * progress)))
    full, empty = ("█", "░") if blocks else ("#", "-")
    return full * filled + empty * (BAR_WIDTH - filled)


def rule(blocks: bool = True) -> str:
    return INDENT + ("─" if blocks else "-") * RULE_WIDTH


def top_lines(
    kind: Kind,
    *,
    step: int = 0,
    total: int = 0,
    name: str = "",
    fraction: float = 0.0,
    blocks: bool = True,
    with_plan: bool = False,
) -> list[str]:
    """The five lines. `step` of `total` is where the screen is; `name` is the step's own;
    `fraction` is how much of an install step something has counted (0 where nothing has: the
    bar then moves only when a step is done). Each install step has an equal share of the bar."""
    if kind == "intro":
        progress, said = 0.0, questions.INTRO_LINE
    elif kind == "file":
        progress, said = 0.0, FROM_FILE
    elif kind == "question":
        progress, said = step / total, f"Step {step} of {total}: {name}"
    elif kind == "install":
        progress, said = (step - 1 + fraction) / total, f"Step {step} of {total}: {name}"
    elif kind == "stopped":
        progress, said = (step - 1 + fraction) / total, f"Stopped at step {step} of {total}"
    elif kind == "plan":
        progress, said = 0.0, NOTHING_MADE_YET
    else:
        progress, said = 1.0, f"All {total} steps done"
    return [
        TITLE,
        "",
        journey(
            (_PART_WITH_PLAN if with_plan or kind == "plan" else _PART)[kind],
            JOURNEY_PLAN if with_plan or kind in ("file", "plan") else JOURNEY,
        ),
        f"{INDENT}{bar(progress, blocks)}  {said}",
        rule(blocks),
    ]
