"""The terminal screen for an install (0.7.6 steps 4 and D2): draws `ScreenModel` only.

Screen 8 (progress: a row per stage, the running one counting its time from this screen's own
clock, a log pane that keeps every line), screen 9 (failure: the stage, the exit code, the step's
last 20 lines, and the three choices) and screen 10 (done).

Textual is an optional extra (`pip install ospreyflow-cli[screen]`, pinned in
`screen.requirements.txt`), so this module imports nothing outside the standard library when it
loads (ADR-114 decision 3, which `tests/cli/test_cli_dependencies.py` holds): the application is
built inside `make_app`, where the import is.

One terminal session, one application: the question screens (`screen_ask.py`) end before the
install starts, and this application runs the install's own thread (`work`) while it draws, so
there is no second program to start and no way for the install's text to land on a screen it does
not own (what the thread prints is caught as the step's lines).

Every action is reachable by keyboard alone (CLAUDE.md rule 13): `q` quits (once the install has
ended), `l` moves to the log, `r` to the rows, `s` saves the log; Tab and Shift+Tab move between
them as in any terminal screen, Enter presses a button. The mouse is never required.
"""

from __future__ import annotations

import contextlib
import importlib.util
import os
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from . import questions
from .progress import Event, Output, StageBegan
from .screen_model import FailureAsk, ScreenModel, Session

