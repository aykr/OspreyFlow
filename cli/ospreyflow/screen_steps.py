"""The install screens' steps and the ready screen, as text (0.7.7 INS-1 points 4, 5 and 7; the
owner's drawings, D-389 and D-393).

`install_lines` draws an install screen below its top lines: a row for each of the install's steps
("done", "now", "to come", "STOPPED"), the time each done step took, and on the step under way
either what is counted with a small bar ("2 of 4 parts", "7 of 11 running", "12 of 22 loads") or
the time so far. The bar moves only for what is counted and never shows an estimate. The models'
step says how many models and their size in all: the download is one step of the model server's
that reports nothing until every model is in, so there is no count of them to show.

`ready_lines` draws the end: trusting this install's certificate once, the address, who to sign in
as, where the passwords are (the place, never a password), the case to try first, and how to stop.

Both read `ScreenModel` and return lines of at most 80 columns, so a test reads a screen without a
terminal. Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

import re
import textwrap
from dataclasses import dataclass

from . import install_routes, screen_top
from .doctor import TRUST_EMAIL_WARNING
from .install_steps import Planned, duration_words
from .progress import Ready, ServerReady
from .screen_model import FailureAsk, ScreenModel

#: The width of a counted step's own bar.
SMALL_BAR = 10
#: A row: the state, the number, the step's name in a column of this width, then the detail.
NAME_WIDTH = 31
#: The demonstration's loads, as a seed says each one done (`scripts.seed_pid.run_stages`).
_LOAD = re.compile(r"^\s*load (\d+) of (\d+) done\b")
#: A build of one owned image, as `harness.apply` names its stage.
_PART = re.compile(r"^build \d+ of (\d+): ")
#: A model and its size in the model download's stage id: `granite4:micro (2.1 GB)`.
_SIZE = re.compile(r"\(([\d.]+) GB\)")

STATE_WORDS = {
    "done": "done", "now": "now", "to come": "to come", "stopped": "STOPPED",
    # A step left after it failed (a demonstration or the map: "Leave it, and carry on").
    "not done": "not done",
}  # fmt: skip
FOOTER_KEYS = "D  show the details"


@dataclass(frozen=True)
class StepRow:
    planned: Planned
    state: str
    detail: str
    #: How much of the step is counted (0 to 1), or None where nothing is.
    counted: float | None = None


def small_bar(fraction: float, blocks: bool = True) -> str:
    filled = max(0, min(SMALL_BAR, round(SMALL_BAR * fraction)))
    full, empty = ("█", "░") if blocks else ("#", "-")
    return full * filled + empty * (SMALL_BAR - filled)


def _key(model: ScreenModel, stage: str) -> str | None:
    found = model.tables.steps_of(stage)
    return found[0] if found else None


def _count(model: ScreenModel, key: str) -> tuple[int, int, str] | None:
    """What the step `key` has counted: (done, of, the word for them), or None."""
    rows = [r for r in model.rows if _key(model, r.id) == key]
    if key in ("build", "fetch"):  # Lite's step 2, and a server's (its images built or fetched)
        parts = [r for r in rows if _PART.match(r.id)]
        if parts:
            of = int(_PART.match(parts[0].id)[1])  # type: ignore[index]
            return sum(r.status == "done" for r in parts), of, "parts"
    elif key == "start" and model.containers:
        up = sum(
            1 for state in model.containers.values() if state in ("Started", "Running", "Healthy")
        )
        return up, len(model.containers), "running"
    elif key == "demo":
        loads = [m for r in rows for line in r.lines if (m := _LOAD.match(line))]
        if loads:
            return int(loads[-1][1]), int(loads[-1][2]), "loads"
    return None


def _models(model: ScreenModel) -> str:
    """ "2 models, 6.3 GB in all", from the model download's stage id; empty where none began."""
    for row in model.rows:
        if row.id.startswith("model download: "):
            named = row.id.removeprefix("model download: ").split("), ")
            sizes = [float(s) for s in _SIZE.findall(row.id)]
            words = f"{len(named)} model{'s' if len(named) != 1 else ''}"
            return f"{words}, {sum(sizes):.1f} GB" if sizes else words
    return ""


