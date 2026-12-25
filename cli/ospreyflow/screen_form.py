"""What the install's five question screens decide and show, as data (0.7.7 INS-1; the owner's
drawings, D-389 and D-393; before it, 0.7.6 step D1).

The screens only collect input: the pages, the defaults, the demonstration, the map, what each
screen draws and the raw answers the install reads are all here, over `questions.flow`, so the plain
prompts and the screen share one set of questions and one way of making the answers. A reply is
kept by the question's key; the questions asked (which depend on the replies) are found by running
the flow again over them, so going Back never loses an answer and never asks twice.

`render` is the plain renderer: the lines a page shows, in the drawings' words and layout, at 80
columns, with the top lines `screen_top.top_lines` draws. The Textual screen (`screen_ask.py`) draws
the same blocks, so a test, a capture and a terminal read one thing.

Standard library only (ADR-114 decision 3): Textual is imported in `screen_ask.py`, inside a
function.
"""

from __future__ import annotations

import copy
import os
import textwrap
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from . import questions, screen_top, starters
from .answers import MODES, ORGANISATION_SECRET_VARIABLE

if TYPE_CHECKING:
    from .doctor import Check

PHASES = questions.PHASES
QUIT_SAYS = "Nothing was installed and nothing was written."
PLAIN_SAYS = (
    "Prefer plain prompts, or using a screen reader? Quit and run `ospreyflow install --plain`."
)

#: The five question screens, after the one that says what will happen. Step n of 5 is the page's
#: place after "intro".
PAGES = ("intro", "where", "use", "names", "files", "check")
#: A server the organisation provides (INS-2, D-393): its own steps 3 and 4. `org` is step 4's
#: second half (the organisation's provider), reached from step 4 when its sign-in is chosen.
SERVER_PAGES = ("intro", "where", "use", "address", "people", "check")
#: A new cloud server and a cluster start from a settings file (not built as questions in 0.7.7).
FILE_PAGES = ("intro", "where", "file")

#: The screen's last line: the keys, in the drawings' words.
KEYS = {
    "intro": "Enter  start",
    "where": "Up and Down choose   Enter next   Esc back   ? help",
    "use": "Up and Down move   Space ticks   Enter next   Esc back   ? help",
    "names": "Tab moves   Enter next   Esc back   ? help",
    "files": "Up and Down choose   Tab moves   Enter next   Esc back   ? help",
    "check": "Up and Down choose   Enter next   Esc back   ? help",
    "address": "R  check again   Tab moves   Enter next   Esc back",
    "people": "Tab moves   Enter next   Esc back   ? help",
    "org": "Tab moves   Enter next   Esc back   ? help",
    "file": "Up and Down choose   Enter next   Esc back   ? help",
}
#: `?` on a screen: what it asks, and every key that works there.
HELP = {
    "intro": (
        "This says what will happen. Nothing is changed until the end of step 5.",
        "Enter starts. Ctrl+Q stops, from any screen, and nothing is installed.",
        PLAIN_SAYS,
    ),
    "where": (
        "Choose where OspreyFlow will run. Up and Down choose; Enter goes on.",
        "R checks this computer again. Esc goes back to the first screen, and out.",
        "On one server, Enter moves to Which server?, then on; a cloud's starts from a file.",
    ),
    "use": (
        "Up and Down move through what it is for and then the demonstration.",
        "Space ticks what is under the cursor (Enter ticks a use, and goes on). Esc goes back.",
        "A demonstration is made-up data, so there is something to look at. It can be removed.",
    ),
    "names": (
        "Tab and Shift+Tab move between the fields; type to change one. Enter goes on.",
        "The service name, organisation and label are shown at the top of every page.",
        "Esc goes back. Nothing is written until the end of step 5.",
    ),
    "files": (
        "Tab moves to the folder, to change where the files go.",
        "Up and Down choose; Space on the different-folder line sets the three apart.",
        "A map takes a while to build; it can be built later. Enter goes on; Esc goes back.",
    ),
    "check": (
        "This is what will be installed. Up and Down choose what to do; Enter does it.",
        "Change an answer goes back to the first screen, keeping every answer given.",
        "Show the settings file shows what will be written; nothing is written until Install.",
    ),
    "address": (
        "Type the address and the paths of the certificate, its key and the root (optional).",
        "Tab moves to the checks; R there checks the certificate again. No answer is lost.",
        "Enter goes on once no check says FAILED. Esc goes back.",
    ),
    "people": (
        "Tab moves between the fields and the sign-in question; Up and Down choose there.",
        "The first administrator signs in as admin with a one-time code, shown once.",
        "Enter goes on (to the provider's details, if you chose them). Esc goes back.",
    ),
    "org": (
        "The provider's name, its address (the issuer) and the client id your identity team gave.",
        f"Its client secret is never typed here: set {ORGANISATION_SECRET_VARIABLE} in this",
        "terminal before you run the install. Enter goes on; Esc goes back.",
    ),
    "file": (
        "This route starts from install.yaml, which you or your team fill in and review.",
        "Up and Down choose; Enter does it. Nothing is made in your cloud from here.",
        "Esc goes back to step 1. Ctrl+Q stops; nothing is written unless you ask for the example.",
    ),
}

