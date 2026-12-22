"""Probable-match examples for the demo (0.7.6 hand-off 009; the owner's word of 18 December 2026).

**Synthetic only (rule 9).** Every name and date here is invented, drawn from `Random(SEED)` or
written below; there is no real dataset behind any of it.

Two datasets of `Person` records, each record carrying the source it came from in its provenance
(`<source>:<dataset id>`, as the other seeds write theirs):

- **`probable-matches`**, read by two cases: prison records, phone subscriber records and property
  seizures. Over the floor of training (ADR-021 Amendment 2: 500 records, 10,000 compared pairs), so
  a person can train its weights and publish them. Its own probable-match rules (ADR-021 Amendment
  1, `RULES`) compare given names by Jaro-Winkler, so an initial still counts for something, and
  the address exactly (hand-off 011).
- **The address is the large dataset's own** (the owner's word of 18 December 2026; ADR-021
  Amendment 3): its domain model adds `address` to Person (`ADDRESS_EXTENSION`), so its rules may
  compare it, and no other dataset's model changes. Prison records and property seizures carry one
  (where the person lives, where the property was seized); phone subscriber records carry none, so
  for them the address says nothing either way. Every address is invented (`_addresses`).
- **`probable-matches-small`**, one case, below the floor, on the default weights: where training
  shows the floor message.

Planted in the large one, each by a label the tests read:

- **the bands** (`BANDS`): pairs scoring 95% and over (probable, drawn as a dashed link), from 80%
  to 95% (possible, found by search alone), and below 80% (never shown);
- **the worked cluster** of the prototype (draft v7): "Vance, Ryan" in prison records, "R Vance" in
  phone subscriber records, "Ryan VANCE" in property seizures, all born 14 March 1991; Ryan VANCE's
  property was seized at another address, which lowers his score a little;
- **one person recorded alike in two sources** (`same-record`), every compared field the same: what
  training needs to estimate how often two records are the same thing (`train` refuses a dataset
  with no such pair);
- **a namesake**, another Ryan Vance born on another day, below 80%: found by name, never grouped;
- **two decisions** (`DECISIONS`): a pair confirmed the same (a Same as added by one analyst and
  verified by another), and a pair marked not the same, with a reason.

Where both records of a planted pair carry an address: a probable pair (one person) has the same
one; a possible pair's prison record is of no fixed abode (no address), so the address says nothing
and its band is the names' and date's; a pair below 80% (two people) has two.

The scores are the resolver's own (`resolve`), never written here: the tests hold them to the bands.
On the default weights Ryan VANCE scores 99.97% (the address lowers him from 100%); on the weights
the dataset trains (ADR-021 Amendment 2), the prototype's figures: about 91% and R Vance about 97%.
"""

from __future__ import annotations

import random
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import lru_cache

from schemas.dataset_model import ModelExtension
from schemas.domain import (
    AuditStub,
    EntityTypeDef,
    Handling,
    Node,
    PropertyDef,
    PropertyType,
    Provenance,
    ProvenanceState,
    ResolutionConfig,
    SourceRef,
)

from .datasets import PROBABLE_MATCHES, PROBABLE_MATCHES_SMALL

SEED = 1809
PRISON, SUBSCRIBERS, SEIZURES = "pm-prison-records", "pm-phone-subscribers", "pm-property-seizures"
SOURCES = (PRISON, SUBSCRIBERS, SEIZURES)
#: The sources whose records carry an address (hand-off 011).
ADDRESSED = (PRISON, SEIZURES)
#: The address the large dataset's own model adds to Person (ADR-021 Amendment 3), as the model
#: records it and as the type the rules are checked against holds it.
ADDRESS_EXTENSION = ModelExtension(
    name="address", kind="property", on_type="Person", added_in=1, value_type=PropertyType.STRING
)
ADDRESS = PropertyDef(name="address", type=PropertyType.STRING)
#: The large dataset's own probable-match rules (ADR-021 Amendments 1 and 3).
RULES = ResolutionConfig(
    blocking=["soundex(family_name)", "year(date_of_birth)"],
    comparisons=[
        "jaro_winkler(family_name)", "jaro_winkler(given_names)", "exact(date_of_birth)",
        "exact(address)",
    ],
)  # fmt: skip
PROBABLE, POSSIBLE = 0.95, 0.80
BACKGROUND, SMALL = 900, 60
_HANDLING = Handling(
    classification="OFFICIAL", handling_code="P", originator="demo-unit", owning_unit="demo-unit"
)
_WHEN = datetime(2026, 12, 18, tzinfo=UTC)

