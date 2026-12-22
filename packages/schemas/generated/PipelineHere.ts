// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Version = number;
export type Status = string;

/**
 * A pipeline of the same name already in the dataset, as the reader may see it.
 */
export interface PipelineHere {
  version: Version;
  status: Status;
}
