"""The install's question screens for a server the organisation provides, and the screen a new cloud
server or a cluster starts from (0.7.7 INS-2 parts 2, 4 and 5; the owner's drawings, D-393).

The drawings "A server you provide", steps 1 to 5: where it runs (with "Which server?" and the
server's own checks, `doctor.server_machine_checks`), what it is for and the demonstration, the
address and the certificate (its checks, `doctor.certificate_checks`, asked again with R), names,
files and people (and the organisation's own sign-in: its provider's name, address and client id,
never its client secret), then check and install. "A new one, in our AWS or Azure account" and "A
cluster" are not question screens in 0.7.7: they go to the drawing "It starts from your file", in
the words for their route.

What each screen holds is `screen_form.Form`'s, over `questions.flow` (the typed prompts'
questions), so the screens, the prompts and a settings file make one set of answers. This module
only draws: blocks of text and fields, as `screen_form.render` returns them, at 80 by 24.

Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

import os
import textwrap
from collections.abc import Sequence
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

import yaml

from . import questions
from .answers import ORGANISATION_SECRET_VARIABLE
from .doctor import TRUST_EMAIL_WARNING
from .screen_form import Block, Field, Request, Text, _where, check_rows, checks_for

if TYPE_CHECKING:
    from .doctor import Check

#: Rows between the top lines and the rule (24 less five above and two below).
ROOM = 17
#: The checks the server's step 1 shows when they pass, as the drawing gives them.
SHOWN_WHEN_WELL = ("docker-running", "docker-at-boot", "memory", "disk", "port-443", "clock")
#: The words of the server's step 5 for the people the answers name, and for one administrator.
ONE_ADMIN = "one, made at the end"


def render(request: Request, page: str) -> list[Block]:
    """The body of a server's `page`, or of the settings-file screen, fitted to 24 rows."""
    form = request.form
    if page == "where":
        blocks: list[Block] = [_where_server(request) if form.mode == "small" else _where(request)]
    elif page == "use":
        blocks = [_use(request)]
    elif page == "address":
        blocks = _address(request)
    elif page == "people":
        blocks = _people(request)
    elif page == "org":
        blocks = _org(request)
    elif page == "file":
        blocks = [_file(request)]
    else:
        blocks = [_check(request)]
    return fit(blocks)


def fit(blocks: list[Block], room: int = ROOM) -> list[Block]:
    """Blocks of at most `room` lines in all: blank lines go, from the bottom up, until they fit
    (a screen's notice, said under its body, keeps its place). Never a line of words."""

    def height() -> int:
        return sum(len(b.lines) if isinstance(b, Text) else 1 for b in blocks)

    index = len(blocks) - 1
    while height() > room and index >= 0:
        block = blocks[index]
        if isinstance(block, Text):
            lines = list(block.lines)
            for at in range(len(lines) - 1, -1, -1):
                if height() <= room:
                    break
                if not lines[at].strip():
                    del lines[at]
                    blocks[index] = Text(tuple(lines), block.live)
        index -= 1
    return blocks


def _notice(form: Any) -> str:
    return f"  {form.notice}" if form.notice else ""


def _mark(on: bool) -> str:
    return ">" if on else " "


def _choice(here: bool, chosen: bool) -> str:
    """A list's row on a server's screens, as on the laptop's (the owner, 24 December): the chosen
    answer carries `(x)`, the others `( )`, and one `>` shows where the person is."""
    return f"{_mark(here and chosen)} {'(x)' if chosen else '( )'}"


# -- step 1 ---------------------------------------------------------------------------------------