#: Invented name parts, joined into surnames no real register holds together.
_FIRST = ["Ash", "Brack", "Cald", "Dun", "Elm", "Fen", "Gorr", "Hal", "Ing", "Kell", "Lang",
          "Marr", "Nor", "Orch", "Pell", "Quar", "Rook", "Sand", "Thorn", "Ulv", "Wren", "Yarl",
          "Brin", "Cobb", "Drey", "Fald", "Garth", "Hurst", "Lorn", "Mott"]  # fmt: skip
_LAST = ["wick", "ford", "ley", "more", "stone", "by", "ham", "ton", "well", "dale", "croft",
         "worth", "mere", "holt", "gate", "shaw", "field", "ridge", "brook", "cote"]  # fmt: skip
_GIVEN = ["Alder", "Briony", "Corin", "Delphine", "Emrys", "Fenella", "Gareth", "Hollis", "Imogen",
          "Jory", "Kestrel", "Linnet", "Marlow", "Nell", "Orrin", "Perrin", "Quinlan", "Rowena",
          "Soren", "Tamsin", "Ulric", "Verity", "Wystan", "Yestin", "Zillah", "Anwen", "Bram",
          "Cerys", "Dafydd", "Elowen", "Fintan", "Greer", "Hywel", "Isolde", "Jago", "Kerensa",
          "Lowen", "Merryn", "Nye", "Ottilie"]  # fmt: skip


@dataclass(frozen=True)
class Planted:
    """A planted pair, by label, and the band it is meant to fall in."""

    label: str
    band: str  # "probable", "possible" or "below"
    a: str
    b: str


@dataclass(frozen=True)
class Decision:
    label: str
    kind: str  # "same" (confirmed, verified by a second analyst) or "not_same"
    a: str
    b: str
    reason: str


@dataclass
class World:
    large: list[Node] = field(default_factory=list)
    small: list[Node] = field(default_factory=list)
    planted: list[Planted] = field(default_factory=list)
    decisions: list[Decision] = field(default_factory=list)


def _person(
    node_id: str,
    family: str,
    given: str,
    born: str | None,
    *,
    source: str,
    dataset: str,
    address: str | None = None,
) -> Node:
    properties: dict[str, object] = {"family_name": family, "given_names": given}
    if born is not None:
        properties["date_of_birth"] = born
    if address is not None:
        properties["address"] = address
    return Node(
        id=node_id, type="Person", properties=properties,
        provenance=Provenance(
            state=ProvenanceState.ASSERTED, first_seen=_WHEN,
            sources=[SourceRef(document_id=f"{source}:{dataset}", locator=node_id,
                               excerpt_hash="")],
        ),
        handling=_HANDLING, audit=AuditStub(created_at=_WHEN, created_by="probable-matches-seed"),
        datasets=[dataset],
    )  # fmt: skip


def _background(rng: random.Random, count: int, dataset: str, prefix: str) -> list[Node]:
    """`count` distinct invented people, born 1965 to 1994, each in one source."""
    seen: set[tuple[str, str, str]] = set()
    nodes: list[Node] = []
    while len(nodes) < count:
        family = rng.choice(_FIRST) + rng.choice(_LAST)
        given = rng.choice(_GIVEN)
        born = f"{rng.randint(1965, 1994)}-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}"
        if (family, given, born) in seen:
            continue
        seen.add((family, given, born))
        nodes.append(_person(f"{prefix}-{len(nodes):04d}", family, given, born,
                             source=rng.choice(SOURCES), dataset=dataset))  # fmt: skip
    return nodes


_STREETS = ["Road", "Lane", "Close", "Street", "Avenue", "Way", "Row", "Gardens"]


def _addresses(rng: random.Random) -> Iterator[str]:
    """Invented addresses, each once: a number, a street and a town of the invented name parts."""
    used: set[str] = set()
    while True:
        made = (
            f"{rng.randint(1, 140)} {rng.choice(_FIRST)}{rng.choice(_LAST)} "
            f"{rng.choice(_STREETS)}, {rng.choice(_FIRST)}{rng.choice(_LAST)}"
        )
        if made not in used:
            used.add(made)
            yield made


def _source_of(node: Node) -> str:
    return node.provenance.sources[0].document_id.split(":", 1)[0]


