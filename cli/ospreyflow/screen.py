"""The terminal screen for an install (0.7.6 steps 4 and D2): draws `ScreenModel` only.

Screen 8 (progress: a row per stage, the running one counting its time from this screen's own
clock, a log pane that keeps every line), the failure screen (INS-1 part 3, as drawn: the step that
stopped, what works, what happened in one plain phrase, the choices, the command for later and the
log's path; never the exit code or the log's content, which D shows the step's last lines of) and
screen 10 (done).

Textual is an optional extra (`pip install ospreyflow-cli[screen]`, pinned in
`screen.requirements.txt`), so this module imports nothing outside the standard library when it
loads (ADR-114 decision 3, which `tests/cli/test_cli_dependencies.py` holds): the application is
built inside `make_app`, where the import is.

One terminal session, one application: the question screens (`screen_ask.py`) end before the
install starts, and this application runs the install's own thread (`work`) while it draws, so
there is no second program to start and no way for the install's text to land on a screen it does
not own (what the thread prints is caught as the step's lines).

Every action is reachable by keyboard alone (CLAUDE.md rule 13): `q` quits (once the install has
ended), `d` shows or folds the details (the stages' rows and the log, under the drawn steps: INS-1),
`l` moves to the log, `r` to the rows, `s` saves the log; on the end, `t` shows how to trust the
certificate, `o` opens the address, `d` the closing lines, Enter finishes; on a failure, Up and
Down choose, Enter takes the choice, Esc stops here and `d` shows the step's last lines. Tab and
Shift+Tab move between them as in any terminal screen. The mouse is never required.
"""

from __future__ import annotations

import contextlib
import importlib.util
import os
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from . import install_steps, screen_cloud, screen_steps, screen_top
from .progress import Event, Output, StageBegan
from .screen_model import FailureAsk, PlanAsk, ScreenModel, Session

#: The words each status is drawn as. A status is never colour alone: the word is always there.
STATUS_WORDS = {"running": "running", "done": "done", "skipped": "skipped", "failed": "FAILED"}


def available() -> bool:
    """Whether the screen's extra is installed: the test the install makes before offering it."""
    return importlib.util.find_spec("textual") is not None


def elapsed_words(seconds: float) -> str:
    whole = int(seconds)
    return f"{whole}s" if whole < 60 else f"{whole // 60}m {whole % 60:02d}s"


def row_text(
    label: str, status: str, seconds: float, said: str, note: str = "", so_far: float | None = None
) -> str:
    """One row as text, the same words whichever widget draws it. A running row says the time so
    far (`so_far`); a row that counts its own output says the count (`note`)."""
    if status == "running":
        took = f" ({elapsed_words(so_far)} so far)" if so_far is not None else ""
    else:
        took = f" ({seconds:.0f}s)" if status in ("done", "skipped", "failed") else ""
    line = f"{STATUS_WORDS[status]:<8} {label}{took}"
    detail = said or note
    return f"{line}: {detail}" if detail else line


class _Lines:
    """Standard output for the install's thread: each line it prints becomes the step's own line
    (`Output`), so nothing it prints reaches the terminal under the screen."""

    def __init__(self, report: Callable[[Event], None]) -> None:
        self._report = report
        self._partial = ""

    def write(self, text: str) -> int:
        *lines, self._partial = (self._partial + text).split("\n")
        for line in lines:
            self._report(Output(line.rstrip("\r")))
        return len(text)

    def flush(self) -> None:
        pass

    def end(self) -> None:
        if self._partial:
            self._report(Output(self._partial))
            self._partial = ""


def run(work: Callable[[Session], int], *, log_path: Path | None = None) -> int:
    """Runs the install's `work` under the screen at the real terminal; its code, or what it
    raised once the screen has gone."""
    app = make_app(ScreenModel(log_file=log_path), work=work, log_path=log_path)
    app.run()
    if app.error is not None:
        raise app.error
    return int(app.result)


