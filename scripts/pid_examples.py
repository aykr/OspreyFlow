"""The Prison Intelligence demo's worked examples: what a person finds already made when they open
Fenwick Moor (plan v4.2, Step 0; ADR-127 amendment, the owner's diff in `reports/`).

Every example is made **through the product's routes, as a demo persona**, by `Examples`, which
`play_pid_chapters.py --chapter examples` plays after chapters 9 and 12. Nothing here writes a
store: each change is a request to the running Conduit, audited by the persona's id, exactly as a
person's would be. All of it is synthetic: the names, places and numbers are the demo's invented
ones (`pid_plan.py`, `pid_chapter12.py`).

**Each step is found before it is made**, so a second play adds nothing: a purpose already set, a
question already asked and a report already titled are kept as they are, never changed or
duplicated. An example a person has since changed is left as they left it.

**Who does what** (the owner's ruling (b), 12 December): the case's Author is the demo
administrator, who also verifies what the analyst adds; the analyst drafts; no second analyst
account is made. At the play's end Fenwick Moor is handed to the demo analyst, its Author from then
on (the owner, 14 December 2026, cowork 038 §2): the administrator's steps come first.

This module holds the steps; `play_pid_chapters.Session` makes the calls. It takes any object with
that `call(persona, method, path, body=None, *, ok=...)`, so the golden test
(`tests/test_pid_examples.py` of the build tools) plays it against a recording fake.
"""

from __future__ import annotations

import urllib.parse
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

#: The case's Author (the demo administrator), and the analyst who drafts beside them.
AUTHOR = "admin"
ANALYST = "analyst"
#: The demo administrator (`osprey-demo-admin`), who holds Admin › Maps.
ADMIN = "admin"
#: The basemaps the demo's maps open on, best first (cowork 013), each once its local file is built.
DEMO_MAPS = ("osm-local-great-britain", "osm-local-berkshire")


class Calls(Protocol):
    def call(
        self,
        persona: str,
        method: str,
        path: str,
        body: Any = None,
        *,
        ok: Sequence[int] = (200, 201, 202, 204),
    ) -> Any: ...

    def upload(
        self,
        persona: str,
        path: str,
        data: bytes,
        *,
        content_type: str = "text/csv",
        ok: Sequence[int] = (200, 201),
    ) -> Any: ...


class ExampleStop(Exception):
    """A step's read-back did not hold what it made: the play stops there, naming the step."""


# --- the case's purpose and questions (prototype: About this case) --------------------------------

PURPOSE = (
    "Find who organises the throw-overs at Fenwick Moor, and how, so they can be disrupted."
)
#: (question, the hypothesis of the dossier that answers it, or None while it is open).
QUESTIONS: tuple[tuple[str, str | None], ...] = (
    ("Who orchestrates the throw-overs?", None),
    ("Where and when do the packages arrive?", "Callum Vance throws the packages himself"),
    ("How are they organised?", None),
    ("What can be done to disrupt them?", None),
)
#: (dossier, the open question it addresses): the prototype's Dossiers, where questions 1 and 3
#: show the dossier working on them (cowork 033 §2, p35 option (a)). Question 2's dossier is its
#: answer, above.
DOSSIER_QUESTIONS: tuple[tuple[str, str], ...] = (
    ("Ryan Vance runs the handset supply on Wing F", "Who orchestrates the throw-overs?"),
    ("A family network on Wing F organises the throw-overs", "How are they organised?"),
)


# --- the reports (prototype: Reports, the canvas) -------------------------------------------------


@dataclass(frozen=True)
class BlockSpec:
    source: str  # "event" | "item" | "dossier"
    kind: str  # an event's link type, an item's type, or (for a dossier) its hypothesis
    view: str
    property: str | None = None
    date_from: str | None = "2026-03-01"
    date_to: str | None = "2026-04-30"

    def body(self, dossiers: dict[str, str]) -> dict[str, Any]:
        out: dict[str, Any] = {"source": self.source, "view": self.view}
        out["kind"] = dossiers[self.kind] if self.source == "dossier" else self.kind
        if self.property is not None:
            out["property"] = self.property
        if self.source == "event":
            out["date_from"], out["date_to"] = self.date_from, self.date_to
        return out


@dataclass(frozen=True)
class ReportSpec:
    title: str
    maker: str
    publish: bool
    blocks: tuple[BlockSpec, ...]


#: The prototype's two reports. "Throw-over weeks" is published with four blocks; its calls block is
#: the one whose events include some the analyst is not cleared for, so it carries the withheld
#: note when the analyst reads it (`BlockFigures.withheld`). "Wing F visits" is a draft of two.
REPORTS: tuple[ReportSpec, ...] = (
    ReportSpec(
        "Throw-over weeks",
        AUTHOR,
        True,
        (
            BlockSpec("event", "OCCURRED_AT", "over_time"),
            BlockSpec("event", "COMMUNICATED_WITH", "over_time"),
            BlockSpec("event", "VISITED", "day_hour"),
            BlockSpec("dossier", "Ryan Vance runs the handset supply on Wing F", "summary"),
        ),
    ),
    ReportSpec(
        "Wing F visits",
        ANALYST,
        False,
        (
            BlockSpec("event", "VISITED", "over_time"),
            BlockSpec("event", "VISITED", "table"),
        ),
    ),
)


# --- the Studio's examples (prototype: Domain model; Sources and pipelines; Runs and lists) -------

#: The data engineer, who registers the sources, keeps the lists and the domain model.
ENGINEER = "engineer"


@dataclass(frozen=True)
class Extension:
    name: str
    kind: str  # "entity_type" | "link_type" | "property"
    on_type: str | None = None
    pole_class: str | None = None
    value_type: str | None = None
    indexed: bool = False

    def body(self, added_in: int) -> dict[str, Any]:
        out: dict[str, Any] = {"name": self.name, "kind": self.kind, "added_in": added_in}
        for key in ("on_type", "pole_class", "value_type"):
            if getattr(self, key) is not None:
                out[key] = getattr(self, key)
        if self.indexed:
            out["indexed"] = True
        return out


@dataclass(frozen=True)
class ModelStep:
    """One version of the dataset's domain model as the prototype's history has it."""

    version: int
    said: str
    packs: tuple[str, ...]
    added: tuple[Extension, ...] = ()


#: The domain pack the Justice and public safety pack is in the product ("niem").
JUSTICE_PACK = "niem"
#: Versions 1 to 3 are made live before the pack's pipelines are deployed (the owner's ruling (b),
#: 13 December), so no pipeline is marked as needing attention; version 4 after the loads (it adds a
#: type no pipeline writes); then one draft is left open.
MODEL_BEFORE_PIPELINES: tuple[ModelStep, ...] = (
    ModelStep(1, "core only", ()),
    ModelStep(2, "added the Justice and public safety pack", (JUSTICE_PACK,)),
    ModelStep(
        3,
        "added Person.prisoner_number",
        (JUSTICE_PACK,),
        (Extension("prisoner_number", "property", on_type="Person", value_type="string",
                   indexed=True),),
    ),
)  # fmt: skip
MODEL_AFTER_PIPELINES = ModelStep(
    4,
    "added SIM card",
    (JUSTICE_PACK,),
    (Extension("SimCard", "entity_type", pole_class="object"),),
)
#: The open draft: version 5, one property more, never made live.
MODEL_DRAFT = ModelStep(
    5,
    "draft: Incident.search_outcome",
    (JUSTICE_PACK,),
    (Extension("search_outcome", "property", on_type="Incident", value_type="string"),),
)

#: What every source is registered with when its pipeline says nothing (the pack is OFFICIAL
#: throughout, chapter 12's files PUBLIC, and both say so in their pipelines' handling).
DEFAULT_MARKING = "OFFICIAL"
#: A source's whole marking where no pipeline names one (INT 171): the pack's recipes' own parts
#: (`pid_nomis_prisoners_recipe.yaml`), taken from a pipeline when one holds them all.
PACK_MARKING = {
    "classification": DEFAULT_MARKING,
    "handling_code": "P",
    "originator": "fenwick-moor-security",
    "owning_unit": "fenwick-moor-security",
}
LEGAL_BASIS = "Synthetic demonstration data"

#: The draft pipeline a person finds part-made. The seed already enters the reports pipeline as a
#: draft; this one is a second, made through Connect.
DRAFT_PIPELINE = "Intelligence reports"
DRAFT_PIPELINE_FILE = "pid_intel_reports.csv"

#: The Wings list (a lookup of the dataset's own): Fenwick Moor's six wings and Harwood Grange's
#: eight, invented, as the case's site plans draw them.
WINGS_FILE = "examples_wings.csv"
WINGS_ROWS: tuple[tuple[str, str, str], ...] = (
    *((f"FM-{w}", f"Wing {w}", "Fenwick Moor") for w in "ABCDEF"),
    *((f"HG-{w}", f"Wing {w}", "Harwood Grange") for w in "ABCDEFGH"),
)
#: The wing visits log (hand-off 064, the owner's p46): one small synthetic file loaded into the
#: dataset's folder and **left unregistered**, so "Files loaded but not registered" lists it and
#: Data sources draws a Register row for it. Fictitious names, no phone number, no real data. It
#: is loaded through the same upload route as the lists' files, and `sources` leaves it out.
VISITS_LOG_FILE = "examples_wing_visits_log.csv"
VISITS_LOG_ROWS: tuple[tuple[str, str, str, str, str], ...] = (
    ("VL-001", "2026-03-02", "Wing A", "Marlowe Ashby", "Sister"),
    ("VL-002", "2026-03-02", "Wing C", "Tamsin Verity", "Friend"),
    ("VL-003", "2026-03-09", "Wing B", "Odell Prentiss", "Solicitor"),
    ("VL-004", "2026-03-09", "Wing A", "Marlowe Ashby", "Sister"),
    ("VL-005", "2026-03-16", "Wing F", "Isidore Wray", "Brother"),
)
#: The Watched numbers list: the deployment's screening list, its people by the numbers they use.
WATCHED_FILE = "examples_watched_numbers.csv"
WATCHED_LIST = "Watched numbers"
#: The list's file, shipped with the pack and named by its SHA-256 in
#: `connectors/screening/synthetic.sha256`, so rule 9 admits it as synthetic by its content: an
#: uploaded list that is not one of the repository's own files is real data and is refused
#: (`list_connector.admit_list`; `sweep`, 13 December 2026). Uploaded byte for byte.
WATCHED_FIXTURE = Path(__file__).resolve().parents[1] / "packages" / "demo_fixtures" / (
    "pid_watched_numbers.csv"
)


def csv_bytes(header: Sequence[str], rows: Sequence[Sequence[str]]) -> bytes:
    lines = [",".join(header), *(",".join(r) for r in rows)]
    return ("\n".join(lines) + "\n").encode()


# --- the board and submitted data (prototype: Board; Submitted data; Review submitted data) ------