#: A server's screens where their keys or help differ from Lite's (the drawings, D-393).
SERVER_KEYS = {"use": "Up and Down choose   Enter next   Esc back   ? help"}
SERVER_HELP = {
    "use": (
        "Up and Down choose what it is for; Enter moves to the demonstration, then on.",
        "A demonstration is made-up data, in a case of its own; a server is for real work.",
        "Esc goes back to what it is for, then to step 1.",
    ),
}


def keys_of(form: Form, page: str) -> str:
    """The keys line of `page`, a server's own where it differs."""
    return (SERVER_KEYS.get(page) if form.route == "server" else None) or KEYS[page]


#: What the "Runs on" line says for each mode.
RUNS_ON = {"lite": "this computer", "small": "one server", "enterprise": "a Kubernetes cluster"}
#: The passes of the computer's checks the first screen always shows when they pass; any check that
#: does not pass is shown whatever it is.
SHOWN_WHEN_WELL = ("docker-running", "memory", "disk")
#: Lines a screen may give to the checks, so everything fits 24 rows.
MAX_CHECK_LINES = 9
WRAP = 66


@dataclass(frozen=True)
class Text:
    """Lines of text. `live` marks the block the keys act on (the list of choices)."""

    lines: tuple[str, ...]
    live: bool = False


@dataclass(frozen=True)
class Field:
    """A row with a field to type into: `label`, the typed `value` (or the `placeholder` where it
    is empty), then a `hint`."""

    key: str
    label: str
    value: str
    placeholder: str = ""
    hint: str = ""
    width: int = 13
    indent: int = 4
    label_width: int = 20


Block = Text | Field


def field_line(f: Field) -> str:
    """A field as the plain renderer draws it (the Textual screen puts an input where it is)."""
    shown = (f.value or f.placeholder).ljust(f.width)
    return f"{' ' * f.indent}{f.label.ljust(f.label_width)}{shown}{f.hint}".rstrip()


