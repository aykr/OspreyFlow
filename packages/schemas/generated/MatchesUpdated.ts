// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type UpdatedAt = string | null;
export type Words = string | null;

/**
 * A case's one line (the owner's Q2): when probable matches in a dataset it reads were last
 * scored with newly published weights; `None` when never.
 */
export interface MatchesUpdated {
  updated_at?: UpdatedAt;
  words?: Words;
  [k: string]: unknown;
}
