// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type DatasetId = string;
export type EntityType = string;
export type Version = number;
export type Status = "trained" | "published" | "superseded";
export type Records = number;
export type Pairs = number;
export type Prior = number;
export type Name = string;
export type Label = string;
export type M = number | null;
export type U = number | null;
export type Levels = TrainedLevel[];
export type Fields = TrainedField[];
export type Blocking = string[];
export type Comparisons = string[];
export type TrainedBy = string;
export type TrainedAt = string;
export type PublishedBy = string | null;
export type PublishedAt = string | null;
export type Library = string;

/**
 * A trained version of a dataset's probable-match weights for one type (0.7.6 item P.C;
 * ADR-021 Amendment 2), with its diagnostics, shown before it is published. Never the records.
 */
export interface TrainedVersion {
  dataset_id: DatasetId;
  entity_type: EntityType;
  version: Version;
  status: Status;
  records: Records;
  pairs: Pairs;
  prior: Prior;
  fields?: Fields;
  blocking: Blocking;
  comparisons: Comparisons;
  trained_by: TrainedBy;
  trained_at: TrainedAt;
  published_by?: PublishedBy;
  published_at?: PublishedAt;
  library: Library;
  [k: string]: unknown;
}
export interface TrainedField {
  name: Name;
  levels?: Levels;
  [k: string]: unknown;
}
/**
 * One agreement level of a trained field: how often records that are the same thing agree so
 * (m) and how often two random records do (u). The library's own estimates.
 */
export interface TrainedLevel {
  label: Label;
  m?: M;
  u?: U;
  [k: string]: unknown;
}
