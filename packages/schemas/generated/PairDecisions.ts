// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type NodeA = string;
export type NodeB = string;
export type Decision = "not_same";
export type Reason = string;
export type ScoreAt = number;
export type DecidedBy = string;
export type DecidedAt = string;
export type CurrentScore = number | null;
export type ScoreChanged = boolean;
export type Decisions = PairDecision[];

export interface PairDecisions {
  decisions: Decisions;
  [k: string]: unknown;
}
export interface PairDecision {
  node_a: NodeA;
  node_b: NodeB;
  decision: Decision;
  reason: Reason;
  score_at: ScoreAt;
  decided_by: DecidedBy;
  decided_at: DecidedAt;
  current_score?: CurrentScore;
  score_changed?: ScoreChanged;
  [k: string]: unknown;
}
