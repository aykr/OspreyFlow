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
export type ResolutionJobId = string;
export type Words = string;

/**
 * A save's answer: the new version, and the resolution job that scores the type again with
 * it, in the background.
 */
export interface ProbableMatchRulesSaved {
  rules: ProbableMatchRules;
  resolution_job_id: ResolutionJobId;
  words: Words;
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
