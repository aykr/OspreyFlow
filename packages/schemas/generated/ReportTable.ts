// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = "open" | "week" | "rule" | "outcome" | "time" | "team" | "pole" | "pole_types";
export type Label = string;
export type Typology = string;
export type Counts = number[];
export type Rows = ReportTableRow[];
export type Total = number;
export type Page = number;
export type PageSize = number;

/**
 * One page of one report table (D-204, hand-off 043). `total` is how many rows the whole
 * table holds **for this reader**, counted from the figures the reader's own read made (after
 * every adapter's read of what each alert cites, as the queue's page is: ADR-152 Amendment 11
 * decision 5), so a row of alerts the reader may not see is neither on a page nor counted
 * (rule 3). `page` is the page sent: one past the last answers the last (hand-off 043).
 */
export interface ReportTable {
  id: Id;
  rows?: Rows;
  total: Total;
  page: Page;
  page_size: PageSize;
  [k: string]: unknown;
}
/**
 * One row of a report table (D-204): what names it (`label`, and `typology` where a rule
 * group has one) and its figures in the table's column order. Figures only, as `ReportFigures`:
 * labels, dates and numbers, never a name, an identifier or an alert's words.
 */
export interface ReportTableRow {
  label: Label;
  typology?: Typology;
  counts?: Counts;
  [k: string]: unknown;
}