@dataclass
class Form:
    """The replies so far, and what they make."""

    packs: Sequence[str]
    real_data_packs: Sequence[str] = ()
    flags: Mapping[str, str] = field(default_factory=dict)
    #: None until the screen is given one: `--mode` fixes it, else the first screen asks.
    mode: str | None = None
    #: The starter, from `--starter`; else the first thing it is for, crime and intelligence.
    starter: starters.Starter | None = None
    #: `--name X` for the hint under a real-data row, empty for the checkout's own deployment.
    name_flag: str = ""
    replies: dict[str, str] = field(default_factory=dict)
    #: The regions a map can be built for, or None where the map is not asked (`--quiet`, or
    #: `--map-region` answering for the person).
    map_regions: Sequence[str] | None = None
    #: The region the chosen demonstration declares, if one (`maps.suggested_region`).
    suggest: Callable[[Sequence[str]], str | None] = lambda chosen: None  # noqa: E731
    #: Whether the starter's demonstration is loaded (the "None: I will load my own data" row
    #: unticks it). Where the starter has none, nothing is loaded.
    demo: bool = True
    #: Where each screen's cursor stands.
    cursor: dict[str, int] = field(default_factory=dict)
    #: "Use a different folder for one of these" is on: the three folders are asked apart.
    apart: bool = False
    #: The map's choice: "suggested", "other" or "none"; the region, for "other".
    map_choice: str = ""
    region: str = ""
    #: Said under a screen's body: why Enter did not go on.
    notice: str = ""
    #: The settings file is shown on the last screen.
    show_settings: bool = False
    _checked: dict[str, list[Any]] = field(default_factory=dict)
    # -- a server the organisation provides (INS-2) --
    #: "this" (a server the organisation provides) or "new" (one built in a cloud account).
    which: str = "this"
    #: The list the arrows act on, where a screen has two (step 1 of a server, its step 2).
    active: dict[str, int] = field(default_factory=dict)
    #: A server's demonstration: "Yes, choose one" (the use's own) rather than "No".
    server_demo: bool = False
    #: "Yes. I have the details from our identity team".
    org: bool = False
    #: The people the answers already name (an install.yaml's `sign_in.initial_people`, `--admin`):
    #: no first administrator's email is asked, and a demonstration only with `admin` among them.
    people: tuple[dict[str, Any], ...] = ()
    #: The answers a server's screens start from (an install.yaml already there): what they do not
    #: ask is kept as it is.
    base: dict[str, Any] = field(default_factory=dict)
    #: The certificate's checks (step 3), and the answers they were asked for.
    certificate: list[Any] = field(default_factory=list)
    certificate_for: tuple[str, ...] | None = None
    #: Asks the certificate's checks for raw answers (the request's); None: not asked.
    _certify: Callable[[dict[str, Any]], list[Any]] | None = None
    #: What the settings-file screen's last choice said.
    file_said: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        self._mode_given = self.mode is not None
        if self.base:
            self._start_from(self.base)
        if self.mode is None:
            self.mode = "lite"
        if self.starter is None:
            theme = next(iter(starters.THEMES))
            self.starter = starters.parse(f"{theme}-{questions.USE_CHOICES[0][0]}")
        self.demo = bool(self.starter.domain.demo_packs)
        self.cursor = {"where": MODES.index(self.mode), "use": self.use_index()} | self.cursor
        self.cursor.setdefault("which", 0 if self.which == "this" else 1)
        # `--mode small` given: step 1 opens on its second list, Which server?
        self.active.setdefault("where", 1 if self.mode == "small" and self._mode_given else 0)

    def _start_from(self, base: Mapping[str, Any]) -> None:
        """A server's screens filled in from an install.yaml already there (INS-2): every answer
        they ask, as the file says it."""
        if self.mode is None and base.get("mode") in MODES:
            self.mode = str(base["mode"])
        if self.starter is None and base.get("starter"):
            try:
                self.starter = starters.parse(str(base["starter"]))
            except starters.UnknownStarter:
                pass
        server = base.get("server") or {}
        for key, setting in questions.SERVER_KEYS.items():
            if server.get(setting):
                self.replies[key] = str(server[setting])
        for key, value in (base.get("appearance") or {}).items():
            if key in ("service_name", "organisation", "phase") and value:
                self.replies[key] = str(value)
        if (base.get("markings") or {}).get("label"):
            self.replies["marking_label"] = str(base["markings"]["label"])
        if (base.get("governance") or {}).get("implementation_party"):
            self.replies["implementation_party"] = str(base["governance"]["implementation_party"])
        if base.get("admin_email"):
            self.replies["admin_email"] = str(base["admin_email"])
        sign_in = base.get("sign_in") or {}
        organisation = sign_in.get("organisation") or {}
        if organisation:
            self.org = True
            for key, setting in questions.ORG_KEYS.items():
                if organisation.get(setting):
                    self.replies[key] = str(organisation[setting])
        self.people = tuple(dict(p) for p in sign_in.get("initial_people") or ()) or self.people
        self.server_demo = bool(base.get("demo_packs"))

    # -- the route ------------------------------------------------------------------------------
    @property
    def route(self) -> str:
        """ "lite", "server" (a server the organisation provides), "cloud" (a new cloud server) or
        "cluster", from step 1's answers."""
        if self.mode == "small":
            return "server" if self.which == "this" else "cloud"
        return "cluster" if self.mode == "enterprise" else "lite"

    def pages(self) -> tuple[str, ...]:
        if self.route == "server":
            return SERVER_PAGES
        return FILE_PAGES if self.route in ("cloud", "cluster") else PAGES

    def demo_offered(self) -> bool:
        """A server's "Yes, choose one": its use has a demonstration, and the people the answers
        name include `admin` where they name any (046 point 3)."""
        domain = self.starter.domain if self.starter else None
        has = bool(domain and domain.demo_packs)
        return has and not questions.demo_needs_admin(self.people)

    def secret_given(self) -> bool:
        """Whether the organisation's client secret is set in this terminal: only that, never its
        value (INS-2 point 4)."""
        return bool(os.environ.get(ORGANISATION_SECRET_VARIABLE))

    @property
    def mode_asked(self) -> bool:
        return not self._mode_given

    # -- choices -------------------------------------------------------------------------------
    def set_mode(self, mode: str) -> None:
        if mode not in MODES:
            raise ValueError(mode)
        self.mode = mode

    def use_index(self) -> int:
        assert self.starter is not None
        ids = [use for use, _words in questions.USE_CHOICES]
        return ids.index(self.starter.domain.id) if self.starter.domain.id in ids else 0

    def set_use(self, index: int) -> None:
        """A different thing it is for is a different starter, and its demonstration."""
        theme = next(iter(starters.THEMES))
        self.starter = starters.parse(f"{theme}-{questions.USE_CHOICES[index][0]}")
        self.demo = bool(self.starter.domain.demo_packs)

    def set(self, key: str, value: str) -> None:
        self.replies[key] = value

    def value(self, key: str) -> str:
        """What the field shows: the reply, else the question's default."""
        for question in self._run()[0]:
            if question.key == key:
                return self._reply(question)
        return self.replies.get(key, "")

    # -- the demonstration ---------------------------------------------------------------------
    def _offered(self) -> tuple[str, ...]:
        return tuple(p for p in self.packs if p not in self.real_data_packs)

    def ticks(self) -> list[str]:
        """The demonstration's packs: the starter's, that this checkout has, while it is ticked."""
        if self.starter is None or not self.demo:
            return []
        return [p for p in self.starter.domain.demo_packs if p in self._offered()]

    def suggestion(self) -> str | None:
        return self.suggest(self.ticks()) if self.map_regions is not None else None

    # -- the map -------------------------------------------------------------------------------
    def map_rows(self) -> list[tuple[str, str]]:
        """`(kind, words)` for each way to answer the map question; none where it is not asked."""
        if self.map_regions is None or self.flags.get("map_region"):
            return []
        rows: list[tuple[str, str]] = []
        suggested = self.suggestion()
        if suggested:
            rows.append(("suggested", f"Yes: {_title(suggested)}, where this demonstration is set"))
        rows.append(("other", questions.MAP_OTHER))
        rows.append(("none", questions.MAP_NOT_NOW))
        return rows

    def effective_map(self) -> str:
        """The map's answer: what was chosen, else the region the demonstration declares (when it
        declares one), else not now. The checkout is asked for that region only when a screen or a
        question needs it, never as the person passes a screen on the way."""
        kinds = [kind for kind, _words in self.map_rows()]
        choice = self.map_choice or ("suggested" if self.suggestion() else "none")
        return choice if choice in kinds else "none"

    def files_cursor(self) -> int:
        """Where the cursor stands on the files screen: at first on the map's first answer."""
        if "files" not in self.cursor:
            self.cursor["files"] = 1 if self.map_rows() else 0
        return self.cursor["files"]

    def map_words(self) -> str:
        """The map, as the last screen says it."""
        if not self.map_rows():
            return "not asked"
        kind = self.effective_map()
        if kind == "suggested":
            return _title(self.suggestion() or "")
        if kind == "other":
            return _title(self.region) if self.region else "another region (none chosen yet)"
        return "not now"

    # -- what they make ------------------------------------------------------------------------
    def _reply(self, question: questions.Question) -> str:
        key = question.key
        if key == "demo_packs" and self.route == "server":
            # "No. This is for real work" unless "Yes, choose one": the use's own demonstration.
            if not (self.server_demo and self.demo_offered() and self.starter):
                return ""
            return ",".join(p for p in self.starter.domain.demo_packs if p in self._offered())
        if key == "org_sign_in":
            return "y" if self.org else "n"
        if key == "demo_packs":
            return ",".join(self.ticks())
        if key == "folders_apart":
            return "y" if self.apart else "n"
        if key == "map":
            return "n" if self.effective_map() == "none" else "y"
        if key == "map_region":
            # A blank reply takes the region the demonstration declares (the question's default).
            return (self.region if self.effective_map() == "other" else "") or question.default
        return self.replies.get(key) or question.default

    def _run(self) -> tuple[list[questions.Question], dict[str, Any]]:
        server = self.route == "server"
        flow = questions.flow(
            self.mode or "lite", self.packs, self.starter, self.flags,
            tuple(self.real_data_packs), None if server else self.map_regions, self.suggest,
            server=server, people=self.people,
        )  # fmt: skip
        seen: list[questions.Question] = []
        try:
            question = next(flow)
            while True:
                seen.append(question)
                question = flow.send(self._reply(question))
        except StopIteration as done:
            return seen, dict(done.value)

    def asked(self) -> list[questions.Question]:
        return self._run()[0]

    def raw(self) -> dict[str, Any]:
        """The raw answers `load_answers` reads: exactly what the plain prompts would have made
        (and `_map`, which is not an answer to the install: its map's region, or `none`). A
        server's, over the install.yaml it started from: what the screens do not ask is kept."""
        made = self._run()[1]
        if self.route != "server" or not self.base:
            return made
        return _over(self.base, made)

    def keys_asked(self) -> frozenset[str]:
        return frozenset(q.key for q in self.asked())

    # -- the keys ------------------------------------------------------------------------------
    def use_rows(self) -> int:
        """The rows the second screen moves over: what it is for, then the demonstration's."""
        return (
            len(questions.USE_CHOICES)
            + 1
            + (1 if self.starter and self.starter.domain.demo_packs else 0)
        )

    def files_rows(self) -> list[tuple[str, str]]:
        """`(kind, words)`: the three-folders line, then the map's answers. After "another region"
        a line of regions is drawn, chosen with Left and Right."""
        rows = [("apart", questions.APART_ROW)]
        if self.mode == "lite":
            rows += self.map_rows()
        return rows

    def press(self, page: str, key: str) -> bool:
        """Up, Down or Space on a screen's list. True where what the screen is made of changed
        (a line was added or taken away), so it has to be drawn again from the top."""
        before = (self.apart, self.demo, self.effective_map() if page == "files" else "")
        before_server = (self.route, self.server_demo, self.org)
        step = 1 if key == "down" else -1
        if page == "where" and self.active.get("where") == 1:
            # "Which server?": the second list, once Enter has moved to it.
            if key in ("up", "down"):
                at = max(0, min(len(questions.WHICH_CHOICES) - 1, self.cursor["which"] + step))
                self.cursor["which"], self.which = at, questions.WHICH_CHOICES[at][0]
        elif page == "use" and self.route == "server":
            # A server's two lists: what it is for (Up and Down choose), then the demonstration.
            if key in ("up", "down") and self.active.get("use") == 1:
                self.server_demo = self.demo_offered() and key == "down"
            elif key in ("up", "down"):
                at = max(0, min(len(questions.USE_CHOICES) - 1, self.cursor["use"] + step))
                self.cursor["use"] = at
                self.set_use(at)
                self.server_demo = self.server_demo and self.demo_offered()
        elif page == "people":
            if key in ("up", "down"):
                self.org = key == "down"
        elif page == "file":
            if key in ("up", "down"):
                at = self.cursor.get("file", 0) + step
                self.cursor["file"] = max(0, min(len(questions.FROM_FILE_ACTIONS) - 1, at))
        elif page == "where":
            if key in ("up", "down") and self.mode_asked:
                at = max(
                    0, min(len(MODES) - 1, self.cursor["where"] + (1 if key == "down" else -1))
                )
                self.cursor["where"] = at
                self.set_mode(MODES[at])
        elif page == "use":
            count = self.use_rows()
            at = self.cursor["use"]
            if key in ("up", "down"):
                # The arrows move; Space ticks (and Enter on a use ticks it and goes on), so the
                # cursor can pass over the other uses on its way to the demonstration's rows.
                self.cursor["use"] = max(0, min(count - 1, at + (1 if key == "down" else -1)))
            elif key == "space" and at < len(questions.USE_CHOICES):
                self.set_use(at)
            elif key == "space":
                # The starter's demonstration row ticks it (and unticks "None"); "None" ticks
                # itself and unticks the demonstration.
                has_demo = bool(self.starter and self.starter.domain.demo_packs)
                self.demo = has_demo and at == len(questions.USE_CHOICES)
        elif page == "files":
            rows = self.files_rows()
            at = self.files_cursor()
            if key in ("up", "down"):
                at = max(0, min(len(rows) - 1, at + (1 if key == "down" else -1)))
                self.cursor["files"] = at
                kind = rows[at][0]
                if kind in ("suggested", "other", "none"):
                    self.map_choice = kind
            elif key == "space" and rows[at][0] == "apart":
                self.apart = not self.apart
            elif key in ("left", "right") and self.effective_map() == "other":
                regions = list(self.map_regions or ())
                here = regions.index(self.region) if self.region in regions else -1
                step = 1 if key == "right" else -1
                self.region = regions[
                    max(0, min(len(regions) - 1, here + step if here >= 0 else 0))
                ]
        elif page == "check":
            if key in ("up", "down"):
                at = self.cursor.get("check", 0) + (1 if key == "down" else -1)
                self.cursor["check"] = max(0, min(len(questions.CHECK_ACTIONS) - 1, at))
        self.notice = ""
        return before != (
            self.apart, self.demo, self.effective_map() if page == "files" else ""
        ) or before_server != (self.route, self.server_demo, self.org)  # fmt: skip

    def back(self, page: str) -> bool:
        """Esc on a screen with two lists, in its second: back to the first (True); else False,
        and Esc goes back a screen."""
        if (
            page in ("where", "use")
            and self.active.get(page) == 1
            and (page == "use" or self.mode_asked)
        ):
            self.active[page] = 0
            self.notice = ""
            return True
        return False

    # -- a server's certificate (step 3; INS-2 point 5) -------------------------------------------
    def certificate_answers(self) -> tuple[str, ...]:
        return tuple(self.value(k) for k in ("address", "certificate", "tls_key", "ca"))

    def check_certificate(self, *, again: bool = False) -> list[Any]:
        """The certificate's checks for the answers as they stand (`doctor.certificate_checks`,
        through the request), asked again when an answer changed or on R; no answer is lost."""
        if self._certify is None:
            return []
        if again or self.certificate_for != self.certificate_answers():
            self.certificate = list(self._certify(self.raw()))
            self.certificate_for = self.certificate_answers()
        return self.certificate

    def can_leave(self, page: str) -> str:
        """Why Enter does not go on from `page`, in words, or empty where it does."""
        if page == "address":
            if not self.value("address").strip().startswith("https://"):
                return "Give the address people will type, beginning https://."
            if any(not check.ok for check in self.check_certificate()):
                return "Enter goes on once no check says FAILED: put it right, then press R."
        if page == "people":
            if "service_name" in self.keys_asked() and not self.value("service_name").strip():
                return "Give the service a name to go on."
            if "phase" in self.keys_asked() and self.value("phase") not in PHASES:
                return "The label is one of alpha, beta, live or none."
            if not (self.value("server_ingest").strip() and self.value("server_backups").strip()):
                return "Say where files to load are put, and where backups are written."
            email = self.value("admin_email").strip()
            if email and "@" not in email:
                return "The email is the first administrator's address, with an @ in it."
        if page == "org":
            for key, words in (("org_label", "the provider's name"), ("org_issuer", "its address"),
                               ("org_client_id", "the client id")):  # fmt: skip
                if not self.value(key).strip():
                    return f"Give {words} to go on."
            if not self.value("org_issuer").strip().startswith("https://"):
                return "The provider's address (its issuer) begins https://."
            if not self.secret_given():
                return (
                    f"{ORGANISATION_SECRET_VARIABLE} is not set in this terminal. Quit (Ctrl+Q), "
                    "set it, and run the install again."
                )
        if page == "names":
            if "service_name" in self.keys_asked() and not self.value("service_name").strip():
                return "Give the service a name to go on."
            if "phase" in self.keys_asked() and self.value("phase") not in PHASES:
                return "The label is one of alpha, beta, live or none."
        if page == "files" and self.mode == "lite":
            if self.effective_map() == "other" and not self.region:
                return "Choose a region (Left and Right), or choose Not now."
            if not self.value("folder").strip():
                return "Say where the files go."
        return ""

    def enter(self, page: str) -> str:
        """What Enter does on `page`: "next", "install", "first", "settings", "stay" (a screen's
        second list, on the same screen), "org" (step 4's provider's details) or "file" (the
        settings-file screen's choice)."""
        if page == "where" and self.mode == "small" and self.active.get("where", 0) == 0:
            self.active["where"] = 1
            return "stay"
        if page == "use" and self.route == "server":
            if self.active.get("use", 0) == 0:
                self.active["use"] = 1
                return "stay"
            return "next"
        if page == "people" and self.org:
            return "org"
        if page == "file":
            return "file"
        if page == "use" and self.cursor["use"] < len(questions.USE_CHOICES):
            self.set_use(self.cursor["use"])
        if page != "check":
            return "next"
        return ("install", "first", "settings")[self.cursor.get("check", 0)]


