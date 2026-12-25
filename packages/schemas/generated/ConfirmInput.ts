// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeA = string;
export type NodeB = string;
export type BoardId = string | null;
export type Reason = string | null;

/**
 * *Confirm, the same person* (015 ruling 2): both records placed on the person's own sketch
 * (`board_id`), then linked there by the board's own *Same as*: Submitted data, *Added*, for a
 * second analyst to verify.
 */
export interface ConfirmInput {
  node_a: NodeA;
  node_b: NodeB;
  board_id?: BoardId;
  reason?: Reason;
  [k: string]: unknown;
}
