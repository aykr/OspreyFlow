// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Chosen = string;
export type Installed = string;
export type Choices = string[];

/**
 * Admin › Markings and grading's grading scheme (0.7.6 item UX23): the one every new grade is
 * given in, the install's own, and what may be chosen.
 */
export interface AdminGradingScheme {
  chosen: Chosen;
  installed: Installed;
  choices: Choices;
  [k: string]: unknown;
}