#: (label, band, first record, second record): each record (family, given, born, source).
_Record = tuple[str, str, str | None, str]
_PAIRS: list[tuple[str, str, _Record, _Record]] = [
    # 95% and over: one part spelt a little differently, or an initial, or a date left out.
    (
        "given-typo-1",
        "probable",
        ("Pellwright", "Delphine", "1972-05-09", PRISON),
        ("Pellwright", "Delphyne", "1972-05-09", SUBSCRIBERS),
    ),
    (
        "given-typo-2",
        "probable",
        ("Quarnby", "Kerensa", "1983-11-21", SEIZURES),
        ("Quarnby", "Kerenza", "1983-11-21", PRISON),
    ),
    (
        "surname-typo-1",
        "probable",
        ("Ostrandel", "Wystan", "1969-02-14", PRISON),
        ("Ostrandle", "Wystan", "1969-02-14", SEIZURES),
    ),
    (
        "surname-typo-2",
        "probable",
        ("Thistlecombe", "Isolde", "1990-07-30", SUBSCRIBERS),
        ("Thistlecomb", "Isolde", "1990-07-30", PRISON),
    ),
    (
        "initial-1",
        "probable",
        ("Merrivale", "Corin", "1977-01-03", PRISON),
        ("Merrivale", "C", "1977-01-03", SUBSCRIBERS),
    ),
    (
        "initial-2",
        "probable",
        ("Brackenridge", "Ottilie", "1986-09-12", SEIZURES),
        ("Brackenridge", "O", "1986-09-12", SUBSCRIBERS),
    ),
    (
        "no-date-1",
        "probable",
        ("Haldane-Rook", "Fintan", "1981-04-26", PRISON),
        ("Haldane-Rook", "Fintan", None, SUBSCRIBERS),
    ),
    (
        "no-date-2",
        "probable",
        ("Wrenfold", "Elowen", "1974-12-08", SEIZURES),
        ("Wrenfold", "Elowen", None, PRISON),
    ),
    # Every compared field the same, the address too (hand-off 011): what training needs.
    (
        "same-record",
        "probable",
        ("Ashwell", "Tamsin", "1976-08-19", PRISON),
        ("Ashwell", "Tamsin", "1976-08-19", SEIZURES),
    ),
    # 80% to 95%: both names spelt a little differently, born the same day.
    (
        "both-close-1",
        "possible",
        ("Hardwicke", "Bryony", "1979-06-17", PRISON),
        ("Hardwick", "Briony", "1979-06-17", SUBSCRIBERS),
    ),
    (
        "both-close-2",
        "possible",
        ("Calderbank", "Merryn", "1988-03-05", SEIZURES),
        ("Calderbanke", "Merrin", "1988-03-05", PRISON),
    ),
    (
        "both-close-3",
        "possible",
        ("Dunsforth", "Lowenna", "1971-10-22", SUBSCRIBERS),
        ("Dunsford", "Lowena", "1971-10-22", SEIZURES),
    ),
    (
        "both-close-4",
        "possible",
        ("Ingleby", "Greere", "1993-08-11", PRISON),
        ("Inglebey", "Greer", "1993-08-11", SEIZURES),
    ),
    (
        "both-close-5",
        "possible",
        ("Kellaway", "Hywell", "1968-01-29", SUBSCRIBERS),
        ("Kelaway", "Hywel", "1968-01-29", PRISON),
    ),
    (
        "both-close-6",
        "possible",
        ("Langstrothe", "Cerys", "1985-05-19", SEIZURES),
        ("Langstroth", "Ceris", "1985-05-19", SUBSCRIBERS),
    ),
    # Below 80%: the same names, born on another day.
    (
        "other-day-1",
        "below",
        ("Mottram", "Anwen", "1970-02-02", PRISON),
        ("Mottram", "Anwen", "1975-09-14", SUBSCRIBERS),
    ),
    (
        "other-day-2",
        "below",
        ("Norwood-Hale", "Bram", "1982-06-06", SEIZURES),
        ("Norwood-Hale", "Bram", "1984-03-27", PRISON),
    ),
    (
        "other-day-3",
        "below",
        ("Orchardson", "Jago", "1966-11-11", SUBSCRIBERS),
        ("Orchardson", "Jago", "1967-01-23", SEIZURES),
    ),
    (
        "other-day-4",
        "below",
        ("Rookesby", "Nye", "1991-12-01", PRISON),
        ("Rookesby", "Nye", "1980-04-17", SEIZURES),
    ),
]

