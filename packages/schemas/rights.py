"""Rights and roles (`06_DECISIONS.md` ADR-112): what a person may *do*.

**A right is a named action, never a licence to see.** What a person sees when they act is still
decided by their clearance and the case's datasets, in the adapter (rule 3); inside a case a right
also needs the case level, which comes from the person's unit and role (ADR-052 Amendment 13).
Every right is checked in the Conduit (`require_right`), never only in the interface.

**A role is a bundle of rights,** arriving in the token's `roles` claim from the identity provider:
`analyst`, `data_engineer`, `osprey-admin` (the realm's administrator role keeps the name the
harness and the Conduit already use) and `reports_viewer`. A right may also be granted singly, as a
role named `right:<name>`. The roles before ADR-112 keep their rights for the transition:
`source_author`, `source_approver` and `loader` their own Studio rights, `compliance` the export
ledger.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class Capability(StrEnum):
    """What a right lets a person do on a route (RR-1; D-227): read, create, update or delete.

    A statement about the route, held in `services/api/route_registry.py`, not a check: the route's
    behaviour is the same with or without it. A role holds a right with a set of these (F2).
    """

    READ = "read"
    CREATE = "create"
    UPDATE = "update"
    DELETE = "delete"


class Right(StrEnum):
    # Cases
    CREATE_CASE = "create_case"  # C1
    # C2 (the owner's ruling R90, 5 December 2026; ADR-112 Amendment 9): access is by unit and
    # role, never one person at a time, so `share_case` is gone. A holder of `work_cases` works
    # every case of their unit at Editor, and with the Author level renames it, changes what it
    # reads, edits its brief and hands it over; a holder of `read_cases` reads every case of their
    # unit at Viewer: its views and reports, and nothing it does changes the case.
    WORK_CASES = "work_cases"  # C2
    READ_CASES = "read_cases"  # C4, Viewer
    REMOVE_CASE = "remove_case"  # C3, Author
    EXPORT = "export"  # C5, Editor, through the export gate
    EXPORT_OVERRIDE = "export_override"  # C6, Editor: a consult-originator item, justified
    # Investigation
    INVESTIGATE = "investigate"  # I1, Viewer: search, expand, paths, filters
    EDIT_GRAPH = "edit_graph"  # I2, Editor
    CONFIRM_INFERRED = "confirm_inferred"  # I3, Editor
    EXTRACT_FILES = "extract_files"  # I4, Editor: add files, run extraction, decide findings
    RESOLVE_ENTITIES = "resolve_entities"  # I5, Editor
    RECORD_ASSESSMENT = "record_assessment"  # I6, Editor: judgements, gaps, assumptions
    # I7. What the routes enforce (the owner, 26 November 2026): Editor on the case to ask a
    # question and for will read; Viewer to read a case's conversation, which needs WORK_BRIEF (S1),
    # not this right (`services/api/questions.py`). The query builder's patterns/ask is at Viewer
    # (ADR-129).
    ASK_MODEL = "ask_model"
    RUN_ANALYSIS = "run_analysis"  # I8, Viewer
    # `propose_link_type` (I9) is retired to nothing (FC8 part 2; C-2332): it guarded no route (the
    # proposal route asks `propose_types`), so a stored role naming it gains nothing in its place.
    # ADR-112 Amendment 4 (ADR-145 decision 7): the Analyst's proposed types; a role holding
    # `propose_types` and `accept_types` is refused (`FORBIDDEN_PAIRS`). Its other two drawing
    # rights, `draw_on_boards` (I11) and `promote_to_dataset` (I12), are retired for `submit_data`
    # (R94, R127 Q3; FC8): a custom role stored with either reads as `submit_data`
    # (`RETIRED_RIGHTS`).
    PROPOSE_TYPES = "propose_types"  # I13, Editor
    # R94 (the draft ADR-112 Amendment 12): submitted data. Submit an item, relationship, new type
    # or "same as" from the board; verify another person's, with a comment. The two-person rule is
    # the submission store's, per item (`services/api/submissions.py`), not a pair of rights.
    SUBMIT_DATA = "submit_data"  # I14, Editor
    VERIFY_SUBMITTED = "verify_submitted"  # I15, Editor
    # Alerts and AML
    READ_ALERT_QUEUE = "read_alert_queue"  # L1, Viewer
    TRIAGE_ALERTS = "triage_alerts"  # L2, Editor
    DEPLOY_RULES = "deploy_rules"  # L3, Author
    READ_RULE_AUDIT = "read_rule_audit"  # L4, Author
    # ADR-112 Amendment 13 (R128): the Data engineer's alone; each asks the dataset's own gate
    # and no case level (WP-DS item 3), the release the loader's role too.
    READ_HELD_ROWS = "read_held_rows"  # L5
    DECIDE_HELD_ROWS = "decide_held_rows"  # L6
    TRACE_OWNERSHIP = "trace_ownership"  # L7, Viewer: ownership, due diligence, neighbourhood risk
    KEEP_WATCHES = "keep_watches"  # L8, Editor: watchlists and saved-pattern monitors
    LOAD_SCREENING_LISTS = "load_screening_lists"  # L9, licensed lists only
    # ADR-112 Amendment 5 decision 1: write, test and make live rules and hotlists in Rules and
    # Monitoring. Opens that place; its routes are the rules lane's (L2.9).
    AUTHOR_RULES = "author_rules"  # L10
    # ADR-139 decision 3: propose and approve (a second person) installation-wide link-strength
    # influencers.
    MANAGE_STRENGTH_INFLUENCERS = "manage_strength_influencers"  # I10
    # Ingest
    EDIT_PIPELINES = "edit_pipelines"  # D1, Editor
    VERIFY_PIPELINES = "verify_pipelines"  # D2, Editor
    PUBLISH_PIPELINES = "publish_pipelines"  # D3, Editor
    RUN_PIPELINES = "run_pipelines"  # D4, Editor
    SCHEDULE_PIPELINES = "schedule_pipelines"  # D5, Editor
    ADD_INGEST_FILES = "add_ingest_files"  # D6, Editor
    REVERT_LOADS = "revert_loads"  # D7, Editor
    # ADR-140 decision 4: edit a dataset's domain model (its draft, impact, *Make live*, revert).
    EDIT_TARGET_MODEL = "edit_target_model"  # D8, behind the dataset's own gate
    # ADR-112 Amendment 4: review an analyst's promotion into a dataset, as its second person (the
    # dataset's promotion policy, ADR-145 decision 8). Held by the Data Engineer; the other four
    # rights that amendment names arrive with their own steps.
    REVIEW_PROMOTIONS = "review_promotions"  # D9
    # ADR-112 Amendment 4: accept a proposed type into a dataset's domain model (the Data
    # Engineer), the second half of `propose_types`. Its route arrives with proposed types.
    ACCEPT_TYPES = "accept_types"  # D10
    # ADR-112 Amendment 5 decision 1: merge a drawn dataset into another in the Studio (ADR-143
    # Amendment 2). Held by the Data Engineer; its route arrives with the merge (L3.4).
    MERGE_DATASETS = "merge_datasets"  # D11
    # R94: merge a verified item into its dataset from Load data, never one the holder added or
    # verified (the submission store refuses it, per item).
    MERGE_SUBMITTED = "merge_submitted"  # D14
    # ADR-140 decision 3 (the redesign's phase 8): write the expert steps, a SQL transform and a
    # fuzzy match, in expert mode. Granted by an administrator, singly
    # (`right:write_sql_transforms`) or in a custom role; no built-in role holds it (ADR-112
    # Amendment 8).
    WRITE_SQL_TRANSFORMS = "write_sql_transforms"  # D12
    # ADR-003 Amendment 2 (the owner's rulings R6 and R22, 1 and 2 December 2026): read a pipeline's
    # database commands on the dataset map, read-only and audited. Granted by an administrator,
    # singly (`right:read_store_commands`) or in a custom role; no built-in role holds it.
    READ_STORE_COMMANDS = "read_store_commands"  # D13
    # 0.7.6 item P.B (ADR-021 Amendment 1; the owner's M1 of 17 December 2026): change a dataset's
    # probable-match rules (blocking and comparisons, from the closed registry). On its own: no
    # built-in role holds it; granted singly (`right:edit_matching_rules`) or in a custom role.
    # Reading the rules is Edit domain model's (`edit_target_model`).
    EDIT_MATCHING_RULES = "edit_matching_rules"  # D15
    # Reporting
    READ_REPORTS = "read_reports"  # R1, Viewer
    READ_REPORT_FEED = "read_report_feed"  # R2, Viewer
    READ_DATA_FEEDS = "read_data_feeds"  # R3, Viewer
    # Administration
    ADMINISTER_SYSTEM = "administer_system"  # A1
    MANAGE_PEOPLE = "manage_people"  # A2
    # C3 (the owner's ruling R101, 5 December 2026): removes a unit from the organisation's list,
    # and sees every unit's people, datasets and live cases counted, where any other
    # administrator sees their own unit's alone (review S1). No built-in role holds it: the
    # installer's first administrator holds it as a single grant (`harness/first_admin.py`), and
    # a holder gives it on, as a single grant or through a custom role (ADR-145 Amendment 24).
    # Adding a unit stays Manage people's until the owner rules (the review's S1).
    MANAGE_ORGANISATION = "manage_organisation"
    OPERATE_SCHEDULES = "operate_schedules"  # A4
    # `manage_ontology` (A5) is retired to nothing (0.7.7; the owner's yes of 23 December 2026,
    # adviser 030): it guarded nothing once API-3e removed `/v1/admin/link-types`
    # (`RETIRED_TO_NOTHING`).
    MANAGE_GEOSPATIAL = "manage_geospatial"  # A6
    READ_AUDIT = "read_audit"  # A7
    READ_EXPORT_LEDGER = "read_export_ledger"  # A8
    # ADR-112 Amendment 7 (ADR-135 Amendment 2): model engines, each job's model and their keys.
    MANAGE_MODELS = "manage_models"  # A9
    # ADR-112 Amendment 17 (0.7.6 item 4.2; AS-16; the owner's rulings 3, 4 and 7 of 4 December
    # 2026): the Ask watch's alerts, per-person counts, watches and word list (Admin's Ask
    # safeguards). Granted singly (`right:watch_ask`) or in a custom role; no built-in role holds
    # it, the Administrator's included, so it is held by nobody until a deployment gives it. Not an
    # administration right: a people manager gives it, though nobody holds it yet.
    WATCH_ASK = "watch_ask"  # A10
    # Maps (ADR-112 Amendment 11; WP part A, M3, the 6 December prototype): add a site plan to a
    # case and pin it on the map. The Analyst and the Data engineer hold it; a site plan's grid,
    # whose cells become graph items, still asks `edit_graph`.
    ADD_SITE_PLANS = "add_site_plans"  # M1
    # S1 (0.7.7; RR-1 step S1; the owner's answers of 22 December 2026, 015): `investigate`'s parts,
    # one feature each. A route that asked `investigate` asks the part its feature is
    # (`SPLIT_RIGHTS`).
    WORK_GRAPH = "work_graph"  # the Graph, the map and the timeline: records and links
    SEARCH_RECORDS = "search_records"  # both searches and their suggestions
    WORK_BOARDS = "work_boards"  # boards and sketches
    WORK_DOSSIERS = "work_dossiers"  # dossiers
    WRITE_CASE_REPORTS = "write_case_reports"  # case reports and their export
    READ_DOCUMENTS = "read_documents"  # documents and conversations
    # the case's brief, purpose, questions, assumptions, gaps and judgements
    WORK_BRIEF = "work_brief"
    # monitoring inside a case: patterns, rules, queues, watches, trends
    WATCH_IN_CASE = "watch_in_case"
    # probable matches inside a case, its link types and strength influencers
    WORK_MATCHES = "work_matches"
    # S1: `administer_system`'s parts, one Admin section each; `administer_system` stays as their
    # bundle.
    MANAGE_MARKINGS = "manage_markings"  # Admin › Markings and the grading scheme
    MANAGE_DATASETS = "manage_datasets"  # Admin › Datasets
    MANAGE_CASES = "manage_cases"  # Admin › Cases
    MANAGE_CONNECTIONS = "manage_connections"  # Admin › Connections
    # Admin › Themes, Menu and Settings (run quotas with operate_schedules)
    MANAGE_APPEARANCE = "manage_appearance"
    MANAGE_PRIVATE_RULES = "manage_private_rules"  # Admin › Private rules
    # Admin › System (and its dataset owners' setting), System map, API register, Demo packs
    MANAGE_SYSTEM = "manage_system"


R = Right

#: S1: each split right and its parts. A holder of the whole holds every part with the capabilities
#: it held the whole with, built-in roles, custom roles, a right given singly and the old roles
#: alike (`rights_for`, `ROLE_TABLE`), so nobody gains or loses anything on upgrade
#: (`tests/services/api/test_rights_split_line.py`).
SPLIT_RIGHTS: dict[Right, frozenset[Right]] = {
    R.INVESTIGATE: frozenset({
        R.WORK_GRAPH, R.SEARCH_RECORDS, R.WORK_BOARDS, R.WORK_DOSSIERS, R.WRITE_CASE_REPORTS,
        R.READ_DOCUMENTS, R.WORK_BRIEF, R.WATCH_IN_CASE, R.WORK_MATCHES,
    }),
    R.ADMINISTER_SYSTEM: frozenset({
        R.MANAGE_MARKINGS, R.MANAGE_DATASETS, R.MANAGE_CASES, R.MANAGE_CONNECTIONS,
        R.MANAGE_APPEARANCE, R.MANAGE_PRIVATE_RULES, R.MANAGE_SYSTEM,
    }),
}  # fmt: skip

#: S1 (015, question 3): `investigate` is retired: read as its parts wherever it is named (a token,
#: a stored custom role, an old role), held in no role's table and offered to no one.
#: `administer_system` stays a right of its own, the bundle of all of Admin, held beside its parts.
KEEP_SPLIT_WHOLE: frozenset[Right] = frozenset({R.ADMINISTER_SYSTEM})


def with_parts(rights: Iterable[Right]) -> set[Right]:
    """The rights, each split one read as its parts (kept itself only while `KEEP_SPLIT_WHOLE` names
    it)."""
    out: set[Right] = set()
    for right in rights:
        if right in SPLIT_RIGHTS:
            out |= SPLIT_RIGHTS[right]
            if right in KEEP_SPLIT_WHOLE:
                out.add(right)
        else:
            out.add(right)
    return out


C = Capability


def caps(letters: str) -> frozenset[Capability]:
    """The table's shorthand: `caps("rcud")` is read, create, update and delete, by first letter."""
    by_letter = {"r": C.READ, "c": C.CREATE, "u": C.UPDATE, "d": C.DELETE}
    return frozenset(by_letter[letter] for letter in letters)


