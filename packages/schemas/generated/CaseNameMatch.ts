// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Name = string;
export type Level = string | null;
export type Reads = string[];

/**
 * A case the reader may open: one whose name holds the words, or one a record is in.
 */
export interface CaseNameMatch {
  id: Id;
  name: Name;
  level?: Level;
  reads?: Reads;
  [k: string]: unknown;
}
