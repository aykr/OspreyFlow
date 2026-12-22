// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type PipelineId = string;
export type Label = string;
export type Version = number | null;
export type Outcome = "waiting" | "running" | "ran" | "failed" | "not_run" | "stopped_part_way";
export type OutcomeWords = string;
export type WaitedFor = string | null;
export type RunId = string;
export type Trigger = "manual" | "schedule" | "watch" | "release" | "source_refresh" | "external" | "dataset_load";
export type Slot = string | null;
export type StartedAt = string;
export type FinishedAt = string | null;
export type Outcome1 = "running" | "succeeded" | "failed" | "refused" | "blocked" | "skipped" | "missed" | "waiting";
export type RunAs = string;
export type Withheld = boolean;
export type RowsRead = number | null;
export type NodesCreated = number | null;
export type NodesReferenced = number | null;
export type EdgesCreated = number | null;
export type RowsRejected = number | null;
export type RowsHeld = number | null;
export type LoadId = string | null;
export type Failure = string | null;
export type UndoneBy = string | null;
export type UndoneAt = string | null;
export type UndoReason = string | null;
export type File = string | null;
export type WallMs = number;
export type RowsRead1 = number;
export type RowsStaged = number | null;
export type ParquetBytes = number | null;
export type ObjectStoreBytes = number | null;
export type GraphWrites = number;
export type LinksMerged = number | null;
export type RowsWithdrawn = number | null;
export type RowsMarkedGone = number | null;
export type SizeAllowedBy = string | null;
export type SizeAllowedAt = string | null;
export type ItemsAdded = number | null;
export type ItemsChanged = number | null;
export type ItemsRemoved = number | null;
export type RunNumber = number | null;
export type CountsWords = string | null;

/**
 * One step of a load as the reader reads it: the pipeline by its name in their own listing,
 * the version run, the outcome in words, and its run's counts as the ledger gives them to this
 * reader (`counts`, withheld where the run wrote at a marking they may not view).
 */
export interface DatasetLoadStepView {
  pipeline_id: PipelineId;
  label: Label;
  version: Version;
  outcome: Outcome;
  outcome_words: OutcomeWords;
  waited_for?: WaitedFor;
  counts?: ScheduleRunView | null;
  counts_words?: CountsWords;
}
/**
 * One row of the run ledger as the Admin area shows it (ADR-110 decisions 6 and 8). Where the
 * reader may not view the source, `withheld` is set and the counts and the failure's words are
 * left out: a count of what a load wrote is a read (rule 3).
 */
export interface ScheduleRunView {
  run_id: RunId;
  trigger: Trigger;
  slot?: Slot;
  started_at: StartedAt;
  finished_at?: FinishedAt;
  outcome: Outcome1;
  run_as: RunAs;
  withheld?: Withheld;
  rows_read?: RowsRead;
  nodes_created?: NodesCreated;
  nodes_referenced?: NodesReferenced;
  edges_created?: EdgesCreated;
  rows_rejected?: RowsRejected;
  rows_held?: RowsHeld;
  load_id?: LoadId;
  failure?: Failure;
  undone_by?: UndoneBy;
  undone_at?: UndoneAt;
  undo_reason?: UndoReason;
  file?: File;
  metering?: RunMetering | null;
  links_merged?: LinksMerged;
  rows_withdrawn?: RowsWithdrawn;
  rows_marked_gone?: RowsMarkedGone;
  size_allowed_by?: SizeAllowedBy;
  size_allowed_at?: SizeAllowedAt;
  items_added?: ItemsAdded;
  items_changed?: ItemsChanged;
  items_removed?: ItemsRemoved;
  run_number?: RunNumber;
  [k: string]: unknown;
}
/**
 * What a run cost (ADR-110 Amendment 6 point 9, ADR-141 decision 2;
 * `services/ingest/metering.py` has how each is counted). `None` is *not measured*, never 0:
 * rows staged and bytes written to Parquet are a staged run's (ADR-140 Amendment 12), `None` for
 * any other. Counts of the run's own rows and writes: a route withholds them as it withholds
 * every count (rule 3).
 */
export interface RunMetering {
  wall_ms: WallMs;
  rows_read: RowsRead1;
  rows_staged?: RowsStaged;
  parquet_bytes?: ParquetBytes;
  object_store_bytes?: ObjectStoreBytes;
  graph_writes: GraphWrites;
  [k: string]: unknown;
}
