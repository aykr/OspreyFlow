"""The `ospreyflow` command (`06_DECISIONS.md` ADR-114 Amendment 3, stage B2b).

A small command over the harness: it decides nothing about what a deployment is. Rendering,
preflight, build, up and verify stay in `harness.apply`; this runs them inside the checkout's own
environment, drives `docker compose` against the rendered deployment, and says what happened in
words. Every outside dependency (the runner, the machine probes, the prompt, the browser) is
injectable, which is how the tests drive it without Docker.
"""

from __future__ import annotations

import argparse
import contextlib
import dataclasses
import getpass
import importlib.util
import json
import os
import re
import shlex
import subprocess
import sys
import time
import webbrowser
from collections.abc import Callable, Iterator, Mapping, Sequence
from pathlib import Path
from typing import Any, Literal

import yaml

from . import (
    conduit_client,
    demo,
    install_routes,
    install_steps,
    local_models,
    questions,
    screen_ask,
    screen_form,
    selection,
    starters,
)
from . import deployments as named
from . import grading as grading_verb
from . import images as image_verbs
from . import maps as map_verbs
from . import models as engine_keys
from . import screen as install_screen
from .answers import (
    MODES,
    ORGANISATION_SECRET_VARIABLE,
    Answers,
    AnswersRefused,
    load_answers,
    markings_into_answers,
    osprey_config,
    people_into_answers,
)
from .cloud import build_enterprise, build_small
from .doctor import (
    TRUST_EMAIL_WARNING,
    Check,
    GpuPlan,
    Probes,
    ServerPlan,
    SystemProbes,
    backups_checks,
    certificate_checks,
    deployment_name_of,
    final_server_checks,
    format_check,
    gpu_checks,
    gpu_plan,
    graph_heap,
    joins_by_email,
    pack_memory_check,
    retired_model_checks,
    run_doctor,
    server_machine_checks,
)
from .home import (
    CommandRefused,
    deployment_dir,
    find_product,
    public_origin,
    python_for,
    read_config,
    read_recorded_home,
)
from .progress import (
    Event,
    Failed,
    Finished,
    Output,
    PlainReporter,
    Ready,
    Reporter,
    ServerReady,
    StageBegan,
    StageEnded,
    StageEvents,
    StepsPlanned,
)
from .run import (
    Capture,
    Redactor,
    Runner,
    StepFailed,
    SubprocessRunner,
    compose,
    locked_out,
    subprocess_capture,
    unset_required,
)
from .run import (
    project as compose_env_project,
)
from .screen_model import FailureAsk, Session

VERBS = (
    "doctor", "install", "start", "stop", "status", "open", "logs", "demo", "backup", "restore",
    "update", "uninstall", "repair-sign-in", "switch", "models", "apply", "deployments",
    "starters", "map", "grading", "release", "run", "images", "appearance", "admin", "rename-unit",
    "people",
)  # fmt: skip
_NOT_INSTALLED = "Nothing is installed here yet — run ospreyflow install."

Ask = Callable[[str, str], str]
#: A prompt whose answer is not shown as it is typed (a model provider's key, ADR-135).
AskSecret = Callable[[str], str]


def _ask(prompt: str, default: str = "") -> str:
    reply = input(f"{prompt} [{default}] " if default else f"{prompt} ").strip()
    return reply or default


def _yes(reply: str) -> bool:
    return reply.strip().lower() in ("y", "yes")


class _Context:
    """What a verb needs, resolved once."""

    def __init__(
        self,
        product: Path,
        env: Mapping[str, str],
        run: Runner,
        capture: Capture,
        probes: Probes,
        ask: Ask,
        open_url: Callable[[str], object],
        ask_secret: AskSecret = getpass.getpass,
        target: named.Target | None = None,
    ) -> None:
        #: ADR-138: the deployment the verb acts on — `default` (the checkout's) or one by name.
        self.target = target or named.default_target(product)
        #: `install --quiet`: no stage lines, and `harness.apply` is not asked for progress.
        self.quiet = False
        #: Whether standard input and output are a terminal, and whether the screen's extra is
        #: installed: read at the call in `main`, so a test can say either without a real terminal.
        self.terminal: tuple[bool, bool] = (False, False)
        self.screen_available: Callable[[], bool] = install_screen.available
        #: Asks the install's questions on the screen: given the request, returns the finished form
        #: or None when the person quit. The real terminal's by default; a test drives it with
        #: Pilot.
        self.screen: Callable[[screen_form.Request], screen_form.Form | None] = screen_ask.run
        #: Runs the install itself under the progress screen (screens 8 to 10): given the
        #: install's work and where a saved log goes by default, returns the work's code. The real
        #: terminal's by default; a test drives it with Pilot.
        self.progress: Callable[..., int] = install_screen.run
        #: Set while the install runs under that screen: the closing lines are then handed to it
        #: (and said again, plainly, once it has gone) instead of printed.
        self.on_screen = False
        self.said_after: list[str] = []
        #: The folder a refused removal left (`HoldsWhatAnInstallDidNotMake`): the failure screen.
        self.refusal_folder = ""
        #: The install's steps (`install_steps.plan`) once it has said them, for the words that
        #: name one ("step 5 of 7").
        self.plan: list[install_steps.Planned] | None = None
        #: INS-1: what the questions decided about the map ("none", or the region), once they have
        #: been asked; None while they have not (then the install, as with `--yes`, asks nothing).
        self.map_answer: str | None = None
        #: INS-2: a server's answers as the questions made them, saved to install.yaml as the
        #: install begins writing; None when they came from a file or `--yes`.
        self.answers_to_save: Mapping[str, Any] | None = None
        #: INS-2 part 3: each one-time code the install made (username, code), read from the
        #: harness's own channel and held here alone, never a step's line, a log or a file; said
        #: once at the end (`_say_the_codes`), then forgotten.
        self.one_time_codes: list[tuple[str, str]] = []
        #: The end screen's hold of them (`screen_code.OneTimeCodes`), where it has one.
        self.end_codes: Any = None
        #: The ports a named install's checks use, once `_prepare_named` has run (the screen's first
        #: screen shows the checks before the answers, so it prepares first).
        self.named_ports: tuple[int, ...] | None = None
        #: Where the install's stages say themselves (`progress.py`): plain lines by default, a
        #: screen's rows when the terminal screen is used. Steps call `report`, never `print`, for
        #: a stage.
        self.reporter: Reporter = PlainReporter()
        #: What a stage's time is read from; a test sets it so a timing is exact.
        self.clock: Callable[[], float] = time.monotonic
        #: A new deployment's address and graph-store port, chosen before anything is written.
        self.named_install: tuple[str, int] = ("", 0)
        self.ask_secret = ask_secret
        self.product = product
        self.env = env
        # Every step runs a module of the checkout (`harness.*`, `scripts.*`), which imports the
        # checkout's own packages (`schemas`, `ports`), as the Makefile's `PYTHONPATH=.:packages`
        # allowed. Found running `ospreyflow backup` for B2e: without it the first import failed.
        # Given to every step, so no verb can forget it.
        importable = {"PYTHONPATH": os.pathsep.join((str(product), str(product / "packages")))}

        def run_in_checkout(
            argv: Sequence[str], *, env: Mapping[str, str] | None = None, cwd: Path | None = None
        ) -> int:
            return run(argv, env={**importable, **(env or {})}, cwd=cwd)

        def capture_in_checkout(
            argv: Sequence[str], *, env: Mapping[str, str] | None = None, cwd: Path | None = None
        ) -> tuple[int, str]:
            return capture(argv, env={**importable, **(env or {})}, cwd=cwd)

        self.run: Runner = run_in_checkout
        self.capture: Capture = capture_in_checkout
        self.probes = probes
        self.ask = ask
        self.open_url = open_url
        self.python = python_for(product)

    @property
    def deployment(self) -> Path:
        return self.target.rendered if self.target.named else deployment_dir(self.product)

    @property
    def config_path(self) -> Path:
        """The target's `osprey.yaml`: the checkout's, or its own folder's (ADR-138)."""
        return self.target.config_path

    def origin(self) -> str:
        return self.target.origin() if self.target.named else public_origin(self.product)

    def named_args(self, out_flag: str = "--out-root") -> list[str]:
        """For a step of the checkout's own, the arguments that point it at a deployment kept by
        name: its `osprey.yaml` and the folder it is rendered under. None for `default`, so the
        checkout's deployment runs every step exactly as before."""
        if not self.target.named:
            return []
        return ["--config", str(self.config_path), out_flag, str(self.target.rendered.parent)]

    def named_env(self) -> dict[str, str]:
        """For a script that finds the deployment itself (`scripts.refresh`, the seeds)."""
        if not self.target.named:
            return {}
        return {"OSPREYFLOW_DEPLOYMENT_DIR": str(self.target.rendered)}

    def deployed(self) -> Path:
        directory = self.deployment
        if not (directory / "compose.yaml").is_file():
            raise CommandRefused(_NOT_INSTALLED)
        return directory

    def report(self, event: Event) -> None:
        """A stage's own words, unless the install is `--quiet` (no stage lines); a warning or a
        failure is always said."""
        if self.quiet and isinstance(event, StageBegan | StageEnded | Output):
            return
        self.reporter(event)

    def _events_wanted(self, argv: Sequence[str]) -> bool:
        """`harness.apply` is given a descriptor for its stages only on the screen, never in plain
        mode, and only where a descriptor can be handed to a child (POSIX; untested elsewhere)."""
        return self.on_screen and "harness.apply" in argv and _descriptors_can_be_passed()

    @contextlib.contextmanager
    def stage(self, name: str) -> Iterator[dict[str, bool]]:
        """A stage of the install's own that runs here, not as a command (a server's checks, its
        final checks: INS-2 point 1): begun now, ended as the block ends, failed where it raised or
        set `failed` in what it is given."""
        began = self.clock()
        said = {"failed": False}
        self.report(StageBegan(name, name, screen_only=True))
        try:
            yield said
        except BaseException:
            self.report(StageEnded(name, name, self.clock() - began, "failed", screen_only=True))
            raise
        outcome: Literal["done", "failed"] = "failed" if said["failed"] else "done"
        self.report(StageEnded(name, name, self.clock() - began, outcome, screen_only=True))

    def stage_after(self, name: str, seconds: float, done: bool = True) -> None:
        """A stage that ran before the screen began, said on it with the time it took."""
        self.report(StageBegan(name, name, screen_only=True))
        outcome: Literal["done", "failed"] = "done" if done else "failed"
        self.report(StageEnded(name, name, seconds, outcome, screen_only=True))

    def step(self, name: str, argv: Sequence[str], **kwargs: Any) -> None:
        began = self.clock()
        self.report(StageBegan(name, name, screen_only=True))
        events = StageEvents(self.report, self.clock) if self._events_wanted(argv) else None
        command = list(argv)
        if events is not None:
            command += ["--progress-events", str(events.write_fd)]
            events.start()
        try:
            code = self.run(command, cwd=self.product, **kwargs)
        except BaseException:
            if events is not None:
                events.finish(1)
            raise
        if events is not None:
            events.finish(code)
        outcome: Literal["done", "failed"] = "done" if code == 0 else "failed"
        self.report(StageEnded(name, name, self.clock() - began, outcome, screen_only=True))
        if code != 0:
            raise StepFailed(name, code)


