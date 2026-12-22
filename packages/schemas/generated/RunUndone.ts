// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type RunId = string;
export type UndoneAt = string;
export type Words = string;

/**
 * 0.7.6 item 8.14: a run undone through the Conduit (`POST …/runs/{run_id}/undo`). Its id,
 * when, and what was done, in words: never a count or an element's id, since the revert's counts
 * include other cases' alerts and working sets (rule 7).
 */
export interface RunUndone {
  run_id: RunId;
  undone_at: UndoneAt;
  words: Words;
  [k: string]: unknown;
}
