// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Name = string;
export type Agreed = "exactly" | "partly" | "not" | "no value" | "not recorded";
export type Weight = number | null;

/**
 * One compared field of a probable match: whether the two records agreed on it, and the weight
 * it gave the score. Never either record's value.
 */
export interface MatchedField {
  name: Name;
  agreed: Agreed;
  weight?: Weight;
  [k: string]: unknown;
}
