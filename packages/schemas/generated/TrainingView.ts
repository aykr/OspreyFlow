// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type EntityType = string;
export type DatasetId = string;
export type EntityType1 = string;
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
export type Versions = TrainedVersion[];
export type MinRecords = number;
export type MinPairs = number;
export type Floor = string;
export type Library1 = string;

/**
 * A type's trained versions in a dataset, and where it stands against the floor: in words with
 * the count only for a reader who may see every record of the type in the dataset (the owner's
 * Q1), else without it.
 */
export interface TrainingView {
  entity_type: EntityType;
  versions?: Versions;
  min_records: MinRecords;
  min_pairs: MinPairs;
  floor: Floor;
  library: Library1;
  [k: string]: unknown;
}
/**
 * A trained version of a dataset's probable-match weights for one type (0.7.6 item P.C;
 * ADR-021 Amendment 2), with its diagnostics, shown before it is published. Never the records.
 */
export interface TrainedVersion {
  dataset_id: DatasetId;
  entity_type: EntityType1;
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
