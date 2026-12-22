// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Unit = string;
export type Confirmed = boolean;

/**
 * `POST /v1/admin/datasets/{id}/move` (5.2, D-130 answers 8 and 9): the unit to move to, and
 * the confirmation, sent after the preview (`GET …/move?to=`).
 */
export interface DatasetMoveInput {
  unit: Unit;
  confirmed?: Confirmed;
}
