// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Name = string;
export type Type = string;

/**
 * One thing a question read, as the reader may see it now (ADR-098 Amendment 16, PROPOSED).
 */
export interface ReadName {
  id: Id;
  name: Name;
  type: Type;
  [k: string]: unknown;
}
