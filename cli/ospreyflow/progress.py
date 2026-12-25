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

from . import install_routes
from .install_steps import Planned, StepLines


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
class Ready:
    """What the end screen says (INS-1 point 7), read from the install's own answers and files."""

    origin: str
    #: The demo accounts' usernames with what each is for, or none (an install without them).
    accounts: tuple[tuple[str, str], ...]
    #: The folder and the file the passwords are kept in (named, never read).
    secrets_folder: str
    secrets_file: str
    #: Whether the install made its own certificate authority, which the browser is asked to trust.
    trust: bool
    #: The case the demonstration opens on, or empty.
    case: str
    stop: str
    #: How many steps the install had.
    steps: int
    #: The command that adds each demonstration that did not load (INS-1 part 3): the end then
    #: says so instead of the case to try first.
    not_loaded: tuple[str, ...] = ()


@dataclass(frozen=True)
class ServerReady:
    """What a server's end screen says (INS-2 point 8): the address, who signs in, what the
    network team is asked (the names to point at the server, who may reach its port), and whether
    sign-in joins accounts by email (then the warning is said again at the end)."""

    origin: str
    names: tuple[str, ...]
    port: int
    sign_in_as: str
    steps: int
    joins_by_email: bool = False
    #: The install's one-time codes (`screen_code.OneTimeCodes`), held in memory for the end screen
    #: alone: its S key shows them once, Enter forgets them. None where there are none to show.
    codes: object | None = None
    #: What the final checks said, one line each ("Final checks: …").
    final: tuple[str, ...] = ()
    #: A new cloud server's (seat 1's 065): the folder its OpenTofu state is kept in, relative to
    #: the checkout. The screen then says to keep it private in place of what to ask the network
    #: team (the cloud made the names, or the person made them while the install waited).
    cloud_folder: str | None = None


@dataclass(frozen=True)
class ToDo:
    """What the person must do while the install waits on it (seat 1's 060: the records to make
    while a cloud server waits for its address), drawn below the progress screen's rows; `()` once
    it is done. A screen's own: typed output says it in its own words."""

    lines: tuple[str, ...]


@dataclass(frozen=True)
class Finished:
    """The install is done: the lines it ends with (the address, the sign-in file's path, the
    HTTPS trust words, the map hint), said by the same code in plain mode and on the screen.
    `ready`: the same facts for the end screen as drawn (INS-1 point 7); `trust_how` the words
    that say how to trust the certificate, shown on the screen by T."""

    lines: tuple[str, ...]
    ready: Ready | ServerReady | None = None
    trust_how: tuple[str, ...] = ()


@dataclass(frozen=True)
class StepsPlanned:
    """The install's steps (`install_steps.plan`), once it knows which apply: the plain output says
    them ("Step 2 of 7: Build the service"; INS-1 point 9), a screen counts over them. `route` names
    the table they come from (`install_routes.route`: INS-2 point 1), Lite's by default."""

    steps: tuple[Planned, ...]
    route: str = "lite"


Event = StageBegan | StageEnded | Output | Warned | Failed | Finished | StepsPlanned | ToDo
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
        #: The step lines (INS-1 point 9), once the install has said its steps.
        self._steps: StepLines | None = None

    def __call__(self, event: Event) -> None:
        if isinstance(event, StepsPlanned):
            self._steps = StepLines(list(event.steps), install_routes.route(event.route))
            return
        if isinstance(event, ToDo):
            return  # the screen's own: typed output says it in its own words
        if self._steps is not None and isinstance(event, StageBegan):
            for line in self._steps.began(event.id):
                self._say(line)
        if isinstance(event, StageBegan | StageEnded) and event.screen_only:
            self._step_end(event)
            return
        if isinstance(event, StageBegan):
            self._say(f"install: {event.label}")
        elif isinstance(event, StageEnded):
            if event.outcome == "done":
                self._say(f"install: {event.label} done in {event.seconds:.0f}s")
            elif event.said:
                self._say(event.said)
            self._step_end(event)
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

    def _step_end(self, event: StageBegan | StageEnded) -> None:
        if self._steps is not None and isinstance(event, StageEnded):
            for line in self._steps.ended(event.id, event.seconds, event.outcome):
                self._say(line)