#: The built-in roles' table, the one place that says what each holds (RR-1 F2; D-227): ADR-112's
#: four roles and Amendment 5's *Rule author*, by the name the identity provider gives them, each
#: with the rights it holds and the capabilities it holds each with (read, create, update, delete:
#: what the right's routes carry, `services/api/route_registry.py`; a right no route carries says
#: its own, `test_role_table.py`). None can be edited, only copied into a custom role (Amendment 4).
#: Only the owner changes who holds what (D-225): the matrix is held to what it was when RR-1 began
#: in `test_role_table.py`, and `roleTable.json` (what the pages read) is written from this table,
#: never by hand.
ROLE_TABLE: dict[str, dict[Right, frozenset[Capability]]] = {
    # ADR-112 Amendment 13 (R128): no held rows, which are the Data engineer's.
    "analyst": {
        R.CREATE_CASE: caps("c"),
        R.WORK_CASES: caps("rcud"),
        R.REMOVE_CASE: caps("d"),
        R.EXPORT: caps("c"),  # its read left with `GET /v1/me/exports` (API-3e, 0.7.7)
        R.EXPORT_OVERRIDE: caps("c"),
        R.INVESTIGATE: caps("rcud"),
        R.EDIT_GRAPH: caps("cud"),
        R.CONFIRM_INFERRED: caps("u"),
        R.EXTRACT_FILES: caps("rcu"),
        R.RESOLVE_ENTITIES: caps("u"),
        R.RECORD_ASSESSMENT: caps("rcud"),
        R.ASK_MODEL: caps("rcu"),
        R.RUN_ANALYSIS: caps("rud"),
        R.PROPOSE_TYPES: caps("c"),
        R.SUBMIT_DATA: caps("rcud"),
        R.VERIFY_SUBMITTED: caps("u"),
        R.READ_ALERT_QUEUE: caps("r"),
        R.TRIAGE_ALERTS: caps("rcu"),
        R.DEPLOY_RULES: caps("cud"),
        R.READ_RULE_AUDIT: caps("r"),
        R.TRACE_OWNERSHIP: caps("r"),
        R.KEEP_WATCHES: caps("rcu"),
        R.MANAGE_STRENGTH_INFLUENCERS: caps("rcu"),
        R.ADD_INGEST_FILES: caps("rcud"),
        R.READ_REPORTS: caps("r"),
        R.READ_DATA_FEEDS: caps("r"),
        R.ADD_SITE_PLANS: caps("cu"),
    },
    # D-221/D-224 (the owner, 19 December 2026): the Data engineer and the Administrator hold
    # `ask_model`, so Ask AI is on every screen for them; the Data engineer, who holds
    # `investigate`, also asks inside the cases it can open (accepted), reading only what it may
    # see.
    "data_engineer": {
        R.CREATE_CASE: caps("c"),
        R.WORK_CASES: caps("rcud"),
        R.INVESTIGATE: caps("rcud"),
        R.ASK_MODEL: caps("rcu"),
        R.RUN_ANALYSIS: caps("rud"),
        R.READ_ALERT_QUEUE: caps("r"),
        R.DEPLOY_RULES: caps("cud"),
        R.READ_RULE_AUDIT: caps("r"),
        R.READ_HELD_ROWS: caps("r"),
        R.DECIDE_HELD_ROWS: caps("u"),
        R.LOAD_SCREENING_LISTS: caps("rcu"),  # read: GET /v1/screening-lists, in its body
        R.EDIT_PIPELINES: caps("rcu"),
        R.VERIFY_PIPELINES: caps("ru"),
        R.PUBLISH_PIPELINES: caps("rcu"),
        R.RUN_PIPELINES: caps("rcud"),
        R.SCHEDULE_PIPELINES: caps("rud"),
        R.ADD_INGEST_FILES: caps("rcud"),
        R.REVERT_LOADS: caps("u"),
        R.EDIT_TARGET_MODEL: caps("rcud"),
        R.REVIEW_PROMOTIONS: caps("ru"),
        R.ACCEPT_TYPES: caps("ru"),
        R.MERGE_DATASETS: caps("ru"),
        R.MERGE_SUBMITTED: caps("ru"),
        R.READ_REPORTS: caps("r"),
        R.READ_DATA_FEEDS: caps("r"),
        R.OPERATE_SCHEDULES: caps("ru"),
        R.ADD_SITE_PLANS: caps("cu"),
    },
    "osprey-admin": {
        R.REMOVE_CASE: caps("d"),
        R.ASK_MODEL: caps("rcu"),
        R.READ_RULE_AUDIT: caps("r"),
        R.LOAD_SCREENING_LISTS: caps("rcu"),  # read: GET /v1/screening-lists, in its body
        R.MANAGE_STRENGTH_INFLUENCERS: caps("rcu"),
        R.SCHEDULE_PIPELINES: caps("rud"),
        R.REVERT_LOADS: caps("u"),
        R.ADMINISTER_SYSTEM: caps("rcud"),
        R.MANAGE_PEOPLE: caps("rcud"),
        R.OPERATE_SCHEDULES: caps("ru"),
        R.MANAGE_GEOSPATIAL: caps("rcud"),
        R.READ_AUDIT: caps("r"),
        R.READ_EXPORT_LEDGER: caps("r"),
        R.MANAGE_MODELS: caps("rcud"),
    },
    # R90: a Reports viewer reads every case of their unit (`read_cases`), its views and reports.
    "reports_viewer": {
        R.READ_CASES: caps("r"),
        R.READ_ALERT_QUEUE: caps("r"),
        R.READ_REPORTS: caps("r"),
        R.READ_REPORT_FEED: caps("r"),
        R.READ_DATA_FEEDS: caps("r"),
    },
    # ADR-112 Amendment 5 decision 2: works alerts and writes rules; holds no Studio right. It reads
    # the alert queue, since whoever triages must (the owner's ruling on L2.9 Q1 (a), 8 November
    # 2026; ADR-146 Amendment 2 point 5), so Rules and Monitoring's entry read answers it.
    "rule_author": {
        R.READ_ALERT_QUEUE: caps("r"),
        R.TRIAGE_ALERTS: caps("rcu"),
        # Its create left with `POST …/rules/import` and `…/rules/sentence` (API-3e, 0.7.7).
        R.AUTHOR_RULES: caps("ru"),
    },
}

