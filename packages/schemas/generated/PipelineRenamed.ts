// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type RecipeId = string;
export type Version = number;
export type Label = string;

/**
 * What a rename answers: the pipeline, its version and its new name alone. Never the draft
 * whole, which carries the server's path to its file (rule 7).
 */
export interface PipelineRenamed {
  recipe_id: RecipeId;
  version: Version;
  label: Label;
  [k: string]: unknown;
}
