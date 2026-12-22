// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type AnchorId = string;
export type BoardId = string;
export type GradingSchemeName = string;
export type GradeSource = string;
export type GradeIntelligence = string;
export type GradeHandling = string;

/**
 * *Bring into this case* (hand-off 017): the record named in the path, copied onto the person's
 * own sketch (`board_id`) and linked as the same as `anchor_id`, a record of this case; graded by
 * the analyst, as every drawing is.
 */
export interface BringInput {
  anchor_id: AnchorId;
  board_id: BoardId;
  grading: Grading;
  [k: string]: unknown;
}
/**
 * A grade in one scheme, kept with its scheme so a later change of scheme (L3.7) keeps the
 * original beside the new one (C13).
 *
 * A grade of a built-in scheme is checked against its parts here. A grade of a scheme file's
 * scheme (Amendment 6) is checked where a grade enters, against the deployment's scheme: the
 * board routes and the grading change. A stored one is read as stored, since an original may be of
 * a scheme the deployment no longer has.
 */
export interface Grading {
  scheme?: GradingSchemeName;
  source: GradeSource;
  intelligence: GradeIntelligence;
  handling: GradeHandling;
}