#: The built-in roles as a person reads them (Admin › Roles' catalogue, the Studio's refusals, the
#: roles the forms offer).
ROLE_LABELS: dict[str, str] = {
    "analyst": "Analyst",
    "data_engineer": "Data Engineer",
    "osprey-admin": "Admin",
    "reports_viewer": "Reports Viewer",
    "rule_author": "Rule author",
}

#: S1: what each part's own routes carry (read, create, update, delete), as the registry says and
#: `test_role_table.py` holds: a role holds a part with the whole's capabilities, narrowed to these
#: (RR-1: a right is held with the capabilities its routes carry).
PART_CAPABILITIES: dict[Right, frozenset[Capability]] = {
    R.WORK_GRAPH: caps("rcud"), R.SEARCH_RECORDS: caps("r"), R.WORK_BOARDS: caps("rcud"),
    R.WORK_DOSSIERS: caps("rcud"), R.WRITE_CASE_REPORTS: caps("rcud"),
    R.READ_DOCUMENTS: caps("rcu"), R.WORK_BRIEF: caps("rcud"), R.WATCH_IN_CASE: caps("rc"),
    R.WORK_MATCHES: caps("ru"), R.MANAGE_MARKINGS: caps("rcud"), R.MANAGE_DATASETS: caps("rud"),
    R.MANAGE_CASES: caps("ru"), R.MANAGE_CONNECTIONS: caps("rc"), R.MANAGE_APPEARANCE: caps("ud"),
    R.MANAGE_PRIVATE_RULES: caps("ru"), R.MANAGE_SYSTEM: caps("ru"),
}  # fmt: skip