def server_check_rows(checks: Sequence[Check]) -> list[str]:
    """The server's checks as the drawing shows them: what does not pass first, with its fix,
    then Docker, memory, disk, the port and the clock; two that pass together share a line, as
    drawn ("Docker is running, and starts with the server", "Port 443 is free  the clock is
    right")."""
    named = {c.name: c for c in checks}
    stops = [c for c in checks if not c.ok]
    lines = check_rows(stops) if stops else []
    well = {name: named[name] for name in SHOWN_WHEN_WELL if name in named and named[name].ok}
    if "docker-running" in well and "docker-at-boot" in well:
        lines.append("    OK    Docker is running, and starts with the server")
        well.pop("docker-running"), well.pop("docker-at-boot")
    for name in ("memory", "disk"):
        if name in well:
            check = well.pop(name)
            lines.append(f"    OK    {check.short or check.says:<21}{check.detail}".rstrip())
    port, clock = well.pop("port-443", None), well.pop("clock", None)
    if port is not None and clock is not None:
        lines.append(f"    OK    {port.short:<21}the clock is right")
    else:
        lines += [f"    OK    {c.short or c.says}" for c in (port, clock) if c is not None]
    lines += [f"    OK    {c.short or c.says}" for c in well.values()]
    if len(lines) > 5:
        lines = [*lines[:4], f"    and {len(lines) - 4} more lines: ospreyflow doctor says them"]
    return lines


def _where_server(request: Request) -> Text:
    form = request.form
    lines = ["", f"  {questions.MODE_QUESTION}", ""]
    here = form.active.get("where", 0) == 0
    for index, (_mode, words, name) in enumerate(questions.MODE_CHOICES):
        lines.append(f"  {_choice(here, index == form.cursor['where'])} {words:<48}{name}")
    if not form.mode_asked:
        lines.append("  Chosen on the command line (--mode).")
    lines += ["", f"  {questions.WHICH_QUESTION}"]
    here = form.active.get("where", 0) == 1
    for index, (_which, words) in enumerate(questions.WHICH_CHOICES):
        lines.append(f"  {_choice(here, index == form.cursor['which'])} {words}")
    if form.which == "this":
        lines += ["", f"  {questions.CHECKING_SERVER}"]
        lines += server_check_rows(server_checks(request))
    else:
        lines += ["", "  It starts from a settings file: the next screen says how."]
    return Text(tuple(lines), live=True)


def server_checks(request: Request, *, again: bool = False) -> list[Check]:
    """The server's own checks, asked once and kept (R asks again)."""
    if request.server_checks is None:
        return checks_for(request, "small", again=again)
    cache = request.form._checked
    if again or "server" not in cache:
        cache["server"] = request.server_checks(request.form.raw())
    return cache["server"]


# -- step 2 ---------------------------------------------------------------------------------------


def _use(request: Request) -> Text:
    form = request.form
    lines = ["", f"  {questions.USE_QUESTION}", ""]
    chosen = form.use_index()
    first = form.active.get("use", 0) == 0
    for index, (_use_id, words) in enumerate(questions.USE_CHOICES):
        lines.append(f"  {_choice(first, index == chosen)} {words}")
    lines += ["", f"  {questions.SERVER_DEMO_QUESTION}   {questions.DEMO_NOTE}"]
    yes = form.server_demo and form.demo_offered()
    second = form.active.get("use", 0) == 1
    lines.append(f"  {_choice(second, not yes)} {questions.SERVER_NO_DEMO}")
    domain = form.starter.domain if form.starter else None
    if form.demo_offered():
        lines.append(f"  {_choice(second, yes)} {questions.SERVER_YES_DEMO}")
        if yes and domain is not None:
            lines.append(f"      {domain.demo_name:<23}{domain.demo_about}".rstrip())
    elif questions.demo_needs_admin(form.people):
        # 046 point 3: the install would refuse it, so it is not offered, and the words say why.
        lines += [f"    {part}" for part in textwrap.wrap(questions.DEMO_NEEDS_ADMIN, 72)]
    else:
        lines.append("    This use has no demonstration.")
    lines.append("")
    return Text(tuple(lines), live=True)


# -- step 3 ---------------------------------------------------------------------------------------


def host_of(address: str) -> str:
    return (urlsplit(address.strip()).hostname or "").lower()


