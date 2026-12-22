"""One progress interface for an install, for the plain prompts and the terminal screen alike
(0.7.6; the design note's §2).

The install's stages used to say themselves with a bare `print` (`install: fetch the map fonts`, `…
done in 3s`). A screen cannot be built on text it would have to scrape, so each stage is an
**event**,
and a *reporter* turns events into output: `PlainReporter` prints exactly the lines an install has
always printed (the existing tests pin them), the screen's reporter draws rows. The two cannot
drift,
because the steps call `ctx.report(event)` and never print for themselves.

Standard library only: the command's dependency gate (ADR-114 decision 3) applies to this module.
"""

from __future__ import annotations

import json
import os
import threading
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class StageBegan:
    """A stage started. `index` and `of` are set for a stage that is one of a counted series."""

    id: str
    label: str
    index: int | None = None
    of: int | None = None
    #: A stage of the install's own (`ctx.step`), drawn by a screen and said by nothing in plain
    #: mode: the plain output has never carried a line for it.
    screen_only: bool = False


@dataclass(frozen=True)
class StageEnded:
    """A stage ended after `seconds`: `done`, `skipped` (said in `said`) or `failed`."""

    id: str
    label: str
    seconds: float
    outcome: Literal["done", "skipped", "failed"] = "done"
    said: str = ""
    screen_only: bool = False


@dataclass(frozen=True)
class Output:
    """A line of a step's own text (Docker's, a fetch's), shown as it is made."""

    line: str


@dataclass(frozen=True)
class Warned:
    """Something that does not stop the install and that the person should do something about."""

    what: str
    fix: str


@dataclass(frozen=True)
class Failed:
    """The install stopped at `stage` with `code`; `fix` is the command that cleans up, or empty."""

    stage: str
    code: int
    fix: str = ""


@dataclass(frozen=True)
class Finished:
    """The install is done: the lines it ends with (the address, the sign-in file's path, the
    HTTPS trust words, the map hint), said by the same code in plain mode and on the screen."""

    lines: tuple[str, ...]


Event = StageBegan | StageEnded | Output | Warned | Failed | Finished
Reporter = Callable[[Event], None]


def event_from_json(line: str) -> StageBegan | StageEnded:
    """One line `harness.apply --progress-events` wrote to its descriptor, as the event it is.
    Raises ValueError for anything else: the descriptor, never standard output, is where these
    come from, so a line there that merely looks like one is not passed here (rule 15). The
    stages are the screen's rows, said in plain mode by `apply`'s own text, hence `screen_only`."""
    try:
        found = json.loads(line)
    except json.JSONDecodeError as bad:
        raise ValueError("not JSON") from bad
    if not isinstance(found, dict):
        raise ValueError("not an object")
    stage, label = found.get("id"), found.get("label")
    if not isinstance(stage, str) or not isinstance(label, str) or not stage:
        raise ValueError("no id or label")
    if found.get("event") == "stage_began":
        index, of = found.get("index"), found.get("of")
        for number in (index, of):
            if number is not None and (isinstance(number, bool) or not isinstance(number, int)):
                raise ValueError("index and of are whole numbers")
        return StageBegan(stage, label, index, of, screen_only=True)
    if found.get("event") == "stage_ended":
        seconds, outcome, said = found.get("seconds"), found.get("outcome"), found.get("said", "")
        if isinstance(seconds, bool) or not isinstance(seconds, int | float):
            raise ValueError("seconds is a number")
        if outcome not in ("done", "skipped", "failed") or not isinstance(said, str):
            raise ValueError("outcome or said is not one of ours")
        return StageEnded(stage, label, float(seconds), outcome, said, screen_only=True)
    raise ValueError("not a stage event")


class StageEvents:
    """The read end of the pipe `harness.apply --progress-events` writes to, read on its own
    thread: each line becomes the matching event for `report`. A line that is not one is ignored
    and said once, as `Output`, never raised (a screen must not crash on it). A stage that began
    and was never ended (the descriptor closed early, the command killed) is ended by `finish`
    rather than left running."""

    def __init__(self, report: Callable[[Event], None], clock: Callable[[], float]) -> None:
        self._report = report
        self._clock = clock
        self._read, self.write_fd = os.pipe()
        self._open: dict[str, tuple[StageBegan, float]] = {}
        self._said = False
        self._thread = threading.Thread(target=self._pump, name="apply-events", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def _pump(self) -> None:
        with os.fdopen(self._read, encoding="utf-8", errors="replace") as lines:
            for line in lines:
                if not line.strip():
                    continue
                try:
                    event = event_from_json(line)
                except ValueError:
                    if not self._said:
                        self._said = True
                        self._report(Output("A progress line could not be read; ignored."))
                    continue
                if isinstance(event, StageBegan):
                    self._open[event.id] = (event, self._clock())
                else:
                    self._open.pop(event.id, None)
                self._report(event)

    def finish(self, code: int) -> None:
        """The command has ended: close our copy of the write end, wait for what it wrote, and end
        any stage it left open (failed if the command failed, else skipped, saying why)."""
        try:
            os.close(self.write_fd)
        except OSError:
            pass
        self._thread.join(timeout=10)
        for began, at in list(self._open.values()):
            failed = code != 0
            self._report(
                StageEnded(
                    began.id, began.label, self._clock() - at,
                    "failed" if failed else "skipped",
                    "" if failed else "its end was not reported", screen_only=True,
                )
            )  # fmt: skip
        self._open.clear()


class PlainReporter:
    """Prints what an install printed before there were events, character for character: `install:
    <label>`
    when a stage begins and `install: <label> done in Ns` when it ends; a step's own lines as they
    come.
    A stage that began is never said twice, and an end with no label of its own repeats the
    begin's."""

    def __init__(self, say: Callable[[str], None] | None = None) -> None:
        self._say = say or (lambda text: print(text, flush=True))

    def __call__(self, event: Event) -> None:
        if isinstance(event, StageBegan | StageEnded) and event.screen_only:
            return
        if isinstance(event, StageBegan):
            self._say(f"install: {event.label}")
        elif isinstance(event, StageEnded):
            if event.outcome == "done":
                self._say(f"install: {event.label} done in {event.seconds:.0f}s")
            elif event.said:
                self._say(event.said)
        elif isinstance(event, Output):
            self._say(event.line)
        elif isinstance(event, Warned):
            self._say(f"{event.what} {event.fix}".strip())
        elif isinstance(event, Finished):
            for line in event.lines:
                self._say(line)
        else:  # Failed
            self._say(
                f"install: {event.stage} failed (exit {event.code})."
                + (f" {event.fix}" if event.fix else "")
            )
