// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Profile = string;

/**
 * A starting profile to apply: its markings the list does not hold are added.
 */
export interface MarkingsProfileInput {
  profile: Profile;
}