def certificate_rows(form: Any, checks: Sequence[Check]) -> list[str]:
    """The certificate's checks as drawn: the key, then each name it must cover, each with a word
    (OK, FAILED); under the first that failed, what to do, then R. A refusal of another kind (a
    file that cannot be read, a certificate expired) is said in its own words."""
    host = host_of(form.value("address"))
    if not host or not form.value("address").strip().startswith("https://"):
        return ["            Give the address, beginning https://, then press R."]
    if not checks:
        return ["            Press R to check the certificate."]
    certificate = next((c for c in checks if c.name == "certificate"), None)
    refused = [] if certificate is None or certificate.ok else certificate.detail.splitlines()
    key_bad = [r for r in refused if "does not match the certificate" in r]
    missing: list[str] = []
    for refusal in refused:
        if "does not cover " in refusal:
            named = refusal.split("does not cover ", 1)[1].split(":", 1)[0]
            missing += [n.strip() for n in named.split(",")]
    others = [r for r in refused if r not in key_bad and "does not cover " not in r]
    rows: list[tuple[bool, str, str]] = [
        (not key_bad, "The key matches the certificate" if not key_bad
         else "The key does not match the certificate",
         "Ask for the key that goes with it, then press R"),
    ]  # fmt: skip
    for name in (host, f"id.{host}"):
        covered = name not in missing
        rows.append((covered, f"It covers {name}" if covered else f"It does not cover {name}",
                     "Ask for one that names both, then press R"))  # fmt: skip
    rows += [(False, other, "Put it right, then press R") for other in others]
    lines: list[str] = []
    told = False
    for ok, words, fix in rows:
        wrapped = textwrap.wrap(words, 66) or [""]
        lines.append(f"    {'OK' if ok else 'FAILED':<8}{wrapped[0]}")
        lines += [f"            {more}" for more in wrapped[1:]]
        if not ok and not told:
            lines.append(f"            {fix}")
            told = True
    lines += [f"    {'Note':<8}{c.says}"[:80] for c in checks if c.warn]
    return lines


def _address(request: Request) -> list[Block]:
    form = request.form
    checks = form.check_certificate() if form.value("address").startswith("https://") else []
    blocks: list[Block] = [Text(("", f"  {questions.ADDRESS_QUESTION}", ""))]
    blocks.append(Field("address", "Address", form.value("address"), "https://", "", 40, 4, 17))
    blocks.append(Text(("", f"  {questions.CERTIFICATE_QUESTION}")))
    for key, label in (("certificate", "Certificate"), ("tls_key", "Its key"),
                       ("ca", "Root (optional)")):  # fmt: skip
        blocks.append(Field(key, label, form.value(key), "", "", 40, 4, 17))
    blocks.append(Text(("", *certificate_rows(form, checks)), live=True))
    blocks.append(Text(("", f"  {form.notice}") if form.notice else ("",)))
    return blocks


# -- step 4 ---------------------------------------------------------------------------------------

_NAME_FIELDS = (
    ("service_name", "Service name", "", 36),
    ("organisation", "Your organisation", "(optional)", 24),
    ("phase", "Label beside it", "", 8),
    ("marking_label", "Marking", "", 24),
)


def _people(request: Request) -> list[Block]:
    form = request.form
    asked = form.keys_asked()
    blocks: list[Block] = [Text(("", f"  {questions.NAMES_QUESTION}"))]
    for key, label, placeholder, width in _NAME_FIELDS:
        if key in asked:
            blocks.append(Field(key, label, form.value(key), placeholder, "", width, 4, 22))
    blocks.append(Text(("", f"  {questions.FILES_GO}")))
    blocks.append(Field("server_ingest", "Files to load", form.value("server_ingest"), "", "",
                        26, 4, 22))  # fmt: skip
    free = next((c.short for c in server_checks(request) if c.name == "backups-disk"), "")
    blocks.append(Field("server_backups", "Backups", form.value("server_backups"), "", free,
                        26, 4, 22))  # fmt: skip
    if form.people:
        named = ", ".join(str(p.get("user_id")) for p in form.people)
        lines = [f"    {part}" for part in textwrap.wrap(named, 72)][:2]
        blocks.append(Text(("", f"  {questions.FIRST_PEOPLE}", *lines)))
    else:
        blocks.append(Text(("", f"  {questions.FIRST_ADMIN}")))
        blocks.append(Field("admin_email", "Email (optional)", form.value("admin_email"), "", "",
                            30, 4, 22))  # fmt: skip
    blocks.append(Text((
        "", f"  {questions.ORG_QUESTION}",
        f"  {_choice(True, not form.org)} {questions.ORG_NOT_NOW}",
        f"  {_choice(True, form.org)} {questions.ORG_YES}",
    ), live=True))  # fmt: skip
    if form.notice:
        blocks.append(Text((f"  {form.notice}",)))
    return blocks


