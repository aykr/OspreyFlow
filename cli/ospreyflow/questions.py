"""The install's questions, once (0.7.6, the design note's §2).

`_prompted_answers` used to ask its questions with `ctx.ask` as it went, so a screen could not ask
the
same ones without copying their words, their defaults and their order. The questions are now a
**flow**: a generator that yields a `Question` and is sent the answer, and returns the raw answers
the install reads. The plain prompts drive it with `ctx.ask`; the terminal screen drives it with its
forms. The words, the defaults, the order and the answers' shape are here and nowhere else, so the
two
cannot drift (the equality test, `tests/cli/test_screen_matches_plain.py`, proves it).

Standard library only (the command's dependency gate, ADR-114 decision 3).
"""

from __future__ import annotations

import re
from collections.abc import Callable, Generator, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from . import starters

Kind = Literal["text", "yes_no", "packs"]


@dataclass(frozen=True)
class Question:
    """One question: the exact words the plain prompt shows, its default, and what kind of answer
    it takes.
    `key` names where the answer goes (for a screen's field and for a test); `packs` holds, for a
    `packs`
    question, the packs it offers (real-data packs left out: an install never adds them)."""

    key: str
    text: str
    default: str = ""
    kind: Kind = "text"
    packs: tuple[str, ...] = ()
    #: The words a text answer is one of, where it is a choice (the plain prompt names them in its
    #: text and takes them typed; a screen offers them to pick). Empty for a free answer.
    choices: tuple[str, ...] = ()
    #: What a screen calls the field, where the typed prompt's `text` is a whole sentence (the
    #: owner's drawings, D-389, name the fields). Empty: the screen uses `words(question)`.
    label: str = ""
    #: What a screen says beside the field ("optional", "alpha, beta, live or none").
    hint: str = ""


PHASES = ("alpha", "beta", "live", "none")

Flow = Generator[Question, str, dict[str, Any]]

#: The folder every file lives under unless the person says otherwise, and the three it holds. The
#: drawings (D-389, step 4) ask for one folder; the three can still be set apart (`folders_apart`).
DEFAULT_FOLDER = "~/OspreyFlow"
SUBFOLDERS = {"ingest": "ingest", "tiles": "basemap", "backups": "backups"}

FOLDER_QUESTION = "Where should OspreyFlow keep its files?"
APART_QUESTION = "Put the ingest, basemap or backups folder somewhere else? [y/N]"
#: R207, moved before the install (INS-1, D-389 step 4): asked with the other answers, by the plain
#: prompts and by the screen.
MAP_QUESTION = "Build the background map now? [y/N]"

#: The typed prompts' words, by the question's key, held once (a test and the screens read them
#: here). `demo_packs` and `map_region` carry a list or a hint after the words given.
TEXT = {
    "service_name": "The service's name (page title)",
    "organisation": "The organisation (GOV.UK footer)",
    "phase": "The phase (alpha, beta, live or none)",
    "folder": FOLDER_QUESTION,
    "folders_apart": APART_QUESTION,
    "ingest": "Folder the Ingest Studio lists",
    "tiles": "Folder for the basemap",
    "backups": "Folder for backups",
    "provider": "Cloud (aws or azure)",
    "region": "Region",
    "domain": "Domain name you control",
    "demo_packs": "Demo packs to load, separated by commas",
    "paysim_file": "Where is the PaySIM download?",
    "implementation_party": (
        "The party that implements and supports this installation (a name only, no contact "
        "details); blank for none"
    ),
    "marking_label": "The marking shown on every page and item (one marking in this release)",
    "map": MAP_QUESTION,
    "map_region": "Region to build",
    # A server the organisation provides (0.7.7 INS-2; ADR-114 Amendment 33): the `server:` section,
    # the first administrator and the organisation's own sign-in. Never its client secret.
    "address": "The address people will type (https://...)",
    "certificate": "Your organisation's certificate for that address (PEM)",
    "tls_key": "Its key (PEM, unencrypted)",
    "ca": "The organisation's root certificate (optional); blank for none",
    "server_ingest": "Where files to load are put on this server",
    "server_backups": "Where backups are written on this server",
    "admin_email": "The first administrator's email (optional); blank for none",
    "org_sign_in": "Sign in with your organisation's own accounts? [y/N]",
    "org_label": "The provider's name, as the sign-in page shows it",
    "org_issuer": "Its address (the issuer, https://...)",
    "org_client_id": "The client id your identity team registered for OspreyFlow",
}

