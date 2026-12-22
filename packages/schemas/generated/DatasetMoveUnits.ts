// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Units = string[];

/**
 * `GET /v1/admin/datasets/{id}/move/units` (5.2): the units a dataset may move to, by name, in
 * the list's order: every unit on the organisation's list but its own (R89: chosen, never
 * typed).
 */
export interface DatasetMoveUnits {
  units: Units;
  [k: string]: unknown;
}
