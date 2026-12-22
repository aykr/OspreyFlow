// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Query = string;
export type Groups = string[] | null;
export type Page = number;
export type PageSize = number | null;
export type Strictness = "strict" | "balanced" | "none";

/**
 * 0.7.6 item S.1: Home's search and Search results' "Everything you can open": one search over
 * people, phones, vehicles, places and cases, across every case the reader may open (it replaces
 * R93's search of case names alone). Records probably the same person are grouped at the
 * request's strictness (D-113: across cases there is no one case to take it from).
 */
export interface EverythingSearchRequest {
  query: Query;
  groups?: Groups;
  page?: Page;
  page_size?: PageSize;
  strictness?: Strictness;
  [k: string]: unknown;
}
