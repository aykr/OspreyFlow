// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Label = string;
export type EntityType = string;

/**
 * The item the history is of: its current id, its label and its type.
 */
export interface HistoryItem {
  id: Id;
  label: Label;
  entity_type: EntityType;
}
