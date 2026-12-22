// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Revision = number;
export type At = string;
export type Event = "added" | "matched" | "links_updated" | "withdrawn" | "changed" | "merged_from_case" | "hand_added";
export type Pipeline = string | null;
export type Case = string | null;
export type By = string | null;
export type Fields = string[];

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
