"""What the install screen shows, as data (0.7.6; the design note's §2): the rows, the log and the
failure that the events of `progress.py` add up to. The terminal screen draws this model and
nothing else, so a test can read what a screen would show without a terminal, and the plain lines
and the screen are two readings of one stream of events.

Standard library only (ADR-114 decision 3): Textual is an optional extra, and this module is what
it is drawn from.
"""

from __future__ import annotations

import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal, Protocol

from . import install_routes, install_steps
from .progress import (
    Event,
    Failed,
    Finished,
    Output,
    Ready,
    ServerReady,
    StageBegan,
    StageEnded,
    StepsPlanned,
    ToDo,
    Warned,
)
from .run import for_the_record

Status = Literal["running", "done", "skipped", "failed"]


@dataclass
class Row:
    """One stage, as a row: what it is called, how it stands, how long it took, and what it said
    when it did not simply finish."""

    id: str
    label: str
    status: Status = "running"
    seconds: float = 0.0
    said: str = ""
    #: A stage of the install's own (`ctx.step`) that plain mode has never carried a line for.
    screen_only: bool = False
    #: The step's own lines while it ran: the failure screen shows the last of them.
    lines: list[str] = field(default_factory=list)
    #: What the row counts of its own output ("9 of 14 healthy; waiting on: postgres").
    note: str = ""


#: One line of Compose's progress for a container: `Container osprey-postgres-1  Waiting`, with or
#: without the tick or spinner a terminal's progress puts before it.
_CONTAINER = re.compile(
    r"^\W*Container\s+(\S+)\s+(Created|Starting|Started|Running|Waiting|Healthy)\s*$"
)
_UP = frozenset({"Started", "Running", "Healthy"})


def service_of(container: str) -> str:
    """A container's name without its replica number (`osprey-postgres-1`: `osprey-postgres`)."""
    return re.sub(r"-\d+$", "", container)


@dataclass(frozen=True)
class PlanAsk:
    """What the plan screen is given (D-393, "The plan"; seat 1's 060): OpenTofu's own plan as
    `tofu show -json` gave it (None where it could not be read as counts), the cloud it is for, and
    OpenTofu's text for "Show the full plan". The screen answers "make" for "Make it" alone; any
    other answer, and none, makes nothing."""

    plan: Mapping[str, Any] | None
    cloud: str
    full: tuple[str, ...] = ()


@dataclass(frozen=True)
class FailureAsk:
    """What the failure screen is given: the stage, the exit code, the step's last lines, and what
    may be done. `why_not` says why removal is not offered; `refusal` is `remove_deployment`'s own
    words after it refused.

    INS-1 point 8 (part 3, the drawing "If a step fails"): `choices` are the ids of what is offered
    ("retry" the step, "carry-on" without it, "remove" what this run made, "keep" what works and
    stop); none given: try again, remove where it can, stop. `happened` is the plain phrase said
    (none: `install_steps.what_happened` of the stage that failed, from its own lines); `later` the
    command that does the step later; `more_in_step`: another demonstration of the same step is
    still to load. The code error goes to the log only: the screen never shows `code`."""

    stage: str
    code: int
    last_lines: tuple[str, ...]
    command: str
    can_remove: bool
    why_not: str = ""
    refusal: str = ""
    choices: tuple[str, ...] = ()
    happened: str = ""
    later: str = ""
    more_in_step: bool = False
    #: The folder a refused removal left, said under the refusal where it fits 80 columns.
    refusal_folder: str = ""


class Session(Protocol):
    """What the install's own thread holds while the screen runs: `report` draws and records an
    event; `ask_after_failure` puts the failure screen up and returns "remove" or "keep";
    `set_plan` tells the screen the install's steps (`install_steps.plan`). The map is not asked
    here: it is one of the question screens' answers (INS-1)."""

    def report(self, event: Event) -> None: ...

    def ask_after_failure(self, ask: FailureAsk) -> str: ...

    def set_plan(self, plan: list[install_steps.Planned]) -> None: ...

    def ask_plan(self, ask: PlanAsk) -> str | None:
        """The plan screen, until a choice is made: "make" for "Make it"; "stop" otherwise."""
        ...