def _descriptors_can_be_passed() -> bool:
    """`pass_fds` is POSIX only; elsewhere the screen reads `apply`'s text alone."""
    return os.name == "posix"


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="ospreyflow",
        description="Install, run and look after an OspreyFlow deployment.",
    )
    verbs = parser.add_subparsers(dest="verb", required=True, metavar="VERB")
    # ADR-138 decision 2: every verb acts on one deployment, chosen by name.
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument(
        # SUPPRESS, so a nested parser (`demo add`) given no --name keeps the one given before it.
        "--name", dest="deployment_name", default=argparse.SUPPRESS,
        help="the deployment to act on: one installed with --name, or 'default' (the checkout's); "
        "default: the only one, or the one last used",
    )  # fmt: skip
    original = verbs.add_parser

    def add_parser(name: str, **kwargs: Any) -> argparse.ArgumentParser:
        return original(name, parents=[common], **kwargs)

    verbs.add_parser = add_parser  # type: ignore[method-assign]

    doctor = verbs.add_parser("doctor", help="check the machine's prerequisites")
    doctor.add_argument("--mode", choices=MODES, default="lite")
    doctor.add_argument("--cloud", choices=("aws", "azure"))
    doctor.add_argument(
        "--config", type=Path,
        help="small, on a server of your own: the answers file whose server: section to check",
    )  # fmt: skip

    install = verbs.add_parser("install", help="install a deployment")
    install.add_argument("--mode", choices=MODES)
    # ADR-138 decision 1: a theme and a domain, pre-filling the answers.
    install.add_argument(
        "--starter", metavar="THEME-DOMAIN", help="a starter (ospreyflow starters)"
    )
    install.add_argument(
        "--list-starters", action="store_true", help="list the starters; install nothing"
    )
    install.add_argument(
        "--map-region", metavar="REGION",
        help="after a successful Lite install, build the basemap for this region, as "
        f"ospreyflow map build does ({', '.join(map_verbs.KNOWN_REGIONS)}); without it no map is "
        "built unless you say yes when asked",
    )  # fmt: skip
    install.add_argument("--service-name", help="GOV.UK: the service's name, in the page title")
    install.add_argument("--organisation", help="GOV.UK: the organisation in its footer")
    install.add_argument("--phase", choices=starters.PHASES, help="GOV.UK: the phase banner")
    # The owner's word of 18 December 2026 (D-159): set at install, never written into the product.
    install.add_argument(
        "--implementation-party", metavar="NAME",
        help="the party who implements and supports this installation, by name only (no contact "
        "details): governance.implementation_party, shown read-only in Admin, System",
    )  # fmt: skip
    # The owner's ruling of 19 December 2026 (D-175): the markings a new install starts from.
    # D-217 (hand-off 060): the single-marking deployment, and its one marking's label.
    install.add_argument(
        "--markings", choices=("off", "on"),
        help="off (the default): one marking, labelled as --marking-label, on every page and item; "
        "on (data markings) arrives in a later release (DM-1) and is refused",
    )  # fmt: skip
    install.add_argument(
        "--marking-label", metavar="TEXT",
        help="the single marking's label, shown on every page (default: OFFICIAL)",
    )  # fmt: skip
    install.add_argument(
        "--markings-profile",
        choices=("ospreyflow", "uk-law-enforcement", "us-criminal-intelligence"),
        help="the markings a new install starts from: ospreyflow (PUBLIC and OFFICIAL, the "
        "default) or uk-law-enforcement (the UK's four levels); a demo pack adds what it needs",
    )  # fmt: skip
    install.add_argument(
        "--address", help="with --name: the address it answers at (default "
        "https://<name>.localhost:<next free port>)",
    )  # fmt: skip
    install.add_argument("--config", type=Path, help="an answers file (install.yaml)")
    install.add_argument("--yes", action="store_true", help="ask nothing; take the defaults")
    install.add_argument(
        "--plain", action="store_true",
        help="ask in plain prompts, never on the install screen (the screen is the default on a "
        "terminal where its extra is installed)",
    )  # fmt: skip
    install.add_argument("--force", action="store_true", help="replace a different osprey.yaml")
    install.add_argument("--no-demo-accounts", action="store_true")
    install.add_argument(
        "--quiet", action="store_true",
        help="show no progress: each step's output is kept and shown only if it fails (for scripts "
        "and CI). Without it, each stage is said as it starts and ends with the time it took, and "
        "Docker's build and start output is shown as it is made",
    )  # fmt: skip
    install.add_argument(
        "--chart-values", type=Path, action="append", default=[],
        help="enterprise: a site's own Helm values, applied over the rendered ones",
    )  # fmt: skip
    install.add_argument(
        "--build", action="store_true", help="build from this checkout even on a release tag"
    )
    install.add_argument(
        "--cloud", choices=("aws", "azure"),
        help="small or enterprise: build the server or cluster on this cloud with OpenTofu, from "
        "this machine",
    )  # fmt: skip
    # D-216: the people the install adds once, before they first sign in (Entra ID and access-token
    # sign-in).
    install.add_argument(
        "--admin", action="append", default=[], metavar="USER_ID",
        help="add this person as an administrator at install, by their user ID at the sign-in "
             "provider, or their username on the deployment's own Keycloak (repeatable; "
        "unit: administration). On Keycloak each person's one-time code is shown once on this "
        "terminal, also with --yes, and written nowhere else",
    )  # fmt: skip
    install.add_argument(
        "--person", action="append", default=[], metavar="SPEC",
        help='add a person at install: "<user ID>,<unit>,<role>[;<role>...][,<display name>]", '
        "roles from the shipped list (repeatable)",
    )  # fmt: skip
    install.add_argument(
        "--people-file", type=Path, metavar="PATH",
        help="add the people in this YAML file at install (a list, as the answers file's "
        "sign_in.initial_people); merged with --admin, --person and the answers file",
    )  # fmt: skip
    install.add_argument(
        "--first-admin-code-file", type=Path,
        help="small, on the server: where the first boot collects the first administrator's code",
    )  # fmt: skip

    # ADR-137 decision 1: a changed osprey.yaml, applied to the deployment installed from it.
    verbs.add_parser(
        "apply",
        help="apply a changed osprey.yaml to the installed deployment: keep every secret, ask "
        "for a newly enabled provider's key, restart only what changed",
    )

    start = verbs.add_parser("start", help="bring the deployment up")
    start.add_argument("--build", action="store_true", help="rebuild from the checkout first")
    verbs.add_parser("stop", help="stop the deployment")
    # ADR-114 Amendment 22: what `make register-sign-in` did, as the operator's own verb.
    repair = verbs.add_parser(
        "repair-sign-in",
        help="register the sign-in again (its clients, roles and demo accounts); safe to repeat",
    )
    repair.add_argument(
        "--no-demo-accounts", action="store_true", help="for an install made without them"
    )
    verbs.add_parser("status", help="say each service's state")
    switch = verbs.add_parser(
        "switch",
        help="make this the deployment running: stop any other OspreyFlow deployment, then start "
        "and open this one",
    )
    switch.add_argument(
        "deployment", nargs="?", help="the deployment to switch to (as --name takes it)"
    )
    switch.add_argument(
        "--list",
        action="store_true",
        help="list this machine's OspreyFlow deployments; change nothing",
    )
    verbs.add_parser("open", help="open the Glass in the browser")
    verbs.add_parser(
        "deployments", help="list this machine's deployments: name, starter, address, state"
    )
    verbs.add_parser("starters", help="list the starters (a theme and a domain) an install offers")

    logs = verbs.add_parser("logs", help="show service logs")
    logs.add_argument("service", nargs="?")
    logs.add_argument("--follow", action="store_true")
    logs.add_argument("--tail", type=int, default=200)

    demo_verb = verbs.add_parser("demo", help="list or add demo packs")
    actions = demo_verb.add_subparsers(dest="action", required=True, metavar="ACTION")
    actions.add_parser("list", help="the demo packs", parents=[common])
    add = actions.add_parser("add", help="add a demo pack", parents=[common])
    add.add_argument("pack")
    add.add_argument("--file", type=Path, help="the downloaded file (PaySim, public)")
    add.add_argument(
        "--manifest",
        help="public: the dataset's manifest (a path, or a catalogue id such as vast-2012-mc2)",
    )
    add.add_argument(
        "--complete", action="store_true",
        help="prison-intelligence: with its worked examples, made through the product's routes as "
        "the demo accounts (the domain model's versions, sources, lists, a board, a search note, "
        "rules, alerts, reports)",
    )  # fmt: skip
    add.add_argument(
        "--walkthrough", action="store_true",
        help="prison-intelligence, with --complete or --examples-only: leave the steps the "
        "walkthrough asks a person to do (the default map, the domain model's version 4, the "
        "engineer's merge), so each is there to do",
    )  # fmt: skip
    add.add_argument(
        "--examples-only", action="store_true",
        help="prison-intelligence, already added: play its worked examples again through the "
        "running service (each is found first, so nothing is made twice)",
    )  # fmt: skip
    add.add_argument(
        "--accept-real-data", action="store_true",
        help="a public dataset holding real personal data: accept, without being asked "
        "(a scripted run)",
    )  # fmt: skip

    verbs.add_parser("backup", help="back up every store (arguments go to harness.backup)")
    verbs.add_parser("restore", help="restore a backup (arguments go to harness.restore)")
    verbs.add_parser(
        "update", help="check for or move to a newer release (arguments go to harness.update)"
    )

    # ADR-135 decision 3: the model engines, and each provider's key, on a running deployment.
    models = verbs.add_parser(
        "models",
        help="list the model engines, each role's default and whether each key is present; set or "
        "remove a provider's key",
    )
    key_actions = models.add_subparsers(dest="action", metavar="ACTION")
    set_key = key_actions.add_parser(
        "key",
        help="set or rotate a provider's key (from OSPREY_MODEL_KEY_<NAME>, else asked for)",
        parents=[common],
    )
    set_key.add_argument("name", help="the provider, as osprey.yaml names it (gemini, openai, …)")
    remove = key_actions.add_parser("remove-key", help="remove a provider's key", parents=[common])
    remove.add_argument("name")
    # ADR-114 Amendment 51: a local model installed or removed, through apply's own path.
    add_local = key_actions.add_parser(
        "add",
        help="install a local model from the model catalogue for Ask (models.local), then apply",
        parents=[common],
    )
    add_local.add_argument("name", help="the model, as the model catalogue names it")
    remove_local = key_actions.add_parser(
        "remove",
        help="remove an installed local model (models.local), apply, and delete its weights",
        parents=[common],
    )
    remove_local.add_argument("name")

    # ADR-147 decision 6: the basemap providers and the local basemap, for headless use.
    maps = verbs.add_parser(
        "map", help="list the map providers, verify them, run the prefetch areas, build the basemap"
    )
    map_actions = maps.add_subparsers(dest="action", metavar="ACTION", required=True)
    map_actions.add_parser("list", help="each provider, its tier, its key's state and its state")
    map_actions.add_parser("verify", help="check attribution, and a tier-4 service's CRS and zooms")
    map_actions.add_parser("prefetch", help="fetch every prefetch area's tiles now")
    # WP part A, M1c: Admin › Maps' second routes, through the same code.
    map_key = map_actions.add_parser(
        "key", help="set or replace a tile server's key (from OSPREY_MAP_KEY, else asked for)"
    )
    map_key.add_argument("provider", help="the base map, as Admin › Maps' address names it")
    map_remove_key = map_actions.add_parser("remove-key", help="remove a tile server's key")
    map_remove_key.add_argument("provider")
    map_add = map_actions.add_parser(
        "add", help="add a base map from a tile file in the service's map folder, checked first"
    )
    map_add.add_argument("file", help="a tile file in the service's map folder")
    map_add.add_argument("--name", required=True, help="the name people see")
    map_add.add_argument("--credit", required=True, help="the credit shown on the map")
    map_add.add_argument("--licence", required=True, help="the licence's identifier")
    build = map_actions.add_parser("build", help="build the tier-1 basemap in the Conduit")
    build.add_argument("region", help="a named region (rutland, great-britain, …)")
    build.add_argument(
        "--unit",
        help="the unit the gazetteer's places are held by: one that holds a case or a dataset "
        "(default: the one the install recorded in osprey.yaml, deployment.map_unit)",
    )
    build.add_argument(
        "--planetiler-jar", type=Path, help="planetiler's release jar, copied into the tiles folder"
    )

    # ADR-152 Amendment 6 point 10: what Admin › Themes holds, and osprey.yaml back in charge.
    appearance = verbs.add_parser(
        "appearance", help="say which appearance is in force, or put osprey.yaml's back in force"
    )
    appearance_actions = appearance.add_subparsers(dest="action", metavar="ACTION", required=True)
    appearance_actions.add_parser(
        "show", help="what is in force, and whether Admin › Themes set it"
    )
    appearance_actions.add_parser(
        "reset", help="remove Admin › Themes' settings and logo, so osprey.yaml's are in force"
    )

    # 0.7.6 item 5.3 (D-130 answers 10 and 11; ADR-145 Amendment 28): a unit renamed offline.
    rename = verbs.add_parser(
        "rename-unit",
        help="rename one of the organisation's units, with the deployment stopped (a dry run "
        "without --yes)",
    )
    rename.add_argument("old", help="the unit's name now, exactly as listed")
    rename.add_argument("new", help="its new name")
    rename.add_argument("--yes", action="store_true", help="rename (without it: a dry run)")

    # ADR-148 Amendment 24 (dfl 023 and 024): Admin › Sign-in and access from the server.
    # D-216 (hand-off 059 point 4): the lockout's way back in, on the server, through the Conduit's
    # own code in its container (no HTTP route).
    people = verbs.add_parser(
        "people", help="administrators, from the server (Entra ID and access-token sign-in)"
    )
    people_verbs = people.add_subparsers(dest="people_verb", metavar="VERB", required=True)
    add_admin = people_verbs.add_parser(
        "add-admin", help="add this person as an administrator, or make them one, audited"
    )
    add_admin.add_argument("user_id", help="their user ID at the sign-in provider")
    add_admin.add_argument("--unit", help="their unit (default: theirs, else administration)")
    people_verbs.add_parser(
        "list-admins", help="the administrators, by display name and a short hash of their ID"
    )
    admin = verbs.add_parser("admin", help="the administrator's settings, from the server")
    admin_areas = admin.add_subparsers(dest="area", metavar="AREA", required=True)
    sources = admin_areas.add_parser(
        "access-sources",
        help="where clearance, unit and handling codes come from, and what someone with none gets",
    )
    sources_actions = sources.add_subparsers(dest="action", metavar="ACTION", required=True)
    sources_actions.add_parser("show", help="where each value comes from, and the defaults")
    put = sources_actions.add_parser(
        "set", help="change where a value comes from, or what someone with none gets"
    )
    put.add_argument("--field", choices=("clearance", "org_unit", "handling_codes"))
    put.add_argument("--source", choices=("administrator", "entra_claim", "entra_group"))
    put.add_argument("--claim", help="the claim Entra ID sends the value in (--source entra_claim)")
    put.add_argument(
        "--copy-from-entra", action="store_true",
        help="switching --field to the administrator: copy each person's Entra ID value",
    )  # fmt: skip
    put.add_argument(
        "--default-clearance", help="what someone with no clearance gets ('' for none)"
    )
    put.add_argument("--default-unit", help="what someone with no unit gets ('' for none)")
    put.add_argument("--clear-defaults", action="store_true", help="someone with none is refused")

    # ADR-148 decision 8: a cloud-platform render's images into the namespace's registry.
    image_verbs.add_parser(verbs)

    # ADR-143 decision 11 and Amendment 6: the grading scheme, the drawn items and the setting.
    grading = verbs.add_parser("grading", help="change the grading scheme of every drawn item")
    grading_actions = grading.add_subparsers(dest="action", metavar="ACTION", required=True)
    regrade = grading_actions.add_parser(
        "change", help="a dry run, then the change with its token: items and setting together"
    )
    regrade.add_argument("--to", required=True, help="5x5x5, 3x5x2, or a scheme file (.yaml)")
    regrade.add_argument("--mapping", required=True, type=Path, help="the old-to-new mapping")
    first = regrade.add_mutually_exclusive_group(required=True)
    first.add_argument("--dry-run", action="store_true", help="what it would change; no writes")
    first.add_argument("--confirm", help="the token the dry run of this mapping gave")
    regrade.add_argument(
        "--stop-api", action="store_true", help="stop the Conduit for the change, start it after"
    )

    # ADR-140 Amendment 9 decision 4: a dataset's release, as the Studio's Export and Import do.
    release = verbs.add_parser("release", help="export or import a dataset's release (YAML)")
    release_actions = release.add_subparsers(dest="action", metavar="ACTION", required=True)
    export = release_actions.add_parser("export", help="the dataset's release, into a new folder")
    export.add_argument("dataset", help="the dataset's id")
    export.add_argument("--name", required=True, help="the release's name (lower case, '-', '.')")
    export.add_argument("--release-version", required=True, help="the release's own version")
    export.add_argument("--out", required=True, type=Path, help="a new, empty folder")
    imported = release_actions.add_parser("import", help="a release's folder, as drafts")
    imported.add_argument("folder", type=Path, help="the folder an export made")
    imported.add_argument("--dataset", required=True, help="the receiving dataset's id")
    imported.add_argument("--dry-run", action="store_true", help="what it would write; no writes")
    imported.add_argument(
        "--replace-own-draft",
        type=int,
        metavar="VERSION",
        help="replace your own in-progress draft of the domain model, at the version the dry run "
        "names (never another person's)",
    )
    # ADR-141 decision 9: a run triggered by the deployment's service identity, as its owner.
    run_verb = verbs.add_parser("run", help="run a deployed pipeline, as its owner")
    run_verb.add_argument("dataset", help="the dataset's id")
    run_verb.add_argument("pipeline", help="the pipeline's id")
    run_verb.add_argument("--version", default="latest", help="a deployed version, or latest")
    run_verb.add_argument(
        "--external-run-id", required=True, help="the orchestrator's run id: a retry loads once"
    )
    run_verb.add_argument("--wait", action="store_true", help="wait for the run to finish")
    run_verb.add_argument("--fail-on", help="held, or rejections>N%%: exit 2 when met")

    uninstall = verbs.add_parser("uninstall", help="remove the deployment")
    uninstall.add_argument("--keep-data", action="store_true")
    uninstall.add_argument("--yes", action="store_true")
    return parser


# ---- verbs -------------------------------------------------------------------------------------


def _print_checks(checks: list[Check]) -> bool:
    for check in checks:
        print(format_check(check))
    return all(check.ok for check in checks)


def _doctor(args: argparse.Namespace, probes: Probes, product: Path, env: Mapping[str, str]) -> int:
    server = None
    base = _product_config(product)
    made: Mapping[str, Any] = base
    gpu = gpu_plan(base)
    if args.config is not None:
        raw = _file_or_default_answers(args)
        home = Path(env["HOME"]) if env.get("HOME") else None
        answers = load_answers(raw, packs=[str(p) for p in raw.get("demo_packs") or ()], home=home)
        server = server_plan(answers)
        gpu = _gpu_of(answers, base)
        # ADR-114 Amendment 37: the backups folder these answers name, before the install.
        made = osprey_config(answers, base)
    ok = _print_checks(
        run_doctor(
            args.mode, probes, product=product, cloud=args.cloud, server=server, gpu=gpu,
            # ADR-114 Amendment 33, "Step 33": the installed deployment's own setting, when the
            # answers are not given (their own setting is checked with the server's).
            joins_by_email=server is None and joins_by_email(base),
            # ADR-135 Amendment 2 decision 9: an installed deployment's model keys, as it says.
            model_states=getattr(probes, "model_key_states", lambda: None)(),
            # Review3's second S2: submitted items the Conduit could not read the markings of.
            submissions_waiting=getattr(probes, "submissions_waiting", lambda: None)(),
            # 0.7.7 item 0.2 (hand-off 008): the heap a demo pack would load under.
            heap_env=env,
            deployment_env=_deployment_env_of(product),
        )
        + _backups_checks(probes, product, made, env)
        + retired_model_checks(made)
    )  # fmt: skip
    return 0 if ok else 1


def _deployment_env_of(product: Path) -> Path | None:
    """The checkout's own deployment's `deployment.env`, or None where there is no checkout."""
    try:
        return deployment_dir(product) / "deployment.env"
    except (OSError, ValueError, yaml.YAMLError, CommandRefused):
        return None


def _memory_is_short(ctx: _Context, lines: Sequence[str]) -> bool:
    """Whether a demonstration that lost its graph store has memory as the evident cause: Docker
    has less than the load needs at the graph store's heap (the doctor's own comparison,
    `pack_memory_check`). False where the load did not lose its store, or Docker did not say. The
    technical detail (Docker's memory, the heap, where it is set) goes to install.log, not the
    screen."""
    if not any(install_steps.GRAPH_STORE_LOST_MARK in line for line in lines):
        return False
    info = ctx.probes.docker_info() or {}
    total = info.get("MemTotal")
    heap = graph_heap(ctx.env, ctx.deployment / "deployment.env", total)
    check = pack_memory_check(total, heap)
    ctx.report(
        Output(
            "install: the demonstration's load lost the graph store; "
            + (f"memory is the evident cause: {check.says}" if check is not None
               else "Docker's memory is not under what the load needs at the store's heap")
        )
    )
    return check is not None


def _say_the_pack_memory(ctx: _Context) -> None:
    """0.7.7 item 0.2 (hand-off 008): before a demo pack loads, a warning where Docker has less
    memory than the load needs at the graph store's heap. It does not stop the load."""
    info = ctx.probes.docker_info() or {}
    total = info.get("MemTotal")
    heap = graph_heap(ctx.env, ctx.deployment / "deployment.env", total)
    if (check := pack_memory_check(total, heap)) is not None:
        print(format_check(check))


def _backups_checks(
    probes: Probes, product: Path, base: Mapping[str, object], env: Mapping[str, str]
) -> list[Check]:
    """ADR-114 Amendment 37 decisions 4 and 5, for the checkout's deployment and each one kept by
    name (ADR-138): sets left behind, and a backups folder a sync client copies."""
    deployments: list[tuple[str, Mapping[str, object]]] = []
    if base:
        deployments.append((deployment_name_of(base), base))
    unread: list[Check] = []
    for name in named.named(env):
        try:
            own = read_config(named.named_target(env, name).folder)
        except (OSError, yaml.YAMLError) as failed:
            unread.append(Check(
                "backups-unread", True,
                f"The deployment {name}'s osprey.yaml could not be read, so its backups were not "
                f"checked ({type(failed).__name__})",
                f"fix {named.named_target(env, name).folder / 'osprey.yaml'}", warn=True,
            ))  # fmt: skip
            continue
        deployments.append((deployment_name_of(own), own))
    home = Path(env["HOME"]) if env.get("HOME") else Path.home()
    return unread + backups_checks(probes, product, deployments, home=home)


def _product_config(product: Path) -> dict[str, object]:
    """The product's `osprey.yaml`, or nothing where there is none yet (`doctor` may come first)."""
    return read_config(product) if (product / "osprey.yaml").is_file() else {}


def _gpu_of(answers: Answers, base: Mapping[str, Any]) -> GpuPlan | None:
    """ADR-135 Amendment 1: what the `osprey.yaml` these answers make asks of the GPU."""
    return gpu_plan(osprey_config(answers, base))


def server_plan(answers: Answers) -> ServerPlan | None:
    """ADR-114 Amendment 33: what the server's own checks need from `server:`, or None."""
    if not answers.server:
        return None
    from urllib.parse import urlsplit

    origin = urlsplit(answers.server["public_origin"])
    tls = answers.server["tls"]
    return ServerPlan(
        host=origin.hostname or "",
        port=origin.port or 443,
        certificate=tls["certificate"],
        key=tls["key"],
        ca=tls.get("ca"),
        redirect_http=bool(answers.server.get("redirect_http")),
        govuk=answers.appearance.get("brand") == "govuk",
        backups=str(answers.backups) if answers.backups is not None else None,
        organisation=dict(answers.organisation) or None,
        organisation_secret_given=bool(os.environ.get(ORGANISATION_SECRET_VARIABLE)),
    )


def _govuk_flags(args: argparse.Namespace) -> dict[str, str]:
    given = {
        "service_name": args.service_name,
        "organisation": args.organisation,
        "phase": args.phase,
    }
    return {k: v for k, v in given.items() if v}


def _flow_flags(args: argparse.Namespace) -> dict[str, str]:
    """The flags the questions are not asked for: the GOV.UK ones and the implementation party."""
    party = getattr(args, "implementation_party", None)
    profile = getattr(args, "markings_profile", None)
    label = getattr(args, "marking_label", None)
    return {
        **_govuk_flags(args),
        **({"implementation_party": party} if party else {}),
        **({"markings_profile": profile} if profile else {}),
        **({"marking_label": label} if label else {}),
        **({"map_region": str(args.map_region)} if getattr(args, "map_region", None) else {}),
    }


def _map_offer(
    ctx: _Context, args: argparse.Namespace
) -> tuple[tuple[str, ...] | None, Callable[[Sequence[str]], str | None]]:
    """What the questions need to ask about the map (INS-1: asked with the other answers, not after
    the install): the regions to offer, or None where nothing is asked (`--quiet`; `--map-region`
    answers for the person), and the region the chosen packs declare. What `scripts.demo_packs`
    says is asked of the checkout once, when it is first wanted, never to a person who says no."""
    declared: dict[str, str] | None = None

    def suggest(chosen: Sequence[str]) -> str | None:
        nonlocal declared
        if not chosen:
            return None
        if declared is None:
            declared = demo.pack_regions(ctx.product, ctx.capture)
        return map_verbs.suggested_region(chosen, declared)

    return (None if ctx.quiet else map_verbs.KNOWN_REGIONS), suggest


def _take_map_answer(ctx: _Context, raw: dict[str, Any]) -> dict[str, Any]:
    """The map's answer is not an install answer: it is kept for the install's last step."""
    answer = raw.pop("_map", None)
    ctx.map_answer = None if answer is None else str(answer)
    return raw


def _prompted_answers(
    ctx: _Context,
    mode: str,
    packs: Sequence[str],
    starter: starters.Starter | None = None,
    flags: Mapping[str, str] | None = None,
    map_regions: Sequence[str] | None = None,
    suggest: Callable[[Sequence[str]], str | None] | None = None,
    *,
    server: bool = False,
    people: Sequence[Mapping[str, Any]] = (),
) -> dict[str, Any]:
    """The guided install's questions, asked with `ctx.ask`, each saying its number. They are
    `questions.flow`'s, which the terminal screen drives too. `server`: Small on a server the
    organisation provides (INS-2), whose `people` the flags already name."""

    def again() -> questions.Flow:
        return questions.flow(
            mode, packs, starter, flags, demo.REAL_DATA_PACKS, map_regions, suggest,
            server=server, people=people,
        )  # fmt: skip

    if server and questions.demo_needs_admin(people):
        print(questions.DEMO_NEEDS_ADMIN)
    return questions.drive(again(), ctx.ask, again)


def _server_route(args: argparse.Namespace) -> bool:
    """Whether the questions are a server the organisation provides (INS-2): Small, not built in a
    cloud (`--cloud`)."""
    return args.mode == "small" and not args.cloud


def _flag_people(args: argparse.Namespace, base: Mapping[str, Any] | None = None) -> list[Any]:
    """The people the answers will name (`sign_in.initial_people` of `base`, with `--admin`,
    `--person` and `--people-file` merged in, as the install merges them after the questions)."""
    merged = people_into_answers(
        dict(base or {}), admins=args.admin, persons=args.person, people_file=args.people_file
    )
    return list((merged.get("sign_in") or {}).get("initial_people") or [])


#: Where the questions save a server's answers (INS-2, the drawing's step 5: "Your answers are
#: saved to install.yaml"), beside the checkout's `osprey.yaml`.
ANSWERS_FILE = "install.yaml"


def _save_answers(ctx: _Context, raw: Mapping[str, Any], force: bool) -> None:
    """The answers the questions made, saved to `install.yaml` (the person's own: it names people),
    so the same install can be run again, or on another server, with `--config`. A file there that
    says something else is replaced only with `--force`, as `osprey.yaml` is."""
    path = ctx.product / ANSWERS_FILE
    text = yaml.safe_dump(dict(raw), sort_keys=False)
    if path.is_file() and path.read_text(encoding="utf-8") != text and not force:
        raise CommandRefused(
            f"{path} already exists and differs from these answers. Nothing was changed; run "
            "again with --force to replace it."
        )
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as out:
        out.write(text)
    print(f"Saved your answers to {path}.")