#: The server's folders and certificate unless the person says otherwise (the drawings, D-393).
SERVER_DEFAULTS = {
    "certificate": "/etc/ospreyflow/tls/osprey.crt",
    "tls_key": "/etc/ospreyflow/tls/osprey.key",
    "server_ingest": "/srv/ospreyflow/ingest",
    "server_backups": "/srv/ospreyflow/backups",
}
#: Which `server:` setting each server question answers.
SERVER_KEYS = {
    "address": "address", "certificate": "certificate", "tls_key": "key", "ca": "ca",
    "server_ingest": "ingest", "server_backups": "backups",
}  # fmt: skip
#: The organisation's provider's settings the screens and prompts ask (`sign_in.organisation`).
ORG_KEYS = {"org_label": "label", "org_issuer": "issuer", "org_client_id": "client_id"}
#: The account a demonstration on a server makes its case's Author (`main.SEED_AUTHOR_USERNAME`).
SEED_AUTHOR = "admin"
#: 046 point 3: why a server's demonstration is not offered, said where it would be.
DEMO_NEEDS_ADMIN = (
    "A demonstration needs an administrator named admin; your answers name other people. Add "
    "admin to sign_in.initial_people, or load no demonstration."
)


def demo_needs_admin(people: Sequence[Mapping[str, Any]]) -> bool:
    """Whether the answers name people and none of them is `admin`: then a demonstration on a
    server is refused by the install (`main._install_on_server`), so it is not offered."""
    return bool(people) and SEED_AUTHOR not in {str(p.get("user_id")) for p in people}


def key_of(prompt: str) -> str | None:
    """The key of the question a typed prompt asks (its number, if any, taken off), or None."""
    text = strip_number(prompt)
    # The longest words win: "Region to build" begins with the cloud question's "Region".
    found = [(len(words), key) for key, words in TEXT.items() if text.startswith(words)]
    return max(found)[1] if found else None


def numbered(number: int, total: int, text: str) -> str:
    """The typed prompt's step number, in words (INS-1; the drawing's "Question 4 of 10.")."""
    return f"Question {number} of {total}. {text}"


_NUMBER = re.compile(r"^Question \d+ of \d+\. ")


def strip_number(prompt: str) -> str:
    return _NUMBER.sub("", prompt, count=1)


def _yes(reply: str) -> bool:
    return reply.strip().lower() in ("y", "yes")


#: What declines the region question when a region is suggested (blank then takes the suggestion).
NO_REGION = "none"


def map_choice(reply: str) -> str:
    """The region a map is wanted in, from the region question's reply; `none` when there is none
    (a blank reply with no region suggested, or `none` said). Not checked against the regions the
    build knows: the install says so, in words, as it always has."""
    reply = reply.strip()
    return NO_REGION if not reply or reply.lower() == NO_REGION else reply