def _parts_in(table: dict[str, dict[Right, frozenset[Capability]]]) -> None:
    """S1: each role's split right becomes its parts, each with the capabilities the whole was held
    with, as far as the part's own routes carry them (`PART_CAPABILITIES`)."""
    for held in table.values():
        for whole, parts in SPLIT_RIGHTS.items():
            if whole in held:
                kept = held[whole]
                for part in parts:
                    held[part] = held.get(part, frozenset()) | (kept & PART_CAPABILITIES[part])
                if whole not in KEEP_SPLIT_WHOLE:
                    del held[whole]


_parts_in(ROLE_TABLE)

#: Each built-in role's rights, as the Conduit has always read them: the table's, without the
#: capabilities.
ROLE_RIGHTS: dict[str, frozenset[Right]] = {
    role: frozenset(rights) for role, rights in ROLE_TABLE.items()
}

#: Each built-in role's rights by the name its bundle had before the table: columns of the table,
#: not copies, kept because tests and fixtures read them by name
#: (`from schemas.rights import ANALYST`).
ANALYST = ROLE_RIGHTS["analyst"]
DATA_ENGINEER = ROLE_RIGHTS["data_engineer"]
ADMIN = ROLE_RIGHTS["osprey-admin"]
REPORTS_VIEWER = ROLE_RIGHTS["reports_viewer"]
RULE_AUTHOR = ROLE_RIGHTS["rule_author"]