@dataclass
class ScreenModel:
    """A reporter (`progress.Reporter`) that keeps what a screen would draw, called with each
    event in turn."""

    rows: list[Row] = field(default_factory=list)
    #: The log pane: a step's own lines, and a warning as one line, as they came.
    log: list[str] = field(default_factory=list)
    warnings: list[Warned] = field(default_factory=list)
    failure: Failed | None = None
    #: The lines the install ends with (screen 10), once it has, and its facts for the end as
    #: drawn (INS-1 point 7), with the words that say how to trust the certificate.
    closing: tuple[str, ...] = ()
    ready: Ready | ServerReady | None = None
    trust_how: tuple[str, ...] = ()
    #: Each container Compose has named, and the state it last said.
    containers: dict[str, str] = field(default_factory=dict)
    #: What the person must do while the install waits on it (`ToDo`), below the rows.
    to_do: tuple[str, ...] = ()
    #: The install's steps (`install_steps.plan`), once the install has said which apply; the top
    #: lines of every install screen read the current one from here.
    plan: list[install_steps.Planned] = field(default_factory=list)
    #: The route's table of steps and stages (INS-2 point 1): Lite's until the install says its
    #: own (`StepsPlanned.route`); the top lines, the bar and the failure screen read it here.
    tables: install_steps.RouteTables = install_steps.LITE
    #: Where the log is kept as it is made (INS-1 point 6: "The full log is saved to
    #: install.log"), the person's own (0600), started afresh by each install; None: kept on the
    #: screen alone.
    log_file: Path | None = None
    #: The step the last stage that began belongs to, by its key (a stage of a step that does not
    #: apply moves nothing).
    _step: str = "check"
    _log_open: bool = False
    #: The plain output's step lines for the same events (`install_steps.StepLines`), once the
    #: install has said its steps: part of the reading `plain_lines` gives.
    _step_lines: list[str] = field(default_factory=list)
    _steps: install_steps.StepLines | None = None

    def __call__(self, event: Event) -> None:
        if isinstance(event, StepsPlanned):
            self.plan = list(event.steps)
            self.tables = install_routes.route(event.route)
            self._steps = install_steps.StepLines(self.plan, self.tables)
        elif isinstance(event, StageBegan):
            if self._steps is not None:
                self._step_lines += self._steps.began(event.id)
            self.rows.append(Row(event.id, event.label, screen_only=event.screen_only))
            # A stage of the install's steps that begins after a failure is the step tried again,
            # or the install carrying on: the failure is over (INS-1 part 3). Any other stage (the
            # removal of what a failed run made) leaves it.
            if self.tables.steps_of(event.id):
                self.failure = None
            self._move_to(event.id)
        elif isinstance(event, StageEnded):
            row = self._open(event.id)
            row.status = event.outcome
            row.seconds = event.seconds
            row.said = event.said
            if self._steps is not None:
                self._step_lines += self._steps.ended(event.id, event.seconds, event.outcome)
        elif isinstance(event, Output):
            # Every line is read for the record before it is drawn or kept: no access key and no
            # one-time code reaches the screen or install.log, whoever printed it (INS-1 point 6).
            line = for_the_record(event.line)
            self._keep(line)
            row = self._running()
            if row is not None:
                row.lines.append(line)
                self._count(row, line)
        elif isinstance(event, Warned):
            self.warnings.append(event)
            self._keep(for_the_record(f"{event.what} {event.fix}".strip()))
        elif isinstance(event, Failed):
            self.failure = event
        elif isinstance(event, ToDo):
            self.to_do = event.lines
        elif isinstance(event, Finished):
            self.closing = event.lines
            self.ready, self.trust_how = event.ready, event.trust_how

    def _keep(self, line: str) -> None:
        """A line of the log: on the screen, and appended to `log_file` as it comes, so the file
        holds what happened even if the install is killed. A file that cannot be written is said
        once on the screen, and the install goes on."""
        self.log.append(line)
        if self.log_file is None:
            return
        try:
            flags = os.O_WRONLY | os.O_CREAT | os.O_APPEND | (0 if self._log_open else os.O_TRUNC)
            fd = os.open(self.log_file, flags, 0o600)
            if not self._log_open:
                os.fchmod(fd, 0o600)  # a file left by an earlier install is made the person's own
            with os.fdopen(fd, "a", encoding="utf-8") as out:
                out.write(line + "\n")
            self._log_open = True
        except OSError as failed:
            where, self.log_file = self.log_file, None
            self.log.append(f"The log could not be kept in {where}: {failed.strerror}.")

    def _move_to(self, stage: str) -> None:
        """The step the install is in moves to `stage`'s, only forward: a step tried again runs
        apply's earlier stages too, and the screen stays on the step that was asked for."""
        found = self.tables.steps_of(stage)
        planned = next((p for p in self.plan if found and p.key == found[0]), None)
        if planned is None:
            return
        at = next((p for p in self.plan if p.key == self._step), None)
        if at is None or planned.number > at.number:
            self._step = planned.key

    def failed_stage(self) -> Row | None:
        """The stage the failure screen speaks of: the latest to fail inside the step it stopped
        at, not apply's span around it, else the span (plain apply says no stages of its own)."""
        failed = [row for row in self.rows if row.status == "failed"]
        inner = [row for row in failed if row.id not in self.tables.spans]
        return (inner or failed or [None])[-1]

    def current_step(self) -> install_steps.Planned:
        """The step the install is in: the one the latest stage to begin belongs to, else the first.
        Needs a `plan`."""
        for planned in self.plan:
            if planned.key == self._step:
                return planned
        return self.plan[0]

    def waiting(self) -> str | None:
        """The wait under way, by its stage's name (`cloud.WAIT_STAGES`), or None."""
        from .cloud import WAIT_STAGES

        row = self._running()
        return row.id if row is not None and row.id in WAIT_STAGES else None

    def _running(self) -> Row | None:
        for row in reversed(self.rows):
            if row.status == "running":
                return row
        return None

    def _count(self, row: Row, line: str) -> None:
        """Compose prints a line per container per change; the row counts them (the raw lines stay
        in the log)."""
        found = _CONTAINER.match(line)
        if found is None:
            return
        self.containers[found[1]] = found[2]
        up = sum(1 for state in self.containers.values() if state in _UP)
        waiting = sorted(
            service_of(name) for name, state in self.containers.items() if state == "Waiting"
        )
        row.note = f"{up} of {len(self.containers)} healthy" + (
            f"; waiting on: {', '.join(waiting)}" if waiting else ""
        )

    def failed_row(self) -> Row | None:
        """The stage that failed: the latest row to end failed."""
        for row in reversed(self.rows):
            if row.status == "failed":
                return row
        return None

    def last_lines(self, row: Row | None, count: int = 20) -> tuple[str, ...]:
        """The last `count` lines the step said, or of the whole log where no row is named."""
        return tuple((row.lines if row is not None else self.log)[-count:])

    def _open(self, stage: str) -> Row:
        """The row a stage's end belongs to: the latest of that id still running, else a new one
        (an end with no begin is still a row, never lost)."""
        for row in reversed(self.rows):
            if row.id == stage and row.status == "running":
                return row
        row = Row(stage, stage)
        self.rows.append(row)
        return row

    def stuck(self) -> list[Row]:
        """The rows still running: after an install has ended, none may be."""
        return [row for row in self.rows if row.status == "running"]

    def plain_lines(self) -> list[str]:
        """The stage lines the plain reporter prints for the same events: the reading the
        equality test compares. A row of the install's own (`screen_only`) says nothing in plain
        mode."""
        lines: list[str] = []
        for row in self.rows:
            if row.screen_only:
                continue
            lines.append(f"install: {row.label}")
            if row.status == "done":
                lines.append(f"install: {row.label} done in {row.seconds:.0f}s")
        return lines + self._step_lines
