// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;
export type Typology = string;

/**
 * A rule group of the reader's figures (`LabelledWeekCount`'s `label` and `typology`).
 */
export interface ReportRuleGroup {
  label: Label;
  typology?: Typology;
  [k: string]: unknown;
}
