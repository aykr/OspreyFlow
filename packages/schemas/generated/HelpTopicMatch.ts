// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Slug = string;
export type Title = string;

/**
 * A help topic the words find (S.7, F1, builds the help index; none is offered until then).
 */
export interface HelpTopicMatch {
  slug: Slug;
  title: Title;
  [k: string]: unknown;
}