BOARD = "Wing F phones"
#: Every drawn item and link says where it came from (ADR-143 Amendment 8 item 7: the route refuses
#: one without; `sweep`, 13 December 2026).
SOURCE_NOTE = "Wing F cell search, 17 March 2026, and the seized handset's contacts (synthetic)"
#: 070 (the review copy's p57; hand-off 058 part 2, D-241): Review submitted data's Evidence
#: column names a waiting item's evidence, the Documents its board links it to by `MENTIONED_IN`.
#: The handset, verified and left waiting, is given this one file through *Attach evidence*. Its
#: words are its own (a Document's id is its content's: a case document's words would be that one).
EVIDENCE_ON = "handset"
EVIDENCE_NAME = "Cell F2-17 handset, search officer's note.txt"
EVIDENCE_TEXT = """Search officer's note, cell F2-17, Wing F, Tuesday 17 March 2026 (synthetic).

The handset was found taped under the bed frame, switched off, with a second SIM in its tray.
Bagged and labelled at 10:42; the seizure record has the full list.
"""
EVIDENCE_SHOWS = "Where the handset was found, and that it held a second SIM"


#: The board example's own label, named once: the walkthrough table leaves part of it.
BOARD_STEP = "the board and submitted data"
#: 0.7.6 item 8.40 (hand-off 021, option (a)): in the walkthrough mode (`demo add
#: prison-intelligence --complete --walkthrough`), each walkthrough step (`DEMO_GUIDE.md`'s
#: heading) whose "Do:" a person does, and the examples step it leaves unplayed: the whole step
#: (`None`), or a part of it
#: (`"merge"`, the board's merge). Everything a walkthrough step only reads is played. Held to the
#: guide's headings and the player's labels by `test_pid_examples.py`.
#:
#: Read rather than done, so played: 3.3 (the reader makes a new case; Fenwick Moor's purpose and
#: questions are read in 3.2), 8.2 (the reader writes their own rule; the seeded ones are 8.1's),
#: 9.2 and 9.4 (the reader's own report and dossier; the seeded ones are 9.1's and 9.3's), 6.1, 6.3
#: and 6.4 (the search note leaves findings to review; the reader draws and verifies their own).
#: 2.1 reads the Live tag; with version 4 left for 2.2 and 2.4 there is no Draft tag until the
#: reader's own draft.
WALKTHROUGH_LEFT: dict[str, tuple[str, str | None]] = {
    "1.3": ("the default map", None),
    "2.2": ("the domain model, version 4 and the open draft", None),
    "2.4": ("the domain model, version 4 and the open draft", None),
    "7.1": (BOARD_STEP, "merge"),
}


@dataclass(frozen=True)
class DrawnSpec:
    """An item drawn on the board, by whom, and where it ends: added (left), verified (by the
    administrator, then waiting for review), merged (verified, then merged by the engineer) or
    rejected (by the administrator, with a reason: back to Added)."""

    key: str
    by: str
    type: str
    label: str
    properties: tuple[tuple[str, str], ...]
    ends: str  # "added" | "verified" | "merged" | "rejected"
    reason: str = ""


#: Each item's properties are ones its type declares (or its identifiers), the required ones given:
#: an Endpoint its `value_normalised`, a Device its `imei` (`sweep`, 13 December 2026: 422
#: not_a_property). The IMEI is made up; the numbers are Ofcom's drama range.
#: Every item is drawn by the analyst: only a board's creator may draw on it (R94, FC8;
#: `Boards.open`'s `may_draw`), so the engineer's part is the merge (`sweep`, 13 December 2026:
#: 403 right_required on the engineer's item).
DRAWN: tuple[DrawnSpec, ...] = (
    DrawnSpec("alias", ANALYST, "Person", "R. Vance (alias)",
              (("family_name", "Vance"), ("given_names", "R.")), "merged"),
    DrawnSpec("number", ANALYST, "Endpoint", "07700 900 417",
              (("value_raw", "07700 900417"), ("value_normalised", "+447700900417"),
               ("endpoint_kind", "msisdn")), "merged"),
    DrawnSpec("handset", ANALYST, "Device", "Handset found in cell F2-17",
              (("imei", "350000009004170"),), "verified"),
    DrawnSpec("sim", ANALYST, "Endpoint", "Second SIM in the handset",
              (("value_raw", "07700 900418"), ("value_normalised", "+447700900418"),
               ("endpoint_kind", "msisdn")), "verified"),
    DrawnSpec("visitor", ANALYST, "Person", "Jay (visitor)",
              (("family_name", "Jay"),), "rejected", "Only one source names him; no second."),
    DrawnSpec("drop", ANALYST, "Location", "Yard 04 drop point",
              (("name", "Yard 04 drop point"),), "added"),
    DrawnSpec("payphone", ANALYST, "Endpoint", "Wing F payphone",
              (("value_raw", "07700 900911"), ("value_normalised", "+447700900911"),
               ("endpoint_kind", "msisdn")), "rejected",
              "This is the landing payphone, already held."),
    #: Hand-off 077: the two ends of the one link of a new kind (below). Added, never verified.
    DrawnSpec("drone", ANALYST, "Asset", "Drone (synthetic)", (), "added"),
    DrawnSpec("prison", ANALYST, "Location", "Fenwick Moor Prison",
              (("name", "Fenwick Moor Prison"),), "added"),
)  # fmt: skip
#: (from, link type, to, ends): links drawn between the drawn items.
DRAWN_LINKS: tuple[tuple[str, str, str, str], ...] = (
    ("alias", "USES", "number", "merged"),
    ("sim", "PAIRED_WITH", "handset", "added"),
)
#: Hand-off 077, v9's sample (Proposals: "New type: Drone, with the link 'Flown over'"): one link
#: of a new kind, drawn last through the link form's `new_type`, so it lands as a `type_proposal`
#: under Proposals. The name is a type name's casing (`LinkTypeService._check_name`).
NEW_LINK_TYPE = "FLOWN_OVER"
NEW_LINK_REASON = "A drone was seen flying over the wall before a throw-over (synthetic)."
DRONE_LABEL = "Drone (synthetic)"
PRISON_LABEL = "Fenwick Moor Prison"


# --- the Wing F search note (prototype: A document) ----------------------------------------------

NOTE_NAME = "Wing F search note.txt"
#: An invented note. The recogniser proposes people, places and valid phone numbers from it; the
#: play places five findings on the board, dismisses five and leaves the rest to review.
NOTE_TEXT = """Wing F cell search, Fenwick Moor, Tuesday 17 March 2026.

Officers searched cells F2-17 and F2-18 on Wing F after the Yard 04 throw-over on Sunday 15 March.
Ryan Vance was in cell F2-17. A handset was found taped under the bed frame, with a second SIM.
Callum Vance and Dominic Fairlop were on the landing during the search.
Kieran Thackwray told the officer that Marcus Ellery arranges the packages from outside.
The handset's contacts held 07700 900640, 07700 900718 and 07700 900417.
A note in cell F2-18 named Lewis Penhallow and the number 07700 900911.
Rory Skellion was seen near Yard 03 the evening before. Aaron Wetherill was moved to Harwood Grange.
Gareth Holmcroft, the cellmate in F2-18, would not answer.
The van seen on Priory Road and the A338 Salisbury Road was not traced from here.
"""
#: Hand-off 076 item 2: the prototype's other document (v9: "Visit log 21 March.pdf") and two more,
#: as text, the one kind a case's upload keeps that reads as words. Synthetic: demo names only.
CASE_DOCUMENTS: tuple[tuple[str, str], ...] = (
    ("Visit log 21 March.txt", """Visits log, Fenwick Moor, Saturday 21 March 2026.

14:05 Visit booked for Ryan Vance, Wing F. Visitor signed in as a family friend.
14:40 Visit ended early; the visitor left the visits hall by the main gate.
15:10 Callum Vance was seen on the visits hall camera, speaking to the same visitor.
"""),
    ("Yard 04 throw-over report.txt", """Incident report, Fenwick Moor, Sunday 15 March 2026.

At 21:50 a package was thrown over the fence into Yard 04 from the Priory Road side.
Officers recovered it at 21:58. It held a handset, a charger and a second SIM card.
Kieran Thackwray was seen on the yard at the time. The camera on the fence was covered by fog.
"""),
    ("Handset seizure record.txt", """Seizure record, Fenwick Moor, Tuesday 17 March 2026.

One handset seized from cell F2-17, Wing F, with a SIM card ending 2290.
The handset was bagged and sealed by the searching officer and passed to the security office.
Calls from the handset in the fortnight before the seizure are held for the case.
"""),
)
NOTE_PLACE = 5
NOTE_DISMISS = 5
NOTE_DISMISS_REASON = "Already in the dataset, not new from this note."


# --- the rules (prototype: Rules and alerts; plan v4.3's six kinds) -------------------------------

SCHEDULED_RULE = "Numbers called 20 times in a week (weekly)"
SCHEDULED_SENTENCE: dict[str, Any] = {
    "subject": "Endpoint",
    "conditions": [{"op": "equals", "property": "endpoint_kind", "value": "msisdn"}],
    "frequency": {"kind": "count", "link_type": "COMMUNICATED_WITH", "at_least": 20,
                  "within_days": 7},
    "severity": "low",
    "team": "case",
    "runs": "schedule",
    "schedule": {"every": "weekly", "hour": 6, "weekday": 1},
    "scope": "this_case",
}  # fmt: skip
SCREENING_RULE = "Anyone on the Watched numbers list"
#: The watched pattern (*Several items*): a vehicle, its keeper and the keeper's number.
PATTERN_RULE = "Keeper's vehicle at the wall after a Wing F call"
#: The journey's rule over several items: the coordinator, his number, the second seized
#: handset, and the SIM in it that called the number (chapter 9's seized media). The graph
#: matches a drawn pattern only when every item is joined to the rest by a link (the ArcadeDB
#: adapter; `sweep`, 13 December 2026), and nothing in the data links Yard 04, its throw-over or the
#: grey van to these four, so they are not in the pattern; the map step puts them on the graph.
JOURNEY_RULE = "The coordinator's number called from a handset seized on Wing F"
#: The name it was first drawn under, kept as a draft on `sweep` by the play that stopped.
JOURNEY_EARLIER_NAMES: tuple[str, ...] = (
    "A throw-over at Yard 04 within two hours of a call from the coordinator's number, "
    "while the grey van was seen nearby",
)
#: (var, plan key) for the pinned items; the SIM (`s`) is found by the pattern, not pinned.
JOURNEY_PINS: tuple[tuple[str, str], ...] = (
    ("p", "coordinator"),
    ("n", "number:coordinator"),
    ("d", "handset:batch2"),
)
#: Every item joined: the coordinator uses the number; the SIM called it and sits in the handset.
JOURNEY_EDGES: tuple[tuple[str, str, str], ...] = (
    ("p", "USES", "n"),
    ("s", "COMMUNICATED_WITH", "n"),
    ("s", "PAIRED_WITH", "d"),
)


# --- the graph (prototype: Your cases; Live graph; Search results) -------------------------------

