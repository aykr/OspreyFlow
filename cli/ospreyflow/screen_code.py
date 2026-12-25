"""The one-time code on the install's last screen (0.7.7 INS-2 part 3; the drawing "Ready", D-393).

The install's codes come back to it over a channel of their own (`main._step_with_codes`), never as
a step's line, so neither the screen's log, `install.log`, the runner's redactor nor any file holds
them. This module is where they are drawn: on the Ready screen alone, masked until S is pressed,
shown then, once, and forgotten when the person says they have passed it on (Enter) or leaves.
Several first people (D-222) each have a line.

`OneTimeCodes` holds them in memory and never says them except through `code_lines` while shown:
its `repr` names the people, never a code, so an object written to a log by mistake holds none.

Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Literal

#: The drawing's mask, and the same in plain characters (INS-1: plain characters where needed).
MASK = "••••-••••-••••"
PLAIN_MASK = "****-****-****"
#: The drawing's words beside the code.
PRESS_S = "press S to show it, once"
PRESS_S_MANY = "press S to show them, once"
NOT_KEPT = "It is not kept in any file, or in the log."
CHOOSE_PASSWORD = "They choose a password at first sign-in."
PASS_IT_ON = "shown once: pass it on now"
FORGOTTEN = "shown, and forgotten"

State = Literal["hidden", "shown", "forgotten"]


class OneTimeCodes:
    """The install's one-time codes (username, code), in memory, until shown once."""

    def __init__(self, codes: Iterable[tuple[str, str]]) -> None:
        self._codes = [(str(user), str(code)) for user, code in codes]
        self._state: State = "hidden"

    @property
    def state(self) -> State:
        return self._state

    @property
    def people(self) -> tuple[str, ...]:
        return tuple(user for user, _ in self._codes)

    def __bool__(self) -> bool:
        return bool(self._codes)

    def __repr__(self) -> str:
        return f"OneTimeCodes(people={list(self.people)!r}, state={self._state!r})"

    __str__ = __repr__

    def show(self) -> None:
        """S: the codes are shown, once. Pressed again, or once forgotten, nothing changes."""
        if self._state == "hidden" and self._codes:
            self._state = "shown"

    def forget(self) -> None:
        """Enter, or leaving the screen: the codes are dropped and cannot be shown again."""
        self._codes = [(user, "") for user, _ in self._codes]
        self._state = "forgotten"

    def code_of(self, user: str) -> str:
        """The person's code while shown; empty otherwise."""
        if self._state != "shown":
            return ""
        return next(code for name, code in self._codes if name == user)


def code_lines(codes: OneTimeCodes, *, plain: bool = False, indent: str = "    ") -> list[str]:
    """The Ready screen's lines for the code: masked and how to show it, the code itself once shown,
    or that it was shown and is forgotten. Nothing when there is no code (the first boot's code
    went to the secret store)."""
    if not codes:
        return []
    mask = PLAIN_MASK if plain else MASK
    label_one, label_many = "One-time code", "One-time codes"
    pad = " " * len(f"{label_one}    ")
    tail = [f"{indent}{pad}{NOT_KEPT}", f"{indent}{pad}{CHOOSE_PASSWORD}"]
    if len(codes.people) == 1:
        user = codes.people[0]
        if codes.state == "hidden":
            first = f"{indent}{label_one}    {mask}     {PRESS_S}"
        elif codes.state == "shown":
            first = f"{indent}{label_one}    {codes.code_of(user)}     {PASS_IT_ON}"
        else:
            first = f"{indent}{label_one}    {FORGOTTEN}"
        return [first, *tail]
    head = {
        "hidden": f"{indent}{label_many}   {PRESS_S_MANY}",
        "shown": f"{indent}{label_many}   {PASS_IT_ON}",
        "forgotten": f"{indent}{label_many}   {FORGOTTEN}",
    }[codes.state]
    width = max(len(user) for user in codes.people)
    rows = []
    for user in codes.people:
        said = {"hidden": mask, "shown": codes.code_of(user), "forgotten": ""}[codes.state]
        rows.append(f"{indent}  {user.ljust(width)}  {said}".rstrip())
    return [head, *rows, *tail]
