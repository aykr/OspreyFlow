// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeId = string;
export type TakenOff = NodeId[];
export type LinksWithdrawn = number;

/**
 * What *Take off this sketch* did: the references taken off, and how many links drawn to them
 * on this board were withdrawn with them (each named in the audit alone).
 */
export interface BoardTakenOff {
  taken_off: TakenOff;
  links_withdrawn: LinksWithdrawn;
  [k: string]: unknown;
}