#: The *Super user* preset (ADR-145 decision 7, ADR-112 Amendment 5 decision 2): Analyst, Data
#: Engineer and `author_rules`, given as these three roles together, never as one role, so that no
#: role holds both halves of a `FORBIDDEN_PAIRS` pair (the owner's ruling of 8 November 2026, L2.5
#: Q2 (a)). A person given it still cannot be the second person on their own work.
SUPER_USER_PRESET: tuple[str, ...] = ("analyst", "data_engineer", "rule_author")

#: ADR-145 decision 7 and ADR-112 Amendment 5 decision 6: no role both proposes and approves the
#: same kind of decision. A custom role holding both rights of a pair is refused at the route.
#: (`promote_to_dataset`, `review_promotions`) went with promoting from a board (R127 Q3; FC8):
#: submitted data's two-person rule is the submission store's, per item.
FORBIDDEN_PAIRS: tuple[tuple[Right, Right], ...] = ((R.PROPOSE_TYPES, R.ACCEPT_TYPES),)

#: Rights no longer held by anyone, each with the right that replaced it (R94, R127 Q3; FC8): a
#: custom role stored before reads as holding its successor, so a role made for drawing on boards
#: keeps what it was for (`services/api/custom_roles.py`). A token naming one grants nothing.
RETIRED_RIGHTS: dict[str, Right] = {
    "draw_on_boards": R.SUBMIT_DATA,
    "promote_to_dataset": R.SUBMIT_DATA,
}
# `propose_link_type` (FC8 part 2) is retired to nothing (C-2332): it guarded no route, so a stored
# role naming it reads as holding nothing in its place, its name dropped on read as any unknown one
# is. `manage_dashboards` (A3) is retired to nothing the same way (0.7.7 item 8.3, D-372, D-380):
# dashboard accounts are removed, and nobody gains a right in its place. `manage_ontology` (A5) is
# retired to nothing the same way (0.7.7; the owner's yes of 23 December 2026, adviser 030).