def _org(request: Request) -> list[Block]:
    """Step 4's second half: the provider's name, address and client id. Never its client secret:
    the screen says to set it in this terminal and says only whether it is set."""
    form = request.form
    blocks: list[Block] = [Text(("", f"  {questions.ORG_TITLE}", ""))]
    for key, label, width in (("org_label", "Provider's name", 36),
                              ("org_issuer", "Its address", 44),
                              ("org_client_id", "Client id", 40)):  # fmt: skip
        blocks.append(Field(key, label, form.value(key), "", "", width, 4, 18))
    state = (
        f"    {'OK':<8}It is set in this terminal"
        if form.secret_given()
        else "    Not set  It is not set in this terminal yet"
    )
    blocks.append(Text((
        "",
        "  Its client secret is never typed here. Before you install, set",
        f"  {ORGANISATION_SECRET_VARIABLE} in this terminal to the secret your",
        "  identity team gave you.",
        state,
        "",
        *textwrap.wrap(form.notice, 76, initial_indent="  ", subsequent_indent="  "),
    )))  # fmt: skip
    return blocks


# -- step 5 ---------------------------------------------------------------------------------------


def _files_words(form: Any) -> str:
    ingest, backups = form.value("server_ingest"), form.value("server_backups")
    try:
        common = os.path.commonpath([ingest, backups])
    except ValueError:
        common = ""
    return common if common not in ("", "/") else f"{ingest}, {backups}"


def joins_by_email(form: Any) -> bool:
    """The answers turn on joining accounts by email (an install.yaml's `trust_email`)."""
    organisation = (form.raw().get("sign_in") or {}).get("organisation") or {}
    return form.org and organisation.get("trust_email") is True


def warning_lines() -> list[str]:
    """The warning of joining accounts by email, in the owner's words (`doctor.TRUST_EMAIL_WARNING`)
    wrapped to the screen: the same on the last question step, at the end and in typed output."""
    return [f"  {line}" for line in textwrap.wrap(TRUST_EMAIL_WARNING, 76)]


def _check(request: Request) -> Text:
    form = request.form
    if form.show_settings:
        from .screen_form import _settings_lines

        return Text(tuple(_settings_lines(request)), live=True)
    domain = form.starter.domain if form.starter else None
    used = next((w for u, w in questions.USE_CHOICES if domain and u == domain.id), "")
    demo = domain.demo_name if domain and form.server_demo and form.demo_offered() else "none"
    people = (
        f"{len(form.people)} people, from your answers" if form.people else ONE_ADMIN
    )  # fmt: skip
    rows = [
        ("Runs on", "this server"),
        ("Address", form.value("address")),
        ("Used for", used[:1].lower() + used[1:]),
        ("Demonstration", demo),
        ("Files", _files_words(form)),
        ("Administrator", people),
    ]
    if form.org:
        rows.append(("Sign-in", f"also {form.value('org_label')}"))
    cursor = form.cursor.get("check", 0)
    actions = [f"  {_mark(i == cursor)} {a}" for i, a in enumerate(questions.CHECK_ACTIONS)]
    lines = ["", f"  {questions.CHECK_TITLE}", ""]
    lines += [f"    {name:<17}{value}"[:80] for name, value in rows]
    if joins_by_email(form):
        # The warning on the last question step, in the owner's words, with the answers beside it
        # (they fit again); the same words at the end and in typed output.
        lines += ["", *warning_lines(), "", *actions, _notice(form)]
        return Text(tuple(lines), live=True)
    lines += ["", *(f"  {line}" for line in questions.SAVED_TO), "", *actions, _notice(form)]
    return Text(tuple(lines), live=True)


# -- the settings-file screen (a new cloud server, a cluster) --------------------------------------


