"""The install's five question screens, drawn with Textual (0.7.7 INS-1; the owner's drawings,
D-389 and D-393; before it, 0.7.6 step D1 and ADR-114 Amendment 53).

"Before you start", then step 1 Where it runs, 2 What it is for, 3 Names and marking, 4 Files and
map, 5 Check and install. They only collect input: every value, default and rule is
`screen_form.Form`'s, which the plain prompts share through `questions.flow`, and every line is what
`screen_form.render` returns, under the top lines `screen_top.top_lines` draws. The screens after
Install (progress, failure, ready) are `screen.py`'s.

Textual is an optional extra, so this module imports nothing outside the standard library when it
loads (ADR-114 decision 3, held by `tests/cli/test_cli_dependencies.py`): the application is built
inside `make_app`, where the import is.

Every action is reachable by keyboard alone (CLAUDE.md rule 13): Up and Down choose or move, Space
ticks, Tab and Shift+Tab move between fields, Enter goes on, Esc goes back (and quits from the
first screen), ? says what the screen asks, and Ctrl+Q quits from any. The mouse is never required.
"""

from __future__ import annotations

from typing import Any

from . import screen_form, screen_top
from .screen_form import Field as FieldRow
from .screen_form import Form, Request, Text


def run(request: Request) -> Form | None:
    """Runs the screens at the real terminal. The finished form, or None when the person quit."""
    result = make_app(request).run()
    return result if isinstance(result, Form) else None


