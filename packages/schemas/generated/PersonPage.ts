// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeId = string;
export type Strictness = "strict" | "balanced" | "none";
export type NodeId1 = string;
export type Type = string;
export type Datasets = string[];
export type Id = string;
export type Name = string;
export type Cases = CaseRef[];
export type InThisCase = boolean;
export type CameFrom = string;
export type Anchor = boolean;
export type HowSure = number | null;
export type ThroughAnother = boolean;
export type LinkId = string | null;
export type BroughtHere = boolean;
export type Records = PersonRecord[];
export type Possible = PersonRecord[];
export type RecordId = string;
export type LinkType = string;
export type Inferred = boolean;
export type OtherId = string;
export type OtherType = string;
export type LinkedTo = PersonLink[];
export type More = boolean;
export type LimitedReason = string | null;

export interface PersonPage {
  node_id: NodeId;
  strictness: Strictness;
  records: Records;
  possible?: Possible;
  linked_to?: LinkedTo;
  more?: More;
  limited_reason?: LimitedReason;
  [k: string]: unknown;
}
export interface PersonRecord {
  node_id: NodeId1;
  type: Type;
  properties?: Properties;
  datasets?: Datasets;
  cases?: Cases;
  in_this_case: InThisCase;
  came_from?: CameFrom;
  anchor?: Anchor;
  how_sure?: HowSure;
  through_another?: ThroughAnother;
  link_id?: LinkId;
  brought_here?: BroughtHere;
  [k: string]: unknown;
}
export interface Properties {
  [k: string]: unknown;
}
export interface CaseRef {
  id: Id;
  name: Name;
  [k: string]: unknown;
}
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
