// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string | null;
export type Marking = string;
export type GradingSchemeName = string;
export type GradeSource = string;
export type GradeIntelligence = string;
export type GradeHandling = string;
export type SourceNote = string | null;
export type DocumentId = string;
export type Type = string;
export type Icon = string | null;
export type X = number;
export type Y = number;
export type Name = string;
export type PoleClass = string;
export type Reason = string;

/**
 * *Add to board*: a node of a type of the case's model (C14), with its key properties if the
 * analyst knows them (each checked against the type), placed where it was dropped. With
 * `new_type` (ET-P), its type is that new entity type.
 */
export interface DrawnItemInput {
  label?: Label;
  marking: Marking;
  grading?: Grading | null;
  source_note?: SourceNote;
  source_document?: DocumentId | null;
  type: Type;
  properties?: Properties;
  icon?: Icon;
  x?: X;
  y?: Y;
  new_type?: NewEntityType | null;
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
export interface Properties {
  [k: string]: unknown;
}
/**
 * ET-P (0.7.7; D-259): a new entity type named on a sketch, with the kind of thing it is (its
 * POLE class) and why it is needed: the case's proposal, made through `LinkTypeService`, kept as
 * submitted data, which the node is drawn under at once. The service refuses its name, its class
 * and its reason in words.
 */
export interface NewEntityType {
  name: Name;
  pole_class: PoleClass;
  reason: Reason;
}
