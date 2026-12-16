// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type AdministratorsWhoCouldStillSignIn = number;
export type Refused = string | null;
export type RefusedError = string | null;

/**
 * `POST /v1/admin/access-sources/preview`: what the change would do, written nowhere.
 */
export interface AccessSourcesPreview {
  people_needing: PeopleNeeding;
  covered_by_default: CoveredByDefault;
  copied: Copied;
  administrators_who_could_still_sign_in: AdministratorsWhoCouldStillSignIn;
  refused?: Refused;
  refused_error?: RefusedError;
  [k: string]: unknown;
}
export interface PeopleNeeding {
  [k: string]: number;
}
export interface CoveredByDefault {
  [k: string]: number;
}
export interface Copied {
  [k: string]: number;
}