def step_rows(model: ScreenModel, so_far: float, *, ended: bool = False) -> list[StepRow]:
    """Each step of the install's plan, as it stands. `so_far` is how long the step under way has
    run (the screen's own clock); `ended`: the install has finished, so every step is done."""
    current = model.current_step()
    failed = model.failed_row()
    stopped = failed is not None and model.failure is not None
    out: list[StepRow] = []
    for planned in model.plan:
        rows = [
            r
            for r in model.rows
            if _key(model, r.id) == planned.key and r.id not in model.tables.spans
        ]
        took = sum(r.seconds for r in rows)
        last = {r.id: r.status for r in rows}
        if not ended and planned.number < current.number and "failed" in last.values():
            out.append(StepRow(planned, "not done", duration_words(took)))
        elif ended or planned.number < current.number:
            out.append(StepRow(planned, "done", duration_words(took) if rows else ""))
        elif planned.number > current.number:
            out.append(StepRow(planned, "to come", ""))
        elif stopped:
            counted = _count(model, planned.key)
            said = f"after {counted[0]} of {counted[1]} {counted[2]}" if counted else ""
            fraction = counted[0] / counted[1] if counted and counted[1] else None
            out.append(StepRow(planned, "stopped", said, fraction))
        else:
            counted = _count(model, planned.key)
            if counted is not None and counted[1] > 0:
                done, of, word = counted
                out.append(StepRow(planned, "now", f"{done} of {of} {word}", done / of))
            elif planned.key == "models" and _models(model):
                out.append(
                    StepRow(planned, "now", f"{_models(model)}, {duration_words(so_far)} so far")
                )
            elif model.waiting() is not None:
                from .cloud import WAIT_STAGES
                from .screen_cloud import wait_text

                doing, limit = WAIT_STAGES[str(model.waiting())]
                out.append(StepRow(planned, "now", wait_text(doing, so_far, limit)))
            else:
                out.append(StepRow(planned, "now", f"working, {duration_words(so_far)} so far"))
    return out


def row_line(row: StepRow, blocks: bool = True) -> str:
    detail = row.detail
    if row.counted is not None and row.state == "now":
        detail = f"{small_bar(row.counted, blocks)}  {detail}"
    head = f"  {STATE_WORDS[row.state]:<9}{row.planned.number}  "
    name = row.planned.name
    line = f"{head}{name:<{NAME_WIDTH}}{detail}" if detail else f"{head}{name}"
    if len(line) > 80 and detail:  # a long demonstration's name: the detail keeps one space
        line = f"{head}{name} {detail}"
    return line[:80].rstrip()


def has_a_plan(model: ScreenModel) -> bool:
    """Whether the route's journey has a plan before its install (a cloud server or a cluster:
    D-393)."""
    return model.tables in (install_routes.CLOUD, install_routes.CLUSTER)


def install_lines(
    model: ScreenModel,
    so_far: float,
    *,
    log_name: str = "install.log",
    blocks: bool = True,
) -> list[str]:
    """The whole install screen as drawn: the top lines, a blank, the step rows, a blank, the
    rule and the keys. `so_far` is the time the step under way has run."""
    rows = step_rows(model, so_far)
    current = model.current_step()
    now = next((r for r in rows if r.planned == current), None)
    stopped = now is not None and now.state == "stopped"
    top = screen_top.top_lines(
        "stopped" if stopped else "install",
        step=current.number,
        total=len(model.plan),
        name=current.name,
        fraction=(now.counted or 0.0) if now is not None else 0.0,
        blocks=blocks,
        with_plan=has_a_plan(model),
    )
    below = [*model.to_do, ""] if model.to_do else []
    return [
        *top,
        "",
        *(row_line(row, blocks) for row in rows),
        "",
        *below,
        screen_top.rule(blocks),
        f"  {FOOTER_KEYS}      The full log is saved to {log_name}",
    ]


#: The end screen's code lines until seat 1's `screen_code.code_lines` draws them (INS-2 part 3):
#: the code is said on this terminal once the screen has gone, as it always was.
CODE_ON_TERMINAL = (
    "    One-time code    shown on this terminal once you finish",
    "                     It is not kept in any file, or in the log.",
    "                     They choose a password at first sign-in.",
)
SERVER_END_KEYS = "Enter  finish"
SERVER_END_KEYS_WITH_CODE = "S  show the code   Enter  I have passed it on, finish"


def code_hook() -> object | None:
    """Seat 1's `screen_code.code_lines` (INS-2 part 3), by that name, once it exists."""
    try:
        from . import screen_code  # type: ignore[attr-defined]
    except ImportError:
        return None
    return getattr(screen_code, "code_lines", None)


