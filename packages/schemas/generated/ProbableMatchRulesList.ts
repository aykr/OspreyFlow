// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type DatasetId = string;
export type EntityType = string;
export type Blocking = string[];
export type Comparisons = string[];
export type Version = number;
export type SetBy = string | null;
export type SetAt = string | null;
export type Reason = string | null;
export type Library = string;
export type Rules = ProbableMatchRules[];
export type BlockingFunctions = string[];
export type ComparisonFunctions = string[];
export type Library1 = string;

/**
 * Every resolvable entity type's rules in a dataset, and the registry an edit chooses from.
 */
export interface ProbableMatchRulesList {
  rules?: Rules;
  blocking_functions?: BlockingFunctions;
  comparison_functions?: ComparisonFunctions;
  library: Library1;
  [k: string]: unknown;
}
/**
 * One entity type's probable-match rules in a dataset, as read. `version` 0: the ontology's
 * own (none stored for the dataset).
 */
export interface ProbableMatchRules {
  dataset_id: DatasetId;
  entity_type: EntityType;
  blocking: Blocking;
  comparisons: Comparisons;
  version?: Version;
  set_by?: SetBy;
  set_at?: SetAt;
  reason?: Reason;
  library: Library;
  [k: string]: unknown;
}
