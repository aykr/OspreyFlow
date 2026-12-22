// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type UnfitRows = "refuse" | "hold";
export type MatchStrictness = "strict" | "balanced" | "broad";
export type VanishedRows = "keep_and_mark" | "withdraw";
export type ChangeLimit = number | null;
export type Reason = string | null;

/**
 * What a holder of `edit_pipelines` sets. `change_limit` `None` is no limit.
 */
export interface DatasetLoadRulesInput {
  unfit_rows?: UnfitRows;
  match_strictness?: MatchStrictness;
  vanished_rows?: VanishedRows;
  change_limit?: ChangeLimit;
  reason?: Reason;
}
