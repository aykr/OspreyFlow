// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Shipped = boolean;
export type Level = number;
export type Profile = "lite" | "cluster";
export type Offset = number;
export type Total = number;
export type Source = string;
export type SourceKind = string;
export type Target = string;
export type TargetKind = string;
export type Kind = string;
export type Count = number;
export type Links = SystemMapLink[];

/**
 * `GET /v1/admin/system-map/links` (0.7.6 item WM-1): the links table, one level and one
 * profile at a time, a page at a time. `total` is every link at that level, so the page says
 * which of them it shows (rule 2: never a silent cut).
 */
export interface SystemMapLinks {
  shipped: Shipped;
  level: Level;
  profile: Profile;
  offset: Offset;
  total: Total;
  links?: Links;
  [k: string]: unknown;
}
/**
 * One link of the map at a level: from a box to a box, its kind (read, write, push,
 * background) and how many calls.
 */
export interface SystemMapLink {
  source: Source;
  source_kind: SourceKind;
  target: Target;
  target_kind: TargetKind;
  kind: Kind;
  count: Count;
  [k: string]: unknown;
}