def flow(
    mode: str,
    packs: Sequence[str],
    starter: starters.Starter | None = None,
    flags: Mapping[str, str] | None = None,
    real_data_packs: Sequence[str] = (),
    map_regions: Sequence[str] | None = None,
    suggest: Callable[[Sequence[str]], str | None] | None = None,
    *,
    server: bool = False,
    people: Sequence[Mapping[str, Any]] = (),
) -> Flow:
    """The questions of a guided install, asked of whoever drives this. A setting given by a flag
    is not asked. Returns the raw answers (`load_answers` reads them), and, for a Lite install that
    asks it (`map_regions` given, no `--map-region`), the map's answer under `_map`: the region, or
    `none`. `suggest` names the region the chosen demo packs declare, if one.

    `server`: Small on a server the organisation provides (INS-2): its address, certificate and
    folders, the first administrator's email and the organisation's own sign-in, instead of a
    cloud's. `people`: the people the answers already name (`sign_in.initial_people`, `--admin`):
    then no first administrator's email is asked, and no demonstration is offered unless one of
    them is `admin` (046 point 3)."""
    raw: dict[str, Any] = {"mode": mode}
    server = server and mode == "small"
    flags = dict(flags or {})
    if starter is not None:
        raw["starter"] = starter.name
        if starter.govuk:
            # ADR-138 decision 1: the GOV.UK theme asks for the service's name, organisation and
            # phase. The name offered names the whole service, never one case (step 9d finding 3).
            raw["appearance"] = {
                "service_name": flags.get("service_name")
                or (
                    yield Question(
                        "service_name",
                        TEXT["service_name"],
                        starter.domain.service_name or "",
                        label="Service name",
                    )
                ),
                "organisation": flags.get("organisation")
                or (
                    yield Question(
                        "organisation",
                        TEXT["organisation"],
                        "",
                        label="Your organisation",
                        hint="(optional)",
                    )  # fmt: skip
                ),
                "phase": flags.get("phase")
                or (
                    yield Question(
                        "phase",
                        TEXT["phase"],
                        starters.DEFAULT_PHASE,
                        choices=PHASES,
                        label="Label beside it",
                        hint="alpha, beta, live or none",
                    )
                ),
            }
    if mode == "lite":
        base = (yield Question("folder", FOLDER_QUESTION, DEFAULT_FOLDER, label="Folder")).strip()
        base = base.rstrip("/") or base
        apart = _yes(
            (
                yield Question(
                    "folders_apart",
                    APART_QUESTION,
                    "n",
                    "yes_no",
                    label=APART_ROW,
                )  # fmt: skip
            )
        )
        folders: dict[str, str] = {}
        for key, sub in SUBFOLDERS.items():
            where = f"{base}/{sub}"
            # ADR-114 Amendment 37 decision 1: outside the checkout; each deployment's sets in a
            # subfolder of their own.
            folders[key] = (yield Question(key, TEXT[key], where, label=sub)) if apart else where
        raw["folders"] = folders
    elif server:
        found: dict[str, str] = {}
        for key, setting in SERVER_KEYS.items():
            reply = yield Question(key, TEXT[key], SERVER_DEFAULTS.get(key, ""))
            if reply.strip():
                found[setting] = reply.strip()
        raw["server"] = found
    else:
        raw["cloud"] = {
            "provider": (
                yield Question("provider", TEXT["provider"], "aws", choices=("aws", "azure"))
            ),
            "region": (yield Question("region", TEXT["region"], "")),
            "domain": (yield Question("domain", TEXT["domain"], "")),
        }
    offered = tuple(p for p in packs if p not in real_data_packs)
    offered_first = (
        ",".join(p for p in starter.domain.demo_packs if p in offered)
        if starter is not None and not server  # a server is for real work: none, unless chosen
        else ""
    )
    reply = (
        ""
        if server and demo_needs_admin(people)  # not offered (046 point 3)
        else (
            yield Question(
                "demo_packs",
                f"{TEXT['demo_packs']} ({', '.join(offered)}); blank for none",
                offered_first,
                "packs",
                offered,
            )
        )
    )
    chosen = [p.strip() for p in reply.split(",") if p.strip()]
    if chosen or starter is not None:
        raw["demo_packs"] = chosen
    if "paysim" in chosen:
        raw["paysim_file"] = yield Question("paysim_file", TEXT["paysim_file"], "")
    # The owner's word of 18 December 2026 (D-159): the party who implements and supports the
    # installation, by name, asked last; blank records none ("Not recorded" in Admin › System).
    party = flags.get("implementation_party") or (
        yield Question(
            "implementation_party",
            TEXT["implementation_party"],
            "",
            label="Supported by",
            hint="(optional)",
        )  # fmt: skip
    )
    if party.strip():
        raw["governance"] = {"implementation_party": party.strip()}
    # The owner's ruling of 19 December 2026 (D-175): the markings a new install starts from, asked
    # once, OspreyFlow's own (PUBLIC, OFFICIAL) by default. A demo pack adds the markings its
    # records need when it is seeded (`scripts.apply_markings_profile`).
    # D-217 (hand-off 060): a single marking in 0.7.6, so its label is asked last (where D-175's
    # starting profile was), "OFFICIAL" by default; a `--markings-profile` given is passed on, and
    # the answers refuse it in words.
    markings: dict[str, str] = {
        "label": flags.get("marking_label")
        or (yield Question("marking_label", TEXT["marking_label"], "OFFICIAL", label="Marking"))
    }
    if flags.get("markings_profile"):
        markings["profile"] = flags["markings_profile"]
    raw["markings"] = markings
    if server:
        # The first administrator, made at the end of the install as `admin`: by email, or none.
        # The people the answers already name replace it (D-222), so it is not asked then.
        if not people:
            email = (yield Question("admin_email", TEXT["admin_email"], "")).strip()
            if email:
                raw["admin_email"] = email
        # INS-2 point 4: the provider's name, address and client id; never its client secret,
        # which is set in the terminal (`OSPREY_ORG_SIGN_IN_SECRET`) and never asked.
        if _yes((yield Question("org_sign_in", TEXT["org_sign_in"], "n", "yes_no"))):
            organisation: dict[str, str] = {}
            for key, setting in ORG_KEYS.items():
                reply = (yield Question(key, TEXT[key], "")).strip()
                if reply:
                    organisation[setting] = reply
            raw["sign_in"] = {"organisation": organisation}
    if mode == "lite" and map_regions is not None and not flags.get("map_region"):
        # INS-1 (D-389, step 4): the map is asked here, with the other answers, not after the
        # install. The region the chosen packs declare is suggested; a blank reply takes it.
        suggested = suggest(chosen) if suggest is not None else None
        if _yes((yield Question("map", MAP_QUESTION, "n", "yes_no"))):
            region = yield Question(
                "map_region",
                map_region_words(map_regions, suggested),
                suggested or "",
                choices=tuple(map_regions),
            )
            raw["_map"] = map_choice(region)
        else:
            raw["_map"] = NO_REGION
    if isinstance(raw.get("appearance"), dict):
        raw["appearance"] = {k: v for k, v in raw["appearance"].items() if v}
    return {k: v for k, v in raw.items() if v != ""}


