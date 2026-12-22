// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Version = number;
export type LinksAdded = number;
export type LinksRemoved = number;
export type Words = string;

/**
 * What publishing a trained version would change, at the Balanced threshold, over the dataset's
 * records (the owner's Q2: shown before publishing).
 */
export interface TrainingImpact {
  version: Version;
  links_added: LinksAdded;
  links_removed: LinksRemoved;
  words: Words;
  [k: string]: unknown;
}
