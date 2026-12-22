"""The install's question screens, drawn with Textual (0.7.6 step D1; ADR-114 Amendment 53).

Screens 1 to 7 of the design note: Start, Starter, GOV.UK answers, Components, Folders or Cloud,
Demo packs
and Review. They only collect input: every value, default and rule is `screen_form.Form`'s, which
the plain
prompts share through `questions.flow`. The screens after Install (progress, failure, done) are
a later step.

Textual is an optional extra, so this module imports nothing outside the standard library when it
loads
(ADR-114 decision 3, held by `tests/cli/test_cli_dependencies.py`): the application is built inside
`make_app`, where the import is.

Every action is reachable by keyboard alone (CLAUDE.md rule 13): Tab and Shift+Tab move, the
arrows choose,
Space ticks, Enter presses a button or leaves a field, Esc goes back (and quits from the first
screen), and
Ctrl+Q quits from any. The mouse is never required.
"""

from __future__ import annotations

from typing import Any

from . import questions, screen_form
from .screen_form import Form, Request

TITLES = {
    "start": "Start",
    "starter": "Starter",
    "govuk": "GOV.UK answers",
    "components": "Components",
    "folders": "Folders",
    "cloud": "Cloud",
    "packs": "Demo packs",
    "party": "Implementation party",
    "markings": "Starting markings",
    "review": "Review",
}
#: Each screen's footer: what it does, and the key to leave.
DOES = {
    "start": (
        "Checks this computer and chooses the mode. Next: Enter"
        " on the button. Esc or Ctrl+Q quits."
    ),
    "starter": (
        "Chooses a starter, or none. Arrows choose, Space  picks. Esc goes back; Ctrl+Q quits."
    ),
    "govuk": "Names the service for the GOV.UK theme. Enter moves on. Esc goes back; Ctrl+Q quits.",
    "components": "Turns the report sync on or off. Space ticks. Esc goes back; Ctrl+Q quits.",
    "folders": "Chooses where files live; checks show beside them. Esc goes back; Ctrl+Q quits.",
    "cloud": "Names the cloud, its region and your domain. Esc goes back; Ctrl+Q quits.",
    "packs": (
        "Ticks the demo packs to load. Up and Down move, Space  ticks. Esc goes back; Ctrl+Q quits."
    ),
    "markings": (
        "Chooses the markings a new install starts from; a demo pack adds what it needs. "
        "Esc goes back; Ctrl+Q quits."
    ),
    "party": (
        "Names who implements and supports this installation; blank for none. Esc goes back; "
        "Ctrl+Q quits."
    ),
    "review": (
        "Shows what will be written. Install runs it; Back or  Esc returns; Quit writes nothing."
    ),
}


def run(request: Request) -> Form | None:
    """Runs the screens at the real terminal. The finished form, or None when the person quit."""
    result = make_app(request).run()
    return result if isinstance(result, Form) else None