def _starter_into(raw: dict[str, Any], args: argparse.Namespace) -> dict[str, Any]:
    """`--starter` and the GOV.UK flags written into answers that came from a file or `--yes`. A
    file naming another starter is refused rather than one silently winning."""
    if args.starter:
        if raw.setdefault("starter", args.starter) != args.starter:
            raise AnswersRefused(
                f"the answers name the starter {raw['starter']}, but --starter {args.starter} was "
                "given; they must agree"
            )
    flags = _govuk_flags(args)
    if flags:
        appearance = raw.setdefault("appearance", {})
        if not isinstance(appearance, dict):
            raise AnswersRefused(f"appearance holds settings, not {appearance!r}")
        appearance.update(flags)
    party = getattr(args, "implementation_party", None)
    if party:
        # D-159: the flag over the answers file's own, as the GOV.UK flags are.
        governance = raw.setdefault("governance", {})
        if not isinstance(governance, dict):
            raise AnswersRefused(f"governance holds settings, not {governance!r}")
        governance["implementation_party"] = party
    profile = getattr(args, "markings_profile", None)
    if profile:
        # D-175: the flag over the answers file's own, as the implementation party's is.
        markings = raw.setdefault("markings", {})
        if not isinstance(markings, dict):
            raise AnswersRefused(f"markings holds settings, not {markings!r}")
        markings["profile"] = profile
    return raw


def _say_when_screen_is_missing(args: argparse.Namespace, ctx: _Context) -> None:
    """Amendment 53 decision 1: a terminal that would have had the screen, without its extra, gets
    the plain prompts and one line saying so. (The screen itself is drawn by a later step.)"""
    stdin_tty, stdout_tty = ctx.terminal
    line = selection.missing_extra_line(
        stdin_tty=stdin_tty, stdout_tty=stdout_tty, plain=args.plain,
        no_questions=bool(args.yes or args.config or ctx.quiet), extra=ctx.screen_available(),
        command=f'uv tool install --editable "{ctx.product / "cli"}[screen]"',
    )  # fmt: skip
    if line:
        _say_on_stderr(line)


class _Quit(Exception):
    """The person left the question screens: nothing was installed and nothing was written."""


def _uses_screen(args: argparse.Namespace, ctx: _Context) -> bool:
    """Whether this install's questions are asked on the screen (`selection.choose`, the one place
    that decides). Answers from a file, `--yes` and `--quiet` ask nothing."""
    stdin_tty, stdout_tty = ctx.terminal
    return (
        selection.choose(
            stdin_tty=stdin_tty,
            stdout_tty=stdout_tty,
            plain=args.plain,
            no_questions=bool(args.yes or args.config or ctx.quiet),
            extra=ctx.screen_available(),
        )  # fmt: skip
        == "screen"
    )


def _cloud_screen(args: argparse.Namespace, ctx: _Context) -> bool:
    """Whether a cloud server's or a cluster's install runs on the progress and plan screens (D-393;
    seat 1's 060). It starts from the settings file, so, unlike `_uses_screen`, `--config` does not
    turn the screen off: at a terminal with the screen's extra installed it is on, unless `--yes`,
    `--plain` or `--quiet` (then the plan's counts and its question are typed, or `--yes` asks
    nothing, as before)."""
    stdin_tty, stdout_tty = ctx.terminal
    return (
        selection.choose(
            stdin_tty=stdin_tty,
            stdout_tty=stdout_tty,
            plain=args.plain,
            no_questions=bool(args.yes or ctx.quiet),
            extra=ctx.screen_available(),
        )  # fmt: skip
        == "screen"
    )


def _cloud_on_the_screen(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    route: Literal["cloud", "cluster"],
    build: Callable[..., int],
) -> int:
    """A cloud server's or a cluster's install under the progress screen (D-393): its steps and
    waits drawn from its table, its plan on the plan screen, where "Make it" alone makes anything
    (`cloud._decided`). Its one-time code is said once, after the screen has gone."""
    steps = (install_routes.CLOUD if route == "cloud" else install_routes.CLUSTER).plan(
        demo=None, map_region=None
    )

    def work(session: Session) -> int:
        before = ctx.reporter
        ctx.reporter, ctx.on_screen = session.report, True
        ctx.report(StepsPlanned(tuple(steps), route))
        session.set_plan(steps)
        try:
            return build(ctx, args, answers, session)
        finally:
            ctx.reporter, ctx.on_screen = before, False

    try:
        code = ctx.progress(work, log_path=ctx.product / "install.log")
    finally:
        for line in ctx.said_after:
            print(line)
        ctx.said_after = []
        # As the server's route (seat 1's 065): a code shown on the Ready screen (S) and passed on
        # (Enter) is forgotten; one never shown is said here, once, so nobody is left without it.
        _end_the_codes(ctx)  # after the screen, once: never a line of its log
    return code


def _starter_named(args: argparse.Namespace) -> starters.Starter | None:
    if not args.starter:
        return None
    try:
        return starters.parse(args.starter)
    except starters.UnknownStarter as unknown:
        raise AnswersRefused(str(unknown)) from None


def _folder_checks(ctx: _Context, answers: Answers) -> list[Check]:
    """ADR-114 Amendment 38 decision 8: the folder these answers name, judged by the home
    `load_answers` read `~` from."""
    made = osprey_config(answers, _product_config(ctx.product))
    name = ctx.target.name if ctx.target.named else deployment_name_of(made)
    return backups_checks(ctx.probes, ctx.product, [(name, made)], home=Path.home())


def _screen_answers(
    args: argparse.Namespace, ctx: _Context, packs: Sequence[str]
) -> dict[str, Any]:
    """The same questions as the plain prompts, asked on the screen (`screen_form.Form` over
    `questions.flow`), the map's included. Its first screen shows the up-front checks, so a named
    install's address
    and ports are prepared before it. Sets `args.mode` when the screen asked for it."""
    starter = _starter_named(args)
    if ctx.target.named:
        ctx.named_ports = _prepare_named(ctx, args)
    flag = f" --name {ctx.target.name}" if ctx.target.named else ""
    regions, suggest = _map_offer(ctx, args)
    # INS-2: a server's screens start from the install.yaml its last run saved, if one is here.
    base = _saved_server_answers(ctx, args)
    form = screen_form.Form(
        packs=packs, real_data_packs=demo.REAL_DATA_PACKS, flags=_flow_flags(args),
        mode=args.mode, starter=starter, name_flag=flag, map_regions=regions, suggest=suggest,
        base=base, people=tuple(_flag_people(args, base)),
    )  # fmt: skip

    def checks(mode: str) -> list[Check]:
        return run_doctor(
            mode, ctx.probes, product=ctx.product, cloud=args.cloud, ports=ctx.named_ports,
            gpu=gpu_plan(_product_config(ctx.product)),
        )  # fmt: skip

    def folder_checks(raw: dict[str, Any]) -> list[Check]:
        try:
            return _folder_checks(ctx, load_answers(raw, packs=packs))
        except (AnswersRefused, CommandRefused):
            return []  # not yet installable: the install's own refusal says why, after Install

    def review(raw: dict[str, Any]) -> str:
        try:
            answers = load_answers(raw, packs=packs)
            demo_accounts = answers.demo_accounts and not args.no_demo_accounts
            unit = map_verbs.default_unit(answers.demo_packs, bool(demo_accounts))
            return _config_text(ctx, answers, unit)
        except (AnswersRefused, CommandRefused) as refusal:
            return f"These answers cannot be installed as they stand: {refusal}"

    def server_checks(raw: dict[str, Any]) -> list[Check]:
        return server_machine_checks(ctx.probes, ctx.product, _screen_server_plan(raw))

    def certificate(raw: dict[str, Any]) -> list[Check]:
        return certificate_checks(ctx.probes, ctx.product, _screen_server_plan(raw))

    deployment = ""
    if ctx.target.named:
        deployment = f"Deployment: {ctx.target.name}, at {ctx.named_install[0]}"
    done = ctx.screen(
        screen_form.Request(
            form, checks, folder_checks, review, deployment,
            server_checks=server_checks, certificate_checks=certificate,
            answers_file=ctx.product / ANSWERS_FILE,
        )
    )  # fmt: skip
    if done is None:
        raise _Quit
    args.mode = done.mode
    return _take_map_answer(ctx, done.raw())


def _saved_server_answers(ctx: _Context, args: argparse.Namespace) -> dict[str, Any]:
    """The install.yaml a server's screens saved (INS-2), to start them from: only a server's
    (`mode: small` with `server:`), and only where no other mode was asked for."""
    path = ctx.product / ANSWERS_FILE
    if args.mode not in (None, "small") or args.cloud or ctx.target.named or not path.is_file():
        return {}
    try:
        loaded = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return {}
    if not isinstance(loaded, dict) or loaded.get("mode") != "small" or not loaded.get("server"):
        return {}
    return loaded


def _screen_server_plan(raw: Mapping[str, Any]) -> ServerPlan:
    """What a server's screens have answered so far, as the doctor's server checks read it: the
    machine's own checks need only the port and the backups folder; the certificate's need the
    address and the files (`~` read as the install reads it)."""
    from urllib.parse import urlsplit

    server = raw.get("server") or {}

    def path(key: str) -> str:
        value = str(server.get(key) or "")
        return str(Path(value).expanduser()) if value else ""

    return ServerPlan(
        host=(urlsplit(str(server.get("address") or "")).hostname or "").lower(),
        certificate=path("certificate"),
        key=path("key"),
        ca=path("ca") or None,
        backups=path("backups") or None,
    )


def _raw_answers(args: argparse.Namespace, ctx: _Context, packs: Sequence[str]) -> dict[str, Any]:
    if args.config is None and not args.yes:
        if _uses_screen(args, ctx):
            return _screen_answers(args, ctx, packs)
        _say_when_screen_is_missing(args, ctx)
        starter = _starter_named(args)
        regions, suggest = _map_offer(ctx, args)
        server = _server_route(args)
        return _take_map_answer(
            ctx,
            _prompted_answers(
                ctx,
                args.mode,
                packs,
                starter,
                _flow_flags(args),
                regions,
                suggest,
                server=server,
                people=_flag_people(args) if server else (),
            ),  # fmt: skip
        )
    return _starter_into(_file_or_default_answers(args), args)


def _file_or_default_answers(args: argparse.Namespace) -> dict[str, Any]:
    if args.config is not None:
        path = args.config.expanduser()
        try:
            loaded = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        except OSError as unreadable:
            raise CommandRefused(f"Could not read {path}: {unreadable.strerror}.") from unreadable
        if not isinstance(loaded, dict):
            raise AnswersRefused(f"{path} does not hold settings")
        if loaded.setdefault("mode", args.mode) != args.mode:
            raise AnswersRefused(
                f"{path} says mode {loaded['mode']}, but --mode {args.mode} was given; "
                "they must agree"
            )
        return loaded
    return {"mode": args.mode}


def _checkout_config(ctx: _Context, answers: Answers, map_unit: str | None) -> dict[str, Any]:
    config = osprey_config(answers, read_config(ctx.product))
    if map_unit and answers.config is None:
        # R207: recorded in the deployment's own settings, for `map build` to read. Not written into
        # the owner's own settings file, which is used exactly as it is.
        config["deployment"] = {**(config.get("deployment") or {}), map_verbs.UNIT_KEY: map_unit}
    return config


def _header_of(answers: Answers) -> str:
    return starters.comment(answers.starter, answers.demo_packs) if answers.starter else ""


def _named_config(ctx: _Context, answers: Answers, map_unit: str | None) -> dict[str, Any]:
    address, graph = ctx.named_install
    base = {
        k: v for k, v in read_config(ctx.product).items() if k not in ("deployment", "appearance")
    }
    config = osprey_config(answers, base)
    config["deployment"] = {"name": ctx.target.name, "graph_port": graph}
    if map_unit and answers.config is None:
        config["deployment"][map_verbs.UNIT_KEY] = map_unit
    config.setdefault("network", {})["public_origin"] = address
    return config


def _config_text(ctx: _Context, answers: Answers, map_unit: str | None) -> str:
    """The `osprey.yaml` text the install writes for these answers: the review screen shows it."""
    config = (
        _named_config(ctx, answers, map_unit)
        if ctx.target.named
        else _checkout_config(ctx, answers, map_unit)
    )
    return _header_of(answers) + yaml.safe_dump(config, sort_keys=False)


def _write_config(
    ctx: _Context, answers: Answers, force: bool, map_unit: str | None = None
) -> None:
    path = ctx.config_path
    config = _checkout_config(ctx, answers, map_unit)
    header = _header_of(answers)
    if config == read_config(ctx.product) and (not header or _begins_with(path, header)):
        _say_resolution_off(answers)
        return  # what the answers make is what is there, or the owner's own file used as it is
    if not force:
        raise CommandRefused(
            f"{path} already exists and differs from what these answers make. Nothing was "
            "changed; run again with --force to replace it, or put your settings in the answers "
            "file (or name your own file there with config:)."
        )
    path.write_text(header + yaml.safe_dump(config, sort_keys=False), encoding="utf-8")
    print(f"Wrote {path}.")
    _say_resolution_off(answers)


def _begins_with(path: Path, header: str) -> bool:
    try:
        return path.read_text(encoding="utf-8").startswith(header)
    except OSError:
        return False


def trust_words(deployment: Path, origin: str) -> list[str]:
    """What a person does once after a Lite install over HTTPS (B20): trust the public root of the
    deployment's own certificate authority (`pki/root.pem`, made by `harness.local_ca`) in their
    browser or system, in plain words. Nothing where the deployment has no authority of its own.
    The root's file holds no secret; its key is never named or printed."""
    from urllib.parse import urlsplit

    root = deployment / "pki" / "root.pem"
    if not root.is_file():
        return []
    host = (urlsplit(origin).hostname or "").lower()
    scope = (
        "names ending in .localhost, which a browser sends to this computer alone"
        if host == "localhost" or host.endswith(".localhost")
        else f"{host} and the names under it"
    )
    return [
        "",
        "This deployment is served over HTTPS with a certificate authority made on this computer "
        "for it alone. Before you open it, tell your browser or computer to trust that authority, "
        "once:",
        f"  {root}",
        "  - macOS: open the file, add it to the System keychain in Keychain Access, then open it "
        "there and set When using this certificate to Always Trust.",
        "  - Windows: open the file, choose Install Certificate, then Local Machine, and place it "
        "in Trusted Root Certification Authorities.",
        "  - Linux: copy it to /usr/local/share/ca-certificates/ospreyflow.crt and run sudo "
        "update-ca-certificates.",
        "  - Firefox keeps its own list: Settings, Privacy & Security, Certificates, View "
        "Certificates, Authorities, Import, then tick Trust this CA to identify websites.",
        f"That file holds no secret. The authority can vouch only for {scope}; its private key "
        "stays in that folder and is never shared.",
    ]


def _say_the_authority_after_a_restore(ctx: _Context) -> None:
    """R13 (the owner's ruling of 2 December 2026): no backup carries the authority's key
    (`harness.backup`), so a restored deployment answers with the authority its own install made
    (`harness.local_ca`), not the one the set was taken under. Said, with the trust step, where the
    deployment has an authority of its own; nothing otherwise."""
    words = trust_words(ctx.deployment, ctx.origin())
    if not words:
        return
    print()
    print(
        "No backup carries this deployment's certificate authority key, so it answers with the "
        "authority its own install made, not the one the backup was taken under. If this computer "
        "has not trusted it yet, do so now."
    )
    for line in words:
        print(line)


