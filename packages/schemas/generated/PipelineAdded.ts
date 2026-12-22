// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type RecipeId = string;
export type Version = number;
export type Label = string;

/**
 * What adding a pipeline answers: its id, version and name alone, never the draft whole, which
 * names the server's path to its file (rule 7).
 */
export interface PipelineAdded {
  recipe_id: RecipeId;
  version: Version;
  label: Label;
  [k: string]: unknown;
}