#: Rights retired to nothing that a role being saved may not name, refused in words
#: (`retired_right`, `services/api/custom_roles.py`) rather than as a name this deployment does not
#: know: each with why. A stored role or a token naming one still reads without error, as holding
#: nothing in its place.
RETIRED_TO_NOTHING: dict[str, str] = {
    # The link-type routes it guarded (`/v1/admin/link-types`) left in API-3e (0.7.7).
    "manage_ontology": "the routes it guarded were removed",
}

#: The roles before ADR-112, each kept to the rights it already conferred, for the transition.
LEGACY_ROLE_RIGHTS: dict[str, frozenset[Right]] = {
    # `source_author` also listed and uploaded ingest files (owner ruling R6), so it keeps that too.
    "source_author": frozenset({R.EDIT_PIPELINES, R.VERIFY_PIPELINES, R.ADD_INGEST_FILES}),
    "source_approver": frozenset({R.PUBLISH_PIPELINES, R.SCHEDULE_PIPELINES}),
    "loader": frozenset({R.RUN_PIPELINES}),
    "compliance": frozenset({R.READ_EXPORT_LEDGER}),
}

#: The administration rights (A1-A9): a custom role may hold one, and a person be given one, only
#: by someone who holds it, so that a holder of `manage_people` alone cannot give themselves
#: `administer_system` (ADR-145 Amendment 5, pending the owner's answer to L2.5 Q3b).
ADMINISTRATION_RIGHTS = frozenset({
    R.ADMINISTER_SYSTEM, R.MANAGE_PEOPLE, R.MANAGE_ORGANISATION,
    R.OPERATE_SCHEDULES, R.MANAGE_GEOSPATIAL, R.READ_AUDIT, R.READ_EXPORT_LEDGER,
    R.MANAGE_MODELS,
    # S1: administer_system's parts are administration rights as it is: only a holder may give one.
    R.MANAGE_MARKINGS, R.MANAGE_DATASETS, R.MANAGE_CASES, R.MANAGE_CONNECTIONS, R.MANAGE_APPEARANCE,
    R.MANAGE_PRIVATE_RULES, R.MANAGE_SYSTEM,
})  # fmt: skip