#: What a server's screens answer whole, so a value cleared on them is cleared in the file too.
_SERVER_ASKED = frozenset(questions.SERVER_KEYS.values())
_ORG_ASKED = frozenset(questions.ORG_KEYS.values())
_SECTIONS_ASKED = {
    "appearance": frozenset({"service_name", "organisation", "phase"}),
    "markings": frozenset({"label"}),
}


def _over(base: Mapping[str, Any], made: Mapping[str, Any]) -> dict[str, Any]:
    """`made` (what a server's screens answer) over `base` (the install.yaml they started from):
    a setting the screens ask is theirs, even where they leave it out (a root cleared); one they do
    not (`server.redirect_http`, `sign_in.initial_people`, a provider's alias) is the file's."""
    raw = copy.deepcopy(dict(base))
    for key in ("starter", "demo_packs", "paysim_file", "admin_email", "governance"):
        raw.pop(key, None)
    server = {k: v for k, v in (raw.get("server") or {}).items() if k not in _SERVER_ASKED}
    sign_in = dict(raw.get("sign_in") or {})
    kept_org = {
        k: v for k, v in (sign_in.pop("organisation", None) or {}).items() if k not in _ORG_ASKED
    }
    for key, value in made.items():
        if key in _SECTIONS_ASKED and isinstance(value, dict):
            kept = {k: v for k, v in (raw.get(key) or {}).items() if k not in _SECTIONS_ASKED[key]}
            raw[key] = {**kept, **value}
        elif key not in ("server", "sign_in"):
            raw[key] = value
    raw["server"] = {**server, **made.get("server", {})}
    organisation = (made.get("sign_in") or {}).get("organisation")
    if organisation is not None:
        sign_in["organisation"] = {**kept_org, **organisation}
    if sign_in:
        raw["sign_in"] = sign_in
    else:
        raw.pop("sign_in", None)
    return raw


