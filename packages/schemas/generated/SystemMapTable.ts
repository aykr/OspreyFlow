// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Columns = string[];
export type Rows = (string | number)[][];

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