#: A right whose name on screen is not its id with spaces (RIGHT_NAMES in the Glass's
#: `packages/glass-shared/src/help/roles.ts`).
RIGHT_NAMES: dict[str, str] = {
    "edit_target_model": "Edit domain model",
    "manage_organisation": "Manage the organisation",  # C3 (R101), as the prototype names it
    "manage_geospatial": "Manage maps",  # the 6 December prototype's name, as the Glass gives it
    "watch_ask": "See who watches Ask AI's safeguards",  # 061, as the Glass gives it
    # R94's own names for them.
    "verify_submitted": "Verify submitted data",
    "merge_submitted": "Merge submitted data",
}


def right_name(right: Right | str) -> str:
    """A right's name as the screens say it (ADR-148 Amendment 19): `administer_system` reads
    "Administer system", as the Glass's `rightName` gives it, never the id."""
    value = right.value if isinstance(right, Right) else right
    if value in RIGHT_NAMES:
        return RIGHT_NAMES[value]
    words = value.replace("_", " ")
    return words[:1].upper() + words[1:]


def rights_listed(rights: Iterable[Right | str]) -> str:
    """Rights named as the screens say them, in a list: "Administer system and Manage people"."""
    names = [right_name(r) for r in rights]
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


SINGLE_RIGHT_PREFIX = "right:"
#: A custom role (ADR-112 Amendment 4) arrives in the token as `role:<id>`; its rights are its
#: current version's, read from the Conduit's store on each request (the owner's ruling of
#: 8 November 2026, L2.5 Q1 (a)) and passed here as `custom`.
CUSTOM_ROLE_PREFIX = "role:"


