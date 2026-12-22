// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type DatasetId = string;
export type UnfitRows = "refuse" | "hold";
export type MatchStrictness = "strict" | "balanced" | "broad";
export type VanishedRows = "keep_and_mark" | "withdraw";
export type ChangeLimit = number | null;
export type Version = number;
export type SetBy = string | null;
export type SetAt = string | null;
export type Reason = string | null;

/**
 * A dataset's load rules as read. `version` 0, `set_by` and `set_at` `None`: none stored (a
 * dataset from before the rules, read with `UPGRADE_DEFAULTS`).
 */
export interface DatasetLoadRules {
  dataset_id: DatasetId;
  unfit_rows?: UnfitRows;
  match_strictness?: MatchStrictness;
  vanished_rows?: VanishedRows;
  change_limit?: ChangeLimit;
  version?: Version;
  set_by?: SetBy;
  set_at?: SetAt;
  reason?: Reason;
  [k: string]: unknown;
}
