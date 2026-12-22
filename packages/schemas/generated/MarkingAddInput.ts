// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;
export type Above = string;

/**
 * A new marking, just above the marking `above` (never below the lowest).
 */
export interface MarkingAddInput {
  label: Label;
  above: Above;
}