#: The pipeline loaded again once the rules are live, so the rules over new commits fire: the
#: seized handsets' calls, which the journey rule reads.
RELOADED_PIPELINE = "pid-seized-comms"
#: Chapter 9's rule, whose alerts the play leaves as they are (`pid_monitoring.P1_RULE_NAME`).
CHAPTER_9_RULE = "Calls to a number on a seized handset"
#: The case handed to the analyst, so Your cases shows cases with different Authors: Operation
#: Ledger (the analyst) and the home case (both, ruling (b)). Fenwick Moor is the administrator's
#: until the play's last step hands it to the analyst too (`case_author`, cowork 038 §2).
HANDED_CASE = "Operation Ledger (synthetic demo)"
#: The names worth searching, and the fewest Person items each should find.
VANCE_SEARCH = ("Vance", 3)
#: The five kinds of dated event the Timeline and the dock read: throw-overs, cell searches (the
#: plan's finds; both incidents at a place), visits, calls and camera reads.
EVENT_KINDS: tuple[tuple[str, str], ...] = (
    ("throw-overs and cell searches", "OCCURRED_AT"),
    ("visits", "VISITED"),
    ("calls", "COMMUNICATED_WITH"),
    ("camera reads", "PRESENT_AT"),
)


# --- the maps (prototype: Case map; Maps and sites) ---------------------------------------------

#: 0.7.6 item 8.5: the site plan's grid, as the case's own route draws it (A1: "a 10x10 grid").
SITE_GRID = (10, 10)

#: The two story throw-overs (15 March 2026, 09:12 at Yard 03 and 11:13 at Yard 04) and the grey
#: van, by their plan keys; the map step brings each one's yard and cameras with it.
MAP_THROW_OVERS: tuple[str, ...] = ("incident:to:0066", "incident:to:0067")
MAP_VEHICLE = "vehicle:grey-van"
MAP_PINS: tuple[str, ...] = (*MAP_THROW_OVERS, MAP_VEHICLE)
#: The calls on Fenwick Moor's graph (the owner, 13 December 2026: it must open on people with their
#: phones, calls and visits, and `sweep`'s held no call): the principal and his PIN account, the
#: coordinator and his number, which the PIN calls, and the number nobody owns, which the brother's
#: PIN (on the graph from the seed) calls. Added by id, then the links among the view.
#: The principal himself is already on the graph (the seed's starting graph), and a search by his
#: prison number finds nobody (`sweep`, 13 December 2026, after the reinstall): he is not asked for.
CALL_PINS: tuple[str, ...] = (
    "pin:principal", "coordinator", "number:coordinator", "number:unidentified",
)  # fmt: skip
#: The dataset's home case (its Authors the administrator and the analyst): it opens on a linked
#: set too, the family and the calls around the principal, never items whose links cannot draw
#: (the owner, 13 December 2026: 269 items and 0 links after its hub was removed).
HOME_CASE = "Prison Intelligence Dataset (synthetic demo)"
#: Its set is Fenwick Moor's own (the same dataset's items): the people, their phones, calls and
#: visits, the gang and the prison, read from Fenwick Moor's working set; nothing is searched for.


def _pack_pin(pack: str) -> int:
    """The version a pack is pinned at: its own `pack_version`, as the checkout's ontology holds
    it."""
    text = Path(__file__).resolve().parents[1] / "packages" / "ontology" / "packs" / f"{pack}.yaml"
    for line in text.read_text(encoding="utf-8").splitlines():
        if line.startswith("pack_version:"):
            return int(line.partition(":")[2])
    raise ExampleStop(f"the {pack} pack names no pack_version")


@dataclass
class Played:
    """What each step made now and what it found already there, for the run's summary."""

    made: list[str] = field(default_factory=list)
    kept: list[str] = field(default_factory=list)

    def lines(self) -> list[str]:
        return [f"made: {m}" for m in self.made] + [f"kept: {k}" for k in self.kept]


