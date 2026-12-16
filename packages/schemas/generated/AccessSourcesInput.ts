// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type ExpectedVersion = number;
export type Source = "entra_claim" | "entra_group" | "administrator";
export type Claim = string | null;
export type CopyFromEntra = ("clearance" | "org_unit" | "handling_codes")[];
export type DefaultClearance = string | null;
export type DefaultUnit = string | null;

/**
 * `PUT /v1/admin/access-sources` and its preview: the fields named change source, the others
 * keep theirs; a default key left out keeps its value, one given as null refuses sign-in.
 */
export interface AccessSourcesInput {
  expected_version: ExpectedVersion;
  fields?: Fields;
  copy_from_entra?: CopyFromEntra;
  default_clearance?: DefaultClearance;
  default_unit?: DefaultUnit;
}
export interface Fields {
  [k: string]: AccessFieldChoice;
}
/**
 * A field's new source in a change: a claim (named, or the install's), the install's group
 * table, or set by the administrator.
 */
export interface AccessFieldChoice {
  source: Source;
  claim?: Claim;
}
