// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Error = "limit_exceeded";
export type CapKind = "steps";
export type Cap = number;
export type WouldBe = number;
export type Options = ("choose_a_longer_step" | "choose_a_shorter_span")[];
export type Detail = string;

/**
 * The 409 a span past `TIME_STEPS_MAX` steps answers (rule 2): the bound, how many steps the
 * span would be (from the request alone, so it tells nothing of the store), what to do instead
 * and the same in words. Never a part answer.
 */
export interface TimeStepsLimitExceededBody {
  error?: Error;
  cap_kind?: CapKind;
  cap: Cap;
  would_be: WouldBe;
  options?: Options;
  detail: Detail;
  [k: string]: unknown;
}
