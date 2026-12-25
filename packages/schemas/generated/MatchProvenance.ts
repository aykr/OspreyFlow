// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type LinkId = string;
export type Where = "pipeline_step" | "resolution_engine" | "analyst";
export type WhereWords = string;
export type Score = number | null;
export type Name = string;
export type Agreed = "exactly" | "partly" | "not" | "no value" | "not recorded";
export type Weight = number | null;
export type Fields = MatchedField[];
export type Library = string | null;
export type Weights = ("default" | "trained") | null;
export type TrainedVersion = string | null;
export type Rules = string | null;
export type Words = string;

/**
 * Where, how and with what a probable-match link was made (the owner's word of 18 December
 * 2026), for the item's provenance (F2). Read through the graph as the reader (rule 3): a link
 * they may not see, or one whose ends they may not both see, is answered as none.
 */
export interface MatchProvenance {
  link_id: LinkId;
  where: Where;
  where_words: WhereWords;
  score?: Score;
  fields?: Fields;
  library?: Library;
  weights?: Weights;
  trained_version?: TrainedVersion;
  rules?: Rules;
  words: Words;
  [k: string]: unknown;
}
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