def _title(region: str) -> str:
    return region.replace("-", " ").title()


@dataclass
class Request:
    """What the install hands the screen: the form, and the readings it shows."""

    form: Form
    #: The up-front checks (`run_doctor`) for a mode: the screen shows what comes back and adds
    #: nothing.
    checks: Callable[[str], list[Check]]
    #: The checks that bear on the folders just answered, shown beside them.
    folder_checks: Callable[[dict[str, Any]], list[Check]]
    #: The `osprey.yaml` text these answers write, or the words that say why they cannot be
    #: installed.
    review: Callable[[dict[str, Any]], str]
    #: `--name X` and its address, shown on the first screen; empty without `--name`.
    deployment: str = ""
    #: A server the organisation provides (INS-2): its own checks for raw answers, shown on step 1
    #: (`doctor.server_machine_checks`), and its certificate's (`doctor.certificate_checks`), on
    #: step 3. None: not asked (a test of Lite's screens).
    server_checks: Callable[[dict[str, Any]], list[Check]] | None = None
    certificate_checks: Callable[[dict[str, Any]], list[Check]] | None = None
    #: Where a cloud server's or a cluster's settings file is (the settings-file screen).
    answers_file: Path | None = None

    def __post_init__(self) -> None:
        self.form._certify = self.certificate_checks


