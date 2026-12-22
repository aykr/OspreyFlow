// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Code = string;
export type Label = string;

/**
 * One marking a person may choose (0.7.6 item UX18; ADR-157 decision 7): its code, what is
 * sent and stored, and its label, what is shown.
 */
export interface MarkingChoice {
  code: Code;
  label: Label;
  [k: string]: unknown;
}