def total_asked(again: Callable[[], Flow], replies: Sequence[str]) -> int:
    """How many questions the flow asks, given the replies so far and each later one's default."""
    questions = again()
    count = 0
    try:
        question = next(questions)
        while True:
            reply = replies[count] if count < len(replies) else question.default
            count += 1
            question = questions.send(reply)
    except StopIteration:
        return count


def drive(questions: Flow, ask: Any, again: Callable[[], Flow] | None = None) -> dict[str, Any]:
    """Runs a flow with `ask(text, default) -> answer`: the plain prompts' way. With `again` (a
    way to make the same flow afresh) each prompt says its number: "Question 4 of 10."."""
    replies: list[str] = []
    try:
        question = next(questions)
        while True:
            text = question.text
            if again is not None:
                text = numbered(len(replies) + 1, total_asked(again, replies), text)
            replies.append(ask(text, question.default))
            question = questions.send(replies[-1])
    except StopIteration as done:
        return dict(done.value)


def map_region_words(regions: Sequence[str], suggested: str | None = None) -> str:
    """The second question, asked only after a yes: the known regions are named. With no region
    suggested, none is chosen and a blank reply means no map. With one (the region the chosen demo
    packs declare, hand-off 008), a blank reply takes it, and `none` builds no map."""
    named = f"{TEXT['map_region']} ({', '.join(regions)})"
    if suggested is None:
        return f"{named}; blank for none"
    return (
        f"{named}; blank for {suggested}, where the demo packs' places are; {NO_REGION} for no map"
    )


def yes(reply: str) -> bool:
    return _yes(reply)


def words(question: Question) -> str:
    """What a screen shows as the label: the question's own words, less the `[Y/n]` that only the
    typed prompt needs."""
    return question.text.removesuffix(" [Y/n]")


