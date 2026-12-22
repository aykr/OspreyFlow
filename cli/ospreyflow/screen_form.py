"""What the install's question screens decide, as data (0.7.6 step D1; the design note's §1).

The screens only collect input: the pages, the defaults, which packs are ticked, what the real-data
row
allows and the raw answers the install reads are all here, over `questions.flow`, so the plain
prompts and
the screen share one set of questions and one way of making the answers. A reply is kept by the
question's
key; the questions asked (which depend on the replies: PaySIM's file only after PaySIM is
ticked) are found
by running the flow again over them, so going Back never loses an answer and never asks twice.

Standard library only (ADR-114 decision 3): Textual is imported in `screen_ask.py`, inside a
function.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from . import questions, starters
from .answers import MODES

if TYPE_CHECKING:
    from .doctor import Check

PHASES = questions.PHASES
QUIT_SAYS = "Nothing was installed and nothing was written."
PLAIN_SAYS = (
    "Prefer plain prompts, or using a screen reader? Quit and run `ospreyflow install --plain`."
)

#: The questions each page asks (the page is skipped when the flow asks none of them).
PAGE_KEYS = {
    "govuk": ("service_name", "organisation", "phase"),
    "components": ("dashboards",),
    "folders": ("ingest", "tiles", "backups"),
    "cloud": ("provider", "region", "domain"),
    "packs": ("demo_packs", "paysim_file"),
    # The owner's word of 18 December 2026 (D-159): asked last, as the plain prompts ask it.
    "party": ("implementation_party",),
    # D-217: the single marking's label, asked last, as the plain prompts ask it (where D-175's
    # starting markings were).
    "markings": ("marking_label",),
}


def starter_names() -> list[str]:
    return starters.names()


def starter_rows() -> list[tuple[str, str]]:
    """The starters, one line each with its demo packs: `(name, words)`."""
    rows = []
    for name in starters.names():
        domain = starters.parse(name).domain
        packs = ", ".join(domain.demo_packs) or "no demo data"
        rows.append((name, f"{name}: {domain.label} (demo packs: {packs})"))
    return rows


def check_lines(check: Check) -> list[str]:
    """A check as rows with a mark AND a word, never colour alone; a failed one, or a warning,
    shows its fix."""
    if check.warn:
        lines = [f"! WARNING  {check.says}"]
    elif check.ok:
        return [f"+ OK       {check.says}"]
    else:
        lines = [f"x FAILED   {check.says}"]
    if check.fix:
        lines.append(f"           fix: {check.fix}")
    return lines


@dataclass(frozen=True)
class PackRow:
    name: str
    ticked: bool
    tickable: bool
    #: What the row says beside the name: whether the starter offers it, or why it cannot be ticked.
    note: str = ""


@dataclass
class Form:
    """The replies so far, and what they make."""

    packs: Sequence[str]
    real_data_packs: Sequence[str] = ()
    flags: Mapping[str, str] = field(default_factory=dict)
    #: None until chosen: the screen's first page asks when `--mode` was not given.
    mode: str | None = None
    starter: starters.Starter | None = None
    #: `--name X` for the hint under a real-data row, empty for the checkout's own deployment.
    name_flag: str = ""
    replies: dict[str, str] = field(default_factory=dict)
    #: The packs ticked; None while the starter's own offer stands untouched.
    ticked: list[str] | None = None

    @property
    def mode_asked(self) -> bool:
        return self._mode_given is False

    def __post_init__(self) -> None:
        self._mode_given = self.mode is not None

    # -- choices -------------------------------------------------------------------------------
    def set_mode(self, mode: str) -> None:
        if mode not in MODES:
            raise ValueError(mode)
        self.mode = mode

    def set_starter(self, name: str | None) -> None:
        """A starter changes the packs offered first, so the ticks start again from its offer."""
        self.starter = starters.parse(name) if name else None
        self.ticked = None

    def set(self, key: str, value: str) -> None:
        self.replies[key] = value

    def value(self, key: str) -> str:
        """What the field shows: the reply, else the question's default."""
        for question in self._run()[0]:
            if question.key == key:
                return self._reply(question)
        return self.replies.get(key, "")

    # -- packs ---------------------------------------------------------------------------------
    def _offered(self) -> tuple[str, ...]:
        return tuple(p for p in self.packs if p not in self.real_data_packs)

    def _offered_first(self) -> list[str]:
        if self.starter is None:
            return []
        return [p for p in self.starter.domain.demo_packs if p in self._offered()]

    def ticks(self) -> list[str]:
        chosen = self._offered_first() if self.ticked is None else self.ticked
        return [p for p in self._offered() if p in chosen]

    def pack_rows(self) -> list[PackRow]:
        """The offered packs (the starter's ticked first, as the prompt's default has it), then the
        real-data packs: shown, never tickable."""
        ticked = self.ticks()
        first = self._offered_first()
        rows = [
            PackRow(p, p in ticked, True, "offered by the starter" if p in first else "")
            for p in self._offered()
        ]
        for pack in self.real_data_packs:
            if pack in self.packs:
                rows.append(PackRow(pack, False, False, self.real_data_words(pack)))
        return rows

    def real_data_words(self, pack: str) -> str:
        return (
            "real people's data; never added by an install. Add it on its own afterwards with "
            f"`ospreyflow demo add{self.name_flag} {pack}`, which asks first."
        )

    def toggle(self, pack: str) -> bool:
        """Ticks or unticks a pack. A real-data pack, or one not offered, is refused."""
        if pack not in self._offered():
            return False
        ticked = self.ticks()
        self.ticked = [p for p in ticked if p != pack] if pack in ticked else [*ticked, pack]
        return True

    # -- what they make ------------------------------------------------------------------------
    def _reply(self, question: questions.Question) -> str:
        if question.key == "demo_packs" and self.ticked is not None:
            return ",".join(self.ticks())
        return self.replies.get(question.key) or question.default

    def _run(self) -> tuple[list[questions.Question], dict[str, Any]]:
        flow = questions.flow(
            self.mode or "lite", self.packs, self.starter, self.flags, tuple(self.real_data_packs)
        )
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
        """The raw answers `load_answers` reads: exactly what the plain prompts would have made."""
        return self._run()[1]

    def pages(self) -> list[str]:
        keys = {q.key for q in self.asked()}
        pages = ["start", "starter"]
        for page, page_keys in PAGE_KEYS.items():
            lite = self.mode in (None, "lite")
            if (page == "folders" and not lite) or (page == "cloud" and lite):
                continue
            if keys & set(page_keys):
                pages.append(page)
        return [*pages, "review"]

    def page_questions(self, page: str) -> list[questions.Question]:
        return [q for q in self.asked() if q.key in PAGE_KEYS[page]]

    def review_lines(self) -> list[str]:
        """The answers as a short table."""
        raw = self.raw()
        rows = [("Mode", str(raw.get("mode"))), ("Starter", str(raw.get("starter", "none")))]
        for key, value in (raw.get("appearance") or {}).items():
            rows.append((key.replace("_", " ").capitalize(), str(value)))
        rows.append(("Report sync", "on" if raw["components"]["dashboards"] else "off"))
        for key in ("folders", "cloud"):
            for name, value in (raw.get(key) or {}).items():
                rows.append((name.capitalize(), str(value)))
        rows.append(("Demo packs", ", ".join(raw.get("demo_packs") or ()) or "none"))
        if raw.get("paysim_file"):
            rows.append(("PaySIM file", str(raw["paysim_file"])))
        party = (raw.get("governance") or {}).get("implementation_party")
        if party:
            rows.append(("Implementation party", str(party)))
        label = (raw.get("markings") or {}).get("label")
        if label:
            rows.append(("Marking", str(label)))
        width = max(14, *(len(name) + 2 for name, _ in rows))
        return [f"{name:<{width}}{value}" for name, value in rows]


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
