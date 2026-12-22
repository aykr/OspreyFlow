// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type RecordId = string;
export type LinkType = string;
export type Inferred = boolean;
export type OtherId = string;
export type OtherType = string;

/**
 * v8's *Linked to*: a link of one of the person's records to an item that is not one of them,
 * as the reader's read gives it (rule 3).
 */
export interface PersonLink {
  record_id: RecordId;
  link_type: LinkType;
  inferred: Inferred;
  other_id: OtherId;
  other_type: OtherType;
  other_properties?: OtherProperties;
  [k: string]: unknown;
}
export interface OtherProperties {
  [k: string]: unknown;
}
