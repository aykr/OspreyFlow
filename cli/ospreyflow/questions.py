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

from collections.abc import Generator, Mapping, Sequence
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


PHASES = ("alpha", "beta", "live", "none")

Flow = Generator[Question, str, dict[str, Any]]


def _yes(reply: str) -> bool:
    return reply.strip().lower() in ("y", "yes")


def flow(
    mode: str,
    packs: Sequence[str],
    starter: starters.Starter | None = None,
    flags: Mapping[str, str] | None = None,
    real_data_packs: Sequence[str] = (),
) -> Flow:
    """The questions of a guided install, asked of whoever drives this. A setting given by a flag
    is not
    asked. Returns the raw answers (`load_answers` reads them)."""
    raw: dict[str, Any] = {"mode": mode}
    flags = dict(flags or {})
    if starter is not None:
        raw["starter"] = starter.name
        if starter.govuk:
            # ADR-138 decision 1: the GOV.UK theme asks for the service's name, organisation and
            # phase. The
            # name offered names the whole service, never one case (step 9d finding 3).
            raw["appearance"] = {
                "service_name": flags.get("service_name")
                or (
                    yield Question(
                        "service_name",
                        "The service's name (page title)",
                        starter.domain.service_name or "",
                    )
                ),
                "organisation": flags.get("organisation")
                or (yield Question("organisation", "The organisation (GOV.UK footer)", "")),
                "phase": flags.get("phase")
                or (
                    yield Question(
                        "phase",
                        "The phase (alpha, beta, live or none)",
                        starters.DEFAULT_PHASE,
                        choices=PHASES,
                    )
                ),
            }
    raw["components"] = {
        "dashboards": _yes(
            (
                yield Question(
                    "dashboards",
                    "Turn on the report sync? [Y/n]",
                    "y",
                    "yes_no",
                )
            )
        )
    }
    if mode == "lite":
        raw["folders"] = {
            "ingest": (
                yield Question("ingest", "Folder the Ingest Studio lists", "~/OspreyFlow/ingest")
            ),
            "tiles": (yield Question("tiles", "Folder for the basemap", "~/OspreyFlow/basemap")),
            # ADR-114 Amendment 37 decision 1: outside the checkout; each deployment's sets in a
            # subfolder of
            # their own.
            "backups": (yield Question("backups", "Folder for backups", "~/OspreyFlow/backups")),
        }
    else:
        raw["cloud"] = {
            "provider": (
                yield Question("provider", "Cloud (aws or azure)", "aws", choices=("aws", "azure"))
            ),
            "region": (yield Question("region", "Region", "")),
            "domain": (yield Question("domain", "Domain name you control", "")),
        }
    offered = tuple(p for p in packs if p not in real_data_packs)
    offered_first = (
        ",".join(p for p in starter.domain.demo_packs if p in offered)
        if starter is not None
        else ""
    )
    reply = yield Question(
        "demo_packs",
        f"Demo packs to load, separated by commas ({', '.join(offered)}); blank for none",
        offered_first,
        "packs",
        offered,
    )
    chosen = [p.strip() for p in reply.split(",") if p.strip()]
    if chosen or starter is not None:
        raw["demo_packs"] = chosen
    if "paysim" in chosen:
        raw["paysim_file"] = yield Question("paysim_file", "Where is the PaySIM download?", "")
    # The owner's word of 18 December 2026 (D-159): the party who implements and supports the
    # installation, by name, asked last; blank records none ("Not recorded" in Admin › System).
    party = flags.get("implementation_party") or (
        yield Question(
            "implementation_party",
            "The party that implements and supports this installation (a name only, no contact "
            "details); blank for none",
            "",
        )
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
        or (
            yield Question(
                "marking_label",
                "The marking shown on every page and item (one marking in this release)",
                "OFFICIAL",
            )
        )
    }
    if flags.get("markings_profile"):
        markings["profile"] = flags["markings_profile"]
    raw["markings"] = markings
    if isinstance(raw.get("appearance"), dict):
        raw["appearance"] = {k: v for k, v in raw["appearance"].items() if v}
    return {k: v for k, v in raw.items() if v != ""}


def drive(questions: Flow, ask: Any) -> dict[str, Any]:
    """Runs a flow with `ask(text, default) -> answer`: the plain prompts' way."""
    try:
        question = next(questions)
        while True:
            question = questions.send(ask(question.text, question.default))
    except StopIteration as done:
        return dict(done.value)


#: R207: asked once after a successful Lite install, by the plain prompts and by the screen.
MAP_QUESTION = "Build the basemap now? [y/N]"


#: What declines the region question when a region is suggested (blank then takes the suggestion).
NO_REGION = "none"


def map_region_words(regions: Sequence[str], suggested: str | None = None) -> str:
    """The second question, asked only after a yes: the known regions are named. With no region
    suggested, none is chosen and a blank reply means no map. With one (the region the chosen demo
    packs declare, hand-off 008), a blank reply takes it, and `none` builds no map."""
    named = f"Region to build ({', '.join(regions)})"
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