def server_ready_lines(ready: ServerReady, *, blocks: bool = True) -> list[str]:
    """A server's end as drawn ("Ready", D-393): the address, who signs in, the one-time code's
    line, what to ask the network team, what to do next and the backup command."""
    cloud = ready.cloud_folder is not None
    lines = [*screen_top.top_lines("ready", total=ready.steps, blocks=blocks, with_plan=cloud)]
    lines += ["", "  OspreyFlow is ready", ""]
    lines.append(f"    Open it          {ready.origin}")
    lines.append(f"    Sign in as       {ready.sign_in_as}")
    hook = code_hook()
    if ready.codes is not None and callable(hook):
        lines += list(hook(ready.codes, plain=not blocks))
    else:
        lines += list(CODE_ON_TERMINAL)
    if cloud:
        # Seat 1's 065: the folder's note, whole, in plain words, wrapped to the screen.
        lines.append("")
        lines += textwrap.wrap(
            f"Keep the folder {ready.cloud_folder}, and keep it private: it is needed to change "
            "or remove this server.",
            width=76,
            initial_indent="    ",
            subsequent_indent="    ",
        )
    else:
        lines += ["", "    Ask your network team to"]
        if len(ready.names) == 2:
            lines += [f"      point {ready.names[0]} and", f"      {ready.names[1]} at this server"]
        else:
            lines.append(f"      point {', '.join(ready.names)} at this server")
        lines.append(f"      decide who may reach port {ready.port}")
    lines += ["", "    Next             invite people in Admin > People"]
    lines.append("    Back it up       ospreyflow backup")
    if ready.joins_by_email:
        # The owner's words (24 December): the same warning as on the last question step.
        lines += ["", *(f"  {line}" for line in textwrap.wrap(TRUST_EMAIL_WARNING, 76))]
    lines.append(screen_top.rule(blocks))
    with_code = ready.codes is not None and callable(hook)
    lines.append(f"  {SERVER_END_KEYS_WITH_CODE if with_code else SERVER_END_KEYS}")
    if ready.joins_by_email:
        # The warning's words take six lines: the blank lines between the facts go so the screen
        # still fits 24 rows (the top lines keep theirs).
        top = len(screen_top.top_lines("ready", total=ready.steps, blocks=blocks, with_plan=cloud))
        lines = [*lines[:top], *(line for line in lines[top:] if line.strip())]
    return [line[:80].rstrip() for line in lines]


def ready_lines(ready: Ready | ServerReady, *, blocks: bool = True) -> list[str]:
    """The end screen as drawn: "OspreyFlow is ready", then each fact on its own line."""
    if isinstance(ready, ServerReady):
        return server_ready_lines(ready, blocks=blocks)
    lines = [*screen_top.top_lines("ready", total=ready.steps, blocks=blocks)]
    lines += ["", "  OspreyFlow is ready", ""]
    if ready.trust:
        lines += [
            "    First, once   trust this install's certificate, or the browser",
            "                  will warn you and sign-in will not work",
            "                  T  show me how, for this computer",
            "",
        ]
    lines.append(f"    Open it       {ready.origin}")
    if ready.accounts:
        (first, for_first), *rest = ready.accounts
        lines.append(f"    Sign in as    {first:<23}{for_first}")
        lines += [f"                  {name:<23}{what}" for name, what in rest]
    lines.append(f"    Passwords     in {ready.secrets_folder}")
    lines.append(f"                  {ready.secrets_file:<23}never shown on screen")
    lines.append("")
    if ready.not_loaded:
        # INS-1 part 3: the install is otherwise complete; the demonstration is said, with the
        # command that adds it, in place of its case.
        lines.append("    Not loaded    the demonstration did not finish; to add it later:")
        lines += [f"                  {command}" for command in ready.not_loaded]
    elif ready.case:
        lines.append(f'    Try first     the case "{ready.case}"')
    lines.append(f"    Stop it       {ready.stop}")
    lines += ["", screen_top.rule(blocks)]
    trust = "T  trust the certificate   " if ready.trust else ""
    lines.append(f"  {trust}O  open it   Enter  finish")
    return lines


#: Where "What happened" and a refusal begin, and where their words carry on.
_LABEL = 18
#: The screen's height (INS-1: every screen works at 80 by 24).
HEIGHT = 24