# -- what each screen draws ------------------------------------------------------------


def checks_for(request: Request, mode: str, *, again: bool = False) -> list[Check]:
    """The computer's checks for a mode, asked once and kept (a check runs commands); `again`
    asks again."""
    cache = request.form._checked
    if again or mode not in cache:
        cache[mode] = request.checks(mode)
    return cache[mode]


def check_rows(checks: Sequence[Check]) -> list[str]:
    """The checks as the drawings show them: a word ("OK", "Note" or "Stop") and the check; a
    failure with its fix. What does not pass comes first; of what does, only what the first screen
    names (Docker, memory, disk)."""
    stops = [c for c in checks if not c.ok]
    notes = [c for c in checks if c.ok and c.warn]
    wells = [c for c in checks if c.ok and not c.warn and c.name in SHOWN_WHEN_WELL]
    lines: list[str] = []
    for check in [*stops, *wells, *notes]:
        word = "Stop" if not check.ok else ("Note" if check.warn else "OK")
        said = (check.short or check.says).rstrip(".")
        lines.append(
            f"    {word:<6}{said:<23}{check.detail}".rstrip()
            if check.detail
            else f"    {word:<6}{said}"
        )
        if not check.ok and check.fix:
            for part in textwrap.wrap(check.fix, WRAP):
                lines.append(f"          {part}")
    if len(lines) > MAX_CHECK_LINES:
        more = len(lines) - MAX_CHECK_LINES + 1
        lines = [*lines[: MAX_CHECK_LINES - 1], f"    and {more} more lines"]
    return lines


def check_lines(check: Check) -> list[str]:
    """One check as rows with a word, never colour alone."""
    return check_rows([check])


def free_words(checks: Sequence[Check]) -> str:
    """ "295 GB free", from the disk check's own count, or empty."""
    for check in checks:
        if check.name == "disk" and check.short:
            return check.short.replace(" of disk", "")
    return ""


def _pad(text: str, width: int) -> str:
    return text.ljust(width)