def make_app(request: Request) -> Any:
    """The Textual application over `request`. Its result (`app.return_value`) is the form on
    Install, else None."""
    from textual.app import App, ComposeResult
    from textual.binding import Binding
    from textual.containers import Horizontal, Vertical
    from textual.screen import Screen
    from textual.widgets import Input, Static

    form = request.form
    blocks = screen_top.blocks_here()

    class Choices(Static, can_focus=True):
        """The list of choices a screen is: Up and Down move or choose, Space ticks. What it draws
        is the form's, so it is redrawn from the form after each key."""

        BINDINGS = [
            Binding("up", "key('up')", "Up", show=False),
            Binding("down", "key('down')", "Down", show=False),
            Binding("space", "key('space')", "Tick", show=False),
            Binding("left", "key('left')", "Left", show=False),
            Binding("right", "key('right')", "Right", show=False),
            Binding("r", "recheck", "Check again", show=False),
            Binding("R", "recheck", "Check again", show=False),
        ]

        async def action_key(self, key: str) -> None:
            await self.screen.press(key)  # type: ignore[attr-defined]

        async def action_recheck(self) -> None:
            await self.screen.recheck()  # type: ignore[attr-defined]

    class Field(Input):
        """A field to type into. `?` opens the help here too, as the drawings' footer says on every
        screen, so a `?` is not typed into a field (no name or folder needs one)."""

        async def _on_key(self, event: Any) -> None:
            if event.character == "?":
                event.stop()
                event.prevent_default()
                # Later, from the screen's own loop: help redraws the page, taking this field away,
                # which it cannot wait for from inside this field.
                self.app.call_later(self.screen.action_help)  # type: ignore[attr-defined]
                return
            await super()._on_key(event)

    class Page(Screen[None]):
        # Nothing scrolls: each page is at most 24 rows, with the keys on the last.
        DEFAULT_CSS = """
        Page #top { height: auto; }
        Page #body { height: auto; }
        Page #does { height: auto; }
        Page .block { height: auto; }
        Page .field { height: 1; }
        Page .lab { width: auto; height: 1; }
        Page .hint { width: auto; height: 1; }
        Page Input, Page Input:focus { border: none; padding: 0 0; height: 1; min-width: 4; }
        Page Input:focus { background: $boost; }
        Page Choices { height: auto; }
        Page Choices:focus { background: $boost; }
        """
        BINDINGS = [
            Binding("escape", "back", "Back"),
            Binding("enter", "enter", "Next"),
            Binding("question_mark", "help", "Help"),
        ]

        def __init__(self, page: str) -> None:
            super().__init__()
            self.page = page
            self.helping = False

        # -- layout ------------------------------------------------------------------------
        def compose(self) -> ComposeResult:
            yield Static("\n".join(self.top()), id="top", markup=False)
            yield Vertical(*self.widgets(), id="body")
            yield Static("\n".join(self.bottom()), id="does", markup=False)

        def top(self) -> list[str]:
            return screen_form.page_top(self.page, blocks=blocks, form=form)

        def bottom(self) -> list[str]:
            keys = "Esc back   ? help" if self.helping else screen_form.keys_of(form, self.page)
            return [screen_top.rule(blocks), f"  {keys}"]

        def widgets(self) -> list[Any]:
            made: list[Any] = []
            for block in screen_form.render(request, self.page, help=self.helping):
                if isinstance(block, Text):
                    text = "\n".join(block.lines)
                    if block.live:
                        made.append(Choices(text, id="choices", markup=False))
                    else:
                        made.append(Static(text, classes="block", markup=False))
                else:
                    made.append(self.field(block))
            return made

        def field(self, f: FieldRow) -> Any:
            return Horizontal(
                Static(" " * f.indent + f.label.ljust(f.label_width), classes="lab", markup=False),
                self.input_of(f),
                Static(f.hint, classes="hint", markup=False),
                classes="field",
            )

        def input_of(self, f: FieldRow) -> Any:
            box = Field(value=f.value, placeholder=f.placeholder, id=f"f-{f.key}")
            box.styles.width = f.width
            return box

        async def rebuild(self, focus: str | None = None) -> None:
            """Draws the page again from the form (a line was added or taken away, or a notice
            says why Enter did not go on), keeping the focus where it was."""
            if focus is None:
                focused = self.app.focused
                focus = getattr(focused, "id", None)
            body = self.query_one("#body", Vertical)
            await body.remove_children()
            await body.mount_all(self.widgets())
            self.query_one("#top", Static).update("\n".join(self.top()))
            self.query_one("#does", Static).update("\n".join(self.bottom()))
            self.focus_on(focus)

        def focus_on(self, widget_id: str | None) -> None:
            for wanted in (widget_id, "choices"):
                if wanted and (found := self.query(f"#{wanted}")):
                    found.first().focus()
                    return
            for box in self.query(Input):
                box.focus()
                return

        async def on_mount(self) -> None:
            self.focus_on(None)

        # -- what is typed -----------------------------------------------------------------------
        def on_input_changed(self, event: Input.Changed) -> None:
            if event.input.id and event.input.id.startswith("f-"):
                form.set(event.input.id[2:], event.value)

        async def on_input_submitted(self, event: Input.Submitted) -> None:
            event.stop()
            await self.action_enter()

        # -- the keys ------------------------------------------------------------------------------
        async def press(self, key: str) -> None:
            if self.page in ("where", "use", "files", "check", "people", "file"):  # a list
                form.press(self.page, key)
                await self.rebuild("choices")

        async def recheck(self) -> None:
            """R: the checks of this screen asked again (the computer's or the server's on step
            1, the certificate's on a server's step 3), every answer kept."""
            from . import screen_server

            if self.page == "where" and form.route == "server":
                screen_server.server_checks(request, again=True)
            elif self.page == "where":
                screen_form.checks_for(request, form.mode or "lite", again=True)
            elif self.page == "address":
                form.notice = ""
                form.check_certificate(again=True)
            else:
                return
            await self.rebuild("choices")

        async def action_help(self) -> None:
            self.helping = not self.helping
            await self.rebuild("choices")

        async def action_enter(self) -> None:
            if self.helping:
                self.helping = False
                await self.rebuild("choices")
                return
            what = form.enter(self.page)
            if what == "install":
                self.app.exit(form)
            elif what == "first":
                form.show_settings = False
                self.app.switch_screen(Page("where"))
            elif what == "settings":
                form.show_settings = not form.show_settings
                await self.rebuild("choices")
            elif what == "stay":  # a screen's second list (Which server?, the demonstration)
                await self.rebuild("choices")
            elif what == "file":
                from . import screen_server

                screen_server.do_file_action(request)
                await self.rebuild("choices")
            elif what == "org":
                why = form.can_leave(self.page)
                form.notice = why
                if why:
                    await self.rebuild()
                else:
                    self.app.switch_screen(Page("org"))
            else:
                why = form.can_leave(self.page)
                form.notice = why
                if why:
                    await self.rebuild()
                else:
                    self.go(1)

        async def action_back(self) -> None:
            if self.helping:
                self.helping = False
                await self.rebuild("choices")
            elif form.show_settings:
                form.show_settings = False
                await self.rebuild("choices")
            elif form.back(self.page):
                await self.rebuild("choices")
            else:
                self.go(-1)

        def go(self, step: int) -> None:
            pages = form.pages()
            form.notice = ""
            form.file_said = ()
            if self.page == "org":  # step 4's second half: back to its first, on to step 5
                self.app.switch_screen(Page("people" if step < 0 else "check"))
                return
            at = pages.index(self.page) + step
            if at < 0:
                self.app.exit(None)
            else:
                self.app.switch_screen(Page(pages[at]))

    class QuestionScreens(App[Any]):
        TITLE = "Install OspreyFlow"
        ENABLE_COMMAND_PALETTE = False
        BINDINGS = [Binding("ctrl+q", "quit", "Quit")]

        def on_mount(self) -> None:
            self.push_screen(Page("intro"))

    return QuestionScreens()
