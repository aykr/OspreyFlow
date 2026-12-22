// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Code = string;
export type Label = string;
export type Markings = MarkingChoice[];

/**
 * `GET /v1/markings`: the markings a person may choose, lowest first: not retired, and at or
 * below their own clearance by the deployment's managed list.
 */
export interface MarkingChoices {
  markings: Markings;
  [k: string]: unknown;
}
/**
 * One marking a person may choose (0.7.6 item UX18; ADR-157 decision 7): its code, what is
 * sent and stored, and its label, what is shown.
 */
export interface MarkingChoice {
  code: Code;
  label: Label;
  [k: string]: unknown;
}
