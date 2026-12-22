// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Strictness = "strict" | "balanced" | "none";
export type Lead = string;
export type NodeId = string;
export type HowSure = number | null;
export type Members = ProbableMember[];
export type HowSure1 = number | null;
export type Groups = ProbableGroup[];

export interface ProbableGroups {
  strictness: Strictness;
  groups: Groups;
  [k: string]: unknown;
}
export interface ProbableGroup {
  lead: Lead;
  members: Members;
  how_sure?: HowSure1;
  [k: string]: unknown;
}
export interface ProbableMember {
  node_id: NodeId;
  how_sure?: HowSure;
  [k: string]: unknown;
}
