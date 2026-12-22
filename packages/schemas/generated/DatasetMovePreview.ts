// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type UnitBefore = string;
export type UnitAfter = string;
export type Cases = number;
export type PeopleLosing = number;

/**
 * What moving a dataset touches, before it is done (D-130 answer 9): its unit before and after,
 * how many cases move with it, how many people of the old unit (not of the new) lose them, and
 * how many Postgres records are rewritten, by table. The graph store's records and the analytics
 * store's events are rewritten too, and counted when the move is made. Counts, never which.
 */
export interface DatasetMovePreview {
  unit_before: UnitBefore;
  unit_after: UnitAfter;
  cases: Cases;
  people_losing: PeopleLosing;
  records: Records;
  [k: string]: unknown;
}
export interface Records {
  [k: string]: number;
}
