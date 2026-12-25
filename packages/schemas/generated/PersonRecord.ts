// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeId = string;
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

export interface PersonRecord {
  node_id: NodeId;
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