def make_app(
    model: ScreenModel,
    *,
    title: str = "Installing OspreyFlow",
    work: Callable[[Session], int] | None = None,
    clock: Callable[[], float] = time.monotonic,
    tick: float = 1.0,
    log_path: Path | None = None,
    open_url: Callable[[str], object] | None = None,
) -> Any:
    """The Textual application over `model`. Call `app.show(event)` (from the thread that runs the
    install: `app.call_from_thread`) to add an event; the model and the screen take it together.
    With `work`, the application runs it on its own thread, hands it a `Session`, and shows screen
    9 when it asks and screen 10 when it succeeds. `clock` is the screen's own, read each `tick`
    seconds for the time a running row has had."""
    from textual.app import App, ComposeResult
    from textual.binding import Binding
    from textual.containers import Vertical, VerticalScroll
    from textual.screen import ModalScreen, Screen
    from textual.widgets import Footer, Input, RichLog, Static

    blocks = screen_top.blocks_here()

    def top_for(kind: screen_top.Kind) -> str:
        """The top lines of an install screen (`screen_top.top_lines`, the one function), over the
        install's steps (a plan with none of the optional ones, until the install says its own)."""
        if not model.plan:
            model.plan = model.tables.plan(demo=None, map_region=None)
        step = model.current_step()
        return "\n".join(
            screen_top.top_lines(
                kind, step=step.number, total=len(model.plan), name=step.name, blocks=blocks
            )
        )

    class TailScreen(Screen[None]):
        """D on the failure screen: the last lines the failed step said (at most 20), as the log
        holds them (every line read for the record first: no secret, key or one-time code). The
        whole log is in its file, which the failure screen names; it is not shown here."""

        BINDINGS = [Binding("escape", "app.pop_screen", "Back"), Binding("d", "app.pop_screen")]

        def compose(self) -> ComposeResult:
            failed = model.failed_stage()
            said = "\n".join(model.last_lines(failed)) or "(the step said nothing)"
            yield Static(
                "The last lines the step said. Esc goes back.", id="tail-help", markup=False
            )
            with VerticalScroll(id="tail-scroll"):
                yield Static(said, id="last-lines", markup=False)
            yield Footer()

    class FullPlanScreen(Screen[None]):
        """ "Show the full plan": OpenTofu's own text of the plan. Esc goes back to the choice."""

        BINDINGS = [Binding("escape", "app.pop_screen", "Back")]

        def __init__(self, full: tuple[str, ...]) -> None:
            super().__init__()
            self.full = full

        def compose(self) -> ComposeResult:
            yield Static(
                "OpenTofu's plan, as it said it. Esc goes back.", id="plan-help", markup=False
            )
            with VerticalScroll(id="full-plan-scroll"):
                said = "\n".join(self.full) or "(OpenTofu said nothing more)"
                yield Static(said, id="full-plan", markup=False)

    class PlanScreen(Screen[str]):
        """The plan screen as drawn (D-393, "The plan"; seat 1's 060):
        `screen_cloud.plan_screen_lines`.
        Up and Down move the ">" among "Show the full plan", "Stop here. Make nothing" (where it
        starts) and "Make it"; Enter takes the one it is on; Esc is "Stop here". Nothing but "Make
        it" makes anything."""

        BINDINGS = [
            Binding("up", "move(-1)", "Up", show=False),
            Binding("down", "move(1)", "Down", show=False),
            Binding("enter", "choose", "Choose", show=False),
            Binding("escape", "stop", "Stop here", show=False),
        ]

        def __init__(self, ask: PlanAsk) -> None:
            super().__init__()
            self.ask = ask
            self.cursor = screen_cloud.SELECTED

        def lines(self) -> str:
            return "\n".join(
                screen_cloud.plan_screen_lines(
                    self.ask.plan, self.ask.cloud, cursor=self.cursor, blocks=blocks
                )
            )

        def compose(self) -> ComposeResult:
            with VerticalScroll(id="plan-scroll"):
                yield Static(self.lines(), id="plan", markup=False)

        def action_move(self, by: int) -> None:
            self.cursor = max(0, min(len(screen_cloud.CHOICES) - 1, self.cursor + by))
            self.query_one("#plan", Static).update(self.lines())

        def action_choose(self) -> None:
            if self.cursor == 0:
                self.app.push_screen(FullPlanScreen(self.ask.full))
            elif self.cursor == 2:
                self.dismiss("make")
            else:
                self.dismiss("stop")

        def action_stop(self) -> None:
            self.dismiss("stop")

    class SavePrompt(ModalScreen[str | None]):
        BINDINGS = [Binding("escape", "cancel", "Cancel")]

        def __init__(self, default: str) -> None:
            super().__init__()
            self.default = default

        def compose(self) -> ComposeResult:
            yield Static("Save the log to this file. Enter saves; Esc cancels.", markup=False)
            yield Input(value=self.default, id="save-path")

        def on_input_submitted(self, event: Input.Submitted) -> None:
            self.dismiss(event.value.strip() or self.default)

        def action_cancel(self) -> None:
            self.dismiss(None)

    def log_where() -> str:
        """Where the log is, as the failure screen names it: its path, the home folder as ~."""
        if log_path is None:
            return "install.log"
        where, home = str(log_path), str(Path.home())
        return "~" + where[len(home) :] if where.startswith(home + os.sep) else where

    class FailureScreen(Screen[str]):
        """The failure screen as drawn (INS-1 part 3, "If a step fails"; before it, 0.7.6's screen
        9): `screen_steps.failure_lines`, whole. Up and Down move the ">" among the choices, Enter
        takes the one it is on (the first, "Try step n again", to begin with: nothing is removed by
        Enter alone), Esc stops here, keeping what works; D shows the step's last lines. The
        drawing has no line of keys, and 24 lines are its own, so the keys are these and no
        others."""

        BINDINGS = [
            Binding("up", "move(-1)", "Up", show=False),
            Binding("down", "move(1)", "Down", show=False),
            Binding("enter", "choose", "Choose", show=False),
            Binding("escape", "stop", "Stop here", show=False),
            Binding("d", "tail", "Details", show=False),
        ]

        def __init__(self, ask: FailureAsk) -> None:
            super().__init__()
            self.ask = ask
            self.cursor = 0
            self.choices = screen_steps.failure_choices(model, ask)

        def lines(self) -> str:
            return "\n".join(
                screen_steps.failure_lines(
                    model, self.ask, cursor=self.cursor, log_where=log_where(), blocks=blocks
                )
            )

        def compose(self) -> ComposeResult:
            with VerticalScroll(id="failure-scroll"):
                yield Static(self.lines(), id="failure", markup=False)

        def action_move(self, by: int) -> None:
            self.cursor = max(0, min(len(self.choices) - 1, self.cursor + by))
            self.query_one("#failure", Static).update(self.lines())

        def action_choose(self) -> None:
            self.dismiss(self.choices[self.cursor][0])

        def action_stop(self) -> None:
            self.dismiss("keep")

        def action_tail(self) -> None:
            self.app.push_screen(TailScreen())

    class TrustScreen(Screen[None]):
        """How to trust this install's certificate on this computer: the install's own words."""

        BINDINGS = [Binding("escape", "app.pop_screen", "Back")]

        def compose(self) -> ComposeResult:
            with VerticalScroll(id="trust-scroll"):
                yield Static("\n".join(model.trust_how), id="trust-how", markup=False)
            yield Static("Esc goes back.", markup=False)
            yield Footer()

    class DoneScreen(Screen[None]):
        """Screen 10, the end as drawn (INS-1 point 7) where the install said its facts: the
        address, who to sign in as, where the passwords are, trusting the certificate once. The
        lines plain mode ends with are below it, D shows them. An install that said no facts shows
        those lines alone."""

        BINDINGS = [
            Binding("enter", "finish", "Finish"),
            Binding("q", "finish", "Finish"),
            Binding("s", "show_code", "Show the code"),
            Binding("t", "trust", "Trust the certificate"),
            Binding("o", "open", "Open it"),
            Binding("d", "details", "Details"),
        ]

        def compose(self) -> ComposeResult:
            ready = model.ready
            if ready is not None:
                lines = screen_steps.ready_lines(ready, blocks=blocks)
                yield Static("\n".join(lines), id="ready", markup=False)
            else:
                yield Static(top_for("ready"), id="top", markup=False)
                yield Static("OspreyFlow is installed. Enter or q finishes.", id="done-title",
                             markup=False)  # fmt: skip
            scroll = VerticalScroll(id="done-scroll")
            # Folded away from the first frame where the drawn end is shown; D shows it.
            scroll.display = ready is None
            with scroll:
                yield Static("\n".join(model.closing), id="done-lines", markup=False)
            yield Static("", id="done-status", markup=False)
            yield Footer()

        def _codes(self) -> Any:
            return getattr(model.ready, "codes", None)

        def action_show_code(self) -> None:
            """S: the install's one-time codes are shown, once (INS-2 part 3: `screen_code`)."""
            codes = self._codes()
            if codes is None:
                return
            codes.show()
            drawn = screen_steps.ready_lines(model.ready, blocks=blocks)
            self.query_one("#ready", Static).update("\n".join(drawn))

        def action_finish(self) -> None:
            """Enter or q: codes shown are forgotten here; ones never shown are said on the terminal
            as the screen goes (`main._say_the_codes`), so nobody is left without them."""
            codes = self._codes()
            if codes is not None and codes.state == "shown":
                codes.forget()
            self.app.exit()

        def action_details(self) -> None:
            scroll = self.query_one("#done-scroll")
            scroll.display = not scroll.display

        def action_trust(self) -> None:
            if model.trust_how:
                self.app.push_screen(TrustScreen())

        def action_open(self) -> None:
            if model.ready is None:
                return
            opener = open_url
            if opener is None:
                import webbrowser

                opener = webbrowser.open
            opener(model.ready.origin)
            self.query_one("#done-status", Static).update(f"Opened {model.ready.origin}")

    class SessionOfApp:
        """The install thread's side of the application: each call crosses to the app's loop."""

        def __init__(self, app: InstallScreen) -> None:
            self.app = app

        def report(self, event: Event) -> None:
            self.app.call_from_thread(self.app.show, event)

        def ask_after_failure(self, ask: FailureAsk) -> str:
            return str(self.app.call_from_thread(self.app.ask, ask))

        def ask_plan(self, ask: PlanAsk) -> str | None:
            """The plan screen's answer: "make" for "Make it" alone (the caller makes nothing on any
            other answer, and on none, as when the screen is closed or the terminal is lost)."""
            answer = self.app.call_from_thread(self.app.ask_plan, ask)
            return answer if answer in ("make", "stop") else None

        def set_plan(self, plan: list[install_steps.Planned]) -> None:
            self.app.call_from_thread(self.app.set_plan, plan)

    class InstallScreen(App[None]):
        TITLE = title
        BINDINGS = [
            Binding("q", "leave", "Quit"),
            Binding("d", "details", "Details"),
            Binding("r", "focus_rows", "Rows"),
            Binding("l", "focus_log", "Log"),
            Binding("s", "save_log", "Save log"),
        ]

        def __init__(self) -> None:
            super().__init__()
            self.model = model
            self.working = work is not None
            self.error: BaseException | None = None
            self.result = 0
            #: What the screen last said of its own (the log's saving, a key that waits).
            self.status = ""
            self._began: dict[int, float] = {}
            self._rows: Static
            self._top: Static
            self._log: RichLog
            self._status: Static

        def compose(self) -> ComposeResult:
            # INS-1: the screen as drawn (the steps, their counts, the keys); the stages' rows and
            # the log are the details, which D (or l, r) shows.
            self._top = Static(self._drawn(), id="top", markup=False)
            yield self._top
            details = Vertical(id="details")
            details.display = False  # folded away from the first frame; D (or l, r) shows it
            with details:
                self._rows = Static("", id="rows", markup=False)
                self._rows.can_focus = True
                yield self._rows
                self._log = RichLog(id="log", markup=False, wrap=True)
                yield self._log
            self._status = Static("", id="status", markup=False)
            yield self._status
            yield Footer()

        def _drawn(self) -> str:
            if not model.plan:
                model.plan = model.tables.plan(demo=None, map_region=None)
            began = self._step_began()
            so_far = clock() - began if began is not None else 0.0
            name = log_path.name if log_path is not None else "install.log"
            return "\n".join(
                screen_steps.install_lines(model, so_far, log_name=name, blocks=blocks)
            )

        def _step_began(self) -> float | None:
            """When the step under way began, by the screen's clock: its first stage's start."""
            key = model.current_step().key
            for index, row in enumerate(model.rows):
                if model.tables.steps_of(row.id)[:1] == [key] and row.id not in (
                    model.tables.spans
                ):
                    return self._began.get(index)
            return None

        def on_mount(self) -> None:
            self.set_interval(tick, self._draw)
            if work is not None:
                self.run_worker(self._thread, thread=True, exit_on_error=False)

        # -- the install's thread -----------------------------------------------------------------
        def _thread(self) -> None:
            session = SessionOfApp(self)
            lines = _Lines(session.report)
            try:
                with contextlib.redirect_stdout(lines), contextlib.redirect_stderr(lines):  # type: ignore[type-var]
                    assert work is not None
                    self.result = work(session)
            except BaseException as error:  # noqa: BLE001 - handed to `run`, which raises it
                self.error = error
            finally:
                lines.end()
            self.call_from_thread(self._ended)

        async def _ended(self) -> None:
            self.working = False
            # The end as drawn whenever the install reached it: a demonstration left after it
            # failed (exit 1, item 0.3) is an install otherwise complete (INS-1 part 3).
            if self.error is None and model.closing:
                await self.push_screen(DoneScreen())
            else:
                self.exit()

        async def ask(self, ask: FailureAsk) -> str:
            """Screen 9, until a choice is made."""
            import asyncio
            import dataclasses

            ask = dataclasses.replace(ask, last_lines=model.last_lines(model.failed_stage()))
            chosen: asyncio.Future[str] = asyncio.get_running_loop().create_future()
            await self.push_screen(
                FailureScreen(ask), lambda result: chosen.set_result(result or "keep")
            )
            return await chosen

        async def ask_plan(self, ask: PlanAsk) -> str:
            """The plan screen, until a choice is made; "stop" if it is dismissed with none."""
            import asyncio

            chosen: asyncio.Future[str] = asyncio.get_running_loop().create_future()
            await self.push_screen(
                PlanScreen(ask), lambda result: chosen.set_result(result or "stop")
            )
            return await chosen

        def set_plan(self, plan: list[install_steps.Planned]) -> None:
            """The install's steps, once it knows which apply: the top lines count over them."""
            model.plan = plan
            self._draw()

        # -- drawing ------------------------------------------------------------------------------
        def show(self, event: Event) -> None:
            before = len(model.log)
            rows = len(model.rows)
            model(event)
            if isinstance(event, StageBegan) and len(model.rows) > rows:
                self._began[len(model.rows) - 1] = clock()
            self._draw()
            for line in model.log[before:]:
                self._log.write(line)

        def _draw(self) -> None:
            now = clock()
            self._top.update(self._drawn())
            self._rows.update(
                "\n".join(
                    row_text(
                        r.label,
                        r.status,
                        r.seconds,
                        r.said,
                        r.note,
                        so_far=now - self._began.get(index, now),
                    )  # fmt: skip
                    for index, r in enumerate(model.rows)
                )
            )

        def say(self, words: str) -> None:
            self.status = words
            self._status.update(words)

        # -- keys ---------------------------------------------------------------------------------
        def action_leave(self) -> None:
            if self.working:
                self.say("The install is running, and q works once it has ended.")
            else:
                self.exit()

        def action_details(self) -> None:
            details = self.query_one("#details")
            details.display = not details.display

        def action_focus_rows(self) -> None:
            self.query_one("#details").display = True
            self._rows.focus()

        def action_focus_log(self) -> None:
            self.query_one("#details").display = True
            self._log.focus()

        def action_save_log(self) -> None:
            default = str(log_path) if log_path is not None else "install.log"
            self.push_screen(SavePrompt(default), self._save)

        def _save(self, where: str | None) -> None:
            if where is None:
                return
            try:
                # Owner-only: the log is the install's own output, which the runner has redacted,
                # and it is still nobody else's to read.
                fd = os.open(where, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as out:
                    out.write("\n".join(model.log) + "\n")
            except OSError as failed:
                self.say(f"The log could not be saved to {where}: {failed.strerror}.")
            else:
                self.say(f"Saved the log to {where}.")

    return InstallScreen()
