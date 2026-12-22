// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Total = number;
export type NodeId = string;
export type Count = number;
export type Items = EventItemCount[];

export interface EventItemsResult {
  total: Total;
  items?: Items;
  [k: string]: unknown;
}
/**
 * One item and how many of the filter's events it is at an end of (an event from an item to
 * itself counts once), of the events the reader may see alone.
 */
export interface EventItemCount {
  node_id: NodeId;
  count: Count;
  [k: string]: unknown;
}
