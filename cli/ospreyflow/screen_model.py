"""What the install screen shows, as data (0.7.6; the design note's §2): the rows, the log and the
failure that the events of `progress.py` add up to. The terminal screen draws this model and
nothing else, so a test can read what a screen would show without a terminal, and the plain lines
and the screen are two readings of one stream of events.

Standard library only (ADR-114 decision 3): Textual is an optional extra, and this module is what
it is drawn from.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal, Protocol

from .progress import Event, Failed, Finished, Output, StageBegan, StageEnded, Warned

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
class FailureAsk:
    """What the failure screen is given: the stage, the exit code, the step's last lines, and what
    may be done. `why_not` says why removal is not offered; `refusal` is `remove_deployment`'s own
    words after it refused."""

    stage: str
    code: int
    last_lines: tuple[str, ...]
    command: str
    can_remove: bool
    why_not: str = ""
    refusal: str = ""


class Session(Protocol):
    """What the install's own thread holds while the screen runs: `report` draws and records an
    event; `ask_after_failure` puts the failure screen up and returns "remove" or "keep";
    `ask_map` asks "Build the basemap now?" and returns the region chosen, or None; `suggested` is
    the region the chosen demo packs declare, chosen already once the person says yes."""

    def report(self, event: Event) -> None: ...

    def ask_after_failure(self, ask: FailureAsk) -> str: ...

    def ask_map(self, regions: tuple[str, ...], suggested: str | None = None) -> str | None: ...


@dataclass
class ScreenModel:
    """A reporter (`progress.Reporter`) that keeps what a screen would draw, called with each
    event in turn."""

    rows: list[Row] = field(default_factory=list)
    #: The log pane: a step's own lines, and a warning as one line, as they came.
    log: list[str] = field(default_factory=list)
    warnings: list[Warned] = field(default_factory=list)
    failure: Failed | None = None
    #: The lines the install ends with (screen 10), once it has.
    closing: tuple[str, ...] = ()
    #: Each container Compose has named, and the state it last said.
    containers: dict[str, str] = field(default_factory=dict)

    def __call__(self, event: Event) -> None:
        if isinstance(event, StageBegan):
            self.rows.append(Row(event.id, event.label, screen_only=event.screen_only))
        elif isinstance(event, StageEnded):
            row = self._open(event.id)
            row.status = event.outcome
            row.seconds = event.seconds
            row.said = event.said
        elif isinstance(event, Output):
            self.log.append(event.line)
            row = self._running()
            if row is not None:
                row.lines.append(event.line)
                self._count(row, event.line)
        elif isinstance(event, Warned):
            self.warnings.append(event)
            self.log.append(f"{event.what} {event.fix}".strip())
        elif isinstance(event, Failed):
            self.failure = event
        elif isinstance(event, Finished):
            self.closing = event.lines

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
        return lines