class Examples:
    def __init__(
        self,
        session: Calls,
        case_id: str,
        dataset_id: str,
        *,
        identities: Mapping[str, tuple[str, str, str]] | None = None,
        walkthrough: bool = False,
    ) -> None:
        self.s = session
        #: 0.7.6 item 8.40: leave the steps the walkthrough asks a person to do
        #: (`WALKTHROUGH_LEFT`).
        self.walkthrough = walkthrough
        self.case_id = case_id
        self.dataset_id = dataset_id
        #: plan key -> (type, identifying property, value), for the journey's pinned items.
        self._identities = dict(identities or {})
        self.played = Played()
        self._ids: dict[str, str] = {}
        self.board_id = ""
        self.watched_list_id = ""
        self.journey_rule_id = ""

    def _case(self, *parts: str) -> str:
        return "/".join((f"/v1/investigations/{self.case_id}", *parts))

    def _dossiers(self) -> dict[str, str]:
        """The case's dossiers by hypothesis, as the Author reads them (`seed_pid` writes three)."""
        listed = self.s.call(AUTHOR, "GET", self._case("dossiers"))["dossiers"]
        return {d["hypothesis"]: d["id"] for d in listed}

    # --- the steps, in the plan's order of groups -------------------------------------------------

    def purpose_and_questions(self) -> None:
        """The Author sets the purpose (if none is set) and asks the four questions (each only if
        not yet asked); the answered one names the dossier that answers it."""
        dossiers = self._dossiers()
        absent = [a for _, a in QUESTIONS if a is not None and a not in dossiers]
        if absent:
            raise ExampleStop(f"no dossier {absent[0]!r} to answer a question: seed_pid writes it")
        held = self.s.call(AUTHOR, "GET", self._case("purpose"))
        if not held.get("purpose"):
            self.s.call(AUTHOR, "PUT", self._case("purpose"), {"text": PURPOSE})
            self.played.made.append("the case's purpose")
        else:
            self.played.kept.append("the case's purpose")
        for text, answer in QUESTIONS:
            held_now = self.s.call(AUTHOR, "GET", self._case("purpose"))["questions"]
            asked = {q["text"]: q for q in held_now}
            if text in asked:
                self.played.kept.append(f"question {text!r}")
                continue
            after = self.s.call(AUTHOR, "POST", self._case("purpose", "questions"), {"text": text})
            question = after["questions"][-1]
            self.played.made.append(f"question {text!r}")
            if answer is not None:
                self.s.call(
                    AUTHOR,
                    "PUT",
                    self._case("purpose", "questions", question["id"], "status"),
                    {"status": "answered", "dossiers": [dossiers[answer]]},
                )
        final = self.s.call(AUTHOR, "GET", self._case("purpose"))
        texts = [q["text"] for q in final["questions"]]
        if final.get("purpose") != PURPOSE and "the case's purpose" in self.played.made:
            raise ExampleStop("the purpose did not read back as set")
        missing = [t for t, _ in QUESTIONS if t not in texts]
        if missing:
            raise ExampleStop(f"questions not read back: {missing}")

    def dossiers_questions(self) -> None:
        """Each of two dossiers names the open question it addresses (cowork 033 §2), set by the
        Author through the dossier's own route. A dossier that already names a question, this one or
        another a person chose, is left as it is: a second play changes nothing."""
        dossiers = self._dossiers()
        purpose = self.s.call(AUTHOR, "GET", self._case("purpose"))
        questions = {q["text"]: q["id"] for q in purpose["questions"]}
        for hypothesis, question in DOSSIER_QUESTIONS:
            if hypothesis not in dossiers or question not in questions:
                raise ExampleStop(
                    f"dossier {hypothesis!r} or question {question!r} is not in the case"
                )
            held = self.s.call(AUTHOR, "GET", self._case("dossiers", dossiers[hypothesis]))
            if held.get("question_id") is not None:
                self.played.kept.append(f"dossier {hypothesis!r} addresses its question")
                continue
            self.s.call(AUTHOR, "PUT", self._case("dossiers", dossiers[hypothesis], "question"),
                        {"question_id": questions[question]})  # fmt: skip
            self.played.made.append(f"dossier {hypothesis!r} addresses {question!r}")

    def reports(self) -> None:
        """Each report by its maker, found by title first; its blocks in order, laid out two to a
        row by the report's own Tidy (as the prototype draws them); published when the spec says. A
        report already made under that title is kept, except that one whose blocks all still sit at
        column 0, row 0 (the play's own blocks, never placed: only the last shows; runner 70) is
        tidied once by its maker and, if published, published again. A report whose blocks a
        person has moved is left as it is.

        Hand-off 071 item 3: a report already made under that title but still as the play started
        it (its first version, no block: a play stopped between the start and the blocks) is given
        its blocks now, as a new one would be; one a person has emptied (a later version) is
        kept."""
        dossiers = self._dossiers()
        for spec in REPORTS:
            listed = self.s.call(spec.maker, "GET", self._case("canvas-reports"))["reports"]
            held = next((r for r in listed if r["title"] == spec.title), None)
            only_started = held is not None and held.get("blocks") == 0 and held.get("version") == 1
            if held is not None and not only_started:
                self._lay_out_if_stacked(spec, self._case("canvas-reports", held["id"]))
                continue
            for block in spec.blocks:
                if block.source == "dossier" and block.kind not in dossiers:
                    raise ExampleStop(f"report {spec.title!r} cites dossier {block.kind!r}, absent")
            if held is None:
                made = self.s.call(
                    spec.maker, "POST", self._case("canvas-reports"), {"title": spec.title}
                )
            else:
                made = held
            report = self._case("canvas-reports", made["id"])
            for block in spec.blocks:
                self.s.call(spec.maker, "POST", f"{report}/blocks", block.body(dossiers))
            if len(spec.blocks) > 1:
                self.s.call(spec.maker, "POST", f"{report}/tidy")
            if spec.publish:
                self.s.call(spec.maker, "POST", f"{report}/publish")
            view = self.s.call(spec.maker, "GET", report)
            if len(view["blocks"]) != len(spec.blocks) or bool(view["published"]) != spec.publish:
                raise ExampleStop(
                    f"report {spec.title!r} read back with {len(view['blocks'])} blocks, "
                    f"published {view['published']}"
                )
            if held is not None:
                self.played.made.append(
                    f"report {spec.title!r} given its {len(spec.blocks)} blocks"
                    f"{', published' if spec.publish else ', draft'}"
                )
                continue
            self.played.made.append(
                f"report {spec.title!r} ({len(spec.blocks)} blocks"
                f"{', published' if spec.publish else ', draft'})"
            )

    def _lay_out_if_stacked(self, spec: ReportSpec, report: str) -> None:
        view = self.s.call(spec.maker, "GET", report)
        places = [(b.get("block") or {}) for b in view.get("blocks", [])]
        if len(places) < 2 or any((p.get("x", 0), p.get("y", 0)) != (0, 0) for p in places):
            self.played.kept.append(f"report {spec.title!r}")
            return
        self.s.call(spec.maker, "POST", f"{report}/tidy")
        if view.get("published"):
            self.s.call(spec.maker, "POST", f"{report}/publish")
        self.played.made.append(
            f"report {spec.title!r} laid out two to a row"
            + (" and published again" if view.get("published") else "")
        )

    #: The prototype's Report trends (walkthrough step 10): alerts by week, split by rule.
    TREND = {"title": "Alerts by week, by rule", "source": "alerts", "interval": "week",
             "weeks": 12, "group_by": "rule"}  # fmt: skip

    def saved_trend(self) -> None:
        """One saved trend in the case (cowork 027), as the analyst through the trends route, so
        Report trends shows a trend and not only its empty state. Found by its title first: a
        second play saves nothing."""
        title = str(self.TREND["title"])
        saved = self.s.call(ANALYST, "GET", self._case("trends"))
        if any(t.get("title") == title for t in saved):
            self.played.kept.append(f"the saved trend {title!r}")
            return
        self.s.call(ANALYST, "POST", self._case("trends"), dict(self.TREND))
        self.played.made.append(f"the saved trend {title!r}")

    # --- small helpers ----------------------------------------------------------------------------

    def _ds(self, *parts: str) -> str:
        return "/".join((f"/v1/datasets/{self.dataset_id}", *parts))

    def _id_of(self, persona: str) -> str:
        if persona not in self._ids:
            self._ids[persona] = str(self.s.call(persona, "GET", "/v1/me")["id"])
        return self._ids[persona]

    def _grade(self, persona: str) -> dict[str, str]:
        """The deployment's grading scheme, as a board's grade fields read it: the second grade
        of source and intelligence, the first handling grade."""
        g = self.s.call(persona, "GET", "/v1/grading-scheme")

        def pick(part: str, at: int) -> str:
            grades = g[part]
            return str(grades[min(at, len(grades) - 1)])

        return {"scheme": g["scheme"], "source": pick("source", 1),
                "intelligence": pick("intelligence", 1),
                "handling": pick("handling", 0)}  # fmt: skip

    def _search(self, persona: str, query: str, group: str | None = None) -> list[dict[str, Any]]:
        body: dict[str, Any] = {"query": query, "limit": 50}
        if group is not None:
            # One type's results alone: the search lists by type then relevance, so an exact
            # identifier's item can sit past the first page of all types (`sweep`, 13 December
            # 2026: "PIN-Z2486ZZ" matched 341 items).
            body["group"] = group
        answer = self.s.call(persona, "POST", self._case("search"), body)
        return list(answer.get("nodes", []))

    def _node(self, persona: str, query: str, type_: str, **props: str) -> dict[str, Any]:
        """One item of the case by its words, its type and the properties named, as `persona`
        reads it. None found, or two, stops the play: it never guesses."""
        hits = [
            n for n in self._search(persona, query)
            if n.get("type") == type_
            and all(str(n.get("properties", {}).get(k, "")).casefold() == v.casefold()
                    for k, v in props.items())
        ]  # fmt: skip
        if len(hits) != 1:
            raise ExampleStop(f"search {query!r} found {len(hits)} {type_} items, not one")
        return hits[0]

    # --- the domain model -------------------------------------------------------------------------

    def _model_to(self, step: ModelStep, *, live: bool = True, owners: bool = False) -> None:
        """Bring the dataset's model to `step`: a draft opened (or the open one at that version),
        saved with the step's packs and every extension so far, and made live unless `live` is
        False. A model already at or past the step is kept as it is."""
        view = self.s.call(ENGINEER, "GET", self._ds("model"))
        held_live, draft = view.get("live"), view.get("draft")
        if held_live is not None and held_live["version"] >= step.version:
            self.played.kept.append(f"domain model version {step.version}")
            return
        if draft is not None and draft["version"] == step.version and not live:
            self.played.kept.append(f"domain model draft {step.version}")
            return
        if draft is None:
            draft = self.s.call(ENGINEER, "POST", self._ds("model", "draft"))
        if draft["version"] != step.version:
            raise ExampleStop(
                f"the open draft is version {draft['version']}, not {step.version}: someone has a "
                "draft open; nothing was changed"
            )
        kept_ext = list(draft.get("extensions", []))
        names = {e["name"] for e in kept_ext}
        extensions = kept_ext + [e.body(step.version) for e in step.added if e.name not in names]
        pin = _pack_pin(JUSTICE_PACK)
        body = {
            "expected_version": draft["version"],
            "expected_revision": draft.get("revision"),
            "packs": {p: pin for p in step.packs},
            "extensions": extensions,
            "reference_lists": list(draft.get("reference_lists", [])),
        }
        saved = self.s.call(ENGINEER, "PUT", self._ds("model", "draft"), body)
        if not live:
            self.played.made.append(f"domain model draft {saved['version']} ({step.said})")
            return
        make: dict[str, Any] = {"version": saved["version"]}
        if owners:
            make["owners"] = {"people": [self._id_of(AUTHOR), self._id_of(ANALYST)]}
        made = self.s.call(ENGINEER, "POST", self._ds("model", "make-live"), make)
        flagged = made.get("flagged") or []
        self.played.made.append(
            f"domain model version {step.version} live ({step.said})"
            + (f"; {len(flagged)} pipeline(s) marked as needing attention" if flagged else "")
        )

    def model_before_pipelines(self) -> None:
        """Versions 1 to 3, before the pack's pipelines are deployed (ruling (b)). The first Make
        live names who answers for the dataset: the administrator and the analyst (the owner, 13
        December), who become its home case's Authors."""
        for i, step in enumerate(MODEL_BEFORE_PIPELINES):
            self._model_to(step, owners=(i == 0))
        versions = self.s.call(ENGINEER, "GET", self._ds("model", "versions"))["versions"]
        if max((v["version"] for v in versions), default=0) < MODEL_BEFORE_PIPELINES[-1].version:
            raise ExampleStop(f"the model's versions read back as {versions}")

    def model_after_pipelines(self) -> None:
        """Version 4 after the loads, then the open draft (version 5)."""
        self._model_to(MODEL_AFTER_PIPELINES)
        self._model_to(MODEL_DRAFT, live=False)

    # --- sources, lists, the draft pipeline, the runs ---------------------------------------------

    def sources(self) -> None:
        """Every file of the dataset's own registered as a source, on the deployment's Files
        connection, with its pipeline's marking and legal basis (or the pack's own when no
        pipeline reads it). Uploaded files are left for a person."""
        connections = self.s.call(ENGINEER, "GET", "/v1/ingest/connections")
        files_conn = next((c for c in connections if c.get("kind") == "files"), None)
        if files_conn is None:
            raise ExampleStop("the deployment offers no Files connection to register sources on")
        # One small file is loaded and left unregistered for a person to declare (hand-off 064).
        header = ("visit_ref", "visit_date", "wing", "visitor", "relationship")
        self._upload(ENGINEER, VISITS_LOG_FILE, csv_bytes(header, VISITS_LOG_ROWS))
        listing = self.s.call(ENGINEER, "GET", self._ds("source-files"))["files"]
        # The dataset's own files are in its folder of the ingest root's `uploaded` area, so they
        # are all "uploaded" (`sweep`, 13 December 2026: none was registered when they were left
        # out); only the files this play uploads for its lists are left out.
        own = [f for f in listing if f["name"] not in (WINGS_FILE, WATCHED_FILE, VISITS_LOG_FILE)]
        held = {s["location"] for s in self.s.call(ENGINEER, "GET", self._ds("sources"))}
        pipelines = self.s.call(ENGINEER, "GET", self._ds("ingest", "recipes"))
        by_file: dict[str, dict[str, Any]] = {}
        for p in pipelines:
            where = p.get("source_location") or ""
            by_file.setdefault(where.rsplit("/", 1)[-1], p)
        made = 0
        whole = [
            dict(p.get("handling") or {})
            for p in pipelines
            if all((p.get("handling") or {}).get(k) for k in PACK_MARKING)
        ]
        pack_marking = {k: (whole[0][k] if whole else v) for k, v in PACK_MARKING.items()}
        for f in own:
            if f["source_location"] in held:
                continue
            pipeline = by_file.get(f["name"], {})
            # INT 171 (seat 1's 091): the pipeline's marking whole, with the units a row may name
            # and the columns that tighten it; a classification alone left every source's profile
            # 409 (`StudioRecipeDraft.ready_for_profile` builds a whole Handling). A file no
            # pipeline reads takes the pack's own parts.
            handling = {**pack_marking, **dict(pipeline.get("handling") or {})}
            label = str(pipeline.get("label") or f["name"]).split(". ")[0]
            self.s.call(ENGINEER, "POST", self._ds("sources"), {
                "connection_id": files_conn["id"],
                "name": label[:200],
                "location": f["source_location"],
                "connector_profile": pipeline.get("connector_profile") or "generic-csv",
                "handling": handling,
                "legal_basis": pipeline.get("legal_basis") or LEGAL_BASIS,
            })  # fmt: skip
            made += 1
        after = self.s.call(ENGINEER, "GET", self._ds("sources"))
        registered = {s["location"] for s in after}
        missing = [f["name"] for f in own if f["source_location"] not in registered]
        if missing:
            raise ExampleStop(f"sources not read back as registered: {missing}")
        (self.played.made if made else self.played.kept).append(
            f"{len(own)} sources registered, {made} of them now"
            if made else f"{len(own)} sources registered, all already"
        )

    def _upload(self, persona: str, name: str, data: bytes) -> str:
        """A file into the dataset's folder through the Connect stage's upload, unless one of that
        name is already offered; its location either way."""
        listing = self.s.call(persona, "GET", self._ds("source-files"))["files"]
        found = next((f for f in listing if f["name"] == name), None)
        if found is not None:
            return str(found["source_location"])
        made = self.s.upload(persona, self._ds("ingest", "source-files") + f"?name={name}", data)
        return str(made["source_location"])

    def lists(self) -> None:
        """The Wings lookup (the dataset's own list, from its own file) and the Watched numbers
        screening list (the deployment's, which the dataset subscribes to)."""
        own = self.s.call(ENGINEER, "GET", self._ds("reference-lists"))
        if any(x.get("name") == "Wings" for x in own):
            self.played.kept.append("the Wings list")
        else:
            where = self._upload(ENGINEER, WINGS_FILE,
                                 csv_bytes(("wing_code", "wing", "establishment"), WINGS_ROWS))
            made = self.s.call(ENGINEER, "POST", self._ds("reference-lists"),
                               {"name": "Wings", "key_column": "wing_code"})  # fmt: skip
            self.s.call(ENGINEER, "POST", self._ds("reference-lists", made["id"], "import"),
                        {"location": where})  # fmt: skip
            self.played.made.append(f"the Wings list ({len(WINGS_ROWS)} rows)")
        # D-371 (0.7.7, D1): the kept read; its Load data lists are a loader's alone.
        deployment = self.s.call(AUTHOR, "GET", "/v1/screening-lists?kind=named_by_rules").get(
            "load_data_lists"
        ) or []
        held = next((x for x in deployment if x.get("name") == WATCHED_LIST), None)
        if held is None:
            where = self._upload(ENGINEER, WATCHED_FILE, WATCHED_FIXTURE.read_bytes())
            held = self.s.call(AUTHOR, "POST", "/v1/screening-lists", {
                "name": WATCHED_LIST, "template": "blank", "location": where,
                "mapping": {"ref": "ref", "primary_name": "name", "identifiers": "number"},
            })  # fmt: skip
        if int(held.get("version") or 0) > 0:
            self.played.kept.append(f"the {WATCHED_LIST} list (version {held['version']})")
        else:
            # A list is read by a rule only once a version of it is kept (`deployment_references`):
            # refreshed now, and its words said if it kept none.
            refresh = f"/v1/screening-lists/{held['id']}/refresh"
            done = self.s.call(AUTHOR, "POST", refresh)
            if done.get("outcome") not in ("updated", "unchanged") or not done.get("version"):
                raise ExampleStop(
                    f"the {WATCHED_LIST} list kept no version: {done.get('outcome')}: "
                    f"{done.get('words')}"
                )
            self.played.made.append(
                f"the {WATCHED_LIST} list (version {done['version']}, {done.get('added', 0)} rows)"
            )
        subs = self.s.call(ENGINEER, "GET", self._ds("screening-subscriptions"))
        if held["id"] not in subs.get("subscribed", []):
            self.s.call(ENGINEER, "PUT", self._ds("screening-subscriptions", held["id"]))
        # The id a rule names is the one the dataset is offered (`rule_editor.list_entries`).
        offered = self.s.call(ENGINEER, "GET", self._ds("reference-lists", "offered"))
        watched = next((x for x in offered if x.get("name") == WATCHED_LIST), None)
        if watched is None:
            raise ExampleStop(
                f"the dataset is not offered the {WATCHED_LIST} list after subscribing: "
                f"offered {[x.get('name') for x in offered]}"
            )
        self.watched_list_id = str(watched["id"])

    def draft_pipeline(self) -> None:
        """"Intelligence reports", connected and left a draft for a person to finish."""
        drafts = self.s.call(ENGINEER, "GET", self._ds("ingest", "recipes"))
        if any(d.get("label") == DRAFT_PIPELINE for d in drafts):
            self.played.kept.append(f"the draft pipeline {DRAFT_PIPELINE!r}")
            return
        listing = self.s.call(ENGINEER, "GET", self._ds("source-files"))["files"]
        source = next((f for f in listing if f["name"] == DRAFT_PIPELINE_FILE), None)
        if source is None:
            raise ExampleStop(f"the dataset offers no {DRAFT_PIPELINE_FILE} to connect")
        self.s.call(ENGINEER, "POST", self._ds("ingest", "recipes"), {
            "label": DRAFT_PIPELINE, "connector_profile": "generic-csv",
            "source_location": source["source_location"],
            "handling": {"classification": DEFAULT_MARKING}, "legal_basis": LEGAL_BASIS,
        })  # fmt: skip
        self.played.made.append(f"the draft pipeline {DRAFT_PIPELINE!r}")

    def runs_seen(self) -> None:
        """What results the dataset's runs hold, read and said (not made: a failed run and a held
        row come from the loads themselves, and Undo is the operator's command until 0.7.6)."""
        outcomes: dict[str, int] = {}
        held_rows = 0
        # The Publish screen's own listing, at every status: `…/ingest/recipes` is Connect's
        # drafts alone, so no published pipeline was ever asked (`sweep`, 13 December 2026:
        # "runs by result: none" over 22 succeeded runs). It is the unit's, so a pipeline of
        # another dataset, which this dataset's runs route does not serve, is passed over.
        for p in self.s.call(ENGINEER, "GET", self._ds("ingest", "recipe-registry")):
            if p.get("status") not in ("published", "flagged"):
                continue
            where = self._ds("ingest", "recipes", p["recipe_id"], "runs")
            answer = self.s.call(ENGINEER, "GET", where, ok=(200, 404))
            runs = answer if isinstance(answer, list) else []
            for r in runs:
                outcome = str(r.get("outcome", "?"))
                outcomes[outcome] = outcomes.get(outcome, 0) + 1
                held_rows += int(r.get("rows_held") or 0) and 1
        said = ", ".join(f"{k} {v}" for k, v in sorted(outcomes.items())) or "none"
        self.played.kept.append(f"runs by result: {said}; runs with rows held: {held_rows}")

    # --- the graph ----------------------------------------------------------------------------

    def graph(self) -> None:
        """Operation Ledger handed to the analyst (Hand over, R90), unless its Author already is;
        then read, as the analyst, that "Vance" finds its people and their aliases and that the
        case's events of every kind are there. The working set and the events are the seed's and
        the loads' own: this step makes none of them, and says what it found."""
        cases = self.s.call(AUTHOR, "GET", "/v1/investigations")
        ledger = next((c for c in cases if c.get("name") == HANDED_CASE), None)
        if ledger is None:
            self.played.kept.append(f"no case {HANDED_CASE!r} on this deployment: not handed over")
        else:
            where = f"/v1/investigations/{ledger['id']}"
            access = self.s.call(AUTHOR, "GET", f"{where}/access")
            analyst = self._id_of(ANALYST)
            if analyst in access.get("authors", []):
                self.played.kept.append(f"{HANDED_CASE!r} is the analyst's")
            else:
                # As the case's Author: the route names which way (0.7.7 P1; 422 `as_required`).
                self.s.call(AUTHOR, "PUT", f"{where}/author/{analyst}?as=author")
                self.played.made.append(f"{HANDED_CASE!r} handed to the analyst")
        word, fewest = VANCE_SEARCH
        # Adviser 056: the search also gives names spelt alike (Vane, Vince); only Vances count.
        people = [
            n
            for n in self._search(ANALYST, word)
            if n.get("type") == "Person"
            and str((n.get("properties") or {}).get("family_name", "")).casefold()
            == word.casefold()
        ]
        if len(people) < fewest:
            raise ExampleStop(f"search {word!r} found {len(people)} people, fewer than {fewest}")
        self.played.kept.append(
            f"search {word!r}: {len(people)} people; the events of "
            + ", ".join(label for label, _ in EVENT_KINDS)
            + " are the loads' own (chapters 9 and 12 and the seed)"
        )

    # --- the case's Author ------------------------------------------------------------------------

    def case_author(self) -> None:
        """Fenwick Moor handed to the demo analyst (cowork 038 §2, the owner, 14 December 2026),
        so the analyst, as its Author, can rename it and hand it over (p14) and mark its
        questions answered (p35, walkthrough 9). The play's last step: every step before it
        writes as the administrator, who is the case's Author until here, and each of those
        writes is made only when it is not done yet, so a repeat of the play writes nothing as
        the administrator. Through the case's own Hand over route (R90), as its Author; done
        once (a repeat finds the analyst already Author). The administrator's and the
        engineer's roles are unchanged; the play says the administrator's level on the case
        afterwards."""
        where = self._case("access")
        analyst = self._id_of(ANALYST)
        access = self.s.call(AUTHOR, "GET", where)
        if analyst in access.get("authors", []):
            self.played.kept.append("Fenwick Moor is already the analyst's (its Author)")
            return
        # As the case's Author: the route names which way it acts (0.7.7 P1; 422 `as_required`).
        self.s.call(AUTHOR, "PUT", self._case("author", analyst) + "?as=author")
        after = self.s.call(AUTHOR, "GET", where)
        self.played.made.append(
            "Fenwick Moor handed to the analyst, its Author now; the administrator's level on it: "
            + str(after.get("your_level", "not said"))
        )

    # --- the maps ---------------------------------------------------------------------------------

    def maps(self) -> None:
        """What group 3's case map reads, put on Fenwick Moor's graph by the graph's own routes:
        the two story throw-overs (15 March 2026), each expanded along `OCCURRED_AT` so its yard
        and the link placing it come with it (the Throw-overs tab counts `Incident` items of
        `category` `throw_over` by the place they are linked to), and the grey van, expanded along
        `PRESENT_AT` so the cameras that read it are there and the Trail plays. Then a read that
        Fenwick Moor's site plan (the seed's, `seed_sites`) is pinned, so the map offers its layer.

        Not made here: the person's "A site plan" choice under Maps and sites. It is a cookie of the
        person's own browser (`basemapChoice.ts`), which no Conduit route keeps, so the case map
        shows the plan's layer with its switch off until that person chooses it."""
        throw_overs = [self._plan_node(key) for key in MAP_THROW_OVERS]
        for node in throw_overs:
            category = str(node.get("properties", {}).get("category", ""))
            if node.get("type") != "Incident" or category != "throw_over":
                raise ExampleStop(
                    f"{node.get('id')} is a {node.get('type')} of category {category!r}, not an "
                    "Incident of category 'throw_over': the Throw-overs tab would not count it"
                )
        van = self._plan_node(MAP_VEHICLE)
        on_graph = self.s.call(ANALYST, "GET", self._case("working-set", "members"))
        held = {n["id"] for n in on_graph.get("nodes", [])}
        placed = {
            e.get("source") for e in on_graph.get("edges", []) if e.get("type") == "OCCURRED_AT"
        }
        wanted = [n["id"] for n in throw_overs]
        already = all(i in placed for i in wanted) and van["id"] in held
        expansions = (([n["id"] for n in throw_overs], "OCCURRED_AT"), ([van["id"]], "PRESENT_AT"))
        for ids, link in expansions if not already else ():
            self.s.call(ANALYST, "POST", self._case("expand"), {
                "request": {"node_ids": ids, "depth": 1, "edge_types": [link], "direction": "out"},
            })  # fmt: skip
        sites = self.s.call(ANALYST, "GET", self._case("sites"))
        plan = next((x for x in sites if str(x.get("label", "")).startswith("Fenwick Moor")), None)
        if plan is None or not plan.get("calibrated"):
            raise ExampleStop(f"Fenwick Moor's site plan is not pinned on the case: {plan}")
        (self.played.kept if already else self.played.made).append(
            "on the graph for the map: the two 15 March throw-overs with their yards, and the grey "
            "van with the cameras that read it; Fenwick Moor's site plan is pinned"
        )
        # 0.7.6 item 8.5: the plan's grid, drawn by the analyst through the case's own route (its
        # cells written as the route writes them), once.
        if plan.get("grid_drawn"):
            self.played.kept.append("Fenwick Moor's site plan grid")
            return
        self.s.call(ANALYST, "POST", self._case("sites", str(plan["id"]), "grid"),
                    {"rows": SITE_GRID[0], "cols": SITE_GRID[1]})  # fmt: skip
        self.played.made.append(
            f"Fenwick Moor's site plan grid, {SITE_GRID[0]} by {SITE_GRID[1]}, drawn as the analyst"
        )

    def default_map(self) -> None:
        """The basemap the demo's maps open on (cowork 013; the owner, 13 December 2026), made as
        the admin through Admin › Maps' own route: Great Britain when its local file is built, else
        Berkshire, else nothing (a demo with no local basemap keeps the installer's default and the
        maps say so). Kept when it is already the default."""
        maps = self.s.call(ADMIN, "GET", "/v1/admin/maps")
        ready = {p["provider"]["id"] for p in maps.get("providers", []) if p.get("ready")}
        wanted = next((m for m in DEMO_MAPS if m in ready), None)
        if wanted is None:
            self.played.kept.append("the default map: no local basemap is built, so it stays")
            return
        if maps.get("default") == wanted:
            self.played.kept.append(f"the default map, {wanted}")
            return
        self.s.call(ADMIN, "PUT", "/v1/admin/maps/default", {"default": wanted})
        self.played.made.append(f"the default map, {wanted}")

    def calls_on_graph(self) -> None:
        """The calls on Fenwick Moor's graph, by the graph's own routes as the analyst: the call
        items added by id, then the links among everything in the view, so the PIN accounts' calls
        (`COMMUNICATED_WITH`) and each person's phone (`USES`) are drawn beside the visits. Kept
        once a call is on the graph."""
        on_graph = self.s.call(ANALYST, "GET", self._case("working-set", "members"))
        if any(e.get("type") == "COMMUNICATED_WITH" for e in on_graph.get("edges", [])):
            self.played.kept.append("calls on the graph")
            return
        ids = [self._plan_node(key)["id"] for key in CALL_PINS]
        self.s.call(ANALYST, "POST", self._case("working-set", "add-by-ids"), {"node_ids": ids})
        self.s.call(ANALYST, "POST", self._case("links-among"), {})
        after = self.s.call(ANALYST, "GET", self._case("working-set", "members"))
        calls = [e for e in after.get("edges", []) if e.get("type") == "COMMUNICATED_WITH"]
        if not calls:
            raise ExampleStop("the call items are on the graph but no call between them is")
        self.played.made.append(
            f"calls on the graph: {len(calls)} call link(s) among {len(after.get('nodes', []))} "
            f"items and {len(after.get('edges', []))} links"
        )

    def home_case_graph(self) -> None:
        """The dataset's home case opens on a linked set, as the analyst (one of its Authors): the
        principal, his family, the coordinator, their phones and calls, the gang and the prison,
        added by id, then the links among the view. Kept once a link of it joins two items in it;
        every link it shows must have both its ends there."""
        cases = self.s.call(ANALYST, "GET", "/v1/investigations")
        home = next((c for c in cases if c.get("name") == HOME_CASE), None)
        if home is None:
            raise ExampleStop(f"no case {HOME_CASE!r}: a dataset's case is made at Make live")
        where = f"/v1/investigations/{home['id']}"

        def drawn(view: dict[str, Any]) -> list[dict[str, Any]]:
            held = {n["id"] for n in view.get("nodes", [])}
            return [e for e in view.get("edges", [])
                    if e.get("source") in held and e.get("target") in held]  # fmt: skip

        before = self.s.call(ANALYST, "GET", f"{where}/working-set/members")
        if drawn(before):
            self.played.kept.append(f"{HOME_CASE!r} opens on a linked set")
            return
        fenwick = self.s.call(ANALYST, "GET", self._case("working-set", "members"))
        ids = [str(n["id"]) for n in fenwick.get("nodes", [])]
        if not drawn(fenwick):
            raise ExampleStop("Fenwick Moor's graph has no link yet: the calls step comes first")
        self.s.call(ANALYST, "POST", f"{where}/working-set/add-by-ids", {"node_ids": ids})
        self.s.call(ANALYST, "POST", f"{where}/links-among", {})
        after = self.s.call(ANALYST, "GET", f"{where}/working-set/members")
        links = drawn(after)
        if not links:
            raise ExampleStop(f"{HOME_CASE!r}: its items are on the graph but no link joins two")
        self.played.made.append(
            f"{HOME_CASE!r} opens on {len(after.get('nodes', []))} items and {len(links)} links"
        )

    # --- the board and submitted data -------------------------------------------------------------

    def _submissions(self, persona: str) -> dict[str, dict[str, Any]]:
        return {s["item_id"]: s for s in self.s.call(persona, "GET", self._case("submissions"))}

    def board(self) -> None:
        """"Wing F phones": the analyst's board, started from three of the dataset's items, with
        the analyst's and the engineer's drawn items and links; the administrator verifies and
        rejects (ruling (b)); the engineer merges two through Review submitted data; two stay
        verified, waiting for review.

        Found first, item by item: an item or link already in Submitted data under its label and
        type is kept, and only what is missing is drawn; each is moved on only from where it stands
        (`sweep`, 13 December 2026: a board holding one item of a stopped play was "kept" whole)."""
        boards = self.s.call(ANALYST, "GET", self._case("boards"))
        held = next((b for b in boards if b.get("name") == BOARD), None)
        if held is not None:
            self.board_id = str(held["id"])
        else:
            starting = [self._node(AUTHOR, "Ryan Vance", "Person", family_name="Vance",
                                   given_names="Ryan")["id"]]  # fmt: skip
            made = self.s.call(ANALYST, "POST", self._case("boards"),
                               {"name": BOARD, "start": "selection", "node_ids": starting})
            self.board_id = str(made["id"])
        board = self._case("boards", self.board_id)
        opened = self.s.call(ANALYST, "GET", board) if held is not None else {}
        element_of = {str(it): str(el) for el, it in dict(opened.get("items") or {}).items()}
        listed = self._submissions(AUTHOR)
        #: Only this board's own items count as found: another board's "uses" link is not ours.
        by_label = {(str(x.get("label", "")), str(x.get("type", ""))): k
                    for k, x in listed.items() if k in element_of}  # fmt: skip
        drew = 0
        drawn: dict[str, str] = {}
        #: A link joins items by their graph ids (`DrawnLinkInput`), not their submission ids.
        elements: dict[str, str] = {}
        for i, spec in enumerate(DRAWN):
            found = by_label.get((spec.label, spec.type))
            if found is not None:
                drawn[spec.key] = found
                if found in element_of:
                    elements[spec.key] = element_of[found]
                continue
            body = {"type": spec.type, "properties": dict(spec.properties), "label": spec.label,
                    "marking": DEFAULT_MARKING, "grading": self._grade(spec.by),
                    "source_note": SOURCE_NOTE,
                    "x": 120.0 + 180 * (i % 4), "y": 120.0 + 160 * (i // 4)}  # fmt: skip
            made_item = self.s.call(spec.by, "POST", f"{board}/items", body)
            drawn[spec.key] = str(made_item["item_id"])
            elements[spec.key] = str(made_item["element_id"])
            drew += 1
        self._drawn = drawn
        links: dict[tuple[str, str], str] = {}
        for a, kind, b, _ends in DRAWN_LINKS:
            found = by_label.get((kind.lower(), kind))
            if found is not None:
                links[(a, b)] = found
                continue
            ends = [k for k in (a, b) if k not in elements]
            if ends:
                raise ExampleStop(
                    f"the link {a} {kind} {b} cannot be drawn: the board does not show "
                    f"{', '.join(ends)} as drawn on it"
                )
            body = {"type": kind, "source": elements[a], "target": elements[b],
                    "label": kind.lower(),
                    "marking": DEFAULT_MARKING, "grading": self._grade(ANALYST),
                    "source_note": SOURCE_NOTE}  # fmt: skip
            answer = self.s.call(ANALYST, "POST", f"{board}/links", body)
            links[(a, b)] = str(answer.get("item_id") or answer.get("id") or "")
            drew += 1
        drew += self._draw_new_kind(board, elements)
        drew += self._attach_evidence(board, elements)
        listed = self._submissions(AUTHOR)
        moved = 0

        def waiting(sub: dict[str, Any]) -> bool:
            return sub.get("state") == "added" and not sub.get("rejected_at")

        for spec in DRAWN:
            item_id = drawn[spec.key]
            sub = listed.get(item_id)
            if sub is None:
                raise ExampleStop(f"{spec.label!r} was drawn but is not in Submitted data")
            if not waiting(sub):
                continue
            if spec.ends in ("verified", "merged"):
                self.s.call(AUTHOR, "POST", self._case("submissions", item_id, "verify"),
                            {"comment": "Checked against the search record.",
                             "content": sub["content"]})  # fmt: skip
                moved += 1
            elif spec.ends == "rejected":
                self.s.call(AUTHOR, "POST", self._case("submissions", item_id, "reject"),
                            {"reason": spec.reason})  # fmt: skip
                moved += 1
        for (a, b), link_id in links.items():
            wanted = next(e for x, _k, y, e in DRAWN_LINKS if (x, y) == (a, b))
            sub = listed.get(link_id) if link_id else None
            if wanted in ("verified", "merged") and sub is not None and waiting(sub):
                self.s.call(AUTHOR, "POST", self._case("submissions", link_id, "verify"),
                            {"comment": "Both ends checked.", "content": sub["content"]})
                moved += 1
        # 8.40: in the walkthrough mode, step 7.1's merge is the engineer's to do: nothing merged.
        left = self.walkthrough and any(
            label == BOARD_STEP and part == "merge" for label, part in WALKTHROUGH_LEFT.values()
        )
        merging = [] if left else [drawn[s.key] for s in DRAWN if s.ends == "merged"]
        merging += [lid for (a, b), lid in links.items() if lid and not left and
                    next(e for x, _k, y, e in DRAWN_LINKS if (x, y) == (a, b)) == "merged"]
        now = self._submissions(ENGINEER)
        items = [{"item_id": i, "content": now[i]["content"]} for i in merging
                 if i in now and now[i].get("state") == "verified"]  # fmt: skip
        if left:
            self.played.kept.append("the merge, left for walkthrough step 7.1")
        if items:
            self._engineer_answers_for_the_case_dataset()
            merge = {"case_id": self.case_id, "items": items}
            self.s.call(ENGINEER, "POST", "/v1/submissions/merge", {**merge, "confirm": False})
            self.s.call(ENGINEER, "POST", "/v1/submissions/merge", {**merge, "confirm": True})
            moved += len(items)
        if not drew and not moved:
            self.played.kept.append(f"the board {BOARD!r}")
            return
        states: dict[str, int] = {}
        for s in self._submissions(AUTHOR).values():
            state = "rejected" if s.get("rejected_at") and s["state"] == "added" else s["state"]
            states[state] = states.get(state, 0) + 1
        self.played.made.append(
            f"the board {BOARD!r}: {drew} drawn now; "
            + ", ".join(f"{k} {v}" for k, v in sorted(states.items()))
        )

    def _attach_evidence(self, board: str, elements: dict[str, str]) -> int:
        """070 (p57): *Attach evidence* to the handset, as the analyst whose board it is: the file
        drawn as a Document, the handset `MENTIONED_IN` it, both submitted data on the board, so
        Review submitted data's Evidence column names it. Found first by its name and type in
        Submitted data: a second play attaches nothing. 1 when attached, else 0."""
        held = self._submissions(AUTHOR).values()
        if any(s.get("label") == EVIDENCE_NAME and s.get("type") == "Document" for s in held):
            return 0
        node = elements.get(EVIDENCE_ON)
        if node is None:
            raise ExampleStop(f"the board does not show {EVIDENCE_ON} as drawn, for its evidence")
        grade = self._grade(ANALYST)
        query = urllib.parse.urlencode({
            "node": node, "name": EVIDENCE_NAME, "marking": DEFAULT_MARKING,
            "shows": EVIDENCE_SHOWS,
            "grading_source": grade["source"], "grading_intelligence": grade["intelligence"],
            "grading_handling": grade["handling"],
        })  # fmt: skip
        self.s.upload(ANALYST, f"{board}/evidence?{query}", EVIDENCE_TEXT.encode(),
                      content_type="text/plain")  # fmt: skip
        return 1

    def _draw_new_kind(self, board: str, elements: dict[str, str]) -> int:
        """The drone's "Flown over" the prison, as the analyst, with `new_type`. Found first: the
        case's link types (`GET /link-types`) already offer it. Returns how many were drawn."""
        offered = self.s.call(ANALYST, "GET", self._case("link-types"))
        names = {t.get("definition", {}).get("name") for t in offered.get("types", [])}
        if NEW_LINK_TYPE in names:
            return 0
        missing = [k for k in ("drone", "prison") if k not in elements]
        if missing:
            raise ExampleStop(
                f"the link {NEW_LINK_TYPE} cannot be drawn: no {', '.join(missing)} on the board"
            )
        body = {"type": NEW_LINK_TYPE, "source": elements["drone"], "target": elements["prison"],
                "label": "flown over", "marking": DEFAULT_MARKING, "grading": self._grade(ANALYST),
                "source_note": SOURCE_NOTE,
                "new_type": {"name": NEW_LINK_TYPE, "reason": NEW_LINK_REASON, "directed": True}}
        self.s.call(ANALYST, "POST", f"{board}/links", body)
        return 1

    def _engineer_answers_for_the_case_dataset(self) -> None:
        """The merger must be an Author of the case's dataset (its home case's) and neither added
        nor verified the items: the analyst adds and the administrator verifies, so the data
        engineer is named one of its Authors beside them, by Admin › Datasets' *Change owner…*,
        which keeps every Author already named (the owner, 13 December 2026, answer (a), after
        `sweep`'s 403 not_an_author)."""
        cases = self.s.call(AUTHOR, "GET", "/v1/investigations")
        case = next((c for c in cases if c.get("id") == self.case_id), None)
        if case is None or not case.get("dataset_ids"):
            raise ExampleStop("the case reads no dataset, so nothing drawn on it can be merged")
        target = str(case["dataset_ids"][0])
        held = self.s.call(AUTHOR, "GET", f"/v1/admin/datasets/{target}/authors")
        people = [str(p["id"]) for p in held.get("people", [])]
        engineer = self._id_of(ENGINEER)
        if engineer in people:
            self.played.kept.append("the data engineer answers for the case's dataset")
            return
        self.s.call(AUTHOR, "PUT", f"/v1/admin/datasets/{target}/owners",
                    {"people": [*people, engineer], "team": held.get("team")})  # fmt: skip
        self.played.made.append(
            "the data engineer answers for the case's dataset, beside its Authors, to merge"
        )

    # --- the Wing F search note -------------------------------------------------------------------

    def search_note(self) -> None:
        """The note, uploaded and read by the recogniser: five findings placed on the board, five
        dismissed, the rest left to review; cited by the handset dossier."""
        dossiers = self._dossiers()
        handset = dossiers.get("Ryan Vance runs the handset supply on Wing F")
        if handset is None:
            raise ExampleStop("the handset dossier is not in the case: seed_pid writes it")
        # Only a Document titled as the note is the note: the case search matches by spelling, so
        # it also finds the seed's "Cell F2-17 handset, search officer's note.txt", which has no
        # file and is not in the case's working set (DEMO-1's clean install, 24 December 2026: its
        # extract was 404).
        found = [
            n
            for n in self._search(ANALYST, "Wing F search note")
            if n.get("type") == "Document"
            and str((n.get("properties") or {}).get("title", "")).removesuffix(".txt")
            == "Wing F search note"
        ]
        found_now: list[dict[str, Any]] = []
        if found:
            # A note a stopped play uploaded and read but left untouched is gone on with, from its
            # own findings, never read again (a second read would add a second set): `sweep`, 13
            # December 2026.
            doc = str(found[0]["id"])
            findings = list(self.s.call(ANALYST, "GET", self._case("ingest", "candidates")
                                        + f"?document_id={urllib.parse.quote(doc, safe='')}"))
            if any(f.get("status") in ("placed", "rejected", "accepted") for f in findings):
                self.played.kept.append("the Wing F search note")
                return
            found_now = [f for f in findings if f.get("status") == "pending"]
        else:
            path = self._case("documents") + (
                "?name=Wing%20F%20search%20note.txt&classification=OFFICIAL"
                "&legal_basis=Synthetic%20demonstration%20data"
            )
            made = self.s.upload(ANALYST, path, NOTE_TEXT.encode(), content_type="text/plain")
            doc = str(made["document_id"])
        if not found_now:
            read = self.s.call(ANALYST, "POST", self._case("documents", doc, "extract"),
                               {"using": "recogniser"})  # fmt: skip
            found_now = list(read.get("candidates", []))
        #: Five placed and five dismissed; whatever else the recogniser finds is left to review.
        #: Its count is not fixed across models, so no more than the ten is asked of it.
        if len(found_now) < NOTE_PLACE + NOTE_DISMISS:
            raise ExampleStop(
                f"the recogniser found {len(found_now)} findings in the note, fewer than "
                f"{NOTE_PLACE + NOTE_DISMISS}: nothing was placed or dismissed"
            )
        grade = self._grade(ANALYST)
        for c in found_now[:NOTE_PLACE]:
            self.s.call(ANALYST, "POST",
                        self._case("documents", doc, "candidates", c["id"], "place"),
                        {"board_id": self.board_id, "marking": DEFAULT_MARKING, "grading": grade})
        for c in found_now[NOTE_PLACE:NOTE_PLACE + NOTE_DISMISS]:
            self.s.call(ANALYST, "POST",
                        self._case("documents", doc, "candidates", c["id"], "reject"),
                        {"reason": NOTE_DISMISS_REASON})  # fmt: skip
        self.s.call(AUTHOR, "POST", self._case("dossiers", handset, "items"),
                    {"node_id": doc, "side": "for",
                     "comment": "The search note places the handset in his cell."})  # fmt: skip
        self.played.made.append(
            f"the Wing F search note: {len(found_now)} findings, {NOTE_PLACE} placed, "
            f"{NOTE_DISMISS} dismissed, {len(found_now) - NOTE_PLACE - NOTE_DISMISS} to review; "
            "cited by the handset dossier"
        )

    # --- the case's documents (hand-off 076 item 2) -----------------------------------------------

    def documents(self) -> None:
        """Three synthetic text documents in the case, uploaded as the analyst through the case's
        upload route (marked OFFICIAL, with the demo's legal basis), each found by its name first:
        a second play uploads nothing. They are not read by the recogniser: the Wing F search note
        is the one that is."""
        listed = self.s.call(ANALYST, "GET", self._case("documents"))
        held = {str(d.get("title")) for d in listed}
        for name, text in CASE_DOCUMENTS:
            if name in held or name.removesuffix(".txt") in held:
                self.played.kept.append(f"the document {name!r}")
                continue
            path = self._case("documents") + (
                f"?name={urllib.parse.quote(name)}&classification=OFFICIAL"
                "&legal_basis=Synthetic%20demonstration%20data"
            )
            self.s.upload(ANALYST, path, text.encode(), content_type="text/plain")
            self.played.made.append(f"the document {name!r}")

    # --- the rules and the alerts -----------------------------------------------------------------

    def _rules(self) -> list[dict[str, Any]]:
        return list(self.s.call(AUTHOR, "GET", self._case("rules")))

    def _deploy(self, rule_id: str) -> int:
        """Test as the Author, then Deploy by the analyst (the writer never deploys)."""
        tested = self.s.call(AUTHOR, "POST", self._case("rules", rule_id, "test"))
        self.s.call(ANALYST, "POST", self._case("rules", rule_id, "make-live"))
        return int(tested.get("would_raise") or 0)

    def _sentence_rule(self, name: str, sentence: dict[str, Any]) -> None:
        if any(r.get("name") == name for r in self._rules()):
            self.played.kept.append(f"rule {name!r}")
            return
        draft = self.s.call(AUTHOR, "POST", self._case("rules", "drafts"),
                            {"name": name, "sentence": sentence, "dataset_id": self.dataset_id})
        would = self._deploy(str(draft["id"]))
        self.played.made.append(f"rule {name!r} (Test said {would})")

    def _pattern_rule(
        self,
        name: str,
        definition: dict[str, Any],
        severity: str,
        *,
        earlier_names: Sequence[str] = (),
    ) -> str:
        """A rule over several items, by the rule editor's own routes. A deployed one of the name is
        kept. A draft of the name, or of an earlier name, left untested by a play that stopped, is
        drawn again (its pattern saved anew, the draft renamed) and then tested and deployed."""
        names = (name, *earlier_names)
        held = next((r for r in self._rules() if r.get("name") in names), None)
        if held is not None and held.get("status") == "active" and held.get("name") == name:
            self.played.kept.append(f"rule {name!r}")
            return str(held["id"])
        body = {"name": name, "dataset_id": self.dataset_id, "severity": severity}
        if held is None:
            saved = self.s.call(AUTHOR, "POST", self._case("patterns", "save"),
                                {"name": name, "definition": definition})  # fmt: skip
            pattern_id = str(saved.get("pattern_id") or saved.get("id"))
            rule_id = str(self.s.call(AUTHOR, "POST", self._case("rules", "drafts", "pattern"),
                                      {**body, "pattern_id": pattern_id})["id"])  # fmt: skip
        else:
            rule_id = str(held["id"])
            draft = self.s.call(AUTHOR, "GET", self._case("rules", rule_id, "draft"))
            pattern_id = str(draft["params"]["pattern_id"])
            self.s.call(AUTHOR, "POST", self._case("patterns", "save"),
                        {"pattern_id": pattern_id, "name": name, "definition": definition})
            self.s.call(AUTHOR, "PUT", self._case("rules", rule_id, "draft", "pattern"),
                        {**body, "pattern_id": pattern_id})  # fmt: skip
        would = self._deploy(rule_id)
        self.played.made.append(f"rule {name!r} (Test said {would})")
        return rule_id

    def _watched_pattern(self, name: str, definition: dict[str, Any]) -> None:
        """Rules and alerts' *Several items*: a pattern the analyst saves and watches (a monitor),
        which raises an alert when a load matches it. Found by its pattern's name first."""
        saved = self.s.call(ANALYST, "GET", self._case("patterns"))["patterns"]
        pattern = next((p for p in saved if p.get("name") == name), None)
        if pattern is None:
            pattern = self.s.call(ANALYST, "POST", self._case("patterns", "save"),
                                  {"name": name, "definition": definition})  # fmt: skip
        pattern_id = str(pattern.get("pattern_id") or pattern.get("id"))
        watched = self.s.call(ANALYST, "GET", self._case("monitors"))["monitors"]
        if any(str(m.get("pattern_id")) == pattern_id for m in watched):
            self.played.kept.append(f"watched pattern {name!r}")
            return
        self.s.call(ANALYST, "POST", self._case("monitors"), {"pattern_id": pattern_id})
        self.played.made.append(f"watched pattern {name!r} (Several items)")

    def _plan_node(self, key: str) -> dict[str, Any]:
        """A plan item found in the case by the property the seed finds it by (`seed_pid`)."""
        type_, prop, value = self._identities[key]
        typed = [n for n in self._search(AUTHOR, value, group=type_) if n.get("type") == type_]
        hits = [n for n in typed
                if str(n.get("properties", {}).get(prop, "")).startswith(value)]  # fmt: skip
        if not hits:
            # The search may send an item without the property it matched on (`sweep`, 13
            # December 2026, after the search merge): one item of the type for an exact value is
            # it.
            hits = [n for n in typed if prop not in n.get("properties", {})]
        if len(hits) != 1:
            raise ExampleStop(f"the plan's {key} ({type_} {prop} {value}) found {len(hits)} times")
        return hits[0]

    def rules(self) -> None:
        """One rule of each kind the Rules page offers, beside chapter 9's sentence (*One kind of
        item*) and hotlist (*Hotlists*): a scheduled sentence, a screening-list rule (*Screening
        lists*), a watched pattern (*Several items*, the analyst's own), and the journey's rule over
        several items (the rule editor's, pinned to its six items). The rules are written by the
        Author and deployed by the analyst."""
        self._sentence_rule(SCHEDULED_RULE, dict(SCHEDULED_SENTENCE))
        self._sentence_rule(SCREENING_RULE, {
            "subject": "Person",
            "relationship": {"kind": "on_screening_list", "list_id": self.watched_list_id},
            "severity": "medium", "team": "case", "runs": "list_refresh", "scope": "this_case",
        })  # fmt: skip
        self._watched_pattern(PATTERN_RULE, {
            "nodes": [{"var": "v", "entity_type": "Vehicle"},
                      {"var": "k", "entity_type": "Person"},
                      {"var": "n", "entity_type": "Endpoint"}],
            "edges": [{"edge_type": "KEEPER_OF", "from_var": "k", "to_var": "v"},
                      {"edge_type": "USES", "from_var": "k", "to_var": "n"}],
            "limit": 200,
        })  # fmt: skip
        pins = {var: self._plan_node(key)["id"] for var, key in JOURNEY_PINS}
        self.journey_rule_id = self._pattern_rule(JOURNEY_RULE, {
            "nodes": [*({"var": var, "entity_type": self._identities[key][0], "node_id": pins[var]}
                        for var, key in JOURNEY_PINS),
                      {"var": "s", "entity_type": "Endpoint"}],
            "edges": [{"edge_type": t, "from_var": a, "to_var": b} for a, t, b in JOURNEY_EDGES],
            "limit": 10,
        }, "high", earlier_names=JOURNEY_EARLIER_NAMES)  # fmt: skip

    def load_after_rules(self) -> None:
        """The seized handsets' calls loaded once more, by the engineer, after the rules are live:
        a rule over new commits fires only on a load after it is deployed, and every load the seed
        made came before (`sweep`, 13 December 2026: no rule of the play's had run, and the queue
        held only chapter 9's three). Kept once an alert of the journey rule is in the queue."""
        queue = self.s.call(ANALYST, "GET", self._case("alert-queue") + "?status=all")
        ours = {self.journey_rule_id, f"typology:{self.journey_rule_id}"}
        if any(r["alert"].get("rule_id") in ours for r in queue):
            self.played.kept.append(f"a load after the rules: {JOURNEY_RULE!r} raised its alert")
            return
        registry = self.s.call(ENGINEER, "GET", self._ds("ingest", "recipe-registry"))
        pipeline = next((p for p in registry if p.get("recipe_id") == RELOADED_PIPELINE
                         and p.get("status") == "published"), None)  # fmt: skip
        if pipeline is None:
            raise ExampleStop(f"no published pipeline {RELOADED_PIPELINE!r} to load again")
        # 016 (ADR-145 Amendment 30 point 4): a Data engineer may also operate schedules,
        # so the way is said.
        run = self._ds("ingest", "recipes", RELOADED_PIPELINE, "run") + "?via=studio"
        self.s.call(ENGINEER, "POST", run, {})
        after = self.s.call(ANALYST, "GET", self._case("alert-queue") + "?status=all")
        self.played.made.append(
            f"a load after the rules: {RELOADED_PIPELINE!r} run again; the queue holds "
            f"{len(after)} alert(s), {len(after) - len(queue)} new"
        )

    def alerts(self) -> None:
        """The queue as it stands after the rules and the merge's load, read as the analyst, with
        chapter 9's three left exactly as they are. The rest are put in every state: one claimed,
        one closed, a high one closing (waiting for its second person), one sent back. The journey
        alert is shown on the graph and cited in the handset dossier. What could not be done (too
        few alerts) is said, never faked."""
        queue = self.s.call(ANALYST, "GET", self._case("alert-queue") + "?status=all")
        # Chapter 9's own alerts are its rule's ("Calls to a number on a seized handset"), kept as
        # they are; not "the earliest three", which on `sweep` were two hotlist hits and that one
        # (13 December 2026), so nothing was left to put in a state.
        chapter_9_rules = {
            f"typology:{r['id']}" for r in self._rules() if r.get("name") == CHAPTER_9_RULE
        } | {str(r["id"]) for r in self._rules() if r.get("name") == CHAPTER_9_RULE}
        rest = [
            r for r in queue
            if r["alert"].get("rule_id") not in chapter_9_rules
            and r["alert"].get("status") == "open"
        ]  # fmt: skip
        did: list[str] = []
        # A rule's alert names it `typology:<id>` (`sweep`, 13 December 2026).
        ours = {self.journey_rule_id, f"typology:{self.journey_rule_id}"}
        journey = next((r for r in rest if r["alert"].get("rule_id") in ours), None)
        if journey is not None:
            aid = journey["alert"]["id"]
            # Claimed by the analyst, taken to the graph, and its item cited in the handset
            # dossier: the trail back from a dossier.
            self.s.call(ANALYST, "POST", self._case("alert-queue", aid, "claim"))
            self.s.call(ANALYST, "POST", self._case("alert-queue", aid, "canvas"))
            # The alert's items are `referent_node_ids` (`sweep`: `node_ids` is no field of it,
            # so the cite was skipped and still said).
            node = next(iter(journey["alert"].get("referent_node_ids") or []), None)
            handset = self._dossiers().get("Ryan Vance runs the handset supply on Wing F")
            if node is None or handset is None:
                raise ExampleStop(
                    "the journey alert names no item, or the handset dossier is missing: "
                    "nothing to cite"
                )
            self.s.call(AUTHOR, "POST", self._case("dossiers", handset, "items"),
                        {"node_id": node, "side": "for",
                         "comment": "From the alert: " + JOURNEY_RULE})  # fmt: skip
            # Then proposed closed as a true positive: high, and read by the case's members, so it
            # waits for a second person (the owner, 13 December 2026: one alert left closing).
            self.s.call(ANALYST, "POST", self._case("alert-queue", aid, "disposition"),
                        {"disposition": "true_positive",
                         "reason": "Calls to the coordinator confirmed."})  # fmt: skip
            did.append("the journey alert claimed, shown on the graph and cited")
            rest = [r for r in rest if r is not journey]
            moved_journey = aid
        else:
            moved_journey = ""
        acts = [
            ("claimed", lambda a: self.s.call(
                ANALYST, "POST", self._case("alert-queue", a, "claim"))),
            ("closed", lambda a: self._close(a, "false_positive")),
        ]
        moved_ids: list[str] = [moved_journey] if moved_journey else []
        for (_label, act), row in zip(acts, rest, strict=False):
            act(row["alert"]["id"])
            moved_ids.append(row["alert"]["id"])
        # Each said as the store answers it, never as asked (`sweep`, 13 December 2026: a true
        # positive on an alert with no second reader closes at once, not "closing").
        if moved_ids:
            queue_now = self.s.call(ANALYST, "GET", self._case("alert-queue") + "?status=all")
            now = {r["alert"]["id"]: r["alert"].get("status") for r in queue_now}
            words = {"closing": "closing, waiting for a second person"}
            did += [str(words.get(str(now.get(a)), now.get(a))) for a in moved_ids]
        short = len(rest) < len(acts)
        if short:
            did.append(f"only {len(rest)} other open alert(s), so not every state was reached")
        severities = sorted({str(r["alert"].get("severity")) for r in queue})
        moved = len(did) - short
        # Made only when an alert was moved; a queue only read is kept (`sweep`, 13 December 2026).
        (self.played.made if moved else self.played.kept).append(
            "alerts: " + "; ".join(did) + f"; severities in the queue: {', '.join(severities)}"
        )

    def _close(self, alert_id: str, disposition: str) -> None:
        self.s.call(ANALYST, "POST", self._case("alert-queue", alert_id, "claim"))
        self.s.call(ANALYST, "POST", self._case("alert-queue", alert_id, "disposition"),
                    {"disposition": disposition, "reason": "Checked against the case's items."})

    #: The chapters: "model" before the pack's pipelines are deployed (ruling (b)); "examples"
    #: after chapters 9 and 12, in the plan's order of groups (the rules before the board, so the
    #: merge's load is the first load they see).
    def steps(self, chapter: str = "examples") -> list[tuple[str, Callable[[], None]]]:
        if chapter == "model":
            return [("the domain model, versions 1 to 3", self.model_before_pipelines)]
        every = self._examples_steps()
        if not self.walkthrough:
            return every
        whole = {label for label, part in WALKTHROUGH_LEFT.values() if part is None}
        return [(label, step) for label, step in every if label not in whole]

    def _examples_steps(self) -> list[tuple[str, Callable[[], None]]]:
        return [
            ("the sources", self.sources),
            ("the Wings and Watched numbers lists", self.lists),
            ("the draft pipeline", self.draft_pipeline),
            ("the domain model, version 4 and the open draft", self.model_after_pipelines),
            ("the case's purpose and questions", self.purpose_and_questions),
            ("the dossiers' questions", self.dossiers_questions),
            # Hand-off 076 item 2: before the graph and the rules, so a play stopped later still
            # leaves Documents and Report trends something to show.
            ("the case's documents", self.documents),
            ("the saved trend", self.saved_trend),
            ("the graph", self.graph),
            ("the default map", self.default_map),
            ("the maps", self.maps),
            ("the calls on the graph", self.calls_on_graph),
            ("the dataset's case graph", self.home_case_graph),
            ("the rules", self.rules),
            (BOARD_STEP, self.board),
            ("the Wing F search note", self.search_note),
            ("a load after the rules", self.load_after_rules),
            ("the alerts", self.alerts),
            ("the reports", self.reports),
            ("the runs", self.runs_seen),
            ("the case's Author", self.case_author),
        ]

    def play(
        self,
        say: Callable[[str], None] = print,
        *,
        chapter: str = "examples",
        only: Sequence[str] | None = None,
    ) -> Played:
        for label, step in self.steps(chapter):
            if only is not None and label not in only:
                continue
            say(f"examples: {label}")
            step()
        return self.played
