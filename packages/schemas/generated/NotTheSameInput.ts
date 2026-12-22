// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeA = string;
export type NodeB = string;
export type Reason = string;

export interface NotTheSameInput {
  node_a: NodeA;
  node_b: NodeB;
  reason: Reason;
  [k: string]: unknown;
}
