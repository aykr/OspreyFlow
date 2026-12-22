// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;
export type Typology = string;
export type Counts = number[];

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