def teams_of(roles: Iterable[str]) -> list[str]:
    """The teams a principal is in: each custom role (`role:<id>`) their token carries, sorted
    (ADR-145 Amendment 5 point 5). Read from the request each time, never kept."""
    return sorted(r[len(CUSTOM_ROLE_PREFIX) :] for r in roles if r.startswith(CUSTOM_ROLE_PREFIX))


_BY_VALUE = {r.value: r for r in Right}


def forbidden_pairs_in(rights: Iterable[Right | str]) -> list[tuple[Right, Right]]:
    """Each `FORBIDDEN_PAIRS` pair the set holds whole."""
    held = {str(r) for r in rights}
    return [(a, b) for a, b in FORBIDDEN_PAIRS if a.value in held and b.value in held]


def rights_for(
    roles: Iterable[str], custom: Mapping[str, Iterable[Right]] | None = None
) -> frozenset[Right]:
    """Every right the token's roles confer: each role's bundle, each old role's own rights, each
    right granted singly, and each custom role's current rights where `custom` (role id to rights)
    is given. A role this deployment does not know confers nothing; a custom role absent from
    `custom` (removed, or not read) confers nothing either."""
    held: set[Right] = set()
    for role in roles:
        held |= ROLE_RIGHTS.get(role, frozenset()) | LEGACY_ROLE_RIGHTS.get(role, frozenset())
        if role.startswith(SINGLE_RIGHT_PREFIX) and role[len(SINGLE_RIGHT_PREFIX) :] in _BY_VALUE:
            held.add(_BY_VALUE[role[len(SINGLE_RIGHT_PREFIX) :]])
        if custom is not None and role.startswith(CUSTOM_ROLE_PREFIX):
            held |= set(custom.get(role[len(CUSTOM_ROLE_PREFIX) :], ()))
    # S1: a split right, however it came (a single grant, a custom role stored before the split, an
    # old role), is its parts. `investigate` is retired: nobody's rights name it, a holder of all
    # nine parts included (adviser 029: since S1-P every page asks the parts, as every route does;
    # `test_rights_split_line.py`'s `test_no_page_checks_the_word_investigate`).
    return frozenset(with_parts(held))


class MeResponse(BaseModel):
    """`GET /v1/me`: the signed-in person's own principal as the Conduit resolved it (ADR-148
    Amendment 8), which the Glass shows and gates its places on: never a claim of its token. Their
    own id (an Entra object id, or Keycloak's subject), clearance, unit, roles and handling codes;
    nothing of anyone else's and no count."""

    id: str
    clearance: str
    org_unit: str
    #: R92 (ADR-145 Amendment 26): every unit of theirs, `org_unit` first.
    org_units: list[str] = Field(default_factory=list)
    roles: list[str]
    receivable_handling_codes: list[str]
    #: FC16 (R100): whether they have seen the Welcome page; `None` when it cannot be read, and the
    #: home page then sends no one to it.
    welcome_seen: bool | None = None


class RightsResponse(BaseModel):
    """`GET /v1/me/rights`: what the signed-in person may do, so the Glass and the Studio can leave
    out what they would only refuse. The Conduit still refuses it (decision 1)."""

    rights: list[Right]
    #: Admin › Menu's order of the four places (0.7.5 lane B2, FC13; R101), for the frame to draw
    #: them in; Help is always last. Empty for a person who holds no right (they are offered no
    #: place, and read nothing: rule 3's no-role test).
    place_order: list[str] = Field(default_factory=list)


class WelcomeState(BaseModel):
    """`POST /v1/me/welcome/seen` (0.7.5 group 4, task FC16; R100; `GET /v1/me/welcome` left in
    0.7.7, the flag is `welcome_seen` on `GET /v1/me`): whether the signed-in person has
    seen the Welcome page, and when they first did. Their own flag alone."""

    seen: bool
    seen_at: datetime | None = None


ALL_MODELS: list[type[BaseModel]] = [RightsResponse, MeResponse, WelcomeState]