# -- the screens' own words (the owner's drawings, D-389 and D-393), held here with the rest --
STEP_NAMES = (
    "Where it runs",
    "What it is for",
    "Names and marking",
    "Files and map",
    "Check and install",
)
INTRO_TITLE = "Before you start"
INTRO_LINE = "Five short steps, then you can leave it"
MODE_QUESTION = "Where will OspreyFlow run?"
#: `(mode, what it is, its name)`, in the drawing's order.
MODE_CHOICES = (
    ("lite", "On this computer, to try it or show it", "(Lite)"),
    ("small", "On one server, for a team", "(Small)"),
    ("enterprise", "On a Kubernetes cluster", "(Enterprise)"),
)
USE_QUESTION = "What will you use it for?"
#: `(the domain's id in the starters table, what the person reads)`. The starter is `govuk-<id>`.
USE_CHOICES = (
    ("crime", "Crime and intelligence"),
    ("aml", "Money laundering"),
    ("fraud", "Fraud"),
    ("cyber", "Cyber threats"),
    ("blank", "Something else: start empty"),
)
DEMO_QUESTION = "Load a demonstration to explore?"
DEMO_NOTE = "All of it is made up"
NO_DEMO = "None: I will load my own data"
DEMO_LATER = "You can add or remove demonstrations later."
NAMES_QUESTION = "What people will see at the top of every page"
NAMES_LATER = "You can change the service name later in Admin > Themes."
SUPPORT_QUESTION = "Who looks after this installation?"
SUPPORT_NOTE = "shown in Admin > System"
FILES_QUESTION = FOLDER_QUESTION
FILE_ROLES = (
    ("ingest", "put files here to load them"),
    ("basemap", "the background map"),
    ("backups", "copies you can restore from"),
)
APART_ROW = "Use a different folder for one of these"
MAP_SCREEN_QUESTION = "Build the background map now?"
MAP_NOT_NOW = "Not now. You can build it later from Admin > Maps"
MAP_OTHER = "Yes: another region"
CHECK_TITLE = "Ready to install"
CHECK_ACTIONS = ("Install", "Change an answer", "Show the settings file")
UNDO = "To undo it later: ospreyflow uninstall"
CHECKING = "Checking this computer"

# -- a server the organisation provides, a new cloud server, a cluster (INS-2; D-393) --
SERVER_STEP_NAMES = (
    "Where it runs",
    "What it is for",
    "Address and certificate",
    "Names, files and people",
    "Check and install",
)
WHICH_QUESTION = "Which server?"
#: `(which, what the person reads)`: a server the organisation provides, or one built in a cloud.
WHICH_CHOICES = (
    ("this", "This one, which my organisation provides"),
    ("new", "A new one, in our AWS or Azure account"),
)
CHECKING_SERVER = "Checking this server"
SERVER_DEMO_QUESTION = "Load a demonstration?"
SERVER_NO_DEMO = "No. This is for real work"
SERVER_YES_DEMO = "Yes, choose one"
ADDRESS_QUESTION = "The address people will type"
CERTIFICATE_QUESTION = "Your organisation's certificate for that address"
FILES_GO = "Where files go"
FIRST_ADMIN = "The first administrator"
FIRST_PEOPLE = "The first people, from your answers"
ORG_QUESTION = "Sign in with your organisation's own accounts?"
ORG_NOT_NOW = "Not now. It can be added later"
ORG_YES = "Yes. I have the details from our identity team"
ORG_TITLE = "Your organisation's own sign-in"
SAVED_TO = (
    "Your answers are saved to install.yaml, so you can run",
    "the same install again, or on another server.",
)
#: The screen a new cloud server or a cluster starts from (the drawing "It starts from your file").
FROM_FILE_WORDS = {
    "cluster": (
        "A cluster install starts from a file, not questions.",
        "It has more settings than fit on a screen, and your platform",
        "team will want to review them.",
    ),
    "cloud": (
        "A new cloud server starts from a file, not questions.",
        "It has more settings than fit on a screen, and whoever looks",
        "after your cloud account will want to review them.",
    ),
}
FROM_FILE_ACTIONS = (
    "See the plan",
    "Show the settings file",
    "Write me an example file to fill in",
)
