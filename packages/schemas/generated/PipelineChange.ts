// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;
export type ExportedVersion = number;
export type Version = number;
export type Status = string;

/**
 * A pipeline the release carries: it lands as a new draft. `already_here` names the version of
 * one of the same name the reader may see in the dataset; `None` when there is none they may see
 * (never said apart from one they may not: rule 3).
 */
export interface PipelineChange {
  label: Label;
  exported_version: ExportedVersion;
  already_here?: PipelineHere | null;
}
/**
 * A pipeline of the same name already in the dataset, as the reader may see it.
 */
export interface PipelineHere {
  version: Version;
  status: Status;
}
