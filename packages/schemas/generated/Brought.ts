// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type ElementId = string;
export type ItemId = string;
export type SameAsEdgeId = string;
export type CameFrom = string;

export interface Brought {
  element_id: ElementId;
  item_id: ItemId;
  same_as_edge_id: SameAsEdgeId;
  came_from: CameFrom;
  [k: string]: unknown;
}
