"""Screen or plain prompts: the one place that decides (0.7.6 step A; ADR-114 Amendment 53).

Standard library only, and it imports nothing of the screen: deciding must not load Textual, which
`ospreyflow --help` and `install --plain` are held never to do
(`tests/cli/test_screen_selection.py`).
"""

from __future__ import annotations

from typing import Literal

Mode = Literal["screen", "plain"]


def choose(
    *, stdin_tty: bool, stdout_tty: bool, plain: bool, no_questions: bool, extra: bool
) -> Mode:
    """The screen only for a person at a real terminal who has not asked for the plain prompts and
    is going to be asked questions (`--yes`, `--config` and `--quiet` ask none, or want no show),
    and only where its extra is installed. Every other case is the plain mode, which stays whole."""
    if not (stdin_tty and stdout_tty):
        return "plain"
    if plain or no_questions or not extra:
        return "plain"
    return "screen"


def missing_extra_line(
    *, stdin_tty: bool, stdout_tty: bool, plain: bool, no_questions: bool, extra: bool, command: str
) -> str | None:
    """The one line said when the screen would have been chosen had its extra been there: what
    happened and what to do. Derived from `choose`, so the two cannot disagree about when."""
    wanted = choose(
        stdin_tty=stdin_tty, stdout_tty=stdout_tty, plain=plain, no_questions=no_questions,
        extra=True,
    )  # fmt: skip
    if wanted == "screen" and not extra:
        return (
            "the install screen is not installed, so you will be asked in plain prompts. "
            f"To get the screen, run: {command}"
        )
    return None