def _rest_after(model: ScreenModel, current: Planned) -> str:
    """ "steps 6 and 7", "step 7": the steps after `current` that the install carries on with."""
    after = [p.number for p in model.plan if p.number > current.number]
    if not after:
        return "the end"
    if len(after) == 1:
        return f"step {after[0]}"
    return f"steps {', '.join(map(str, after[:-1]))} and {after[-1]}"


def failure_choices(model: ScreenModel, ask: FailureAsk) -> list[tuple[str, str]]:
    """What the failure screen offers, as (id, words), in the drawing's order: try the step again,
    carry on without it, remove what this run made, stop. With no `choices` given: try again,
    remove where it can, stop."""
    current = model.current_step()
    ids = ask.choices or ("retry", *(("remove",) if ask.can_remove else ()), "keep")
    works = model.tables.what_works(_stage_of(model, ask))
    running = any(line.startswith("OspreyFlow is running") for line in works)
    words = {
        "retry": f"Try step {current.number} again",
        "carry-on": "Leave it, and carry on with "
        + (
            f"the rest of step {current.number}"
            if ask.more_in_step
            else _rest_after(model, current)
        ),
        "remove": "Remove what this install made, and start again",
        "keep": "Stop here, and keep what works" if running else "Stop here",
    }
    return [(choice, words[choice]) for choice in ids if choice in words]


def _stage_of(model: ScreenModel, ask: FailureAsk) -> str:
    row = model.failed_stage()
    return row.id if row is not None else ask.stage


def _labelled(label: str, text: str) -> list[str]:
    """ "  What happened   the words", wrapped under themselves within 80 columns."""
    wrapped = textwrap.wrap(text, 80 - _LABEL) or [""]
    return [f"  {label:<{_LABEL - 2}}{wrapped[0]}", *(" " * _LABEL + line for line in wrapped[1:])]


def failure_lines(
    model: ScreenModel,
    ask: FailureAsk,
    *,
    cursor: int = 0,
    log_where: str = "install.log",
    blocks: bool = True,
) -> list[str]:
    """The failure screen as drawn ("If a step fails"): the top lines with "Stopped at step n of
    N", the steps with the one that stopped as STOPPED, then what works, what happened in one plain
    phrase, the choices with `cursor` on one, the command that does it later, and where the log is
    (its path; nothing of its content). At most 24 lines: the drawing has 26, so its blank lines
    go, in a fixed order, until it fits (the rule already parts the steps from what follows)."""
    rows = step_rows(model, 0.0)
    current = model.current_step()
    now = next((r for r in rows if r.planned == current), None)
    top = screen_top.top_lines(
        "stopped", step=current.number, total=len(model.plan), name=current.name,
        fraction=(now.counted or 0.0) if now is not None else 0.0, blocks=blocks,
    )  # fmt: skip
    stage = _stage_of(model, ask)
    failed = model.failed_stage()
    happened = ask.happened or model.tables.what_happened(
        stage, failed.lines if failed is not None else ()
    )
    told = _labelled("What happened", happened)
    if ask.refusal:
        told += _labelled("Not removed", ask.refusal)
        # The folder, beside the words, where it fits a line (whole in install.log either way).
        if ask.refusal_folder and len(f"  Folder: {ask.refusal_folder}") <= 78:
            told.append(f"  Folder: {ask.refusal_folder}")
    choices = [
        f"  {'>' if index == cursor else ' '} {words}"
        for index, (_choice, words) in enumerate(failure_choices(model, ask))
    ]
    later = textwrap.wrap(f"Later: {ask.later}", 78, subsequent_indent="  ") if ask.later else []
    where = f"  The full log is in {log_where}"
    # A long path is never cut: it goes whole on a line of its own.
    logged = [where] if len(where) <= 80 else ["  The full log is in", f"    {log_where}"]
    # Each blank line the drawing has, by the order it goes in when the screen is too tall.
    blank = {1: [""], 2: [""], 3: [""], 4: [""], 5: [""]}
    order = (2, 5, 1, 4, 3)

    def build() -> list[str]:
        return [
            *top,
            *blank[1],
            *(row_line(row, blocks) for row in rows),
            *blank[2],
            screen_top.rule(blocks),
            *(f"  {line}" for line in model.tables.what_works(stage)),
            *blank[3],
            *told,
            *blank[4],
            *choices,
            *blank[5],
            *(f"  {line}" for line in later),
            *logged,
        ]

    lines = build()
    for key in order:
        if len(lines) <= HEIGHT:
            break
        blank[key] = []
        lines = build()
    return lines
