"""Starters: a theme and a domain chosen at install (`06_DECISIONS.md` ADR-138 decision 1).

A starter is named `<theme>-<domain>`. It only pre-fills answers the install already asks — the
brand (`appearance.brand`), for the GOV.UK theme the service's name, organisation and phase, the
demo packs, and whether demo accounts are made — and each can still be changed. The `osprey.yaml`
it makes records the starter as a comment, not a setting: nothing at run time depends on it.

The domain also sets the demo cases' domain packs (ADR-126's `domains`), as ADR-138's table says.
Every domain pack stays in the ontology whatever the starter (ADR-126 is unchanged): the domain
chooses the demo data and what its cases are set to, never what the ontology offers.

This module depends on nothing but the standard library, as the rest of the command does.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

#: The `appearance.brand` values a deployment may set. `ospreyflow` is the GOV.UK pages without the
#: GOV.UK identity (the crown, the logotype and the typeface): since 0.7.5 there is one design
#: system
#: and one tree of pages (slices D2 and D4), so the brand no longer chooses a look.
BRANDS = {
    "ospreyflow": "The GOV.UK Design System, without the GOV.UK identity",
    "govuk": "The GOV.UK Design System, for a service on a gov.uk domain only",
}
#: ADR-138 decision 1: a starter's theme is an `appearance.brand` value. Since 0.7.5 (slice D4; the
#: owner's ruling F3 of 1 December 2026, one design system) the starters are the GOV.UK ones alone:
#: the default look's (`ospreyflow-<domain>`) are gone.
THEMES = {"govuk": BRANDS["govuk"]}
#: The phases a GOV.UK service may be in (`appearance.phase`).
PHASES = ("alpha", "beta", "live", "none")
#: The phase a GOV.UK starter offers first: a newly installed service is not yet live.
DEFAULT_PHASE = "beta"


@dataclass(frozen=True)
class Domain:
    id: str
    label: str
    #: ADR-126: the domain packs each demo case the starter loads is set to.
    case_domains: tuple[str, ...]
    #: The demo packs loaded, in order.
    demo_packs: tuple[str, ...]
    #: Whether the install makes the demo accounts.
    demo_accounts: bool
    #: The GOV.UK service name offered first (the install still asks, and refuses none). It names
    #: the service the whole deployment is, which holds many cases — never one demo case's name
    #: (build-order step 9d finding 3: "Prison Intelligence" showed on every case).
    service_name: str | None
    #: Said at the end of the install.
    note: str = ""
    #: INS-1 (D-389): what the install's screens say of the demonstration this starter loads, read
    #: from here and written nowhere else. Its name; what it is, in a few words; and the sentence
    #: that says where it opens (`{name}` is the name). Empty where the starter loads none.
    demo_name: str = ""
    demo_about: str = ""
    demo_opens: str = ""
    #: The case the demonstration opens on, which the end screen names ("Try first"); empty where
    #: the drawings give none.
    demo_case: str = ""


DOMAINS: dict[str, Domain] = {
    "crime": Domain(
        "crime",
        "Crime and intelligence analysis",
        ("niem",),
        # D-388 (the owner, 22 December 2026): HMP is kept as test data and no longer loaded here;
        # `ospreyflow demo add hmp` still adds it.
        ("prison-intelligence",),
        True,
        "Analyse crime intelligence",
        demo_name="Prison Intelligence",
        demo_about="a prison's records, end to end",
        demo_opens=(
            '{name} opens on one case, "Fenwick Moor throw-overs", with its people, calls, '
            "visits and reports."
        ),
        demo_case="Fenwick Moor throw-overs",
    ),
    "aml": Domain(
        "aml",
        "Anti-money laundering",
        ("fibo",),
        ("operation-ledger",),
        True,
        "Investigate money laundering",
        "Operation Ledger brings its synthetic screening lists; its typology and screening "
        "templates are deployed in the case as its walkthrough describes (DEMO_GUIDE.md §8b).",
        demo_name="Operation Ledger",
        demo_about="a bank's accounts, screened and traced",
        demo_opens=(
            "{name} opens on a finished example: a sketch, a saved connection and a published "
            "dossier."
        ),
    ),
    "fraud": Domain(
        "fraud",
        "Fraud detection",
        ("fibo",),
        # D-391: Fixture Corp opens the Fraud choice until Public money loads and its walkthrough
        # passes; the screens read the demonstration from here, so that change is made here alone.
        ("fixture-corp",),
        True,
        "Investigate fraud",
        "PaySim (6.36 million simulated mobile-money transactions) is offered as your own "
        "download, never fetched by the install: get it from https://www.kaggle.com/datasets/"
        "ealaxi/paysim1, then run ospreyflow demo add paysim --file <path>.",
        demo_name="Fixture Corp",
        demo_about="a company's email network",
        demo_opens="{name} opens on its own case, with its people and the emails between them.",
    ),
    "cyber": Domain(
        "cyber",
        "Cyber threat analysis (STIX 2.1)",
        ("stix",),
        ("cyber-intrusion",),
        True,
        "Investigate cyber incidents",
        "A public network-traffic dataset can be added beside it: ospreyflow demo add public "
        "--file <path> --manifest vast-2012-mc2 (section 1a of the administration guide).",
        demo_name="Cyber Intrusion",
        demo_about="a threat actor's campaign against a water company",
        demo_opens=("{name} opens on a story: a saved connection and a published dossier."),
    ),
    "blank": Domain(
        "blank",
        "Blank: a real service starting from nothing",
        (),
        (),
        False,
        None,
        "No demo case and no demo accounts were made. Every domain pack is available to the "
        "cases you create.",
    ),
}


def demo_names(packs: Sequence[str]) -> str:
    """What the install's screens call the demonstration made of `packs`, from the table above:
    the names of the domains that load them ("A", "A and B"), else the pack's own id; empty where
    there are none."""
    named: list[str] = []
    for pack in packs:
        found = next(
            (d.demo_name for d in DOMAINS.values() if pack in d.demo_packs and d.demo_name), pack
        )
        if found not in named:
            named.append(found)
    return " and ".join(named) if len(named) < 3 else ", ".join(named[:-1]) + " and " + named[-1]


class UnknownStarter(ValueError):
    """The name is not a starter; the message lists them."""


@dataclass(frozen=True)
class Starter:
    theme: str
    domain: Domain

    @property
    def name(self) -> str:
        return f"{self.theme}-{self.domain.id}"

    @property
    def govuk(self) -> bool:
        return self.theme == "govuk"


def names() -> list[str]:
    return [f"{theme}-{domain}" for theme in THEMES for domain in DOMAINS]


def parse(name: str) -> Starter:
    theme, _, domain = name.partition("-")
    if theme not in THEMES or domain not in DOMAINS:
        raise UnknownStarter(
            f"there is no starter called {name!r}; the starters are {', '.join(names())} "
            "(ospreyflow starters lists them)"
        )
    return Starter(theme, DOMAINS[domain])


def comment(starter: Starter, demo_packs: tuple[str, ...]) -> str:
    """The lines a starter's `osprey.yaml` begins with (ADR-138 decision 1)."""
    packs = ", ".join(demo_packs) if demo_packs else "none"
    return (
        f"# Starter: {starter.name} (ADR-138). A record of the answers it pre-filled, not a "
        "setting:\n"
        f"# theme {starter.theme}; domain {starter.domain.id}; demo packs: {packs}.\n"
    )


def listing() -> list[str]:
    """What `ospreyflow starters` prints: the theme × domain table, then one command per starter."""
    lines = ["Themes:"]
    lines += [f"  {theme}: {about}" for theme, about in THEMES.items()]
    lines.append("Domains:")
    for domain in DOMAINS.values():
        packs = ", ".join(domain.demo_packs) or "no demo data"
        cases = ", ".join(domain.case_domains) or "none chosen"
        accounts = "" if domain.demo_accounts else "; no demo accounts"
        lines.append(f"  {domain.id}: {domain.label} — demo packs: {packs}; case domains: "
                     f"{cases}{accounts}")  # fmt: skip
    lines.append("Starters (ospreyflow install --mode lite --starter <name>):")
    for name in names():
        starter = parse(name)
        extra = ' --service-name "…"' if starter.govuk else ""
        lines.append(f"  {name}: ospreyflow install --mode lite --starter {name}{extra}")
    return lines
