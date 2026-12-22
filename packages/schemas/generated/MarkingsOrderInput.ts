// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
/**
 * @minItems 1
 * @maxItems 200
 */
export type Codes = [string, ...string[]];

/**
 * The whole list in its new order, lowest first: only unused markings move.
 */
export interface MarkingsOrderInput {
  codes: Codes;
}
