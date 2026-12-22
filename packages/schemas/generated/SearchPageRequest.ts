// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Query = string;
export type Limit = number;
export type Group = string | null;
export type Groups = string[] | null;
export type Datasets = string[] | null;
export type DateFrom = string | null;
export type DateTo = string | null;
export type Where = "everything" | "dataset" | "added";
export type Page = number;
export type PageSize = number | null;
export type Strictness = "case" | "strict" | "balanced" | "none";

/**
 * Today's request (`query`, `limit`), with the results page's fields beside it.
 */
export interface SearchPageRequest {
  query: Query;
  limit?: Limit;
  group?: Group;
  groups?: Groups;
  filters?: SearchFilters;
  page?: Page;
  page_size?: PageSize;
  strictness?: Strictness;
  [k: string]: unknown;
}
export interface SearchFilters {
  datasets?: Datasets;
  date_from?: DateFrom;
  date_to?: DateTo;
  where?: Where;
  [k: string]: unknown;
}
