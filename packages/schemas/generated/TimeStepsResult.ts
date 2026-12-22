// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type StepSeconds = number;
export type Start = string;
export type End = string;
export type Steps = TimeStep[];

/**
 * Every step of the span, in order, one with no event included (its `counts` empty), so a
 * step is never missing unsaid (rule 2).
 */
export interface TimeStepsResult {
  step_seconds: StepSeconds;
  steps: Steps;
  [k: string]: unknown;
}
/**
 * One step: its start, its end, and each asked-for id that is the target of an event in it the
 * reader may see, with how many. An id with none is absent, never 0.
 */
export interface TimeStep {
  start: Start;
  end: End;
  counts?: Counts;
  [k: string]: unknown;
}
export interface Counts {
  [k: string]: number;
}
