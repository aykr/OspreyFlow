// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type File = string | null;

/**
 * A bundle sent to the import route: each file's text by its path (`release.yaml` the
 * manifest), or (0.7.6 item 8.16) the release as one file (`DatasetReleaseFile`), never both.
 * Bounded so an upload cannot be unbounded.
 */
export interface ReleaseBundleInput {
  files?: Files;
  file?: File;
}
export interface Files {
  [k: string]: string;
}
