// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Source = string;
export type SourceKind = string;
export type Target = string;
export type TargetKind = string;
export type Kind = string;
export type Count = number;

/**
 * One link of the map at a level: from a box to a box, its kind (read, write, push,
 * background) and how many calls.
 */
export interface SystemMapLink {
  source: Source;
  source_kind: SourceKind;
  target: Target;
  target_kind: TargetKind;
  kind: Kind;
  count: Count;
  [k: string]: unknown;
}
