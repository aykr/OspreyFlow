// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Links = number;
export type CountedAt = string;

/**
 * The POLE card's sentences beside its two tables (`PoleFigures`' `links` and
 * `counted_at`).
 */
export interface ReportPoleCard {
  links: Links;
  counted_at: CountedAt;
  [k: string]: unknown;
}
