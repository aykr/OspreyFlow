// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeId = string;
export type Count = number;

/**
 * One item and how many of the filter's events it is at an end of (an event from an item to
 * itself counts once), of the events the reader may see alone.
 */
export interface EventItemCount {
  node_id: NodeId;
  count: Count;
  [k: string]: unknown;
}