#: The words each status is drawn as. A status is never colour alone: the word is always there.
STATUS_WORDS = {"running": "running", "done": "done", "skipped": "skipped", "failed": "FAILED"}
#: The three choices of screen 9, in the owner's words (ruling 7.2).
QUESTION = "Remove the failed install and try again?"
#: R207: the question after a successful install, in the plain prompt's own words.
MAP_QUESTION_WORDS = questions.MAP_QUESTION.removesuffix(" [y/N]")
MAP_HELP = (
    "The install has worked. A map of one region can be built now: it downloads the region's "
    "extract and takes a while. No region is suggested; you choose it on the next screen. "
    "Choosing No changes nothing: the command to build it later is on the last screen. "
    "Tab moves, Enter presses, Esc is No."
)
CHOICES = ("Remove and retry", "Keep it and quit", "Show the whole log")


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
    app = make_app(ScreenModel(), work=work, log_path=log_path)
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
) -> Any:
    """The Textual application over `model`. Call `app.show(event)` (from the thread that runs the
    install: `app.call_from_thread`) to add an event; the model and the screen take it together.
    With `work`, the application runs it on its own thread, hands it a `Session`, and shows screen
    9 when it asks and screen 10 when it succeeds. `clock` is the screen's own, read each `tick`
    seconds for the time a running row has had."""
    from textual.app import App, ComposeResult
    from textual.binding import Binding
    from textual.containers import Horizontal, VerticalScroll
    from textual.screen import ModalScreen, Screen
    from textual.widgets import Button, Footer, Header, Input, RichLog, Static

    class LogScreen(Screen[None]):
        """The whole log, from its first line."""

        BINDINGS = [Binding("escape", "app.pop_screen", "Back")]

        def compose(self) -> ComposeResult:
            yield Static("The whole log. Esc goes back; s saves it.", id="log-help", markup=False)
            yield RichLog(id="whole-log", markup=False, wrap=True)
            yield Footer()

        def on_mount(self) -> None:
            whole = self.query_one("#whole-log", RichLog)
            for line in model.log:
                whole.write(line)
            whole.focus()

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

    class FailureScreen(Screen[str]):
        """Screen 9: what failed, and the choice. Keep is the button focused first, so Enter alone
        never removes anything."""

        AUTO_FOCUS = "#keep"
        # The text scrolls; the buttons keep their own rows at 80 by 24.
        DEFAULT_CSS = """
        FailureScreen #failure-scroll { height: 1fr; min-height: 3; }
        FailureScreen #buttons { height: auto; }
        """

        def __init__(self, ask: FailureAsk) -> None:
            super().__init__()
            self.ask = ask

        def compose(self) -> ComposeResult:
            ask = self.ask
            yield Static(QUESTION if ask.can_remove else "The install failed.", id="question",
                         markup=False)  # fmt: skip
            yield Static(f"Stage: {ask.stage}", id="stage", markup=False)
            yield Static(f"Exit code: {ask.code}", id="code", markup=False)
            with VerticalScroll(id="failure-scroll"):
                said = "\n".join(ask.last_lines) or "(the step said nothing)"
                yield Static(f"The last lines it said:\n{said}", id="last-lines", markup=False)
                if ask.refusal:
                    yield Static(ask.refusal, id="refusal", markup=False)
                yield Static(self.words(), id="words", markup=False)
            with Horizontal(id="buttons"):
                if ask.can_remove:
                    yield Button(CHOICES[0], id="remove")
                yield Button(CHOICES[1], id="keep")
                yield Button(CHOICES[2], id="show-log")
            yield Footer()

        def words(self) -> str:
            ask = self.ask
            if not ask.can_remove:
                return f"{ask.why_not}\nKeep it and quit leaves everything as it is."
            return (
                "Remove and retry removes the half-made deployment this run made, then starts "
                "the install again from its first screen. Keep it and quit leaves it. To remove "
                f"it yourself later, run: {ask.command}"
            )

        def on_button_pressed(self, event: Button.Pressed) -> None:
            if event.button.id == "show-log":
                self.app.push_screen(LogScreen())
            else:
                self.dismiss(event.button.id or "keep")

    class MapScreen(Screen[str]):
        """R207: "Build the basemap now?" then, after Yes, the region. No is the button focused
        first. No region is ticked, unless the chosen demo packs declare one (`suggested`,
        hand-off 008): that one is ticked after Yes, and the notice says why. The state of each
        choice is said in words, never colour alone. Dismisses with the region, or "" for no map."""

        AUTO_FOCUS = "#no"
        DEFAULT_CSS = """
        MapScreen #map-body { height: 1fr; min-height: 3; }
        MapScreen #buttons { height: auto; }
        MapScreen #map-notice { height: auto; }
        """
        BINDINGS = [Binding("escape", "decline", "Not now")]

        def __init__(self, regions: tuple[str, ...], suggested: str | None = None) -> None:
            super().__init__()
            self.regions = regions
            self.suggested = suggested if suggested in regions else None
            self.asking_region = False

        def compose(self) -> ComposeResult:
            yield Static(MAP_QUESTION_WORDS, id="map-question", markup=False)
            with VerticalScroll(id="map-body"):
                yield Static(MAP_HELP, id="map-help", markup=False)
            yield Static("", id="map-notice", markup=False)
            with Horizontal(id="buttons"):
                yield Button("No, not now", id="no")
                yield Button("Yes, build it", id="yes")
            yield Footer()

        def action_decline(self) -> None:
            self.dismiss("")

        async def on_button_pressed(self, event: Button.Pressed) -> None:
            from textual.widgets import RadioButton, RadioSet

            button = event.button.id
            if button == "no":
                self.dismiss("")
            elif button == "yes":
                # The question becomes the region chooser: the known regions, none chosen but the
                # one the demo packs declare.
                self.asking_region = True
                self.query_one("#map-question", Static).update(
                    questions.map_region_words(self.regions)
                )
                body = self.query_one("#map-body", VerticalScroll)
                await body.remove_children()
                rows = [
                    RadioButton(f"(chosen) {r}", value=True)
                    if r == self.suggested
                    else RadioButton(f"(not chosen) {r}")
                    for r in self.regions
                ]
                await body.mount(RadioSet(*rows, id="region"))
                await self.query_one("#buttons").remove_children()
                await self.query_one("#buttons").mount(
                    Button("Not now", id="no"), Button("Build this region", id="build")
                )
                self.query_one("#map-notice", Static).update(
                    "No region is chosen. Arrows move, Space chooses."
                    if self.suggested is None
                    else f"Chosen: {self.suggested}, where the demo packs' places are. "
                    "Space chooses another."
                )
                self.query_one("#region").focus()
            elif button == "build":
                chosen = self.query_one("#region", RadioSet).pressed_index
                if chosen < 0:
                    self.query_one("#map-notice", Static).update(
                        "Choose a region first (Space), or press Not now."
                    )
                else:
                    self.dismiss(self.regions[chosen])

        def on_radio_set_changed(self, event: Any) -> None:
            from textual.widgets import RadioButton

            for index, button in enumerate(event.radio_set.query(RadioButton)):
                state = "(chosen) " if index == event.radio_set.pressed_index else "(not chosen) "
                button.label = state + self.regions[index]
            self.query_one("#map-notice", Static).update(
                f"Chosen: {self.regions[event.radio_set.pressed_index]}. "
                "Build this region builds it; Not now builds nothing."
            )

    class DoneScreen(Screen[None]):
        """Screen 10: the lines the install ends with, from the code plain mode prints them with."""

        BINDINGS = [
            Binding("enter", "app.quit", "Finish"),
            Binding("q", "app.quit", "Finish"),
        ]

        def compose(self) -> ComposeResult:
            yield Static("OspreyFlow is installed. Enter or q finishes.", id="done-title",
                         markup=False)  # fmt: skip
            with VerticalScroll(id="done-scroll"):
                yield Static("\n".join(model.closing), id="done-lines", markup=False)
            yield Footer()

    class SessionOfApp:
        """The install thread's side of the application: each call crosses to the app's loop."""

        def __init__(self, app: InstallScreen) -> None:
            self.app = app

        def report(self, event: Event) -> None:
            self.app.call_from_thread(self.app.show, event)

        def ask_after_failure(self, ask: FailureAsk) -> str:
            return str(self.app.call_from_thread(self.app.ask, ask))

        def ask_map(self, regions: tuple[str, ...], suggested: str | None = None) -> str | None:
            return self.app.call_from_thread(self.app.ask_map, regions, suggested) or None

    class InstallScreen(App[None]):
        TITLE = title
        BINDINGS = [
            Binding("q", "leave", "Quit"),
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
            self._log: RichLog
            self._status: Static

        def compose(self) -> ComposeResult:
            yield Header()
            self._rows = Static("", id="rows", markup=False)
            self._rows.can_focus = True
            yield self._rows
            self._log = RichLog(id="log", markup=False, wrap=True)
            yield self._log
            self._status = Static("", id="status", markup=False)
            yield self._status
            yield Footer()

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
            if self.error is None and self.result == 0 and model.closing:
                await self.push_screen(DoneScreen())
            else:
                self.exit()

        async def ask(self, ask: FailureAsk) -> str:
            """Screen 9, until a choice is made."""
            import asyncio
            import dataclasses

            ask = dataclasses.replace(ask, last_lines=model.last_lines(model.failed_row()))
            chosen: asyncio.Future[str] = asyncio.get_running_loop().create_future()
            await self.push_screen(
                FailureScreen(ask), lambda result: chosen.set_result(result or "keep")
            )
            return await chosen

        async def ask_map(self, regions: tuple[str, ...], suggested: str | None = None) -> str:
            """R207's question, on its own screen above the progress, until it is answered."""
            import asyncio

            answered: asyncio.Future[str] = asyncio.get_running_loop().create_future()
            await self.push_screen(
                MapScreen(regions, suggested), lambda result: answered.set_result(result or "")
            )
            return await answered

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
            self._rows.update(
                "\n".join(
                    row_text(
                        r.label, r.status, r.seconds, r.said, r.note,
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

        def action_focus_rows(self) -> None:
            self._rows.focus()

        def action_focus_log(self) -> None:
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
