// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Label = string;
export type EntityType = string;
export type Revision = number;
export type At = string;
export type Event = "added" | "matched" | "links_updated" | "withdrawn" | "changed" | "merged_from_case" | "hand_added";
export type Pipeline = string | null;
export type Case = string | null;
export type By = string | null;
export type Fields = string[];
export type History = ItemHistoryEntry[];
export type Withheld = boolean;

/**
 * `GET /v1/datasets/{dataset_id}/items/{item_id}/provenance` (0.7.6 item 5.15; FC4's per-item
 * route to B1's shape of 6 December 2026, 08:20). `withheld`: something of its history the reader
 * may not read was left out, a yes or no, never how many (rule 7).
 */
export interface ItemHistory {
  item: HistoryItem;
  history: History;
  withheld: Withheld;
}
/**
 * The item the history is of: its current id, its label and its type.
 */
export interface HistoryItem {
  id: Id;
  label: Label;
  entity_type: EntityType;
}
/**
 * One thing that happened to the item, in order (`revision`, from 1). `pipeline` is named only
 * where the reader's own listing holds it, else null ("another load", never named); `case` only
 * where the reader may see the case; `by` a person's id or "the schedule"; `fields`, for a
 * correction alone, the names of the fields it changed, never their values.
 */
export interface ItemHistoryEntry {
  revision: Revision;
  at: At;
  event: Event;
  pipeline?: Pipeline;
  case?: Case;
  by?: By;
  fields?: Fields;
}
