// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Label = string;

/**
 * 0.7.6 item 8.21: a pipeline's new name, and nothing else (`PUT …/ingest/recipes/{id}/label`).
 * Trimmed; one line of 1 to 200 characters.
 */
export interface RenamePipelineInput {
  label: Label;
}
