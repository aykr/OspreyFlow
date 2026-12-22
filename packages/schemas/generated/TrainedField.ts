// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Name = string;
export type Label = string;
export type M = number | null;
export type U = number | null;
export type Levels = TrainedLevel[];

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
