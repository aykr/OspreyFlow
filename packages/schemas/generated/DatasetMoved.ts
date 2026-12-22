// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type UnitBefore = string;
export type UnitAfter = string;
export type Cases = number;
export type GraphNodes = number;
export type GraphEdges = number;
export type GraphShared = number;
export type Events = number;

/**
 * What a dataset's move changed: the preview's counts as written, and the graph store's and the
 * analytics store's (nodes, links, events), and how many graph records another dataset also holds,
 * left in their unit.
 */
export interface DatasetMoved {
  unit_before: UnitBefore;
  unit_after: UnitAfter;
  cases: Cases;
  records: Records;
  graph_nodes: GraphNodes;
  graph_edges: GraphEdges;
  graph_shared: GraphShared;
  events: Events;
  [k: string]: unknown;
}
export interface Records {
  [k: string]: number;
}