def _mode_in_answers(config: Path) -> str | None:
    """The `mode` an answers file names, for an install given no `--mode`. None when the file
    names none or cannot be read here (the install then reads it again and says what is wrong,
    as it always has); a mode that does not exist is refused, never guessed."""
    try:
        loaded = yaml.safe_load(config.expanduser().read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return None
    named_mode = loaded.get("mode") if isinstance(loaded, dict) else None
    if named_mode is None:
        return None
    if named_mode not in MODES:
        raise AnswersRefused(f"{config} says mode {named_mode!r}; the modes are {', '.join(MODES)}")
    return str(named_mode)


def _refuse_named_unless_lite(args: argparse.Namespace, ctx: _Context) -> None:
    if args.mode is not None and ctx.target.named and args.mode != "lite":
        raise CommandRefused(
            "--name keeps a deployment beside others on this computer, which is Lite. A Small "
            "server or an Enterprise cluster is a deployment of its own: install it without --name."
        )


class _Retry(Exception):
    """The person chose Remove and retry on the failure screen and the half-made deployment is
    gone: the install starts again from its first screen. `said` is what the removal said."""

    def __init__(self, said: Sequence[str]) -> None:
        super().__init__("retry")
        self.said = list(said)


class _StoppedHere(Exception):
    """The person chose "Stop here, and keep what works" on the failure screen of an optional step
    (a demonstration, the map: INS-1 part 3). `step` says which ("step 5 of 7"); `pack_lines` and
    `map_lines` are what is left to do, as the end would have said it."""

    def __init__(
        self, step: str, pack_lines: Sequence[str] = (), map_lines: list[str] | None = None
    ) -> None:
        super().__init__("stopped")
        self.step = step
        self.pack_lines = list(pack_lines)
        self.map_lines = map_lines


class _Seen:
    """Standard output while a demonstration loads: every line passes through to where it went
    before (the terminal, or the screen's lines), and is kept, so the install can say why the load
    failed in the words the load itself used (0.2's lost graph store)."""

    def __init__(self, to: Any) -> None:
        self._to = to
        self.lines: list[str] = []
        self._partial = ""

    def write(self, text: str) -> int:
        *lines, self._partial = (self._partial + text).split("\n")
        self.lines += lines
        return int(self._to.write(text) or 0)

    def flush(self) -> None:
        self._to.flush()

    def seen(self) -> list[str]:
        return [*self.lines, *([self._partial] if self._partial else [])]


def _name_flag(ctx: _Context) -> str:
    return f" --name {ctx.target.name}" if ctx.target.named else ""


def _install(args: argparse.Namespace, ctx: _Context) -> int:
    """The install, started again from its first screen when the failure screen's Remove and
    retry has cleared the way."""
    mode_given = args.mode
    try:
        while True:
            try:
                return _install_once(args, ctx)
            except _Retry as again:
                for line in again.said:
                    print(line)
                args.mode = mode_given  # the first screen asks again, as it did the first time
    finally:
        # 055: however the install ends by itself (a step failed after the first administrator
        # was made, Ctrl+C), a code held and never shown is said, once, here; one shown on the end
        # screen (S) is forgotten whatever the way out, so it never shows twice. Nothing is left to
        # say after a normal end: the routes have said theirs already, by the same function.
        _end_the_codes(ctx)


def _code_lines(ctx: _Context) -> list[str]:
    """The one-time codes as the words that say them, and forgotten (`ctx.one_time_codes` is empty
    after)."""
    codes, ctx.one_time_codes = ctx.one_time_codes, []
    if not codes:
        return []
    lines = [""]
    if len(codes) == 1:
        username, code = codes[0]
        lines.append(
            f"{username} signs in with this one-time code, shown once and kept nowhere: {code}"
        )
    else:
        lines.append("Each person's one-time code, shown once and kept nowhere:")
        lines.extend(f"  {username}: {code}" for username, code in codes)
    lines.append("They choose their own password at their first sign-in.")
    return lines


def _forget_what_was_shown(ctx: _Context) -> None:
    """A code the Ready screen showed (S) or forgot (Enter) is not said again, by whatever end."""
    if getattr(ctx, "end_codes", None) is not None:
        if getattr(ctx.end_codes, "state", "") in ("shown", "forgotten"):
            ctx.one_time_codes = []


def _end_the_codes(ctx: _Context) -> None:
    """The one place that says the install's one-time codes, at every end the install reaches by
    itself (well, or with a failure, on every route): a code the end screen showed (S) or forgot is
    dropped; the rest are said once, on this terminal (never in a log), then forgotten. Whatever
    goes wrong in saying (a closed output, a character it cannot write), the codes are dropped and
    no error that carries one is raised. An install that is killed, or whose terminal is lost, is
    not covered: it ends as it always did (the guide says what to do then)."""
    try:
        _forget_what_was_shown(ctx)
        ctx.end_codes = None
        _say_the_codes(ctx)
    except Exception:  # noqa: BLE001 - the exception may hold the line with the code
        ctx.one_time_codes = []


def _install_once(args: argparse.Namespace, ctx: _Context) -> int:
    if args.list_starters:
        print("\n".join(starters.listing()))
        return 0
    _check_map_region(args)
    if args.mode is None and args.config is not None:
        # 0.7.5 item 9a: the answers file names the mode too; read before the flag is demanded.
        args.mode = _mode_in_answers(args.config)
    # The screen asks for a missing mode itself (its first screen), so it is demanded after.
    on_screen = args.config is None and not args.yes and _uses_screen(args, ctx)
    if args.mode is None and not on_screen:
        raise CommandRefused(
            "Say which mode to install: --mode lite, small or enterprise (section 1 of the "
            "administration guide)."
        )
    _refuse_named_unless_lite(args, ctx)
    if args.address and not ctx.target.named:
        raise CommandRefused(
            "--address goes with --name. To move the checkout's own deployment, change "
            "network.public_origin in its osprey.yaml and run ospreyflow apply."
        )
    packs = demo.pack_ids(ctx.product, ctx.capture)
    try:
        raw = _raw_answers(args, ctx, packs)
    except _Quit:
        print(screen_form.QUIT_SAYS)
        return 1
    _refuse_named_unless_lite(args, ctx)
    # ADR-114 Amendment 23: real data is never added by an install, only on its own, after asking.
    real = sorted(set(demo.REAL_DATA_PACKS) & {str(p) for p in raw.get("demo_packs") or ()})
    if real:
        for_it = f" --name {ctx.target.name}" if ctx.target.named else ""
        raise CommandRefused(
            f"{', '.join(real)} is real people's data and is never added by an install. Install "
            "without it, then add it on its own with "
            + " / ".join(f"ospreyflow demo add{for_it} {pack}" for pack in real)
            + ", which says what it is and asks first."
        )
    # D-216: --admin, --person and --people-file, merged with the answers file's people.
    raw = people_into_answers(
        raw, admins=args.admin, persons=args.person, people_file=args.people_file
    )
    # D-217: --markings and --marking-label over the answers file's own.
    raw = markings_into_answers(raw, mode=args.markings, label=args.marking_label)
    answers = load_answers(raw, packs=packs)
    # ADR-114 Amendment 10 point 1: Small is built from the operator's machine (`--cloud`), and
    # installed on the server by its first boot, whose answers name the managed services.
    on_server = args.mode == "small" and not args.cloud and bool(answers.external)
    # ADR-114 Amendment 33 decision 1: or installed onto a server of your own (`server:`), every
    # store in a container.
    own_server = args.mode == "small" and bool(answers.server)
    # INS-2: a server's answers that the questions made are saved to install.yaml, as they install.
    ctx.answers_to_save = raw if own_server and args.config is None and not args.yes else None
    if own_server and args.cloud:
        raise CommandRefused(
            "Build a server with --cloud, or install onto one you have with server: in the "
            "answers file, not both. Nothing was installed."
        )
    if answers.operator_cidrs and not args.cloud:
        # Read only when the install builds Small on Azure; anywhere else it would be ignored.
        raise CommandRefused(
            "cloud.operator_cidrs is read only when the install builds Small on Azure (--cloud "
            "azure); these answers build nothing, so take it out. Nothing was installed."
        )
    if args.mode == "enterprise" and not answers.external and not args.cloud:
        raise CommandRefused(
            "enterprise runs on the cloud's managed services: name them under external: in the "
            "answers file (postgres, valkey, and object_store or media), with the cluster's "
            "shared_storage_class under cluster: — or give --cloud aws or --cloud azure to build "
            "the cluster and its services with OpenTofu"
        )
    if args.mode == "small" and not args.cloud and not on_server and not own_server:
        raise CommandRefused(
            "small needs one of three: a server: section in the answers file, to install onto a "
            "server of your own with every store in a container (section 5a of the administration "
            "guide); --cloud aws or --cloud azure here, to build a cloud server; or, on that cloud "
            "server, the answers its first boot wrote, whose external: names its managed services"
        )
    named_ports: tuple[int, ...] | None = None
    if ctx.target.named:
        named_ports = ctx.named_ports or _prepare_named(ctx, args)
    elif args.mode == "lite":
        # B20: a Lite install writes its own address (`LITE_ORIGIN`, HTTPS on 443), which need not
        # be the checkout's present one: the port it will publish is the one checked.
        written = (osprey_config(answers, _product_config(ctx.product)).get("network") or {}).get(
            "public_origin"
        )
        named_ports = (named._port_of(str(written)),) if written else None
    # INS-1: a Lite install on this computer says its steps, the first of which is this check.
    # On the screen they are said by the install's own screen (`work`, below), from the time the
    # check took here; in plain mode as they come.
    lite_here = args.mode == "lite" and not args.cloud
    on_the_screen = _uses_screen(args, ctx)
    # INS-2 point 1: a server says its steps as Lite does, from its own table; its first is this
    # check (`check this server`), said around it in typed output and on the screen after it.
    server_here = on_server or own_server
    server_screen = on_the_screen and server_here and _server_on_screen(args, answers)
    plan = _install_plan(ctx, args, answers) if lite_here else []
    if server_here:
        plan = _server_install_plan(ctx, args, answers)
    ctx.plan = plan
    checked_from, check = ctx.clock(), install_steps.CHECK_STAGE
    if lite_here and not on_the_screen:
        ctx.report(StepsPlanned(tuple(plan)))
        ctx.report(StageBegan(check, check, screen_only=True))
    server_check = contextlib.nullcontext({"failed": False})
    if server_here and not server_screen:
        ctx.report(StepsPlanned(tuple(plan), "server"))
        server_check = ctx.stage("check this server")  # type: ignore[assignment]
    with server_check as said:
        # The server runs the stack as Lite does, so it needs what Lite needs (Docker, its ports).
        doctor_mode = "lite" if on_server else args.mode
        checks = run_doctor(
            doctor_mode, ctx.probes, product=ctx.product, cloud=args.cloud, ports=named_ports,
            server=server_plan(answers) if own_server else None,
            gpu=_gpu_of(answers, _product_config(ctx.product)),
            heap_env=ctx.env, deployment_env=ctx.deployment / "deployment.env",
        )  # fmt: skip
        if not args.cloud and args.mode != "enterprise":
            # ADR-114 Amendment 38 decision 8: the folder these answers name, before anything is
            # written: one inside the checkout refused, one a sync client copies warned of.
            checks = [*checks, *_folder_checks(ctx, answers)]
        checked = _print_checks(checks)
        said["failed"] = not checked
    checked_in = ctx.clock() - checked_from
    if lite_here and not on_the_screen:
        ctx.report(
            StageEnded(check, check, checked_in, "done" if checked else "failed", screen_only=True)
        )  # fmt: skip
    if not checked:
        print("Nothing was installed. Fix the above and run ospreyflow install again.")
        return 1
    if args.mode == "small" and args.cloud:
        # INS-2 point 1 and seat 1's 060: the cloud's steps on the progress screen, its plan on the
        # plan screen before anything is made; in typed output where there is no screen.
        if _cloud_screen(args, ctx):
            return _cloud_on_the_screen(ctx, args, answers, "cloud", build_small)
        cloud_steps = install_routes.CLOUD.plan(demo=None, map_region=None)
        ctx.report(StepsPlanned(tuple(cloud_steps), "cloud"))
        return build_small(ctx, args, answers)
    if server_here:
        if not server_screen:
            return _install_on_server(ctx, args, answers)
        return _install_on_server_screen(ctx, args, answers, plan, checked_in)
    if args.mode == "enterprise":
        if args.cloud and _cloud_screen(args, ctx):
            return _cloud_on_the_screen(ctx, args, answers, "cluster", build_enterprise)
        ctx.report(
            StepsPlanned(tuple(install_routes.CLUSTER.plan(demo=None, map_region=None)), "cluster")
        )
        if args.cloud:
            return build_enterprise(ctx, args, answers)
        return _install_on_cluster(ctx, args, answers)

    demo_accounts = answers.demo_accounts and not args.no_demo_accounts
    map_unit = map_verbs.default_unit(answers.demo_packs, bool(demo_accounts))
    # 0.7.5 item 9b: a folder this run makes is its own to clean up if the build fails; one that
    # was there before is never removed by it.
    made_here = ctx.target.named and not ctx.target.folder.exists()
    if not on_the_screen:
        return _build_and_start(ctx, args, answers, packs, map_unit, bool(demo_accounts), made_here)
    log = ctx.target.folder.parent / f"{ctx.target.name}-install.log"
    if not ctx.target.named:
        log = ctx.product / "install.log"

    def work(session: Session) -> int:
        """The install on screens 8 to 10: its stages and lines are drawn as they come, and a
        failed step asks what to do rather than deciding."""
        before = ctx.reporter
        session.set_plan(plan)
        ctx.reporter, ctx.on_screen = session.report, True
        # Step 1, done before the screen began: shown done, with the time it took.
        ctx.report(StageBegan(check, check, screen_only=True))
        ctx.report(StageEnded(check, check, checked_in, screen_only=True))
        try:
            return _build_and_start(
                ctx, args, answers, packs, map_unit, bool(demo_accounts), made_here, session
            )
        finally:
            ctx.reporter, ctx.on_screen = before, False

    try:
        code = ctx.progress(work, log_path=log)
    finally:
        # The screen has gone and its words with it: what the person needs to keep is said again.
        for line in ctx.said_after:
            print(line)
        ctx.said_after = []
    if code == 0 and _keycloak_people(answers):
        # D-222: after the screen, so each one-time code reaches this terminal alone, never the
        # screen's log.
        _add_keycloak_people(ctx, answers)
        _end_the_codes(ctx)
    return code


def _build_and_start(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    packs: Sequence[str],
    map_unit: str,
    demo_accounts: bool,
    made_here: bool,
    session: Session | None = None,
) -> int:
    """The Lite install after its checks: write, fetch, build and start, sign-in, demo packs, and
    the closing lines. With a `session` (the screen) a failed step is put to the person."""
    # Removal is offered only while the deployment is not yet built and started, which is where
    # plain `--yes` removes; a step after it failing leaves the deployment, on both paths.
    pack_lines: list[str] = []
    later = f"ospreyflow doctor{_name_flag(ctx)}"
    try:
        if ctx.target.named:
            _write_named_config(ctx, args, answers, map_unit)
        else:
            _write_config(ctx, answers, args.force, map_unit)
        _fetch_map_assets(ctx)
        apply = _apply_argv(ctx, args)
        if demo_accounts:
            apply.append("--demo-analyst")
        while True:  # INS-1 part 3: "Try step n again" runs apply again, not the install
            try:
                ctx.step("build and start the deployment", apply)
                break
            except StepFailed as failed:
                if session is None:
                    if ctx.target.named:
                        _after_a_failed_install(ctx, args, made_here)
                    raise
                if (
                    _ask_after_a_failed_install(ctx, session, failed, made_here, later=later)
                    != "retry"
                ):
                    raise
        if ctx.target.named:
            named.remember(ctx.env, ctx.target.name)
        pack_lines = _add_demo_packs(ctx, answers, session, made_here)
        map_lines = _offer_the_map(ctx, args, map_unit, session, made_here)
    except _StoppedHere as stopped:
        # "Stop here, and keep what works" at a demonstration or the map: what works is kept, and
        # what is left is said once the screen has gone.
        ctx.said_after = [
            *_closing_lines(ctx, answers, packs, demo_accounts, map_unit, stopped.map_lines),
            *stopped.pack_lines,
            f"The install stopped at {stopped.step}, as you chose; the steps after it were not "
            "run.",
        ]
        return 1
    # INS-1: the steps only go forward. The sign-in is registered last (the drawings' step 7, Final
    # checks), after the demonstration (5) and the map (6), neither of which needs it: a pack's seed
    # finds the demo accounts in the realm `apply --demo-analyst` imports and reads only Keycloak's
    # administrator password, which `apply` writes; the map signs in as nobody
    # (`tests/cli/test_install_steps_go_forward.py`).
    while True:
        try:
            if demo_accounts:
                ctx.step(
                    "register the sign-in",
                    [*ctx.python, "-m", "harness.register_sign_in", *ctx.named_args()],
                )
            if _keycloak_people(answers) and session is None:
                _add_keycloak_people(ctx, answers)  # D-222; on the screen, after it (`_install`)
            break
        except StepFailed as failed:
            if (
                session is None
                or _ask_after_a_failed_install(
                    ctx, session, failed, made_here, built=True, later=later
                )
                != "retry"
            ):
                raise
    lines = _closing_lines(ctx, answers, packs, demo_accounts, map_unit, map_lines)
    lines += pack_lines
    if ctx.on_screen:
        ctx.said_after = lines
        ctx.report(
            Finished(
                tuple(lines),
                ready=_ready(ctx, args, answers, demo_accounts, _not_loaded(pack_lines)),
                trust_how=tuple(trust_words(ctx.deployment, ctx.origin())),
            )
        )
    else:
        for line in lines:
            print(line)
        _end_the_codes(ctx)  # D-222's people's codes, when there was no screen; with one, after it
    return 1 if pack_lines else 0


#: The demo accounts the end screen names, and what each is for (the drawings, D-389); held to
#: `harness.realm`'s subjects by `tests/cli/test_screen_steps.py`.
DEMO_ACCOUNTS = (
    ("osprey-demo-analyst", "to work a case"),
    ("osprey-demo-admin", "to run the service"),
)


def _not_loaded(pack_lines: Sequence[str]) -> tuple[str, ...]:
    """The commands `_failed_pack_lines` gave for the packs that did not load."""
    return tuple(
        line.partition(" again with: ")[2] for line in pack_lines if " again with: " in line
    )


def _ready(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    demo_accounts: bool,
    not_loaded: tuple[str, ...] = (),
) -> Ready:
    """The end screen's facts (INS-1 point 7): the address; who to sign in as; the folder and the
    file the passwords are kept in, named and never read; whether there is a certificate to trust;
    the case the demonstration opens on; how to stop it."""
    folder = str(ctx.deployment)
    home = str(Path.home())
    if folder == home or folder.startswith(home + os.sep):
        folder = "~" + folder[len(home) :]
    starter = answers.starter
    loaded = starter is not None and all(p in answers.demo_packs for p in starter.domain.demo_packs)
    name = f" --name {ctx.target.name}" if ctx.target.named else ""
    return Ready(
        origin=ctx.origin().rstrip("/") + "/",
        accounts=DEMO_ACCOUNTS if demo_accounts else (),
        secrets_folder=folder.rstrip(os.sep) + os.sep,
        secrets_file="deployment.env",
        trust=(ctx.deployment / "pki" / "root.pem").is_file(),
        case=starter.domain.demo_case if starter is not None and loaded and not not_loaded else "",
        stop=f"ospreyflow stop{name}",
        steps=len(_install_plan(ctx, args, answers)),
        not_loaded=not_loaded,
    )


def _closing_lines(
    ctx: _Context,
    answers: Answers,
    packs: Sequence[str],
    demo_accounts: bool,
    map_unit: str,
    map_lines: list[str] | None = None,
) -> list[str]:
    """What a Lite install ends by saying, once, for the plain path (printed) and for screen 10
    (drawn): the address, the HTTPS trust words, where the sign-in is kept (never its content),
    the starter's notes and the map command. `map_lines` is what the map step said when it was
    offered (built, or failed); left out, the map command is what is left to do."""
    lines = ["", f"OspreyFlow is installed. Open it at {ctx.origin()}"]
    lines += trust_words(ctx.deployment, ctx.origin())
    if demo_accounts:
        lines.append(f"Sign in with the accounts in {ctx.deployment / 'deployment.env'}")
    else:
        lines.append(f"The sign-in details are in {ctx.deployment / 'deployment.env'}")
    if answers.starter is not None:
        missing = [p for p in answers.starter.domain.demo_packs if p not in packs]
        if missing:
            absent = ", ".join(missing)
            lines.append(f"This checkout has no {absent} demo pack, so it was not loaded.")
        if answers.starter.domain.note:
            lines.append(answers.starter.domain.note)
    name = f" --name {ctx.target.name}" if ctx.target.named else ""
    lines.append(f"Look after it with: ospreyflow status{name}, ospreyflow open{name}")
    lines += _map_command_lines(ctx, map_unit) if map_lines is None else map_lines
    return lines


def _check_map_region(args: argparse.Namespace) -> None:
    """`--map-region` is refused in words, naming the regions, before anything is installed: the
    build would refuse it too, but only after an install that had taken minutes."""
    region = args.map_region
    if region is None:
        return
    if region not in map_verbs.KNOWN_REGIONS:
        raise CommandRefused(
            f"{region!r} is not a map region OspreyFlow knows how to fetch. The regions are: "
            f"{', '.join(map_verbs.KNOWN_REGIONS)}. Nothing was installed."
        )
    if args.mode not in (None, "lite"):
        raise CommandRefused(
            "--map-region is for the Lite install. Build the map afterwards with "
            "ospreyflow map build <region>. Nothing was installed."
        )


def _region_wanted(ctx: _Context, args: argparse.Namespace) -> str | None:
    """The region named for the map, as given (`--map-region`, else the questions' answer), or None
    where there is none. Not checked: `_region_to_build` says in words what is not a region."""
    if args.map_region is not None:
        return str(args.map_region)
    region = (ctx.map_answer or "").strip()
    return None if not region or region.lower() == questions.NO_REGION else region


def _region_to_build(ctx: _Context, args: argparse.Namespace) -> str | None:
    """The region the person wants a map of after the install, or None. `--map-region` answers
    for them; `--yes`, `--config` and `--quiet` ask nothing, so build no map without it. Otherwise
    the questions have already been asked (INS-1: with the other answers, before anything is
    installed), by the typed prompts or the screen: `ctx.map_answer` holds what they decided."""
    region = _region_wanted(ctx, args)
    if region is not None and region not in map_verbs.KNOWN_REGIONS and args.map_region is None:
        print(
            f"{region!r} is not a map region OspreyFlow knows how to fetch (the regions are "
            f"{', '.join(map_verbs.KNOWN_REGIONS)}), so no map is built."
        )
        return None
    return region


def _install_plan(
    ctx: _Context, args: argparse.Namespace, answers: Answers
) -> list[install_steps.Planned]:
    """The install's steps (`install_steps`), for the screen's top lines: the demonstration's step
    is left out where none is loaded, the map's where none is wanted."""
    wanted = _region_wanted(ctx, args)
    region = wanted if wanted in map_verbs.KNOWN_REGIONS else None
    return install_steps.plan(
        demo=starters.demo_names(answers.demo_packs) or None, map_region=region
    )


def _offer_the_map(
    ctx: _Context,
    args: argparse.Namespace,
    unit: str,
    session: Session | None = None,
    made_here: bool = False,
) -> list[str] | None:
    """R207: after a successful install, the map the person asked for. None when it was declined
    (the closing lines then say the command, as they always have). Otherwise the same step
    `ospreyflow map build` performs, `_map_build`; a map that could not be built is said in words
    with the command to try again, and the install is still a success. On the screen the failure
    is put to the person first (INS-1 part 3): try it again, leave it, or stop here."""
    region = _region_to_build(ctx, args)
    if region is None:
        return None
    while True:
        try:
            _map_build(ctx, region, unit, None)
            return [f"The {region} basemap is built."]
        except (StepFailed, CommandRefused) as failed:
            why = (
                str(failed)
                if isinstance(failed, CommandRefused)
                else f"the step '{failed.step}' failed (exit {failed.code}); its output is above."
            )
            lines = [
                f"The {region} basemap was not built: {why}",
                "The install itself is done and works without a map.",
                *_map_command_lines(ctx, unit, region),
            ]
            if session is None:
                return lines
            step = (
                failed
                if isinstance(failed, StepFailed)
                else StepFailed(f"build the {region} basemap", 1)
            )
            chosen = _ask_after_a_failed_install(
                ctx, session, step, made_here, built=True, optional=True,
                later=f"ospreyflow map{_name_flag(ctx)} build {region} --unit {shlex.quote(unit)}",
            )  # fmt: skip
            if chosen == "retry":
                continue
            if chosen == "carry-on":
                return lines
            raise _StoppedHere(_step_words(ctx, "map"), map_lines=lines) from failed


def _map_command_lines(ctx: _Context, unit: str, region: str | None = None) -> list[str]:
    """R207: what is left to do for a map, as the exact command with the unit filled in. Left out
    under `--quiet`."""
    if ctx.quiet:
        return []
    # `--name` is the verb's, before `map`'s action: after it, argparse refuses it, and `map add`
    # has a `--name` of its own (item 1b; `test_printed_commands_parse.py` parses this very line).
    name = f" --name {ctx.target.name}" if ctx.target.named else ""
    if region is not None:  # a build that failed: the retry names the region asked for
        return [f"To try again, run: ospreyflow map{name} build {region} --unit {unit}"]
    return [
        # 0.7.6 item 8.10: the demo unit has spaces now, so the line is quoted as a shell reads it.
        f"To build the map, run: ospreyflow map{name} build <region> --unit {shlex.quote(unit)}",
        "(ospreyflow map build --help lists the regions.)",
    ]


def _say_the_map_command(ctx: _Context, unit: str) -> None:
    for line in _map_command_lines(ctx, unit):
        print(line)


def _fetch_map_assets(ctx: _Context) -> None:
    """R207: the install fetches the map fonts (`scripts.fetch_basemap_glyphs`, its pin and
    checksum) and planetiler (`scripts.fetch_planetiler`, the register's M9 pin) into the tiles
    folder, each by the checkout's own script. The command has no offline setting, so an install
    that cannot reach the download is told so in one line, and goes on: the fonts and the jar are
    given by hand later (section 10a). A download that is not the pinned release is refused, said
    in words, with nothing written; **the install goes on without it**, since it is a map's names
    and its builder, not the deployment, that are missing, and a failed install after the build
    would cost more than the line that says what to do. Those lines are shown under `--quiet`
    too: they change what the operator must do."""
    tiles = map_verbs.tiles_folder(ctx.config_path)
    for what, it, module, by_hand in (
        (
            "the map fonts",
            "them",
            "scripts.fetch_basemap_glyphs",
            f"run python -m scripts.fetch_basemap_glyphs --tiles-root {tiles} --from-zip "
            "<the release's zip>",
        ),
        (
            "planetiler",
            "it",
            "scripts.fetch_planetiler",
            "give its release jar to ospreyflow map build --planetiler-jar PATH",
        ),
    ):
        began = ctx.clock()
        label = f"fetch {what}"
        ctx.report(StageBegan(module, label))
        code, said = ctx.capture(
            [*ctx.python, "-m", module, "--tiles-root", str(tiles)], cwd=ctx.product
        )
        if code == 0:
            ctx.report(Output(said.rstrip()))
            ctx.report(StageEnded(module, label, ctx.clock() - began))
        else:
            # Said once, to the stream it has always gone to, and handed to the screen as the
            # stage's ending (a stage that began and never ended would sit "running" for ever).
            words, to_stderr = _map_asset_refusal(code, what, it, by_hand, said)
            print(words, file=sys.stderr if to_stderr else sys.stdout)
            ctx.report(
                StageEnded(
                    module, label, ctx.clock() - began, "skipped", said=words, screen_only=True
                )
            )


def _map_asset_refusal(
    code: int, what: str, it: str, by_hand: str, said: str = ""
) -> tuple[str, bool]:
    """What the install says of a map download that did not complete, and whether it goes to
    stderr. The install goes on without the download in every case."""
    if code == 1:
        was = "were" if it == "them" else "was"
        return (
            f"install: {what} {was} refused: the download is not the release this version "
            f"pins (its checksum differs), so nothing was written. The install goes on "
            f"without {it}; to add {it}, {by_hand}.",
            True,
        )
    if code == 2:
        return (
            f"install: {what} could not be fetched (the download could not be reached, did "
            f"not answer, or was too slow, or the tiles folder cannot be written), so it was "
            f"skipped; to add {it}, {by_hand}.",
            False,
        )
    if code == 3:
        # The review of 246b75b2a, S7: a download that ended part way is not a release that
        # differs from the pin, and is never said as one.
        whose = "the map fonts'" if it == "them" else f"{what}'s"
        return (
            f"install: {whose} download broke off before it was whole, so nothing was "
            f"written. The install goes on without {it}; to add {it}, try the install's fetch "
            f"again later, or {by_hand}.",
            True,
        )
    if code == 4:
        # C-1923 N5: an update that failed and kept old fonts aside, which only the script can
        # name the folder of; the person must move them back, so its own words are passed on.
        own = " ".join(said.split()) or f"{what} were not updated, and old ones were kept aside"
        return f"install: {own} The install goes on.", True
    return f"install: {what} could not be fetched (exit {code}); the install goes on.", True


def _add_demo_packs(
    ctx: _Context, answers: Answers, session: Session | None = None, made_here: bool = False
) -> list[str]:
    """The answers' demo packs, each into its own case, in the order given; each said as it starts
    and as it ends with its time, unless the install is `--quiet`.

    0.7.7 item 0.3: a pack that fails to load does not stop the ones after it. Each failure is
    ended as failed on the screen, and the lines this returns name every pack that did not load
    with the command that retries it (empty when all loaded); the caller says them as the install
    ends and exits 1.

    INS-1 part 3: on the screen a pack that fails is put to the person (the drawing "If a step
    fails"): try it again, leave it and carry on, or stop here (`_StoppedHere`). Typed output asks
    nothing, and carries on as before."""
    failed: list[str] = []
    happened: dict[str, str] = {}
    for index, pack in enumerate(answers.demo_packs):
        file = answers.paysim_file if pack == "paysim" else None
        label = f"load the {pack} demo pack"
        while True:
            began = ctx.clock()
            ctx.report(StageBegan(f"pack:{pack}", label))
            seen = _Seen(sys.stdout)
            try:
                with contextlib.redirect_stdout(seen):
                    demo.add_pack(
                        ctx.product, ctx.run, ctx.env, pack, file,
                        case_domains=answers.case_domains, **_pack_target(ctx),
                    )  # fmt: skip
            except StepFailed as step:
                # A failed stage ends failed (a screen would show it running for ever); the packs
                # after it still load. The step's own words, with its exit code, are said once.
                ctx.report(StageEnded(f"pack:{pack}", label, ctx.clock() - began, "failed"))
                print(f"install: {step}", file=sys.stderr)
                lines_seen = seen.seen()
                short = _memory_is_short(ctx, lines_seen)
                happened[pack] = install_steps.what_happened(
                    f"pack:{pack}", lines_seen, memory_short=short
                )
                if session is not None:
                    chosen = _ask_after_a_failed_install(
                        ctx, session, StepFailed(f"pack:{pack}", step.code), made_here,
                        built=True, optional=True,
                        later=_pack_command(ctx, answers, pack), happened=happened[pack],
                        more_in_step=index + 1 < len(answers.demo_packs),
                    )  # fmt: skip
                    if chosen == "retry":
                        continue
                    failed.append(pack)
                    if chosen != "carry-on":
                        raise _StoppedHere(
                            _step_words(ctx, "demo"),
                            _failed_pack_lines(ctx, failed, answers, happened),
                        ) from step
                    break
                failed.append(pack)
                break
            ctx.report(StageEnded(f"pack:{pack}", label, ctx.clock() - began))
            break
    return _failed_pack_lines(ctx, failed, answers, happened)


def _step_words(ctx: _Context, key: str) -> str:
    """ "step 5 of 7", for the step `key` of this install's plan (as the screen was told it)."""
    plan = ctx.plan or []
    found = next((p for p in plan if p.key == key), None)
    return f"step {found.number} of {len(plan)}" if found is not None else "this step"


def _pack_command(ctx: _Context, answers: Answers, pack: str) -> str:
    """The command that adds `pack` again on its own (the deployment's `--name` and PaySIM's file
    kept)."""
    file = f" --file {answers.paysim_file}" if pack == "paysim" and answers.paysim_file else ""
    return f"ospreyflow demo add{_name_flag(ctx)} {pack}{file}"


def _failed_pack_lines(
    ctx: _Context,
    failed: Sequence[str],
    answers: Answers,
    happened: Mapping[str, str] | None = None,
) -> list[str]:
    """What the install says of the demo packs that did not load: each one's name, what happened
    (INS-1 part 3: the failure screen's words, 0.2's where the load lost its graph store), that the
    rest of the install works, and the command that adds each again on its own."""
    if not failed:
        return []
    loaded = [p for p in answers.demo_packs if p not in failed]
    lines = ["", f"These demo packs did not load: {', '.join(failed)}."]
    if loaded:
        lines.append(f"The others did: {', '.join(loaded)}.")
    lines += [f"What happened to {pack}: {(happened or {})[pack]}." for pack in failed
              if (happened or {}).get(pack)]  # fmt: skip
    lines.append(
        "OspreyFlow is running. You can sign in now. Only the demonstration did not finish."
    )
    for pack in failed:
        lines.append(f"Try {pack} again with: {_pack_command(ctx, answers, pack)}")
    return lines


def _pack_target(ctx: _Context) -> dict[str, Any]:
    """Where a demo pack loads: the deployment, its `osprey.yaml` and the `apply` that applies it
    (for the Prison Intelligence pack's resolution check, ADR-127 Amendment 46)."""
    name = f" --name {ctx.target.name}" if ctx.target.named else ""
    return {
        "deployment_env": ctx.named_env(),
        "deployment": ctx.deployment,
        "settings": ctx.config_path,
        "apply_command": f"ospreyflow apply{name}",
    }


def _say_resolution_off(answers: Answers) -> None:
    """ADR-127 Amendment 46: said whenever the answers' packs turn post-ingest resolution off."""
    packs = sorted(set(answers.demo_packs) & set(demo.RESOLUTION_OFF_PACKS))
    if packs:
        print(
            f"Post-ingest resolution is off (components.post_ingest_resolution: false), because "
            f'{", ".join(packs)} needs it off: its live loads must not add automatic "same as" '
            "links. An analyst's own Resolve now still works (section 11 of the administration "
            "guide)."
        )


def _docker_projects(ctx: _Context) -> dict[str, list[Path]]:
    code, output = ctx.capture(
        ["docker", "compose", "ls", "--all", "--format", "json"], cwd=ctx.product
    )
    if code != 0:
        raise CommandRefused(
            "Could not ask Docker which Compose projects exist, so a new deployment's name cannot "
            "be checked. Is Docker running?"
        )
    return named.compose_projects(_services(output))


def _prepare_named(ctx: _Context, args: argparse.Namespace) -> tuple[int, ...]:
    """ADR-138 decision 2, before anything is written: the name is free (no Compose project of
    another folder has it, and no deployment is installed under it), and the deployment is given
    an address and a graph-store port nobody else has. Returns the ports the doctor checks."""
    target = ctx.target
    if (target.rendered / "compose.yaml").is_file():
        raise CommandRefused(
            f"A deployment called '{target.name}' is already installed, in {target.folder}. "
            f"Change a setting with ospreyflow apply --name {target.name}; start it with "
            f"ospreyflow start --name {target.name}. Nothing was changed."
        )
    named.refuse_a_taken_project(target.name, target.folder, _docker_projects(ctx))
    taken = named.ports_in_use(ctx.product, ctx.env)
    if args.address:
        named.check_address(args.address)
        address = args.address.rstrip("/")
        port = named._port_of(address)
        if port in taken:
            raise CommandRefused(
                f"Port {port} of {address} is already another deployment's. Give another "
                "--address, or leave it out to be given a free port."
            )
    else:
        port = named.next_free_port(named.FIRST_ADDRESS_PORT, taken, ctx.probes.port_free)
        address = named.default_address(target.name, port)
    graph = named.next_free_port(named.FIRST_GRAPH_PORT, taken | {port}, ctx.probes.port_free)
    ctx.named_install = (address, graph)
    return (port, graph)


def _write_named_config(
    ctx: _Context, args: argparse.Namespace, answers: Answers, map_unit: str | None = None
) -> None:
    """The deployment's own `osprey.yaml`, in its own folder (mode 700): the checkout's settings
    less what names the checkout's deployment and its look (`deployment`, `appearance`), with the
    answers over them, then its name, address and graph-store port."""
    text = _config_text(ctx, answers, map_unit)
    path = ctx.config_path
    if path.is_file() and path.read_text(encoding="utf-8") != text and not args.force:
        raise CommandRefused(
            f"{path} already exists and differs from what these answers make. Nothing was "
            "changed; run again with --force to replace it."
        )
    named.private_folder(ctx.target.folder)
    path.write_text(text, encoding="utf-8")
    print(f"Wrote {path}.")
    _say_resolution_off(answers)


def _apply_argv(ctx: _Context, args: argparse.Namespace) -> list[str]:
    release = None if args.build else _release_at_head(ctx)
    # Progress is asked of the apply unless the install is `--quiet`, whose argv is today's.
    progress = [] if ctx.quiet else ["--progress"]
    if release is None:
        return [*ctx.python, "-m", "harness.apply", "--build", *progress, *ctx.named_args()]
    # ADR-114 Amendment 8 point 10: a release's signed images, verified before anything starts.
    (ctx.product / ".install").mkdir(exist_ok=True)
    lock = ctx.product / ".install" / "release.lock"
    ctx.step(
        "verify the release's images",
        [*ctx.python, "-m", "harness.update", "--deployment", str(ctx.deployment),
         "--verify-install", release, "--lock-out", str(lock)],
    )  # fmt: skip
    return [
        *ctx.python, "-m", "harness.apply", "--images-from", str(lock), *progress, *ctx.named_args()
    ]  # fmt: skip


def _single_marking(answers: Answers) -> str | None:
    """A single-marking install's one marking (`markings.mode: off`), or None (D-219 question 2
    (a))."""
    if answers.markings_mode != "off":
        return None
    return (answers.marking_label or "OFFICIAL").strip() or "OFFICIAL"


def first_admin_argv(
    python: Sequence[str],
    deployment: str,
    email: str | None,
    code_file: str | None,
    clearance: str | None,
) -> list[str]:
    """`harness.first_admin`'s command: a single-marking install's first administrator at its one
    marking (D-219 question 2 (a)); otherwise at the scheme's highest, as before."""
    argv = [*python, "-m", "harness.first_admin", "--deployment", deployment]
    if email:
        argv += ["--email", email]
    if code_file is not None:
        argv += ["--code-file", code_file]
    if clearance is not None:
        argv += ["--clearance", clearance]
    return argv


#: The account a demo pack on a server with no demo accounts makes its case's Author
#: (`harness.first_admin.FIRST_ADMIN_USERNAME`, read by `scripts.seed_internal`; the CLI imports no
#: harness module, so `test_keycloak_people_install.py` keeps the two the same).
SEED_AUTHOR_USERNAME = "admin"


def _keycloak_people(answers: Answers) -> bool:
    """D-222: the install's people are made on the deployment's own Keycloak (no access-token
    sign-in, no cloud's Entra ID), each by username."""
    return bool(answers.initial_people) and not answers.access_token and not answers.cloud


def _single_marking_clearance(answers: Answers) -> list[str]:
    """`--clearance <label>` for a single-marking install's people (D-219 question 2 (a))."""
    label = _single_marking(answers)
    return [] if label is None else ["--clearance", label]


def _step_with_codes(
    ctx: _Context, name: str, argv: Sequence[str], option: str, **kwargs: Any
) -> None:
    """INS-2 part 3: a step that makes one-time codes hands them over a pipe of their own (`option`
    names its write end), never as its output: the output is what a screen keeps as its log and
    saves as install.log, and what the runner's redactor reads. The codes are held in
    `ctx.one_time_codes` until `_say_the_codes`. Where descriptors cannot be passed (not POSIX), the
    step prints them itself, as before."""
    if not _descriptors_can_be_passed():
        ctx.step(name, argv, **kwargs)
        return
    read_end, write_end = os.pipe()
    try:
        ctx.step(name, [*argv, option, str(write_end)], **kwargs)
    finally:
        os.close(write_end)
        with os.fdopen(read_end, encoding="utf-8") as channel:
            handed = channel.read()
        for line in handed.splitlines():
            username, _, code = line.partition("\t")
            if code:
                ctx.one_time_codes.append((username, code))


def _say_the_codes(ctx: _Context) -> None:
    """The one-time codes, once, on this terminal, after the work (and after any screen has gone),
    then forgotten. Printed here alone: never through the runner, its redactor or a log."""
    for line in _code_lines(ctx):
        print(line)


def _add_keycloak_people(ctx: _Context, answers: Answers) -> None:
    """D-222: `harness.keycloak_people` makes each account; each one-time code comes back over the
    install's own channel and is shown once (`_say_the_codes`). The people go in its environment,
    never on its command line."""
    people = json.dumps(list(answers.initial_people), separators=(",", ":"))
    _step_with_codes(
        ctx, "add the install's people",
        [*ctx.python, "-m", "harness.keycloak_people", "--deployment", str(ctx.deployment),
         *_single_marking_clearance(answers)],
        "--codes-fd",
        env={**os.environ, "OSPREY_INITIAL_PEOPLE": people},
    )  # fmt: skip


def _server_on_screen(args: argparse.Namespace, answers: Answers) -> bool:
    """Whether a server's install runs under the progress screen (INS-2 point 1): yes, for its one
    first administrator, whose one-time code comes back over the install's own channel and is
    shown on the end screen, on S, once (`screen_code.code_lines`), or said on this terminal once
    the screen has gone if it was never shown there. An install that names its own people (D-222)
    still says its steps in typed output, as Lite's people are made after it. Their codes no longer
    print in a step's output (they come back over `--codes-fd`, `_add_keycloak_people`), so the
    old reason, that the screen's log would hide them, no longer holds; moving that install under
    the screen is left for a later release."""
    return not _keycloak_people(answers) and args.first_admin_code_file is None


def _server_install_plan(
    ctx: _Context, args: argparse.Namespace, answers: Answers
) -> list[install_steps.Planned]:
    """A server's steps (`install_routes.SERVER`): its demonstration's only where one is loaded,
    its step 2 named by the path (a release fetched and verified, or the images built: 046 point
    1)."""
    release = not args.build and _release_at_head(ctx) is not None
    return install_routes.SERVER.plan(
        demo=starters.demo_names(answers.demo_packs) or None, map_region=None, release=release
    )


def _server_refusals(ctx: _Context, args: argparse.Namespace, answers: Answers) -> None:
    if _keycloak_people(answers) and args.first_admin_code_file is not None:
        # D-222: each person's code is shown once on the operator's terminal, never written to a
        # file (a cloud's first boot collects one first administrator's code that way).
        raise CommandRefused(
            "--first-admin-code-file is for a single first administrator; the install's people "
            "each have a one-time code shown once on this terminal. Leave it out. Nothing was "
            "installed."
        )
    if (
        _keycloak_people(answers)
        and answers.demo_packs
        and SEED_AUTHOR_USERNAME not in {p["user_id"] for p in answers.initial_people}
    ):
        # A demo pack on a server with no demo accounts makes the administrator named admin its
        # case's Author (`scripts.seed_internal`); the list replaces the first administrator. The
        # screens never reach this (046 point 3: `questions.demo_needs_admin`).
        raise CommandRefused(
            f"the demo packs make the administrator named {SEED_AUTHOR_USERNAME} their case's "
            f"Author: name an administrator {SEED_AUTHOR_USERNAME} in sign_in.initial_people, or "
            "load no demo packs. Nothing was installed."
        )


def _server_step(
    ctx: _Context,
    session: Session | None,
    name: str,
    argv: Sequence[str],
    *,
    option: str | None = None,
    **kwargs: Any,
) -> None:
    """A server's step; on the screen a failure is put to the person (try it again, or stop).
    `option` names the write end of the install's own channel for one-time codes
    (`_step_with_codes`): the codes are held in memory, never a step's line."""
    while True:
        try:
            if option is None:
                ctx.step(name, argv, **kwargs)
            else:
                _step_with_codes(ctx, name, argv, option, **kwargs)
            return
        except StepFailed as failed:
            if session is None:
                raise
            built = name != "build and start the deployment"
            later = "ospreyflow doctor" if built else ""
            chosen = _ask_after_a_failed_install(ctx, session, failed, False, built=built,
                                                 later=later)  # fmt: skip
            if chosen != "retry":
                raise


def _server_steps(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    map_unit: str,
    session: Session | None = None,
) -> tuple[list[str], list[Check]]:
    """A server's install after its checks: write, build and start, sign-in, the first
    administrator (or the install's people), a demonstration, and the final checks. Returns what
    the packs that did not load left to say, and the final checks."""
    if ctx.answers_to_save is not None:
        _save_answers(ctx, ctx.answers_to_save, args.force)
    _write_config(ctx, answers, args.force, map_unit)
    _fetch_map_assets(ctx)
    _server_step(ctx, session, "build and start the deployment", _apply_argv(ctx, args))
    # ADR-114 Amendment 16: the identity provider's settings beyond its realm import, with no demo
    # account.
    _server_step(
        ctx, session, "configure the sign-in",
        [*ctx.python, "-m", "harness.register_sign_in", "--profile", "small", "--no-demo-accounts"],
    )  # fmt: skip
    if _keycloak_people(answers):
        # D-222: the install's people replace the single first administrator.
        _add_keycloak_people(ctx, answers)
    else:
        given = args.first_admin_code_file
        admin = first_admin_argv(
            ctx.python,
            str(ctx.deployment),
            answers.cloud.get("admin_email") or answers.admin_email,
            None if given is None else str(given),
            _single_marking(answers),
        )
        if args.first_admin_code_file is None:
            # INS-2 part 3: over the install's own channel, said once at the end.
            _server_step(ctx, session, "make the first administrator", admin, option="--code-fd")
        else:
            # The cloud's first boot: the code goes to the file it hands to the secret store.
            _server_step(ctx, session, "make the first administrator", admin)
    # As Lite's, once the stack and the first administrator exist: with no demo accounts the
    # administrator is each case's Author (as found on the first server, 4 November 2026, when the
    # answer was accepted here and never loaded).
    pack_lines = _add_demo_packs(ctx, answers, session)
    plan = server_plan(answers)
    final: list[Check] = []
    if plan is not None:
        # INS-2 point 1, the last step: cheap, and said in words (what it checked).
        with ctx.stage("final checks") as said:
            final = final_server_checks(ctx.probes, ctx.product, plan)
            said["failed"] = not all(c.ok for c in final)
    return pack_lines, final


def _final_words(final: Sequence[Check]) -> list[str]:
    """What the final checks found, in one line each: "Final checks: …"."""
    return [
        f"Final checks: {check.says[:1].lower()}{check.says[1:]}"
        + (f" {check.fix}" if (not check.ok or check.warn) and check.fix else "")
        for check in final
    ]


def _server_closing_lines(ctx: _Context, answers: Answers, map_unit: str) -> list[str]:
    """What a server's install ends by saying, in typed output and after its screen."""
    lines = ["", f"OspreyFlow is installed. It answers at {public_origin(ctx.product)}"]
    plan = server_plan(answers)
    if plan is not None:
        lines.append(
            f"In the organisation's DNS, point {', '.join(plan.names)} at this server. Port "
            f"{plan.port} is the only one other machines reach; who may reach it is set in front "
            "of the server (its firewall or security group), not with ufw."
        )
        if plan.organisation:
            redirect, logout = plan.organisation_uris
            lines.append(
                "For sign-in through the organisation, its identity team registers OspreyFlow's "
                f"application with the redirect URI {redirect} and the post-logout redirect URI "
                f"{logout}, assigned to the people who may sign in. A person signing in that way "
                "has no role until an administrator grants one in Admin, People."
            )
            if plan.organisation.get("trust_email") == "true":
                # ADR-114 Amendment 33, "Step 33": said again as the install ends.
                lines.append(TRUST_EMAIL_WARNING)
    return lines + _map_command_lines(ctx, map_unit)


def _install_on_server(ctx: _Context, args: argparse.Namespace, answers: Answers) -> int:
    """A Small server's install, run by its first boot (ADR-114 Amendment 10 points 1 and 4): onto
    the managed services, with no demo accounts — its first administrator signs in by a one-time
    code, which goes to `--first-admin-code-file` for the first boot to hand to the secret store.

    Or run by hand on a server of your own (Amendment 33): the same steps, every store in a
    container; without `--first-admin-code-file` the code is printed once, on this terminal. Its
    steps are said as they come (`StepsPlanned`, reported with its checks); on the screen,
    `_install_on_server_screen`."""
    _server_refusals(ctx, args, answers)
    if answers.memory_gib == "auto":
        answers = dataclasses.replace(answers, memory_gib=_measured_memory_gib(ctx))
    map_unit = map_verbs.default_unit(answers.demo_packs, False)  # no demo accounts on a server
    pack_lines, final = _server_steps(ctx, args, answers, map_unit)
    for line in [*_final_words(final), *_server_closing_lines(ctx, answers, map_unit)]:
        print(line)
    for line in pack_lines:
        print(line)
    _end_the_codes(ctx)  # INS-2 part 3: each person's one-time code, once, after the rest
    return 1 if pack_lines or not all(c.ok for c in final) else 0


def _install_on_server_screen(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    plan: list[install_steps.Planned],
    checked_in: float,
) -> int:
    """A server's install under the progress screen (INS-2): the same steps as typed, drawn from
    the server's table, ending on the server's end screen. The one-time code comes back over the
    install's own channel (`_step_with_codes`, seat 1's INS-2 part 3), never through the screen,
    its log or `install.log`, and is said once on this terminal after the screen has gone
    (`_say_the_codes`), then forgotten. The end screen shows it on S, once (`_end_codes`,
    `screen_code.code_lines`); a code shown there is not said again, and one never shown is said
    on this terminal after the screen, once."""
    _server_refusals(ctx, args, answers)
    if answers.memory_gib == "auto":
        answers = dataclasses.replace(answers, memory_gib=_measured_memory_gib(ctx))
    map_unit = map_verbs.default_unit(answers.demo_packs, False)

    def work(session: Session) -> int:
        before = ctx.reporter
        ctx.reporter, ctx.on_screen = session.report, True
        ctx.report(StepsPlanned(tuple(plan), "server"))
        session.set_plan(plan)
        ctx.stage_after("check this server", checked_in)
        try:
            pack_lines, final = _server_steps(ctx, args, answers, map_unit, session)
            lines = [*_final_words(final), *_server_closing_lines(ctx, answers, map_unit)]
            ctx.said_after = [*lines, *pack_lines]
            ctx.report(Finished(tuple(lines), ready=_server_ready(ctx, answers, plan, final)))
            return 1 if pack_lines or not all(c.ok for c in final) else 0
        finally:
            ctx.reporter, ctx.on_screen = before, False

    try:
        code = ctx.progress(work, log_path=ctx.product / "install.log")
    finally:
        for line in ctx.said_after:
            print(line)
        ctx.said_after = []
        _end_the_codes(ctx)  # one shown or forgotten there is dropped; one never shown is said once
    return code


def _end_codes(ctx: _Context) -> object | None:
    """The install's one-time codes for the end screen (`screen_code.OneTimeCodes`: S shows them,
    once; Enter forgets them), or None where there are none or the screen cannot draw them."""
    if not ctx.one_time_codes:
        return None
    from . import screen_code

    held = screen_code.OneTimeCodes(ctx.one_time_codes)
    ctx.end_codes = held
    return held


def _server_ready(
    ctx: _Context,
    answers: Answers,
    plan: Sequence[install_steps.Planned],
    final: Sequence[Check],
) -> ServerReady:
    """The server's end screen's facts (INS-2 point 8): its address, who signs in, its names and
    port for the network team, whether sign-in joins by email."""
    server = server_plan(answers)
    names = tuple(server.names) if server is not None else ()
    joins = bool(server and server.organisation and server.organisation.get("trust_email"))
    return ServerReady(
        origin=public_origin(ctx.product).rstrip("/"),
        names=names,
        port=server.port if server is not None else 443,
        sign_in_as=SEED_AUTHOR_USERNAME,
        steps=len(plan),
        joins_by_email=joins,
        codes=_end_codes(ctx),
        final=tuple(_final_words(final)),
    )



def _measured_memory_gib(ctx: _Context) -> int:
    """ADR-114 Amendment 33 decision 6: the memory Docker reports, in whole GiB, measured once, at
    install, and written to `resources.memory_gib`; the render then reads the number, never the
    machine."""
    info = ctx.probes.docker_info() or {}
    total = info.get("MemTotal")
    if not isinstance(total, int | float) or total <= 0:
        raise CommandRefused(
            "server.memory_gib is auto, and Docker did not say how much memory it has. Give the "
            "number of GiB instead (for example memory_gib: 64). Nothing was installed."
        )
    gibibytes = int(total // 2**30)
    print(
        f"The stores are sized to {gibibytes} GiB of memory, as Docker reports it "
        "(resources.memory_gib in osprey.yaml; change it and run ospreyflow apply to resize)."
    )
    return gibibytes


def _install_on_cluster(
    ctx: _Context,
    args: argparse.Namespace,
    answers: Answers,
    env: Mapping[str, str] | None = None,
) -> int:
    """Enterprise (ADR-114 Amendment 16): onto the cluster `kubectl` reaches, from this machine —
    the chart, its Secret, the identity provider and the first administrator. `env` carries what
    a cluster built here hands on (Amendment 19): its kubeconfig and the managed services'
    secrets."""
    _write_config(ctx, answers, args.force)
    step = [*ctx.python, "-m", "harness.cluster_install", "--config",
            str(ctx.product / "osprey.yaml")]  # fmt: skip
    if answers.cloud.get("admin_email"):
        step += ["--email", answers.cloud["admin_email"]]
    for extra in args.chart_values:
        step += ["--values", str(extra)]
    # INS-2 part 3, for the cluster too (seat 1's 060): the first administrator's code over the
    # install's own channel, never a line of the step's output, which a screen keeps as its log.
    _step_with_codes(ctx, "install onto the cluster", step, "--code-fd", env=dict(env or {}))
    # INS-2 point 1, the cluster's last step: every pod of the install's namespace ready, as
    # Kubernetes itself says (`kubectl wait`), within ten minutes. Nothing else is asked of it.
    namespace = answers.cluster.get("namespace", "ospreyflow")
    ctx.step(
        "final checks",
        ["kubectl", "wait", "--for=condition=Ready", "pods", "--all", "--namespace", namespace,
         "--timeout=600s"],
        # The cluster's address alone: the managed services' secrets are the install's only.
        env={k: v for k, v in (env or {}).items() if k == "KUBECONFIG"},
    )  # fmt: skip
    print(f"Final checks: every pod in the namespace {namespace} is ready.")
    if not ctx.on_screen:
        _end_the_codes(ctx)  # under the screen, once the screen has gone
    return 0


_RELEASE_TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")


def _release_at_head(ctx: _Context) -> str | None:
    """The release the checkout sits on (its newest `vX.Y.Z` tag at HEAD), or None to build."""
    code, said = ctx.capture(
        ["git", "-C", str(ctx.product), "tag", "--points-at", "HEAD"], cwd=ctx.product
    )
    tags = (
        [t.strip() for t in said.splitlines() if _RELEASE_TAG.match(t.strip())] if code == 0 else []
    )
    if not tags:
        return None
    return max(tags, key=lambda t: tuple(int(p) for p in _RELEASE_TAG.match(t).groups()))  # type: ignore[union-attr]


def _start(args: argparse.Namespace, ctx: _Context) -> int:
    directory = ctx.deployed()
    if args.build:
        # Refresh reads deployment.env alone (ADR-114 Am 39 decision 2); a value this shell sets
        # empty, which Compose takes over the file's, is refused here, before refresh moves anything
        # (my own lane review of the round, item 5).
        emptied = [name for name in unset_required(directory) if name in os.environ]
        if emptied:
            raise CommandRefused(locked_out(directory, emptied))
        ctx.step(
            "rebuild from the checkout",
            [*ctx.python, "-m", "scripts.refresh"],
            env=ctx.named_env(),
        )
    else:
        up = [*_compose_of(directory), "up", "-d", "--wait"]  # refused before any step runs
        _uploads_ready(ctx, directory)
        _stores_named(ctx, directory)
        ctx.step("start the deployment", up)
    return 0


def _uploads_ready(ctx: _Context, directory: Path) -> None:
    """ADR-114 Amendment 33, "as found on the first server": the Ingest Studio's upload folder the
    Conduit's to write before `up` (`harness.ingest_uploads`, which says why when it cannot)."""
    ctx.step(
        "prepare the upload folder",
        [*ctx.python, "-m", "harness.ingest_uploads", str(directory / "compose.yaml")],
    )


def _stores_named(ctx: _Context, directory: Path) -> None:
    """ADR-114 Amendment 35: a deployment whose stores' data is not yet in their named volumes has
    it moved there once, before `up` (`harness.store_volumes`, which says why when it cannot; the
    stores are then never started on empty named volumes beside their data)."""
    ctx.step(
        "move the stores' data to named volumes",
        [*ctx.python, "-m", "harness.store_volumes", str(directory / "compose.yaml")],
    )


def _apply_settings(ctx: _Context, *, edited: str | None = None) -> int:
    """ADR-137 decision 1: the harness's own `--reapply` — the same rendering an install does, with
    every secret kept and only the services whose files changed started again. No install step is
    run. A newly enabled provider's key comes from `OSPREY_MODEL_KEY_<NAME>` in this terminal, which
    the harness inherits, or the harness asks for it at a hidden prompt.

    ADR-135 Amendment 1 decision 4: a GPU asked for is checked first, and nothing is changed if it
    is not ready. `edited` says what a command wrote to `osprey.yaml` before calling this (ADR-114
    Amendment 51), so a refusal says that, never "Nothing was changed"."""
    directory = ctx.deployed()
    plan = gpu_plan(yaml.safe_load(ctx.config_path.read_text(encoding="utf-8")) or {})
    if plan is not None and not _print_checks(gpu_checks(ctx.probes, plan)):
        if edited is not None:
            print(f"{edited}; the apply did not run. Fix the above and run ospreyflow apply again.")
        else:
            print("Nothing was changed. Fix the above and run ospreyflow apply again.")
        return 1
    ctx.step(
        "apply the changed settings",
        [*ctx.python, "-m", "harness.apply", "--reapply",
         "--config", str(ctx.config_path), "--out-root", str(directory.parent)],
    )  # fmt: skip
    print(f"The settings in {ctx.config_path} are applied.")
    return 0


def _repair_sign_in(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-114 Amendment 22: the deployment's sign-in registered again, for its own profile."""
    step = [*ctx.python, "-m", "harness.register_sign_in", "--profile", ctx.deployed().name,
            *ctx.named_args()]  # fmt: skip
    if args.no_demo_accounts:
        step.append("--no-demo-accounts")
    ctx.step("register the sign-in", step)
    print("The sign-in is registered. Sign in again in the browser.")
    return 0


def _compose_of(directory: Path) -> list[str]:
    """`compose(directory)` for a verb acting on the deployment, **refused in words when Compose
    cannot read its compose file** (a required value nowhere: the v0.5.0 rehearsal's lockout), so
    no verb fails in Compose's words or none (CARRIES; the lane review of the carries, item 12).
    `doctor` keeps the bare `compose`: it must run on such a deployment to say what is wrong."""
    _refuse_if_locked_out(directory)
    return compose(directory)


def _refuse_if_locked_out(directory: Path) -> None:
    """Refused in words when Compose cannot read the deployment's compose file: for every verb that
    acts on it, through `_compose_of` or a harness module that asks Compose in its own child
    (`backup`, `restore`, `update`, `demo add`, `repair-sign-in`; the orchestrator's review of
    c5209b1, item 6). `start --build` hands to refresh, which refuses such a file in its own words.
    Nothing installed, nothing refused here: each verb says that in its own words."""
    if (directory / "compose.yaml").is_file():
        missing = unset_required(directory)
        if missing:
            raise CommandRefused(locked_out(directory, missing))


def _stop_by_label(ctx: _Context, folder: Path) -> None:
    """A deployment's containers stopped by its Compose project's label, which needs no compose
    file: how `switch` stops another deployment that Compose cannot read."""
    label = f"label=com.docker.compose.project={compose_env_project(folder)}"
    code, out = ctx.capture(["docker", "ps", "-q", "--filter", label], cwd=ctx.product)
    ids = out.split() if code == 0 else []
    if ids:
        ctx.step(f"stop {folder.name}'s containers", ["docker", "stop", *ids])


def _stop(ctx: _Context) -> int:
    directory = ctx.deployed()
    ctx.step("stop the deployment", [*_compose_of(directory), "stop"])
    return 0


def _deployments(ctx: _Context) -> list[tuple[str, bool, Path]] | None:
    """This machine's OspreyFlow deployments, as Docker's own Compose labels name them: `(project,
    running, rendered folder)` for each project whose compose file is a product's
    `deploy/generated/<name>/compose.yaml` (ADR-132 Amendment 3). Any other project is left out, so
    it is never stopped. `None` when Docker cannot be asked."""
    code, output = ctx.capture(
        ["docker", "compose", "ls", "--all", "--format", "json"], cwd=ctx.product
    )
    if code != 0:
        return None
    found: list[tuple[str, bool, Path]] = []
    root = named.deployments_root(ctx.env).resolve()
    for row in _services(output):
        for config in str(row.get("ConfigFiles", "")).split(","):
            compose_file = Path(config.strip())
            folder = compose_file.parent
            if compose_file.name == "compose.yaml" and folder.resolve().parent == root:
                # ADR-138: a deployment kept by name under ~/.ospreyflow/deployments/.
                if (folder / "osprey.yaml").is_file():
                    running = "running" in str(row.get("Status", ""))
                    found.append((str(row.get("Name", "")), running, folder))
                continue
            if compose_file.name != "compose.yaml" or folder.parent.name != "generated":
                continue
            if folder.parent.parent.name != "deploy":
                continue
            if not (folder.parents[2] / "osprey.yaml").is_file():
                continue
            running = "running" in str(row.get("Status", ""))
            found.append((str(row.get("Name", "")), running, folder))
    return found


def _switch(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-132 Amendment 3: one deployment running at a time on a machine with room for one. Stops
    every other OspreyFlow deployment that is running (with its own env file), then starts and
    opens this one. `--list` only says what there is."""
    own = ctx.deployed().resolve()
    deployments = _deployments(ctx)
    if deployments is None:
        print(
            "Could not ask Docker about this machine's deployments. Is Docker running?",
            file=sys.stderr,
        )
        return 1
    if args.list:
        for name, running, folder in deployments:
            state = "running" if running else "stopped"
            if folder.resolve() == own:
                print(f"{name}: {state} (this one)")
                continue
            if (folder / "osprey.yaml").is_file() and folder.resolve().parent == (
                named.deployments_root(ctx.env).resolve()
            ):
                address = named.address_of(folder / "osprey.yaml")
                print(f"{name}: {state} \u2014 {folder} \u2014 {address}")
                continue
            product = folder.parents[2]
            print(f"{name}: {state} \u2014 {product} \u2014 {public_origin(product)}")
        return 0
    # This one's own compose file first: refused before any other deployment is stopped for it.
    up = [*_compose_of(ctx.deployed()), "up", "-d", "--wait"]
    for name, running, folder in deployments:
        if running and folder.resolve() != own:
            print(f"Stopping {name}, so this one has the machine to itself.")
            try:
                ctx.step(f"stop {name}", [*_compose_of(folder), "stop"])
            except CommandRefused:
                _stop_by_label(ctx, folder)
    _uploads_ready(ctx, ctx.deployed())
    _stores_named(ctx, ctx.deployed())
    ctx.step("start the deployment", up)
    named.remember(ctx.env, ctx.target.name)
    address = ctx.origin()
    ctx.open_url(address)
    print(f"Opening {address}")
    return 0


def _list_deployments(ctx: _Context) -> int:
    """ADR-138 decision 2: every deployment this command knows — the checkout's own as `default`,
    each one kept by name — with its starter, address and whether it is running. Changes nothing."""
    code, output = ctx.capture(
        ["docker", "compose", "ls", "--all", "--format", "json"], cwd=ctx.product
    )
    projects = _services(output) if code == 0 else []
    running: dict[Path, bool] = {}
    for row in projects:
        for config in str(row.get("ConfigFiles", "")).split(","):
            if config.strip():
                running[Path(config.strip()).resolve()] = "running" in str(row.get("Status", ""))
    targets = [named.default_target(ctx.product)]
    targets += [named.named_target(ctx.env, n) for n in named.named(ctx.env)]
    chosen = ctx.target.name
    for target in targets:
        compose_file = target.rendered / "compose.yaml"
        if not compose_file.is_file():
            state = "not installed" if target.named else None
            if state is None:
                continue  # the checkout has no deployment of its own
        elif code != 0:
            state = "state unknown (Docker did not answer)"
        else:
            state = "running" if running.get(compose_file.resolve()) else "stopped"
        starter = named.starter_of(target.config_path) or "no starter"
        here = " (the one commands act on)" if target.name == chosen else ""
        print(f"{target.name}: {starter}, {target.origin()}, {state}{here}")
        print(f"  {target.folder}")
    if code != 0:
        print("Docker did not answer, so whether each is running is not known.", file=sys.stderr)
    return 0


def _services(text: str) -> list[dict[str, Any]]:
    stripped = text.strip()
    if not stripped:
        return []
    if stripped.startswith("["):  # older Compose prints one array
        loaded = json.loads(stripped)
        return [row for row in loaded if isinstance(row, dict)]
    return [json.loads(line) for line in stripped.splitlines() if line.strip()]


def _status(ctx: _Context) -> int:
    directory = ctx.deployed()
    try:
        _compose_of(directory)
    except CommandRefused as refused:
        print(str(refused), file=sys.stderr)  # not "Is Docker running?": Compose cannot read it
        return 1
    code, output = ctx.capture(
        [*_compose_of(directory), "ps", "--all", "--format", "json"], cwd=ctx.product
    )
    if code != 0:
        print("Could not ask Docker about the deployment. Is Docker running?", file=sys.stderr)
        return 1
    try:
        rows = _services(output)
    except ValueError:
        print("Docker answered in a form this command does not understand.", file=sys.stderr)
        return 1
    if not rows:
        print("Nothing is running. Start it with ospreyflow start.")
        return 1
    one_shots = _one_shot_steps(directory)
    healthy = True
    for row in sorted(rows, key=lambda r: str(r.get("Service", ""))):
        service = str(row.get("Service", "?"))
        state, health = str(row.get("State", "unknown")), str(row.get("Health") or "")
        if service in one_shots and state == "exited":
            # A step that runs once and exits (Keycloak's database, a model download).
            code = row.get("ExitCode")
            print(f"{service}: finished" if code == 0 else f"{service}: exited (code {code})")
            healthy &= code == 0
            continue
        print(f"{service}: {state}" + (f", {health}" if health else ""))
        healthy &= state == "running" and health in ("", "healthy")
    conduit = [r for r in rows if str(r.get("Service")) == "api"]
    if conduit and str(conduit[0].get("State")) == "running":
        sentence = _appearance_sentence(ctx, directory)
        if sentence is not None:
            print(sentence)
    return 0 if healthy else 1


def _one_shot_steps(directory: Path) -> set[str]:
    """The services the deployment runs once (`restart: "no"`), read from its compose file."""
    try:
        services = yaml.safe_load((directory / "compose.yaml").read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return set()
    return {
        name for name, service in (services.get("services") or {}).items()
        if isinstance(service, dict) and str(service.get("restart")) in ("no", "False")
    }  # fmt: skip


def _logs(args: argparse.Namespace, ctx: _Context) -> int:
    argv = [*_compose_of(ctx.deployed()), "logs"]
    if args.follow:
        argv.append("--follow")
    argv += ["--tail", str(args.tail)]
    if args.service:
        argv.append(args.service)
    return ctx.run(argv, cwd=ctx.product)


def _compose_down(ctx: _Context, keep_data: bool) -> None:
    ctx.step(
        "remove the deployment",
        [*_compose_of(ctx.deployment), "down", *([] if keep_data else ["-v"])],
    )


def _uninstall_command(ctx: _Context) -> str:
    if ctx.target.named:
        return f"ospreyflow uninstall --name {ctx.target.name} --yes"
    return "ospreyflow uninstall --yes"


def _left_words(ctx: _Context) -> str:
    """Why a folder is not removed, for a folder that was there before this run."""
    return (
        f"{ctx.target.folder} existed before this run, so it was left. "
        f"To remove it: {_uninstall_command(ctx)}"
    )


def _remove_failed_install(ctx: _Context, say: Callable[[str], None]) -> str | None:
    """The one way a failed install's folder is removed, for plain `--yes` and for the screen:
    `named.remove_deployment`, which refuses a folder holding anything an install did not make.
    None when it was removed, else its refusal in its own words (nothing is removed then)."""
    try:
        named.remove_deployment(
            ctx.target, keep_data=False, down=lambda keep: _compose_down(ctx, keep), say=say
        )
    except named.HoldsWhatAnInstallDidNotMake as holds:
        # The owner's words (23 December 2026); the folder's path and the whole refusal go to
        # install.log, and the path is said beside the words where it fits.
        ctx.refusal_folder = str(holds.folder)
        ctx.report(Output(f"install: {holds}"))
        return holds.install_words()
    except (CommandRefused, StepFailed) as left:
        return str(left)
    return None


def _after_a_failed_install(ctx: _Context, args: argparse.Namespace, made_here: bool) -> None:
    """0.7.5 item 9b: a named install that failed leaves a half-made folder, which the next
    install of the name refuses. With `--yes` (nothing is asked) the folder **this run made** is
    removed, in words; a folder that existed before the run is never removed by it. Without
    `--yes` the exact command is printed and nothing is removed."""
    command = _uninstall_command(ctx)
    if not args.yes:
        print(f"The install failed. To remove what it made, run:\n  {command}")
        return
    if not made_here:
        print(f"The install failed. {_left_words(ctx)}")
        return
    left = _remove_failed_install(ctx, print)
    if left is not None:
        print(
            "The install failed, and what it made could not be removed: "
            f"{left} To remove it: {command}"
        )
        return
    print("The install failed, so the half-made deployment was removed: this run made it.")


def _ask_after_a_failed_install(
    ctx: _Context,
    session: Session,
    failed: StepFailed,
    made_here: bool,
    *,
    built: bool = False,
    optional: bool = False,
    later: str = "",
    happened: str = "",
    more_in_step: bool = False,
) -> str:
    """The failure screen (ruling 7.2: the screen asks; INS-1 part 3: as drawn, "If a step fails").
    Answers "retry" (the caller runs the step again, not the install), "carry-on" (an `optional`
    step, a demonstration or the map, is left) or "keep" (stop here, keeping what works: said
    once the screen has gone, with the exact command). Remove goes through the same
    `_remove_failed_install` as `--yes`, and only for a folder this run made; a refusal is shown in
    its own words and nothing is removed. Raises `_Retry` once the folder is gone."""
    command = _uninstall_command(ctx)
    removable = ctx.target.named and made_here and not built
    if built:
        why = (
            "The deployment was built and started; only a step after that failed, so it is not "
            f"removed. To remove it anyway: {command}"
        )
    elif ctx.target.named and not made_here:
        why = _left_words(ctx)
    elif not ctx.target.named:
        why = (
            "This is the checkout's own deployment: its files are the checkout's, so the install "
            f"never removes them. To stop it: {command}"
        )
    else:
        why = ""
    refusal = ""
    session.report(Failed(failed.step, failed.code, command))
    while True:
        choices = ("retry", "carry-on", "keep") if optional else (
            "retry", *(("remove",) if removable else ()), "keep"
        )  # fmt: skip
        ask = FailureAsk(
            stage=failed.step, code=failed.code, last_lines=(), command=command,
            can_remove=removable, why_not=why, refusal=refusal, choices=choices,
            happened=happened, later=later, more_in_step=more_in_step,
            refusal_folder=ctx.refusal_folder if refusal else "",
        )  # fmt: skip
        chosen = session.ask_after_failure(ask)
        if chosen in ("retry", "carry-on"):
            return chosen
        if chosen != "remove":
            if optional:
                return "keep"
            if refusal:
                ctx.said_after.append(
                    "The install failed, and what it made could not be removed: "
                    f"{refusal}{f' ({ctx.refusal_folder})' if ctx.refusal_folder else ''} "
                    f"To remove it: {command}"
                )
            elif removable:
                ctx.said_after.append(
                    f"The install failed. To remove what it made, run:\n  {command}"
                )
            else:
                ctx.said_after.append(f"The install failed. {why}")
            return "keep"
        said: list[str] = []
        left = _remove_failed_install(ctx, said.append)
        if left is None:
            raise _Retry(said)
        refusal, removable, why = left, False, "It was not removed."


def _uninstall(args: argparse.Namespace, ctx: _Context) -> int:
    ctx.deployed()
    kept = "Your checkout, osprey.yaml and your own folders are never touched."
    if args.keep_data:
        what = f"This removes the OspreyFlow containers; the stored data volumes are kept. {kept}"
    else:
        what = (
            "This removes the OspreyFlow containers and the stored data volumes (cases, "
            f"accounts, search indexes). {kept}"
        )
    if not args.yes and not _yes(ctx.ask(f"{what} Continue? [y/N]", "n")):
        print("Nothing was removed.")
        return 1
    if ctx.target.named:
        named.remove_deployment(
            ctx.target,
            keep_data=args.keep_data,
            down=lambda keep: _compose_down(ctx, keep),
            say=print,
        )
        return 0
    _compose_down(ctx, args.keep_data)
    print(
        "Removed the containers"
        + ("; the data volumes are kept." if args.keep_data else " and the data volumes.")
    )
    return 0


def _map_build(ctx: _Context, region: str, unit: str, jar: Path | None) -> None:
    """The one `map build`: `ospreyflow map build` and the install's "Build the basemap now?" both
    run this, so the two cannot differ (Amendment 53 decision 3)."""
    directory = ctx.deployed()
    in_conduit = [*_compose_of(directory), "exec", "-T", "api", *map_verbs.MAP_PATH]
    who = f"cli:{getpass.getuser()}"
    tiles = map_verbs.tiles_folder(ctx.config_path)
    if jar is not None:
        placed = map_verbs.place_jar(jar, tiles)
        print(f"The map builder is in the tiles folder: {placed}")
    # Item 1b (R218): the Conduit stays off the internet. Everything the build reads is
    # fetched here, on the deployment's machine, and checked as the licence register records
    # it (`scripts.fetch_map_sources`); the Conduit builds from those files alone.
    sources = tiles / "sources"
    print(
        f"The {region} map's sources are fetched on this machine into {sources}: the "
        "region's extract and planetiler's three sources, each checked before it is kept."
    )
    fetch = [*ctx.python, "-m", "scripts.fetch_map_sources", "--tiles-root", str(tiles),
             "--region", region]  # fmt: skip
    code = ctx.run(fetch, cwd=ctx.product)
    if code != 0:
        why = {
            1: "a file was not the one the licence register records (said above)",
            2: "a download could not be reached, did not answer, or was too slow",
            3: "a download broke off before it was whole",
        }.get(code, f"the fetch failed (exit {code})")
        raise CommandRefused(
            f"The {region} map's sources could not be fetched: {why}. Nothing was "
            "written and nothing was built; run the command again when the network allows."
        )
    print(
        f"The {region} basemap is built by the Conduit, in its container, from those "
        "files: it runs planetiler, with its own downloads off, and loads the place names."
    )
    ctx.step(
        f"build the {region} basemap",
        [*in_conduit, "build", region, "--by", who, "--unit", unit],
    )


def _map(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-147 decision 6: through the Conduit's own *Maps* code inside its container, so the
    command line and *Admin › Maps* are one code with one audit (`cli/ospreyflow/maps.py`)."""
    directory = ctx.deployed()
    in_conduit = [*_compose_of(directory), "exec", "-T", "api", *map_verbs.MAP_PATH]
    who = f"cli:{getpass.getuser()}"
    if args.action == "list":
        code, out = ctx.capture([*in_conduit, "list"])
        print(out, end="")
        return code
    if args.action == "build":
        # R207: an explicit --unit wins; else the unit the install recorded; never a guess.
        unit = args.unit or map_verbs.recorded_unit(ctx.config_path)
        if not unit:
            raise CommandRefused(
                "This deployment records no unit for its map (an install made before it was "
                "recorded), so say which: ospreyflow map build <region> --unit UNIT, a unit that "
                "holds a case or a dataset."
            )
        _map_build(ctx, args.region, unit, args.planetiler_jar)
        return 0
    if args.action == "key":
        # The key goes by name in the Docker client's environment (`-e`), never an argument, and
        # is never printed (the owner's key rules; WP part A, M1c).
        key = ctx.env.get("OSPREY_MAP_KEY") or ctx.ask_secret(f"The key for {args.provider}: ")
        if not key:
            print("No key was given; nothing was changed.", file=sys.stderr)
            return 1
        given = map_verbs.KEY_GIVEN
        compose = [*_compose_of(directory), "exec", "-T", "-e", given, "api", *map_verbs.MAP_PATH]
        ctx.step(
            f"hand the key for {args.provider} to the Conduit",
            [*compose, "key", args.provider, "--by", who],
            env={given: key},
        )
        print(f"The key for {args.provider} is set. It is never shown again.")
        return 0
    if args.action == "remove-key":
        ctx.step(
            f"remove the key for {args.provider}",
            [*in_conduit, "remove-key", args.provider, "--by", who],
        )
        return 0
    if args.action == "add":
        ctx.step(
            f"check and add {args.file}",
            [*in_conduit, "add", args.file, "--label", args.name, "--credit", args.credit,
             "--licence", args.licence, "--by", who],
        )  # fmt: skip
        return 0
    ctx.step(f"{args.action} the maps", [*in_conduit, args.action, "--by", who])
    return 0


#: The Conduit's *Themes* code, run inside its container (ADR-152 Amendment 6 point 10).
APPEARANCE_PATH = ("python", "-m", "services.api.appearance_admin")


def _appearance(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-152 Amendment 6 point 10: through the Conduit's own *Themes* code inside its container,
    so the command line and *Admin › Themes* are one code with one audit."""
    in_conduit = [*_compose_of(ctx.deployed()), "exec", "-T", "api", *APPEARANCE_PATH]
    if args.action == "show":
        code, out = ctx.capture([*in_conduit, "show"])
        print(out, end="")
        return code
    ctx.step(
        "put osprey.yaml's appearance back in force",
        [*in_conduit, "reset", "--by", getpass.getuser()],
    )
    return 0


#: The Conduit's *Sign-in and access* code, run inside its container (ADR-148 Amendment 24).
ACCESS_SOURCES_PATH = ("python", "-m", "services.api.access_sources_admin")
#: D-216: `ospreyflow people`, run in the Conduit's container (`services.api.people_admin`).
PEOPLE_ADMIN_PATH = ("python", "-m", "services.api.people_admin")


def _people(args: argparse.Namespace, ctx: _Context) -> int:
    """D-216 (hand-off 059 point 4): `people add-admin` and `people list-admins` through the
    Conduit's own code in its container, the command's audit line recorded as
    `command-line:<who ran it>`. A refusal is printed by the Conduit's code and is this command's
    exit status. The user ID is handed on, never printed here."""
    in_conduit = [*_compose_of(ctx.deployed()), "exec", "-T", "api", *PEOPLE_ADMIN_PATH]
    if args.people_verb == "list-admins":
        code, out = ctx.capture([*in_conduit, "list-admins"])
        print(out, end="")
        return code
    handed = ["add-admin", args.user_id, "--by", getpass.getuser()]
    if args.unit:
        handed += ["--unit", args.unit]
    return ctx.run([*in_conduit, *handed], cwd=ctx.product)


def _admin(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-148 Amendment 24 (dfl 023 and 024): through the Conduit's own *Sign-in and access* code
    inside its container, so the command line and the page make one set of checks and write one
    audit line, the command's recorded as `command-line:<who ran it>`. A refusal is printed by the
    Conduit's code, in the page's words, and is this command's exit status."""
    in_conduit = [*_compose_of(ctx.deployed()), "exec", "-T", "api", *ACCESS_SOURCES_PATH]
    if args.action == "show":
        code, out = ctx.capture([*in_conduit, "show"])
        print(out, end="")
        return code
    handed = ["set", "--by", getpass.getuser()]
    if args.field:
        handed += ["--field", args.field]
    if args.source:
        handed += ["--source", args.source]
    if args.claim:
        handed += ["--claim", args.claim]
    if args.copy_from_entra:
        handed.append("--copy-from-entra")
    if args.default_clearance is not None:
        handed += ["--default-clearance", args.default_clearance]
    if args.default_unit is not None:
        handed += ["--default-unit", args.default_unit]
    if args.clear_defaults:
        handed.append("--clear-defaults")
    return ctx.run([*in_conduit, *handed], cwd=ctx.product)


#: The rename, run in a one-off container of the Conduit's own image (`scripts.rename_unit`).
RENAME_UNIT_PATH = ("python", "-m", "scripts.rename_unit")


def _rename_unit(args: argparse.Namespace, ctx: _Context) -> int:
    """0.7.6 item 5.3 (D-130 answer 10): a unit renamed with the deployment stopped. Refused while
    the Conduit runs (`ospreyflow stop` first); then `scripts.rename_unit` in a one-off container
    of the Conduit's image and settings (`compose run --rm api`), which starts the stores it needs
    and nothing else. The script refuses again while anything holds the database, and prints its
    own words; its exit status is this command's. Start the deployment afterwards."""
    _refuse_if_locked_out(ctx.deployment)
    directory = ctx.deployed()
    if _conduit_running(ctx, directory):
        raise CommandRefused(
            "Nothing was renamed: the deployment is running. Stop it with `ospreyflow stop`, "
            "then run the rename again."
        )
    handed = [args.old, args.new, "--by", getpass.getuser(), *(["--yes"] if args.yes else [])]
    return ctx.run(
        [*_compose_of(directory), "run", "--rm", "api", *RENAME_UNIT_PATH, *handed],
        cwd=ctx.product,
    )


def _appearance_sentence(ctx: _Context, directory: Path) -> str | None:
    """`status`'s sentence (ADR-152 Amendment 6 point 10, the owner's answer 9): when *Admin ›
    Themes* holds the appearance and its Themes keys differ from this folder's `osprey.yaml` (the
    file the operator edits), it says so, with the day and the way back. Brand and identity are
    always osprey.yaml's and are not compared. Nothing is said when the Conduit cannot say."""
    code, out = ctx.capture(
        [*_compose_of(directory), "exec", "-T", "api", *APPEARANCE_PATH, "show", "--json"],
        cwd=ctx.product,
    )
    if code != 0:
        return None
    try:
        shown = json.loads(out)
        in_force = dict(shown["themes"])
        from_file = shown["in_force_from"] != "osprey.yaml"
        day = shown["changed_on"]
    except (ValueError, KeyError, TypeError):
        return None
    if not from_file:
        return None
    try:
        raw = yaml.safe_load(ctx.config_path.read_text(encoding="utf-8")) or {}
    except (OSError, yaml.YAMLError):
        return None
    ours = dict(raw.get("appearance") or {}) if isinstance(raw, dict) else {}
    defaults = {"service_name": None, "organisation": None, "phase": "none", "banner_text": None}
    written = {key: ours.get(key, default) for key, default in defaults.items()}
    if {key: in_force.get(key) for key in defaults} == written:
        return None
    return (
        f"osprey.yaml's appearance is not in force: Admin › Themes changed it on {day}. "
        "To put osprey.yaml back in charge: ospreyflow appearance reset."
    )


def _conduit_running(ctx: _Context, directory: Path) -> bool:
    code, output = ctx.capture(
        [*_compose_of(directory), "ps", "--format", "json", "api"], cwd=ctx.product
    )
    if code != 0:
        raise CommandRefused("Could not ask Docker about the Conduit. Is Docker running?")
    # Anything but stopped (restarting, paused, starting) may draw: only these are stopped.
    stopped = {"exited", "created", "dead", ""}
    return any(str(row.get("State", "")) not in stopped for row in _services(output))


#: Set on the command run again inside the checkout's environment, so it never runs itself again.
_IN_CHECKOUT = "OSPREYFLOW_IN_CHECKOUT"
_REENTER = "import sys; from ospreyflow.main import main; sys.exit(main(sys.argv[1:]))"


def _in_checkout(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-114 decision 3: the command is the standard library and PyYAML; work needing more runs
    in the checkout's own environment. `release` and `run` need httpx, so where the command is
    installed alone (`uv tool install ./cli`) they run again there, with the same words and folder.
    Found by R1 (13 November 2026): httpx imported at module level stopped every verb of such an
    install."""
    if ctx.env.get(_IN_CHECKOUT):
        raise CommandRefused(
            f"`ospreyflow {args.verb}` needs httpx, which the checkout's environment at "
            f"{ctx.product} does not have: run `uv sync --frozen` there, then try again."
        )
    folders = (ctx.product / "cli", ctx.product, ctx.product / "packages")
    path = os.pathsep.join(str(p) for p in folders)
    # The command's own words, straight to the person as when it runs here: not through `ctx.run`,
    # whose redactor hides a line naming a secret, as `run`'s refusal naming OSPREY_CLIENT_SECRET.
    again = {_IN_CHECKOUT: "1", "OSPREYFLOW_HOME": str(ctx.product), "PYTHONPATH": path}
    argv = [*ctx.python, "-c", _REENTER, *args.argv]
    return subprocess.run(argv, env={**os.environ, **again}, cwd=Path.cwd(), check=False).returncode


def _conduit_verb(args: argparse.Namespace, ctx: _Context) -> int:
    """`release` and `run`: thin clients of the Conduit's routes (`conduit_client.py`), at the
    deployment's own address unless `OSPREY_API_URL` names another."""
    if importlib.util.find_spec("httpx") is None:
        return _in_checkout(args, ctx)
    import httpx

    api = conduit_client.api_url(ctx.env, named.address_of(ctx.config_path))
    try:
        return _conduit_call(args, ctx, api)
    except httpx.TransportError as failed:
        raise CommandRefused(
            f"The Conduit at {api} could not be reached ({type(failed).__name__})."
        ) from failed


def _conduit_call(args: argparse.Namespace, ctx: _Context, api: str) -> int:
    with conduit_client.client(api) as http:
        if args.verb == "run":
            return conduit_client.run(
                http, token=conduit_client.service_token(ctx.env, http), dataset=args.dataset,
                pipeline=args.pipeline, version=args.version,
                external_run_id=args.external_run_id, wait=args.wait,
                fail_on=conduit_client.parse_fail_on(args.fail_on),
            )  # fmt: skip
        token = conduit_client.person_token(ctx.env)
        if args.action == "export":
            return conduit_client.release_export(
                http, token=token, dataset=args.dataset, name=args.name,
                version=args.release_version, out=args.out,
            )  # fmt: skip
        return conduit_client.release_import(
            http, token=token, dataset=args.dataset, folder=args.folder, dry_run=args.dry_run,
            replace_own_draft=args.replace_own_draft,
        )  # fmt: skip


def _grading(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-143 Amendment 6: `scripts.grading_change` in a one-shot from the Conduit's image, then,
    after a change, the setting, the render and the start (`cli/ospreyflow/grading.py`)."""
    directory = ctx.deployed()
    mapping = args.mapping.resolve()
    if not mapping.is_file():
        raise CommandRefused(f"There is no mapping file at {mapping}. Nothing was changed.")
    mounts = ["-v", f"{mapping}:{grading_verb.IN_CONTAINER}/mapping.yaml:ro"]
    to = args.to
    scheme_file = None
    if grading_verb.is_scheme_file(to):
        scheme_file = Path(to).resolve()
        if not scheme_file.is_file():
            raise CommandRefused(f"There is no scheme file at {scheme_file}. Nothing was changed.")
        mounts += ["-v", f"{scheme_file}:{grading_verb.IN_CONTAINER}/scheme.yaml:ro"]
        to = f"{grading_verb.IN_CONTAINER}/scheme.yaml"
    running = _conduit_running(ctx, directory)
    if not args.dry_run and running and not args.stop_api:
        raise CommandRefused(
            "The Conduit is running, and the change needs it stopped: a drawing made during the "
            "change, or before the deployment starts again in the new scheme, would be in the old "
            "one. Run again with --stop-api to stop it for the change and start it after; "
            "stopping it is your choice, so it is not done for you. Nothing was changed."
        )
    argv = [
        *_compose_of(directory), "run", "--rm", "--no-deps", "--entrypoint", "python", *mounts,
        "api", *grading_verb.GRADING_PATH, "--to", to,
        "--mapping", f"{grading_verb.IN_CONTAINER}/mapping.yaml",
        *(["--dry-run"] if args.dry_run else ["--confirm", args.confirm]),
        "--changed-by", f"cli:{getpass.getuser()}",
    ]  # fmt: skip
    if args.dry_run:
        return ctx.run(argv, cwd=ctx.product)
    if running:
        ctx.step("stop the Conduit", [*_compose_of(directory), "stop", "api"])
    code = ctx.run(argv, cwd=ctx.product)
    if code in grading_verb.NOTHING_CHANGED:
        if running:
            again = [*_compose_of(directory), "up", "-d", "--wait", "api"]
            ctx.step("start the Conduit again", again)
        return code
    if code != 0:
        # A stop part way, an unforeseen failure, a killed one-shot: some items may be changed.
        print(
            f"The change did not finish (exit {code}), and the Conduit is left stopped: run the "
            "dry run and the same change again to finish it. grading.scheme is not changed yet."
        )
        return code
    value = (
        grading_verb.scheme_file_beside(ctx.config_path, scheme_file) if scheme_file else args.to
    )
    config = ctx.config_path
    text = config.read_text(encoding="utf-8") if config.exists() else ""
    config.write_text(grading_verb.with_grading_scheme(text, value), encoding="utf-8")
    if grading_verb.scheme_set(config.read_text(encoding="utf-8")) != value:
        raise CommandRefused(
            f"The items are changed, but grading.scheme in {config} could not be set to {value}: "
            "set it by hand, then run ospreyflow apply and ospreyflow start. The Conduit is "
            "left stopped."
        )
    print(f"grading.scheme is {value} in {config}.")
    try:
        ctx.step(
            "render the deployment in the new scheme",
            [*ctx.python, "-m", "harness.apply", "--reapply",
             "--config", str(config), "--out-root", str(directory.parent)],
        )  # fmt: skip
        ctx.step("start the Conduit", [*_compose_of(directory), "up", "-d", "--wait", "api"])
    except StepFailed:
        print(
            "The items and grading.scheme are changed, but the deployment did not start again: "
            "the Conduit is stopped. Run ospreyflow apply, then ospreyflow start."
        )
        raise
    print("The Conduit is started in the new scheme; the boards offer its grades.")
    return 0


def _models(args: argparse.Namespace, ctx: _Context) -> int:
    """ADR-135 decision 3, Amendment 2 decision 8: through the Conduit's own key path inside its
    container, so the gateway, the models file and the audit are *Admin › Models*' own. The key is
    handed over by name in the Docker client's environment (`-e`), never an argument, never
    printed; nothing is restarted (`cli/ospreyflow/models.py`)."""
    directory = ctx.deployed()
    models = engine_keys.read_models(ctx.product, directory)
    wanted = engine_keys.read_wanted(ctx.config_path.parent)
    in_conduit = [*_compose_of(directory), "exec", "-T"]
    code, out = ctx.capture([*in_conduit, "api", *engine_keys.KEY_PATH, "status"])
    states = engine_keys.parse_status(out) if code == 0 else None
    if args.action in ("add", "remove"):
        return _models_local(args, ctx, directory, out if code == 0 else None)
    if args.action is None:
        defaults = engine_keys.parse_defaults(out) if code == 0 else None
        print("\n".join(engine_keys.list_engines(models, states, defaults)))
        return 0
    known = set(states or {})
    who = f"cli:{getpass.getuser()}"
    if args.action in ("key", "remove-key") and (states or {}).get(args.name) == "iam_role":
        # ADR-135 Amendment 4: refused before any key is read, so none is ever typed for it.
        print(
            f"{args.name} signs in by the gateway's own IAM role and keeps no key; nothing was "
            "changed.",
            file=sys.stderr,
        )
        return 1
    if (
        args.action in ("key", "remove-key")
        and states is None
        and engine_keys.may_sign_in_by_role(ctx.product, directory, args.name)
    ):
        # ADR-135 Amendment 7 decision 3: the Conduit did not say how the engine signs in, and it
        # may keep no key, so none is read for it until the Conduit can say.
        print(
            f"The Conduit did not answer, so whether {args.name} keeps a key or signs in by the "
            "gateway's own IAM role cannot be told; no key was read and nothing was changed. Start "
            "the deployment (ospreyflow start), then try again.",
            file=sys.stderr,
        )
        return 1
    if args.action == "key":
        label, key = engine_keys.read_key(
            models, args.name, ctx.env, ctx.ask_secret, wanted=wanted, known=known
        )
        ctx.step(
            f"hand the key for {label} to the model gateway",
            [*in_conduit, "-e", engine_keys.KEY_GIVEN, "api", *engine_keys.KEY_PATH,
             "set", args.name, "--by", who],
            env={engine_keys.KEY_GIVEN: key},
        )  # fmt: skip
        print(f"The key for {label} is set, in the model gateway.")
        return 0
    label = engine_keys.checked_name(models, args.name, wanted=wanted, known=known)
    if states is not None and states.get(args.name) == "none":
        print(f"{label} has no key here; nothing was changed.")
        return 0
    ctx.step(
        f"remove the key for {label} from the model gateway",
        [*in_conduit, "api", *engine_keys.KEY_PATH, "remove", args.name, "--by", who],
    )
    print(f"The key for {label} is removed; {label} is not offered to analysts until one is set.")
    return 0


def _models_local(
    args: argparse.Namespace, ctx: _Context, directory: Path, status: str | None
) -> int:
    """ADR-114 Amendment 51: `models add` and `models remove`. `models.local` is edited in its one
    line (`local_models.with_local`), then the deployment is applied through `apply`'s own path
    (`_apply_settings`), which pulls and verifies a new model and names it with its size; a removed
    model's weights are deleted from the model server afterwards. Every refusal is in words, with
    nothing changed and nothing run."""
    name = args.name
    text = ctx.config_path.read_text(encoding="utf-8")
    config = yaml.safe_load(text) or {}
    installed = local_models.listed(config)
    always = local_models.always_installed(config)

    def refused(words: str) -> int:
        print(f"{words}; {local_models.NOTHING_CHANGED}", file=sys.stderr)
        return 1

    if args.action == "add":
        if (refusal := local_models.refusal_to_add(name)) is not None:
            return refused(refusal)
        if name in installed or name in always.values():
            print(f"{name} is already installed; {local_models.NOTHING_CHANGED}")
            return 0
        names = [*installed, name]
    else:
        if name == always["extraction"]:
            return refused(f"{name} is the extraction model, which is always installed")
        if name == always["ask"]:
            return refused(f"{name} is Ask's model in osprey.yaml, which is always installed")
        if name not in installed:
            return refused(f"{name} is not in models.local")
        if status is None:
            # Review2's M1 of step 5a: never fail open. Unread, the choice may name this model.
            return refused(
                "Which model Ask runs on could not be read from Admin › Models: the deployment "
                "did not answer. Start it (ospreyflow start) and try again, or choose another "
                "model for Ask in Admin › Models first"
            )
        if engine_keys.parse_ask_model(status) == name:
            return refused(
                f"Ask runs on {name}, chosen in Admin › Models: choose another model there first"
            )
        names = [n for n in installed if n != name]
    try:
        edited = local_models.with_local(text, names)
    except local_models.ShapeNotEdited as shape:
        print(str(shape), file=sys.stderr)
        return 1
    ctx.config_path.write_text(edited, encoding="utf-8")
    state = "now lists" if args.action == "add" else "no longer lists"
    if args.action == "add":
        print(f"{local_models.size_words(name)} is added to models.local in {ctx.config_path}.")
    else:
        print(f"{name} is taken out of models.local in {ctx.config_path}.")
    try:
        applied = _apply_settings(ctx, edited=f"osprey.yaml {state} {name}")
    except StepFailed:
        # Review2's S2: the file is edited but not applied; say what is left and what to run.
        print(
            f"osprey.yaml {state} {name}; the apply failed, so run ospreyflow apply again."
            + ("" if args.action == "add" else " Its weights are kept until then."),
            file=sys.stderr,
        )
        raise
    if applied != 0 or args.action == "add":
        return applied
    ctx.step(
        f"delete {name}'s weights from the model server",
        [*_compose_of(directory), "exec", "-T", "ollama", "ollama", "rm", name],
    )
    print(f"{name} is removed from this deployment.")
    return 0


def _dispatch(args: argparse.Namespace, ctx: _Context) -> int:
    verb = args.verb
    if verb == "install":
        return _install(args, ctx)
    if verb == "start":
        return _start(args, ctx)
    if verb == "stop":
        return _stop(ctx)
    if verb == "status":
        return _status(ctx)
    if verb == "switch":
        return _switch(args, ctx)
    if verb == "deployments":
        return _list_deployments(ctx)
    if verb == "starters":
        print("\n".join(starters.listing()))
        return 0
    if verb == "open":
        address = ctx.origin()
        ctx.open_url(address)
        print(f"Opening {address}")
        return 0
    if verb == "logs":
        return _logs(args, ctx)
    if verb == "demo":
        if args.action == "list":
            return demo.list_packs(ctx.product, ctx.run)
        _refuse_if_locked_out(ctx.deployment)
        if args.pack == "public":
            demo.add_public(
                ctx.product, ctx.run, ctx.env, args.file, args.manifest, capture=ctx.capture,
                ask=ctx.ask, accept_real_data=args.accept_real_data,
                deployment_env=ctx.named_env(),
            )  # fmt: skip
            return 0
        _say_the_pack_memory(ctx)
        demo.add_pack(
            ctx.product, ctx.run, ctx.env, args.pack, args.file,
            ask=ctx.ask, accept_real_data=args.accept_real_data, complete=args.complete,
            examples_only=args.examples_only, walkthrough=args.walkthrough,
            **_pack_target(ctx),
        )  # fmt: skip
        return 0
    if verb == "uninstall":
        return _uninstall(args, ctx)
    if verb == "repair-sign-in":
        _refuse_if_locked_out(ctx.deployment)
        return _repair_sign_in(args, ctx)
    if verb == "models":
        return _models(args, ctx)
    if verb == "map":
        return _map(args, ctx)
    if verb == "appearance":
        return _appearance(args, ctx)
    if verb == "admin":
        return _admin(args, ctx)
    if verb == "people":
        return _people(args, ctx)
    if verb == "rename-unit":
        return _rename_unit(args, ctx)
    if verb == "grading":
        return _grading(args, ctx)
    if verb in ("release", "run"):
        return _conduit_verb(args, ctx)
    if verb == "images":
        return image_verbs.main_action(args, ctx.product, ctx.run)
    if verb == "apply":
        return _apply_settings(ctx)
    raise AssertionError(verb)  # pragma: no cover - argparse refuses any other verb


def _is_tty(stream: Any) -> bool:
    try:
        return bool(stream.isatty())
    except (AttributeError, ValueError):  # no such method, or a closed stream
        return False


def _say_on_stderr(line: str) -> None:
    print(f"ospreyflow: {line}", file=sys.stderr)


def main(
    argv: Sequence[str] | None = None,
    *,
    runner: Runner | None = None,
    probes: Probes | None = None,
    home_env: Mapping[str, str] | None = None,
    recorded_home: Callable[[], Path | None] = read_recorded_home,
    capture: Capture | None = None,
    clock: Callable[[], float] = time.monotonic,
    ask: Ask = _ask,
    ask_secret: AskSecret = getpass.getpass,
    open_url: Callable[[str], object] = webbrowser.open,
    start: Path | None = None,
    reporter: Reporter | None = None,
    terminal: tuple[bool, bool] | None = None,
    screen_available: Callable[[], bool] = install_screen.available,
    screen: Callable[[screen_form.Request], screen_form.Form | None] | None = None,
    progress: Callable[..., int] | None = None,
) -> int:
    args_in = list(sys.argv[1:] if argv is None else argv)
    if args_in and args_in[0].startswith("--") and args_in[0][2:] in VERBS:
        args_in[0] = args_in[0][2:]  # `--install` is `install`
    env = os.environ if home_env is None else home_env

    passthrough: list[str] = []
    if args_in and args_in[0] in ("backup", "restore", "update"):
        args_in, passthrough = args_in[:1], args_in[1:]
        # ADR-138: `--name` is the command's own, whatever else goes to the harness.
        for index, word in enumerate(passthrough):
            if word == "--name" and index + 1 < len(passthrough):
                args_in += passthrough[index : index + 2]
                passthrough = passthrough[:index] + passthrough[index + 2 :]
                break
            if word.startswith("--name="):
                args_in.append(word)
                passthrough = passthrough[:index] + passthrough[index + 1 :]
                break
    try:
        args = _parser().parse_args(args_in)
    except SystemExit as stop:
        return stop.code if isinstance(stop.code, int) else 2
    args.argv = args_in  # as given, for a verb run again in the checkout's environment

    try:
        try:
            product = find_product(start, env, recorded=recorded_home, notice=_say_on_stderr)
        except CommandRefused:
            if args.verb != "doctor":
                raise
            product = Path.cwd()
        given = getattr(args, "deployment_name", None)
        wanted = args.deployment if args.verb == "switch" and args.deployment else given
        if args.verb == "switch" and args.deployment and given and given != args.deployment:
            raise CommandRefused("Name the deployment once: ospreyflow switch <name>.")
        target = (
            named.resolve(wanted, product, env, creating=args.verb == "install")
            if args.verb not in ("doctor", "starters")
            else named.default_target(product)
        )
        if target.named:
            directory = target.rendered
        elif (product / "osprey.yaml").is_file():
            directory = deployment_dir(product)
        else:
            directory = product
        real_probes = probes or SystemProbes(
            compose(directory) if (directory / "compose.yaml").is_file() else None
        )
        if args.verb == "doctor":
            return _doctor(args, real_probes, product, env)
        ctx = _Context(
            product,
            env,
            # D-222: the terminal's reading shows a one-time code (each person's, once); the screen
            # and install.log read every line again, `run.for_the_record`, and hide it.
            runner or SubprocessRunner(Redactor(directory / "deployment.env", codes_shown=True)),
            capture or subprocess_capture,
            real_probes,
            ask,
            open_url,
            ask_secret,
            target,
        )
        ctx.quiet = bool(getattr(args, "quiet", False))
        ctx.clock = clock
        ctx.terminal = (
            terminal if terminal is not None else (_is_tty(sys.stdin), _is_tty(sys.stdout))
        )
        ctx.screen_available = screen_available
        if screen is not None:
            ctx.screen = screen
        if progress is not None:
            ctx.progress = progress
        if reporter is not None:
            ctx.reporter = reporter  # the terminal screen's (0.7.6), in place of the plain lines
        if wanted is not None and args.verb != "install":
            named.remember(env, target.name)
        if args.verb == "update":
            # ADR-114 Amendment 8: the checkout's own `harness.update`, told which deployment.
            asks_no_compose = any(
                a in ("--check", "--help", "-h") or a.startswith("--make-bundle")
                for a in passthrough
            )
            if not asks_no_compose:
                _refuse_if_locked_out(ctx.deployment)
            directory = ctx.deployed()
            return ctx.run(
                [*ctx.python, "-m", "harness.update", "--deployment", str(directory), *passthrough],
                cwd=product,
            )
        if args.verb in ("backup", "restore"):
            _refuse_if_locked_out(ctx.deployment)
            module = f"harness.{args.verb}"
            # ADR-138: a deployment kept by name is named to the harness by its own osprey.yaml and
            # rendered folder. Its sets go to its own subfolder of its backups folder, which the
            # harness reads there (ADR-114 Amendment 37 decision 3), never mixed with another's.
            pointed = ctx.named_args("--generated-root")
            code = ctx.run([*ctx.python, "-m", module, *pointed, *passthrough], cwd=product)
            if code == 0 and args.verb == "restore" and "--yes" in passthrough:
                _say_the_authority_after_a_restore(ctx)
            return code
        return _dispatch(args, ctx)
    except (CommandRefused, AnswersRefused) as refusal:
        print(f"ospreyflow: {refusal}", file=sys.stderr)
        return 1
    except StepFailed as failed:
        print(f"ospreyflow: {failed}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