EXAMPLES = {
    "cloud": (
        "# OspreyFlow: a new cloud server (section 6 of the administration guide).\n"
        "# Fill this in, review it, then run:\n"
        "#   ospreyflow install --mode small --cloud aws --config install.yaml\n"
        "# It shows OpenTofu's plan and makes nothing until you answer yes.\n"
        "mode: small\n"
        "cloud:\n"
        "  provider: aws                   # aws or azure\n"
        "  region: eu-west-2\n"
        "  domain: osprey.example.org      # the address people will type\n"
        "  dns_zone: example.org           # optional: makes the records\n"
        "  admin_email: ops@example.org    # optional: the first administrator\n"
        "  # operator_cidrs: [203.0.113.7/32]  # Azure only: the addresses you work from\n"
    ),
    "cluster": (
        "# OspreyFlow: a cluster (section 6 of the administration guide).\n"
        "# Fill this in, review it with your platform team, then run:\n"
        "#   ospreyflow install --mode enterprise --cloud aws --config install.yaml\n"
        "# It shows OpenTofu's plan and makes nothing until you answer yes.\n"
        "mode: enterprise\n"
        "cloud:\n"
        "  provider: aws                   # aws or azure\n"
        "  region: eu-west-2\n"
        "  domain: osprey.example.org\n"
        "  admin_email: ops@example.org    # optional: the first administrator\n"
        "  api_cidrs: [203.0.113.0/24]     # only these addresses reach the cluster's API\n"
        "cluster:\n"
        "  namespace: ospreyflow\n"
    ),
}


def _file_state(request: Request) -> list[str]:
    """The file's line and whether it is complete: read with the install's own reader."""
    from .answers import AnswersRefused, load_answers

    path = request.answers_file
    if path is None or not path.is_file():
        return ["    File             install.yaml", "    Not yet  there is no install.yaml here"]
    lines = [f"    File             {path.name}"]
    try:
        raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        load_answers(raw, packs=request.form.packs)
    except (OSError, yaml.YAMLError, AnswersRefused) as refused:
        said = textwrap.wrap(f"The file is not complete: {refused}", 66)
        return [*lines, f"    FAILED {said[0]}", *(f"           {more}" for more in said[1:3])]
    return [*lines, "    OK     The file is complete"]


def do_file_action(request: Request) -> None:
    """Enter on the settings-file screen: the choice under the cursor, said under it."""
    form = request.form
    route = form.route
    mode = "enterprise" if route == "cluster" else "small"
    path = request.answers_file
    choice = form.cursor.get("file", 0)
    if choice == 0:
        # The plan is OpenTofu's (`tofu plan`, then `tofu show -json`), made in the person's own
        # cloud account by the install command, which counts it before it asks (`cloud._plan_said`,
        # INS-2 part 6): this screen has no account to plan in, so it says how to see it.
        form.file_said = (
            "  To see the plan, run, in this folder:",
            f"    ospreyflow install --mode {mode} --cloud aws --config install.yaml",
            "  (or --cloud azure). It shows the plan and makes nothing until you say yes.",
        )
    elif choice == 1:
        if path is None or not path.is_file():
            form.file_said = ("  There is no install.yaml here yet: choose the example.",)
            return
        text = path.read_text(encoding="utf-8").splitlines()
        form.file_said = tuple(f"    {line}"[:78] for line in text[:5]) + (
            (f"    ... and {len(text) - 5} more lines",) if len(text) > 5 else ()
        )
    else:
        if path is None:
            form.file_said = ("  There is nowhere to write it.",)
        elif path.exists():
            form.file_said = (f"  {path.name} is already here; nothing was written.",)
        else:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as out:
                out.write(EXAMPLES[route])
            form.file_said = (f"  Wrote an example to {path}: fill it in, then See the plan.",)


def _file(request: Request) -> Text:
    form = request.form
    route = form.route if form.route in questions.FROM_FILE_WORDS else "cluster"
    lines = ["", *(f"  {w}" for w in questions.FROM_FILE_WORDS[route]), ""]
    # The file, read as the install reads it. Whether this machine is signed in to the cloud and
    # who may reach the cluster's API are the plan's to say (seat 1's plan screen, INS-2 part 6).
    lines += _file_state(request)
    lines.append("")
    cursor = form.cursor.get("file", 0)
    lines += [f"  {_mark(i == cursor)} {a}" for i, a in enumerate(questions.FROM_FILE_ACTIONS)]
    if form.file_said:
        lines += ["", *form.file_said]
    return Text((*lines, ""), live=True)
