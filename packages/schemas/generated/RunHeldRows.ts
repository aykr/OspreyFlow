// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type RunId = string;
export type Id = string;
export type RecipeId = string;
export type RecipeVersion = number;
export type File = string;
export type RowIndex = number;
export type RuleId = string;
export type Reason = string;
export type Classification = string;
export type HandlingCode = string;
export type ActionCode = string | null;
export type SanitisationCode = string | null;
export type OrgUnitId = string;
export type ReviewDate = string | null;
export type LegalBasis = string | null;
export type Status = "held" | "released" | "rejected";
export type HeldAt = string;
export type DecidedBy = string | null;
export type DecidedAt = string | null;
export type DecisionReason = string | null;
export type Rows = RunHeldRow[];
export type Withheld = boolean;

/**
 * One run's held rows the reader may read (`GET /v1/datasets/{d}/runs/{run_id}/held-rows`).
 * `withheld` says whether the run held rows the reader may not read: a yes or no, never a count
 * (rule 7, as a report's `withheld`).
 */
export interface RunHeldRows {
  run_id: RunId;
  rows?: Rows;
  withheld?: Withheld;
  [k: string]: unknown;
}
/**
 * A held row as a run's page shows it to anyone who may read the dataset's held rows (0.7.6
 * item 8.23): a `HeldRow` without its load id, which only a holder of `revert_loads` is told, and
 * naming its file by its own name, never the server's path to it (rule 7).
 */
export interface RunHeldRow {
  id: Id;
  recipe_id: RecipeId;
  recipe_version: RecipeVersion;
  file: File;
  row_index: RowIndex;
  row: Row;
  rule_id: RuleId;
  reason: Reason;
  handling: Handling;
  status?: Status;
  held_at: HeldAt;
  decided_by?: DecidedBy;
  decided_at?: DecidedAt;
  decision_reason?: DecisionReason;
  [k: string]: unknown;
}
export interface Row {
  [k: string]: string;
}
export interface Handling {
  classification: Classification;
  handling_code: HandlingCode;
  action_code?: ActionCode;
  sanitisation_code?: SanitisationCode;
  originator: OrgUnitId;
  owning_unit: OrgUnitId;
  review_date?: ReviewDate;
  legal_basis?: LegalBasis;
  [k: string]: unknown;
}
