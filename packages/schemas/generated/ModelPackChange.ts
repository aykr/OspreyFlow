// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Pack = string;
export type FromVersion = number;
export type ToVersion = number;

/**
 * A starter pack the release carries at another version than the live model's.
 */
export interface ModelPackChange {
  pack: Pack;
  from_version: FromVersion;
  to_version: ToVersion;
}
