// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Code = string;
export type Label = string;
export type Position = number;
export type Retired = boolean;
export type Used = boolean;

/**
 * One marking of the deployment's managed list (0.7.6 item UX16; ADR-157): its code (stored,
 * never changed), its label (shown, renamable), its place lowest first, whether it is retired
 * (offered nowhere) and whether it has been used (it can then not be moved or deleted).
 */
export interface AdminMarking {
  code: Code;
  label: Label;
  position: Position;
  retired: Retired;
  used: Used;
  [k: string]: unknown;
}