def make_app(request: Request) -> Any:
    """The Textual application over `request`. Its result (`app.return_value`) is the form on
    Install, else None."""
    from textual.app import App, ComposeResult
    from textual.binding import Binding
    from textual.containers import Horizontal, Vertical, VerticalScroll
    from textual.screen import Screen
    from textual.widgets import Button, Checkbox, Footer, Input, RadioButton, RadioSet, Static

    form = request.form

    class Said:
        """A toggle that says its state in words as well as colour: `label` is the words, and the
        drawn label is `prefix + words`, redrawn when the value changes."""

        ON = ""
        OFF = ""

        def put(self, words: str, value: bool) -> str:
            self.words = words
            return (self.ON if value else self.OFF) + words

    class Choice(Said, RadioButton):
        ON = "(chosen) "
        OFF = "(not chosen) "

        def __init__(self, words: str, value: bool = False, **kwargs: Any) -> None:
            super().__init__(self.put(words, value), value=value, **kwargs)

        def watch_value(self) -> None:
            self.label = self.put(self.words, self.value)
            super().watch_value()

    class Tick(Said, Checkbox):
        ON = "(on) "
        OFF = "(off) "

        def __init__(self, words: str, value: bool = False, **kwargs: Any) -> None:
            super().__init__(self.put(words, value), value=value, **kwargs)

        def watch_value(self) -> None:
            self.label = self.put(self.words, self.value)
            super().watch_value()

    class PackList(Static, can_focus=True):
        """The tick-list: Up and Down move, Space ticks. A real-data row can be reached and never
        ticked."""

        BINDINGS = [
            Binding("up", "move(-1)", "Up", show=False),
            Binding("down", "move(1)", "Down", show=False),
            Binding("space", "tick", "Tick"),
        ]

        def __init__(self, **kwargs: Any) -> None:
            super().__init__("", markup=False, **kwargs)
            self.cursor = 0

        def on_mount(self) -> None:
            self.draw_rows()

        def draw_rows(self) -> None:
            lines = []
            for index, row in enumerate(form.pack_rows()):
                at = ">" if index == self.cursor else " "
                if row.tickable:
                    mark = "[x] ticked " if row.ticked else "[ ] not ticked "
                else:
                    mark = "[-] cannot be ticked "
                lines.append(f"{at} {mark}{row.name}" + (f"  ({row.note})" if row.note else ""))
            self.update("\n".join(lines))

        def action_move(self, step: int) -> None:
            self.cursor = max(0, min(len(form.pack_rows()) - 1, self.cursor + step))
            self.draw_rows()

        async def action_tick(self) -> None:
            form.toggle(form.pack_rows()[self.cursor].name)
            self.draw_rows()
            await self.screen.show_paysim_file()  # type: ignore[attr-defined]

    class Page(Screen[None]):
        # The body scrolls and the buttons keep their own rows: at 80 by 24 nothing squeezes them.
        DEFAULT_CSS = """
        Page #body { height: 1fr; }
        Page #buttons { height: auto; }
        Page #does { height: auto; }
        Page #paysim { height: auto; }
        Page #review-scroll { height: 1fr; min-height: 3; }
        Page #review-top { height: auto; max-height: 8; }
        """
        BINDINGS = [Binding("escape", "back", "Back")]

        def __init__(self, page: str) -> None:
            super().__init__()
            self.page = page

        # -- layout ------------------------------------------------------------------------
        def compose(self) -> ComposeResult:
            pages = form.pages()
            place = f"{pages.index(self.page) + 1} of {len(pages)}" if self.page in pages else ""
            yield Static(
                f"OspreyFlow install, screen {place}: {TITLES[self.page]}", id="title", markup=False
            )
            if self.page == "review":
                yield from self.compose_review()
            else:
                with VerticalScroll(id="body"):
                    yield from getattr(self, f"compose_{self.page}")()
            if self.page != "review":
                with Horizontal(id="buttons"):
                    yield Button("Back" if self.page != "start" else "Quit", id="back")
                    if self.page == "start":
                        # With the buttons, not under the checks: a long list scrolls, and this
                        # stays on the screen.
                        yield Button("Re-check", id="recheck")
                    yield Button("Next", id="next")
            yield Static(DOES[self.page], id="does", markup=False)
            yield Footer()

        def compose_start(self) -> ComposeResult:
            if form.mode_asked:
                yield Static("Which mode?", markup=False)
                with RadioSet(id="mode"):
                    for mode in screen_form.MODES:
                        yield Choice(mode, value=form.mode == mode)
            else:
                yield Static(f"Mode: {form.mode}", id="mode-line", markup=False)
            if request.deployment:
                yield Static(request.deployment, id="deployment", markup=False)
            yield Static(screen_form.PLAIN_SAYS, id="plain", markup=False)
            yield Static("", id="notice", markup=False)
            yield Static("", id="checks", markup=False)

        def compose_starter(self) -> ComposeResult:
            rows = screen_form.starter_rows()
            chosen = form.starter.name if form.starter else None
            with RadioSet(id="starter"):
                yield Choice("No starter", value=chosen is None)
                for name, words in rows:
                    yield Choice(words, value=name == chosen)

        def compose_govuk(self) -> ComposeResult:
            yield from self.fields(form.page_questions("govuk"))

        def compose_components(self) -> ComposeResult:
            for question in form.page_questions("components"):
                yield Tick(
                    questions.words(question),
                    value=form.value(question.key) == "y",
                    id=f"c-{question.key}",
                )

        def compose_folders(self) -> ComposeResult:
            yield from self.fields(form.page_questions("folders"))
            yield Static("", id="folder-checks", markup=False)

        def compose_cloud(self) -> ComposeResult:
            yield from self.fields(form.page_questions("cloud"))

        def compose_packs(self) -> ComposeResult:
            yield PackList(id="packs")
            yield Vertical(id="paysim")

        def compose_party(self) -> ComposeResult:
            yield from self.fields(form.page_questions("party"))

        def compose_markings(self) -> ComposeResult:
            yield from self.fields(form.page_questions("markings"))

        def compose_review(self) -> ComposeResult:
            with VerticalScroll(id="review-top"):
                yield Static("\n".join(form.review_lines()), id="review-answers", markup=False)
            with VerticalScroll(id="review-scroll"):
                yield Static(request.review(form.raw()), id="review-yaml", markup=False)
            with Horizontal(id="buttons"):
                yield Button("Install", id="install")
                yield Button("Back", id="back")
                yield Button("Quit", id="quit")

        def fields(self, asked: list[questions.Question]) -> ComposeResult:
            for question in asked:
                yield Static(questions.words(question), markup=False)
                if question.choices:
                    current = form.value(question.key)
                    with RadioSet(id=f"r-{question.key}"):
                        for choice in question.choices:
                            yield Choice(choice, value=choice == current)
                else:
                    yield Input(value=form.value(question.key), id=f"f-{question.key}")

        # -- what shows ------------------------------------------------------------------------
        async def on_mount(self) -> None:
            if self.page == "start":
                self.show_checks()
            if self.page == "folders":
                self.show_folder_checks()
            if self.page == "packs":
                await self.show_paysim_file()

        def show_checks(self) -> None:
            text = (
                "Choose a mode to see the checks."
                if form.mode is None
                else "\n".join(
                    line
                    for check in request.checks(form.mode)
                    for line in screen_form.check_lines(check)
                )
            )
            self.query_one("#checks", Static).update(text)

        def show_folder_checks(self) -> None:
            lines = [
                line
                for check in request.folder_checks(form.raw())
                for line in screen_form.check_lines(check)
            ]
            self.query_one("#folder-checks", Static).update("\n".join(lines))

        async def show_paysim_file(self) -> None:
            """PaySIM's file is asked under the list, once PaySIM is ticked."""
            box = self.query_one("#paysim")
            asked = [q for q in form.page_questions("packs") if q.key == "paysim_file"]
            if asked and not box.children:
                await box.mount(
                    Static(asked[0].text, markup=False),
                    Input(value=form.value("paysim_file"), id="f-paysim_file"),
                )
            elif not asked and box.children:
                await box.remove_children()

        # -- what is typed and chosen ------------------------------------------------------------
        def on_input_changed(self, event: Input.Changed) -> None:
            if event.input.id and event.input.id.startswith("f-"):
                form.set(event.input.id[2:], event.value)

        def on_input_submitted(self, event: Input.Submitted) -> None:
            self.focus_next()

        def on_descendant_blur(self) -> None:
            if self.page == "folders":
                self.show_folder_checks()

        def on_checkbox_changed(self, event: Checkbox.Changed) -> None:
            if event.checkbox.id and event.checkbox.id.startswith("c-"):
                form.set(event.checkbox.id[2:], "y" if event.value else "n")

        def on_radio_set_changed(self, event: RadioSet.Changed) -> None:
            index = event.radio_set.pressed_index
            set_id = event.radio_set.id or ""
            if set_id == "mode":
                form.set_mode(screen_form.MODES[index])
                self.show_checks()
            elif set_id == "starter":
                name = None if index == 0 else screen_form.starter_names()[index - 1]
                if name != (form.starter.name if form.starter else None):
                    form.set_starter(name)
            elif set_id.startswith("r-"):
                key = set_id[2:]
                choices = next(q.choices for q in form.asked() if q.key == key)
                form.set(key, choices[index])

        # -- moving on ---------------------------------------------------------------------------
        def go(self, step: int) -> None:
            pages = form.pages()
            at = pages.index(self.page) + step
            if at < 0:
                self.app.exit(None)
            else:
                self.app.switch_screen(Page(pages[at]))

        def action_back(self) -> None:
            self.go(-1)

        def on_button_pressed(self, event: Button.Pressed) -> None:
            button = event.button.id
            if button == "recheck":
                self.show_checks()
            elif button == "back":
                self.go(-1)
            elif button == "next":
                if self.page == "start" and form.mode is None:
                    self.query_one("#notice", Static).update("Choose a mode first.")
                else:
                    self.go(1)
            elif button == "install":
                self.app.exit(form)
            elif button == "quit":
                self.app.exit(None)

    class QuestionScreens(App[Any]):
        TITLE = "Install OspreyFlow"
        BINDINGS = [Binding("ctrl+q", "quit", "Quit")]

        def on_mount(self) -> None:
            self.push_screen(Page("start"))

    return QuestionScreens()
