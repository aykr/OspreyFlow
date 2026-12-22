// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string | null;

/**
 * 0.7.6 item 8.20: "Add a pipeline" from the dataset map, from a source. Its name, when one is
 * given (trimmed, one line of 1 to 200 characters); the source's name when not.
 */
export interface AddPipelineInput {
  label?: Label;
}
