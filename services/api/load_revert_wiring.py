"""The revert's collaborators, built once for every caller (`06_DECISIONS.md` ADR-127 Amendment 23:
one construction, shared, never copied): the operator's command (`scripts/revert_load.py`, and the
Prison Intelligence seed's reset through it) and the Conduit's *Undo a run* route (0.7.6 item 8.14,
ADR-127 Amendment 50).

It opens nothing. It is handed stores already opened, a raw graph adapter (the revert's checks use
the graph's unfiltered lookups, confined to `services/ingest/load_revert.py`), and the case working
sets as a `WorkingSetService`, and returns `RevertDeps`.
"""

from __future__ import annotations

from services.api.alerts import AlertStore
from services.api.audit import AuditWriter
from services.api.cache import invalidate_every_cache
from services.api.change_stream import ChangeStreamWriter
from services.api.evaluation import forget_monitor_signatures
from services.api.held_rows import HeldRowStore
from services.api.history import InvestigationHistoryStore
from services.api.recipe_runs import RecipeRunStore
from services.api.working_set.service import WorkingSetService
from services.api.working_set_revert import WorkingSetReverter
from services.ingest.load_revert import RevertDeps
from valkey.asyncio import Valkey

from ports.analytics import AnalyticsPort
from ports.graph import GraphPort


def revert_deps(
    *,
    graph: GraphPort,
    analytics: AnalyticsPort,
    ledger: RecipeRunStore,
    held_rows: HeldRowStore,
    alerts: AlertStore,
    audit: AuditWriter,
    history: InvestigationHistoryStore,
    valkey: Valkey,
    working_sets: WorkingSetService,
) -> RevertDeps:
    """The revert's collaborators over what is given: the load's elements out of every case's
    working set, a removal published to each and the stored history scrubbed
    (`WorkingSetReverter`); the kept results cleared and the watches' signatures forgotten in the
    shared Valkey; and the links a revert put back told on the change stream."""
    return RevertDeps(
        ledger=ledger,
        graph=graph,
        analytics=analytics,
        held_rows=held_rows,
        alerts=alerts,
        audit=audit,
        working_sets=WorkingSetReverter(working_sets, valkey, history),
        invalidate_caches=lambda: after_a_revert(valkey),
        links_changed=lambda edge_ids, case: links_changed(valkey, edge_ids, case),
    )


async def after_a_revert(valkey: Valkey) -> None:
    """The kept results cleared, and every watch's last match signature forgotten, so a match
    the revert took away alerts again when a later load brings it back (R28, 3 December 2026)."""
    await invalidate_every_cache(valkey)
    await forget_monitor_signatures(valkey)


async def links_changed(valkey: Valkey, edge_ids: list[str], case: str | None) -> None:
    """ADR-110 Amendment 16: the links a revert put back, on the change stream as a load's change
    to them (`"ingest"`, the source a load's own writes carry), for the record's case."""
    await ChangeStreamWriter(valkey).publish("ingest", edge_ids=edge_ids, investigation_id=case)
