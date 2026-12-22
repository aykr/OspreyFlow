// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Shipped = boolean;
export type Release = string | null;
export type Commit = string | null;
export type Generated = string | null;
export type BuildVersion = string | null;
export type Previous = string | null;
export type Routes = number;
export type Pages = number;
export type Links = number;
export type Id = string;
export type Title = string;
export type Message = string;
export type Columns = string[];
export type Rows = (string | number)[][];
export type Stories = SystemMapStory[];

/**
 * `GET /v1/admin/system-map` (0.7.6 item WM-1; D-185): the map of the code the release
 * shipped, read from the file the release step wrote. It is a map of the code: routes, pages,
 * ports and stores by name, never a deployment's host, setting, secret or data. `shipped` is
 * false in a build with no map (a developer's checkout): the page says so in words.
 */
export interface SystemMapSummary {
  shipped: Shipped;
  release?: Release;
  commit?: Commit;
  generated?: Generated;
  build_version?: BuildVersion;
  previous?: Previous;
  routes?: Routes;
  pages?: Pages;
  links?: Links;
  stories?: Stories;
  [k: string]: unknown;
}
/**
 * A story of the map (the whole system, who calls what, background work, where access is
 * checked, this release).
 */
export interface SystemMapStory {
  id: Id;
  title: Title;
  message: Message;
  table: SystemMapTable;
  [k: string]: unknown;
}
/**
 * One story of Admin › System map as a table (0.7.6 item WM-1; D-185): its column headings
 * and its rows, each cell a word or a count. The table is the story for a keyboard, a screen
 * reader and a page with scripts off.
 */
export interface SystemMapTable {
  columns: Columns;
  rows: Rows;
  [k: string]: unknown;
}
