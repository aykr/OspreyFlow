"""Removed cases, purged after 30 days (ADR-052 Amendment 15; the owner's ruling D-151 of 18
December 2026: "Admin › Cases can remove a case: audited, restorable for 30 days, then purged;
hard deletion stays a server command").

A removed case (ADR-052 Amendment 7) deleted nothing. Once it has been removed for
`KEEP_REMOVED_CASE_DAYS` (30) and is no longer restorable, this deletes **what the case alone
holds** and nothing else (the list and each reason: proposed):

- `HELD`, in PostgreSQL, each by the case's id alone, children before their parents, in one
  transaction with the case's claim (`InvestigationStore.purge`, which holds the 30-day condition
  in its own `WHERE`) and the purge's one audit row;
- the case's working set in Valkey (`ws:<case>:*`), cleared first, before the transaction, so the
  record that could rebuild it is still there if the transaction fails, and the next run clears
  it again.

**Kept**, each because something other than the case reads it, or because it is the record:

- the case's own `investigations` row, a tombstone every read already skips (it stays removed),
  with `purged_at` set: the audit stream's rows name it, and Admin › Datasets' linked cases name it;
- the audit stream (`audit_log`): the record of what happened, the purge's own row included;
- `working_set_cases`, the working set's adoption marker (the case's id and a time, nothing else):
  without it, a cache an older Conduit left could be adopted back into the record;
- a dataset's data, in every store: the graph, the analytics events (`investigation_scope` is the
  case a load ran in, read by every case reading the dataset), the search index, the loads and
  their row keys, the dataset's rules and alerts;
- the case's analyst layer, which is a dataset (`datasets.layer_of`): ADR-143 Amendment 2 gives a
  removed case's layer to the dataset's Authors to merge or delete
  (`/v1/datasets/{id}/removed-cases/...`), and another case may read it (`case_layer_reads`);
- `investigation_datasets` and `board_items`: those same removed-case routes, the rules' choice of
  cases reading a dataset (`datasets.cases_reading`), promotions and submissions read them;
- `typology_rules`, `case_strength_influencers` and `alerts`: the rule engine picks a case's rules
  by the datasets it reads, with no regard to removal, and the alert queue reads alerts by dataset;
- `suppression_marks`: one per node across every case, read by every case's canvas;
- promotions, drawn merges, link-type proposals, submissions, KYC expiries, site plans (a site
  plan has its own removal and 30-day purge, `site_purge`), the export ledger and the reports mart.

Idempotent and resumable: a purged case is never claimed again, a case whose transaction failed is
claimed on the next run, and clearing Valkey twice is clearing it once. Run once a day on one
replica, under its own Valkey claim, by `site_purge.run_daily_purge`'s loop.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime

import asyncpg

from schemas.domain import Principal

from .audit import AuditWriter
from .investigations import KEEP_REMOVED_CASE_DAYS, InvestigationStore

log = logging.getLogger(__name__)

#: The Valkey claim of a day's case purge (`site_purge.run_daily_purge`'s `claim`).
CLAIM = "osprey:case-purge:"

_DOSSIERS = "dossier_id IN (SELECT id FROM dossiers WHERE investigation_id = $1)"
_REPORTS = "report_id IN (SELECT id FROM canvas_reports WHERE investigation_id = $1)"

#: What a removed case alone holds in PostgreSQL: `(table, where)`, the `where` naming the case's
#: id as `$1`, in the order deleted (a child before its parent). Proposed; each one is read only
#: through its own case's level gate (or an administrator's read that skips removed cases), so
#: once the case is removed nothing reads it. `case_briefs` goes with `case_purposes` (a brief left
#: alone makes a purpose again at the next start), and `judgements` with `dossiers` (likewise).
HELD: tuple[tuple[str, str], ...] = (
    ("dossier_versions", _DOSSIERS),
    ("dossier_publications", _DOSSIERS),
    ("dossiers", "investigation_id = $1"),
    ("judgements", "investigation_id = $1"),
    ("intelligence_gaps", "investigation_id = $1"),
    ("assumptions", "investigation_id = $1"),
    ("canvas_report_versions", _REPORTS),
    ("canvas_report_publications", _REPORTS),
    ("canvas_reports", "investigation_id = $1"),
    ("report_packs", "investigation_id = $1"),  # its items and versions go by ON DELETE CASCADE
    ("case_briefs", "investigation_id = $1"),
    ("case_purposes", "investigation_id = $1"),
    ("case_questions", "investigation_id = $1"),
    ("saved_results", "investigation_id = $1"),
    ("link_notes", "investigation_id = $1"),
    ("link_changes", "investigation_id = $1"),
    ("investigation_history", "investigation_id = $1"),
    ("trend_definitions", "investigation_id = $1"),
    # 024 point 1: the records brought into the case, by id (the board store's own claims).
    ("brought_records", "case_id = $1"),
    ("drawn_watch_matches", "case_id = $1"),
    ("drawn_watches", "case_id = $1"),
    # A view converted from this case into another (`converted_from_case`) is the other case's.
    ("case_views", "case_id = $1"),
    ("case_layer_reads", "investigation_id = $1"),
    ("working_set_items", "case_id = $1"),
    ("working_set_thresholds", "case_id = $1"),
    ("investigation_tab_state", "investigation_id = $1"),
    ("dashboard_cases", "investigation_id = $1"),
    ("investigation_grants", "investigation_id = $1"),
    ("investigation_access_history", "investigation_id = $1"),
)

#: Who the purge's audit rows name: the Conduit itself, never a person.
PURGER = Principal(id="osprey-case-purge", clearance="OFFICIAL", org_unit="system", roles=[])


@dataclass
class CasePurgeSaid:
    """The cases purged on a run, and those whose purge failed (each tried again on the next)."""

    purged: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)


async def purge_removed_cases(
    cases: InvestigationStore,
    audit: AuditWriter,
    *,
    now: datetime,
    forget_working_set: Callable[[str], Awaitable[None]],
    keep_days: int = KEEP_REMOVED_CASE_DAYS,
    held: tuple[tuple[str, str], ...] = HELD,
) -> CasePurgeSaid:
    """Each case removed more than `keep_days` before `now` and not yet purged: its working set
    in Valkey cleared, then `HELD` deleted and one audit row written, in one transaction. One
    case's failure is logged and said, and the rest still go."""
    said = CasePurgeSaid()
    for case_id in await cases.purgeable(now=now, keep_days=keep_days):
        try:
            await forget_working_set(case_id)

            async def _audit(
                conn: asyncpg.Connection, deleted: dict[str, int], case: str = case_id
            ) -> None:
                await audit.record(
                    principal=PURGER,
                    action="purge_investigation",
                    investigation_id=case,
                    resolved_query={"deleted": deleted, "kept_days": keep_days},
                    result_cardinality=sum(deleted.values()),
                    conn=conn,
                )

            done = await cases.purge(case_id, now=now, held=held, audit=_audit, keep_days=keep_days)
        except Exception:  # noqa: BLE001 - one case's failure is said, and the rest still go
            log.exception("the removed case %s could not be purged; tried again tomorrow", case_id)
            said.failed.append(case_id)
            continue
        if done is not None:
            said.purged.append(case_id)
    return said


__all__ = ["CLAIM", "HELD", "PURGER", "CasePurgeSaid", "purge_removed_cases"]
