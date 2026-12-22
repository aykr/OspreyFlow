// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;
export type Version = number;

/**
 * A pipeline in a release, as the list of releases names it: its label and its version.
 */
export interface ReleasedPipelineName {
  label: Label;
  version: Version;
}
