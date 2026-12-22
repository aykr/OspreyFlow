// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Name = string;
export type Version = string;
export type LiveVersion = number | null;
export type ExportedVersion = number;
export type PacksRemoved = string[];
export type Pack = string;
export type FromVersion = number;
export type ToVersion = number;
export type PacksChanged = ModelPackChange[];
export type TypesAdded = string[];
export type TypesGone = string[];
export type Label = string;
export type ExportedVersion1 = number;
export type Version1 = number;
export type Status = string;
export type Pipelines = PipelineChange[];
export type Lists = string[];
export type Refused = string[];
export type Notes = string[];
export type MissingConnections = string[];

/**
 * 0.7.6 item 8.16: `POST …/release/preview`, what an import of the bundle would change, judged
 * as the import judges it and written nowhere. `refused` names in words why it could not be
 * imported (the import's own words); empty when it could.
 */
export interface ReleasePreview {
  release?: ReleaseMetadata | null;
  model?: ModelChanges | null;
  pipelines?: Pipelines;
  lists?: Lists;
  refused?: Refused;
  notes?: Notes;
  missing_connections?: MissingConnections;
}
export interface ReleaseMetadata {
  name: Name;
  version: Version;
}
/**
 * 0.7.6 item 8.16: what importing a release would change in the domain model, against the live
 * one (the import makes a draft of the release's packs and types; nothing goes live).
 */
export interface ModelChanges {
  live_version?: LiveVersion;
  exported_version: ExportedVersion;
  packs_added?: PacksAdded;
  packs_removed?: PacksRemoved;
  packs_changed?: PacksChanged;
  types_added?: TypesAdded;
  types_gone?: TypesGone;
}
export interface PacksAdded {
  [k: string]: number;
}
/**
 * A starter pack the release carries at another version than the live model's.
 */
export interface ModelPackChange {
  pack: Pack;
  from_version: FromVersion;
  to_version: ToVersion;
}
/**
 * A pipeline the release carries: it lands as a new draft. `already_here` names the version of
 * one of the same name the reader may see in the dataset; `None` when there is none they may see
 * (never said apart from one they may not: rule 3).
 */
export interface PipelineChange {
  label: Label;
  exported_version: ExportedVersion1;
  already_here?: PipelineHere | null;
}
/**
 * A pipeline of the same name already in the dataset, as the reader may see it.
 */
export interface PipelineHere {
  version: Version1;
  status: Status;
}
