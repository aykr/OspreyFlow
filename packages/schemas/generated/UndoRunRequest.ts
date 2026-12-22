// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
/**
 * 077 (D-284; v9's "Why are you undoing it?"): why the run is undone, kept in the audit and on
 * the run's record and shown to the analysts. Trimmed, 1 to 500 characters; the route says the
 * page's own sentence for anything else, so the field is taken as sent and judged there.
 */
export interface UndoRunRequest {
  reason?: Reason;
  [k: string]: unknown;
}
export interface Reason {
  [k: string]: unknown;
}
