// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Id = string;
export type Name = string;

/**
 * A unit a default may be (dfl 025): the declared list is keyed by name, so `id` is the name,
 * and the default unit is stored and sent as the name.
 */
export interface AccessUnit {
  id: Id;
  name: Name;
  [k: string]: unknown;
}
