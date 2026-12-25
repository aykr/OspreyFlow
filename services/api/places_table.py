"""The four places and the rights that open them, as the frame decides (ADR-145 decisions 1 and N6,
Amendments 1 and 4; ADR-146 decision 2): `packages/glass-shared/src/shell/places.json`, read by
the pages' `placesFor`. A place is offered to whoever holds one of its `rights` and every right
it `needs`, and every route of a place hidden from a person refuses them
(`test_place_routes.py`).

The Conduit keeps its own copy, because its image need not carry the pages' packages;
`tests/services/api/test_places_table.py` holds it to `places.json` entry by entry, so the two are
one table (0.7.5 lane B2, FC13 review M1). Admin › Menu (`admin_menu.py`) and the guides' gate
(`guides.py`) both read it: what the Menu says of a place is what the frame shows and what the
pages refuse.
"""

from __future__ import annotations

from collections.abc import Iterable

from schemas.rights import Right

R = Right

#: The rights that open each place, any one of them.
PLACE_RIGHTS: dict[str, frozenset[Right]] = {
    "glass": frozenset(
        {
            # The case map's site plans (ADR-112 Amendment 11, M1): their routes are the Glass's.
            # The F2/C4 sweep: a right whose every route here also asks `investigate` opens nothing
            # alone and is not listed: ask_model, confirm_inferred, edit_graph, export,
            # extract_files, propose_types, record_assessment, trace_ownership.
            R.ADD_SITE_PLANS,
            R.CREATE_CASE,
            # S1: investigate's nine parts, any of which opens the case's place, as the whole did.
            R.WORK_GRAPH,
            R.SEARCH_RECORDS,
            R.WORK_BOARDS,
            R.WORK_DOSSIERS,
            R.WRITE_CASE_REPORTS,
            R.READ_DOCUMENTS,
            R.WORK_BRIEF,
            R.WATCH_IN_CASE,
            R.WORK_MATCHES,
            R.MANAGE_STRENGTH_INFLUENCERS,
            # `propose_types` opens no place since FC8 part 2 took the last route it guarded
            # (ADR-112 Amendment 16 item 2): a role holding it alone is offered nothing.
            R.READ_ALERT_QUEUE,
            R.READ_DATA_FEEDS,
            # `read_report_feed` opens no place since 0.7.7 item 8.3 took the feed's route: it is
            # checked inside the figures route, after `read_reports`, for the figures' CSV.
            R.READ_REPORTS,
            R.REMOVE_CASE,
            R.RESOLVE_ENTITIES,
            R.RUN_ANALYSIS,
            R.WORK_CASES,
        }
    ),
    "ingest": frozenset({R.EDIT_PIPELINES}),
    "rules": frozenset({R.AUTHOR_RULES, R.TRIAGE_ALERTS}),
    "admin": frozenset(
        {
            # S1: the Admin place opens on each of administer_system's parts, as the whole did, each
            # to its own section(s) (adviser 030 row 2).
            R.MANAGE_APPEARANCE,
            R.MANAGE_CASES,
            R.MANAGE_CONNECTIONS,
            R.MANAGE_DATASETS,
            R.MANAGE_MARKINGS,
            R.MANAGE_PRIVATE_RULES,
            R.MANAGE_SYSTEM,
            R.MANAGE_PEOPLE,
            R.OPERATE_SCHEDULES,
            R.READ_AUDIT,
            R.WATCH_ASK,  # item 4.1 (f5052e31a): Admin › Ask safeguards
        }
    ),
}

#: What each place needs as well, every one of them.
PLACE_NEEDS: dict[str, frozenset[Right]] = {
    "glass": frozenset(),
    "ingest": frozenset(),
    "rules": frozenset({R.READ_ALERT_QUEUE}),
    "admin": frozenset(),
}

PLACE_NAMES: dict[str, str] = {
    "glass": "Analyse networks",
    "ingest": "Load data",
    "rules": "Rules and alerts",
    "admin": "Admin",
}


def opens(place: str, rights: Iterable[Right]) -> bool:
    """Whether these rights open the place, as the frame decides: one of its rights and every right
    it needs.
    """
    held = frozenset(rights)
    return bool(held & PLACE_RIGHTS[place]) and PLACE_NEEDS[place] <= held


__all__ = ["PLACE_NAMES", "PLACE_NEEDS", "PLACE_RIGHTS", "opens"]