#: The worked cluster (the prototype, draft v7), and its namesake.
VANCE_PRISON, VANCE_SUBSCRIBER, VANCE_SEIZURE, VANCE_NAMESAKE = (
    "pm-vance-prison", "pm-vance-subscriber", "pm-vance-seizure", "pm-vance-namesake",
)  # fmt: skip
#: Where the prison record says Ryan Vance lives, and where the seized property was: invented.
VANCE_HOME = "14 Gorrbrook Close, Wrenmere"
VANCE_SEIZED_AT = "Unit 6, Kellgate Yard, Marrowcote"


def generate() -> World:
    """The whole demo population, the same on every run."""
    rng = random.Random(SEED)
    large, small = PROBABLE_MATCHES.id, PROBABLE_MATCHES_SMALL.id
    world = World()
    world.large.extend(_background(rng, BACKGROUND, large, "pm-bg"))
    for label, band, first, second in _PAIRS:
        ids = (f"pm-{label}-a", f"pm-{label}-b")
        for node_id, (family, given, born, source) in zip(ids, (first, second), strict=True):
            world.large.append(_person(node_id, family, given, born, source=source,
                                       dataset=large))  # fmt: skip
        world.planted.append(Planted(label, band, *ids))
    world.large.extend([
        _person(VANCE_PRISON, "Vance", "Ryan", "1991-03-14", source=PRISON, dataset=large,
                address=VANCE_HOME),
        _person(VANCE_SUBSCRIBER, "Vance", "R", "1991-03-14", source=SUBSCRIBERS, dataset=large),
        _person(VANCE_SEIZURE, "VANCE", "Ryan", "1991-03-14", source=SEIZURES, dataset=large,
                address=VANCE_SEIZED_AT),
        _person(VANCE_NAMESAKE, "Vance", "Ryan", "1987-09-02", source=SUBSCRIBERS, dataset=large),
    ])  # fmt: skip
    world.planted.extend([
        Planted("vance-subscriber", "probable", VANCE_PRISON, VANCE_SUBSCRIBER),
        Planted("vance-seizure", "probable", VANCE_PRISON, VANCE_SEIZURE),
        Planted("vance-namesake", "below", VANCE_PRISON, VANCE_NAMESAKE),
    ])  # fmt: skip
    world.decisions = [
        Decision("confirmed", "same", "pm-both-close-1-a", "pm-both-close-1-b",
                 "Same prison number on both records; checked against the custody file."),
        Decision("not-the-same", "not_same", "pm-given-typo-2-a", "pm-given-typo-2-b",
                 "Twin sisters: the custody photographs are of two people."),
    ]  # fmt: skip
    _address_the_large_dataset(world)
    world.small.extend(_background(random.Random(SEED + 1), SMALL, small, "pm-small"))
    return world


def _address_the_large_dataset(world: World) -> None:
    """An address on each prison and seizure record that has none, from its own generator (so the
    people drawn above are the same with or without it); then each planted pair's, as the module
    says: a probable pair's one address, a possible pair's prison record of no fixed abode."""
    made = _addresses(random.Random(SEED + 2))
    for node in world.large:
        if _source_of(node) in ADDRESSED and "address" not in node.properties:
            node.properties["address"] = next(made)
    by_id = {n.id: n for n in world.large}
    for planted in world.planted:
        a, b = by_id[planted.a], by_id[planted.b]
        if planted.label.startswith("vance") or not ("address" in a.properties
                                                    and "address" in b.properties):  # fmt: skip
            continue
        if planted.band == "probable":
            b.properties["address"] = a.properties["address"]
        elif planted.band == "possible":
            (a if _source_of(a) == PRISON else b).properties.pop("address")


def ruled(entity_type: EntityTypeDef) -> EntityTypeDef:
    """`Person` as the large dataset holds it: with the address its own model adds, and its own
    rules."""
    return entity_type.model_copy(
        update={"resolution": RULES, "properties": [*entity_type.properties, ADDRESS]}
    )


@lru_cache(maxsize=1)
def person() -> EntityTypeDef:
    from ontology.loader import load_default_ontology

    return next(e for e in load_default_ontology().entity_types if e.name == "Person")


def band_of(score: float) -> str:
    return "probable" if score >= PROBABLE else "possible" if score >= POSSIBLE else "below"
