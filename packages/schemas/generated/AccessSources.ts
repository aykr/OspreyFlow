// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Version = number;
export type Provider = "entra" | "keycloak";
export type Editable = boolean;
export type LockedReason = string | null;
export type Source = "entra_claim" | "entra_group" | "administrator" | "keycloak_attribute";
export type Claim = string | null;
export type GroupTable = AccessGroupValue[] | null;
export type Group = string;
export type Values = string[];
export type DefaultClearance = string | null;
export type DefaultUnit = string | null;
export type Levels = string[];
export type Id = string;
export type Name = string;
export type Units = AccessUnit[];
export type ChangedBy = string | null;
export type ChangedAt = string | null;

/**
 * `GET|PUT /v1/admin/access-sources` (ADR-148 Amendment 24; dfl 023 and 024): where each
 * person's clearance, unit and handling codes come from, and what someone with none gets. Behind
 * `manage_people`.
 */
export interface AccessSources {
  version: Version;
  provider: Provider;
  editable: Editable;
  locked_reason?: LockedReason;
  fields: Fields;
  default_clearance?: DefaultClearance;
  default_unit?: DefaultUnit;
  levels: Levels;
  units: Units;
  changed_by?: ChangedBy;
  changed_at?: ChangedAt;
  [k: string]: unknown;
}
export interface Fields {
  [k: string]: AccessFieldSource;
}
/**
 * `GET /v1/admin/access-sources`: where one value comes from.
 */
export interface AccessFieldSource {
  source: Source;
  claim?: Claim;
  group_table?: GroupTable;
  [k: string]: unknown;
}
/**
 * One row of a group table: the Entra group's id and what it grants (one value for clearance
 * and unit, the codes for handling codes).
 */
export interface AccessGroupValue {
  group: Group;
  values: Values;
  [k: string]: unknown;
}
/**
 * A unit a default may be (dfl 025): the declared list is keyed by name, so `id` is the name,
 * and the default unit is stored and sent as the name.
 */
export interface AccessUnit {
  id: Id;
  name: Name;
  [k: string]: unknown;
}
