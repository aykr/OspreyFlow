// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type UnitsBefore = string[];
export type UnitsAfter = string[];
export type UnitsLeft = string[];
export type UnitsJoined = string[];
export type GrantsEnding = number;
export type JoinedCases = number | null;
export type JoinedDatasets = number | null;
export type CasesNeedingNewAuthor = number;

/**
 * `GET /v1/admin/people/{id}/move` (5.2, D-130 answer 9): what moving a person touches, before
 * it is done: the units they leave and join, and how many cases of the units they leave they hold
 * a grant on, which end (as R208). Counts, never which cases.
 */
export interface PersonMovePreview {
  units_before: UnitsBefore;
  units_after: UnitsAfter;
  units_left: UnitsLeft;
  units_joined: UnitsJoined;
  grants_ending: GrantsEnding;
  joined_cases: JoinedCases;
  joined_datasets: JoinedDatasets;
  cases_needing_new_author: CasesNeedingNewAuthor;
  [k: string]: unknown;
}
