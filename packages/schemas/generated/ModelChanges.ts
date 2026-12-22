// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type LiveVersion = number | null;
export type ExportedVersion = number;
export type PacksRemoved = string[];
export type Pack = string;
export type FromVersion = number;
export type ToVersion = number;
export type PacksChanged = ModelPackChange[];
export type TypesAdded = string[];
export type TypesGone = string[];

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