def render(request: Request, page: str, *, help: bool = False) -> list[Block]:
    """The body of `page`, between its top lines and its keys, in the drawings' layout."""
    form = request.form
    if help:
        said = (SERVER_HELP.get(page) if form.route == "server" else None) or HELP[page]
        return [Text(("", *(f"  {line}" for line in said), ""))]
    if page == "intro":
        return [_intro()]
    if form.route != "lite" and page in ("where", "use", "address", "people", "org", "check",
                                         "file"):  # fmt: skip
        from . import screen_server

        return screen_server.render(request, page)
    if page == "where":
        return [_where(request)]
    if page == "use":
        return [_use(form)]
    if page == "names":
        return _names(form)
    if page == "files":
        return _files(request)
    return [_check(request)]


def _intro() -> Text:
    return Text((
        "",
        "  What will happen",
        "",
        "    1  Your answers    five short screens",
        "                       Nothing is changed until the end of step 5.",
        "    2  Install         seven steps, on its own",
        "                       You can walk away. Nothing else is asked.",
        "    3  Ready           the address, and who to sign in as",
        "",
        "  You can stop at any time with Ctrl+Q.",
        "",
    ))  # fmt: skip


def _where(request: Request) -> Text:
    form = request.form
    cursor = form.cursor["where"]
    lines = ["", f"  {questions.MODE_QUESTION}", ""]
    for index, (_mode, words, name) in enumerate(questions.MODE_CHOICES):
        lines.append(f"  {'>' if index == cursor else ' '} {_pad(words, 48)}{name}")
    if not form.mode_asked:
        lines += ["", "  Chosen on the command line (--mode)."]
    lines += ["", f"  {questions.CHECKING}"]
    lines += check_rows(checks_for(request, form.mode or "lite"))
    lines.append(f"  {request.deployment}" if request.deployment else "")
    return Text(tuple(lines), live=True)


def _use(form: Form) -> Text:
    cursor = form.cursor["use"]
    lines = ["", f"  {questions.USE_QUESTION}", ""]
    chosen = form.use_index()
    for index, (_use, words) in enumerate(questions.USE_CHOICES):
        lines.append(
            f"  {'>' if index == cursor else ' '} {'(x)' if index == chosen else '( )'} {words}"
        )
    lines += ["", f"  {questions.DEMO_QUESTION}   {questions.DEMO_NOTE}"]
    domain = form.starter.domain if form.starter else None
    at = len(questions.USE_CHOICES)
    if domain is not None and domain.demo_packs:
        mark = "[x]" if form.demo else "[ ]"
        lines.append(
            f"  {'>' if cursor == at else ' '} {mark} "
            f"{_pad(domain.demo_name, 23)}{domain.demo_about}".rstrip()
        )
        at += 1
    none = "[ ]" if form.demo else "[x]"
    lines.append(f"  {'>' if cursor == at else ' '} {none} {questions.NO_DEMO}")
    lines.append("")
    if domain is not None and domain.demo_packs and form.demo:
        opens = domain.demo_opens.format(name=domain.demo_name)
        lines += [f"  {part}" for part in textwrap.wrap(opens, 58)]
    lines.append(f"  {questions.DEMO_LATER}")
    lines.append("")
    return Text(tuple(lines), live=True)


_NAME_FIELDS = (
    ("service_name", "Service name", "", "", 36),
    ("organisation", "Your organisation", "(optional)", "", 13),
    ("phase", "Label beside it", "", "alpha, beta, live or none", 13),
    ("marking_label", "Marking", "", "", 13),
)


def _names(form: Form) -> list[Block]:
    asked = form.keys_asked()
    blocks: list[Block] = [Text(("", f"  {questions.NAMES_QUESTION}", ""))]
    for key, label, placeholder, hint, width in _NAME_FIELDS:
        if key in asked:
            blocks.append(Field(key, label, form.value(key), placeholder, hint, width))
    if "implementation_party" in asked:
        blocks.append(Text(("", f"  {questions.SUPPORT_QUESTION}")))
        blocks.append(
            Field(
                "implementation_party",
                "Supported by",
                form.value("implementation_party"),
                "(optional)",
                questions.SUPPORT_NOTE,
                13,
            )  # fmt: skip
        )
    blocks.append(Text(("", f"  {questions.NAMES_LATER}", form.notice)))
    return blocks


def _files(request: Request) -> list[Block]:
    form = request.form
    if form.mode != "lite":
        return _cloud(form)
    free = free_words(checks_for(request, "lite"))
    blocks: list[Block] = [Text(("", f"  {questions.FILES_QUESTION}", ""))]
    blocks.append(Field("folder", "Folder", form.value("folder"), "", free, 24, 4, 9))
    cursor = form.files_cursor()
    rows = form.files_rows()
    lines: list[str] = []
    if form.apart:
        for key, (sub, role) in zip(
            ("ingest", "tiles", "backups"), questions.FILE_ROLES, strict=True
        ):
            blocks.append(Field(key, sub, form.value(key), "", role, 26, 6, 11))
    else:
        for sub, role in questions.FILE_ROLES:
            lines.append(f"      {_pad(sub, 11)}{role}")
    if lines:
        blocks.append(Text(tuple(lines)))
    state = "  (on: the three are below)" if form.apart else ""
    live = [f"  {'>' if cursor == 0 else ' '} {rows[0][1]}{state}"]
    map_rows = rows[1:]
    if map_rows:
        live += ["", f"  {questions.MAP_SCREEN_QUESTION}"]
    for offset, (kind, words) in enumerate(map_rows, start=1):
        at = ">" if cursor == offset else " "
        mark = "(x)" if kind == form.effective_map() else "( )"
        live.append(f"  {at} {mark} {words}")
        if kind == "other" and form.effective_map() == "other":
            live.append(_region_line(form))
    folder_notes = _folder_notes(request)
    blocks.append(Text(tuple(live), live=True))
    blocks.append(Text((*(("", *folder_notes) if folder_notes else ()), form.notice)))
    return blocks


