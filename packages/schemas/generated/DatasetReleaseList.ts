// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type DatasetId = string;
export type Direction = "exported" | "imported";
export type Name = string;
export type Version = string;
export type RecordedBy = string;
export type RecordedAt = string;
export type ModelVersion = number | null;
export type Label = string;
export type Version1 = number;
export type Pipelines = ReleasedPipelineName[];
export type Origin = string;
export type Marking = string | null;
export type Releases = DatasetReleaseRecord[];
export type Withheld = boolean;

/**
 * `GET /v1/datasets/{d}/releases`: the dataset's releases the reader may see, newest first, and
 * whether any was left out, as a yes or no, never how many (rule 7).
 */
export interface DatasetReleaseList {
  releases?: Releases;
  withheld?: Withheld;
}
/**
 * 0.7.6 item 8.15: one release exported from a dataset or imported into it, as the list of the
 * dataset's releases keeps it (`services/api/release_ledger.py`). What the release was (its name
 * and version, the domain model's version, the pipelines in it), who and when, and where it came
 * from in words. `marking` is the highest of its pipelines' markings (`None` when it holds no
 * pipeline), by which a reader is filtered (rule 3).
 */
export interface DatasetReleaseRecord {
  id: Id;
  dataset_id: DatasetId;
  direction: Direction;
  name: Name;
  version: Version;
  recorded_by: RecordedBy;
  recorded_at: RecordedAt;
  model_version?: ModelVersion;
  pipelines?: Pipelines;
  origin: Origin;
  marking?: Marking;
}
/**
 * A pipeline in a release, as the list of releases names it: its label and its version.
 */
export interface ReleasedPipelineName {
  label: Label;
  version: Version1;
}