def _region_line(form: Form) -> str:
    """The regions, in a line: the chosen one in brackets, so it is said in characters and not
    colour; Left and Right choose."""
    shown = [f"[{r}]" if r == form.region else r for r in form.map_regions or ()]
    said = "Left and Right choose: " if not form.region else ""
    return f"        {said}{'  '.join(shown)}"


def _folder_notes(request: Request) -> list[str]:
    notes: list[str] = []
    for check in request.folder_checks(request.form.raw()):
        if check.ok and not check.warn:
            continue
        word = "Stop" if not check.ok else "Note"
        notes.append(f"  {word:<6}{(check.short or check.says).rstrip('.')}")
        if check.fix:
            notes += [f"        {part}" for part in textwrap.wrap(check.fix, WRAP)[:1]]
    return notes[:3]


def _cloud(form: Form) -> list[Block]:
    """Small and Enterprise are not drawn yet (hand-off INS-2): the cloud's three questions."""
    blocks: list[Block] = [Text(("", "  Where in the cloud?", ""))]
    for key, label in (("provider", "Cloud"), ("region", "Region"), ("domain", "Domain name")):
        blocks.append(Field(key, label, form.value(key), "", "", 24, 4, 14))
    blocks.append(Text(("", form.notice)))
    return blocks


def _check(request: Request) -> Text:
    form = request.form
    raw = form.raw()
    domain = form.starter.domain if form.starter else None
    used = next((words for use, words in questions.USE_CHOICES if domain and use == domain.id), "")
    demo = domain.demo_name if domain and form.demo and domain.demo_packs else "none"
    rows = [
        ("Runs on", RUNS_ON[form.mode or "lite"]),
        ("Used for", used[:1].lower() + used[1:] if used else ""),
        ("Demonstration", demo),
    ]
    appearance = raw.get("appearance") or {}
    if appearance.get("service_name"):
        rows.append(("Service name", str(appearance["service_name"])))
    label = (raw.get("markings") or {}).get("label")
    if label:
        rows.append(("Marking", str(label)))
    if form.mode == "lite":
        folder = form.value("folder")
        rows.append(("Files", f"{folder}, with some set apart" if form.apart else folder))
        rows.append(("Map", form.map_words()))
    else:
        for name, value in (raw.get("cloud") or {}).items():
            rows.append((name.capitalize(), str(value)))
    lines = ["", f"  {questions.CHECK_TITLE}", ""]
    lines += [f"    {_pad(name, 17)}{value}" for name, value in rows]
    lines.append("")
    cursor = form.cursor.get("check", 0)
    for index, action in enumerate(questions.CHECK_ACTIONS):
        lines.append(f"  {'>' if index == cursor else ' '} {action}")
    lines.append("")
    if form.show_settings:
        return Text(tuple(_settings_lines(request)), live=True)
    lines.append(f"  {questions.UNDO}")
    lines.append(form.notice)
    return Text(tuple(lines), live=True)


def _settings_lines(request: Request) -> list[str]:
    """ "Show the settings file": the first lines of what Install writes, and the way back."""
    text = request.review(request.form.raw()).splitlines()
    room = 12
    lines = ["", f"  {questions.CHECK_ACTIONS[2]}: what Install writes", ""]
    lines += [f"    {line}"[:78] for line in text[:room]]
    if len(text) > room:
        lines.append(f"    ... and {len(text) - room} more lines")
    lines += ["", "  Enter or Esc goes back to the choices", request.form.notice]
    return lines


# -- the whole page, as plain text ------------------------------------------------------


def step_of(page: str, pages: Sequence[str] = PAGES) -> int:
    """The page's step among the five (the intro is none; a server's provider's details are its
    step 4's)."""
    return pages.index("people" if page == "org" else page)


def page_top(page: str, *, blocks: bool = True, form: Form | None = None) -> list[str]:
    if page == "intro":
        return screen_top.top_lines("intro", blocks=blocks)
    if page == "file":
        return screen_top.top_lines("file", blocks=blocks)
    server = form is not None and form.route == "server"
    pages, names = (SERVER_PAGES, questions.SERVER_STEP_NAMES) if server else (
        PAGES, questions.STEP_NAMES
    )  # fmt: skip
    return screen_top.top_lines(
        "question", step=step_of(page, pages), total=len(pages) - 1,
        name=names[step_of(page, pages) - 1], blocks=blocks,
    )  # fmt: skip


def page_lines(
    request: Request, page: str, *, blocks: bool = True, help: bool = False
) -> list[str]:
    """Every line of the page as the plain renderer draws it: the top lines, the body, the rule and
    the keys. At most 80 columns and 24 rows."""
    body: list[str] = []
    for block in render(request, page, help=help):
        body += list(block.lines) if isinstance(block, Text) else [field_line(block)]
    keys = "Esc back   ? help" if help else keys_of(request.form, page)
    top = page_top(page, blocks=blocks, form=request.form)
    return [*top, *body, screen_top.rule(blocks), f"  {keys}"]
