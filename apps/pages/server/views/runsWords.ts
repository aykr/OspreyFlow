/**
 * The Runs place's words and the plain logic they read from (slice IS5d1; scenario RN), re-expressed from the React Runs tab
 * (`apps/workspace/src/ingest/runs/RunsTab.tsx`) and its grid (`runsGrid.ts`) for the GOV.UK tree's page. Nothing here is a page or a
 * call: a word, or a function from what the Conduit answered to words, so each is a test's to read.
 *
 * `lastDays`, `stateOf`, `rowCells` and `STATE_WORDS` are React's `runsGrid.ts` written once more, because the server's `NodeNext`
 * build does not read the workspace's source; `test/govuk/studio-runs.test.ts` (RN1) runs each on the same inputs as React's, so a
 * copy that drifts is red. `runInWords`, `triggerInWords` and `meteringInWords` are the Admin area's (`admin/Schedules.tsx`), which
 * the Runs tab uses for a day's runs; React's file draws a screen, so RN3 holds the page's words to the strings React's make.
 */

/** A run as `ScheduleRunView` serialises it. */
export interface RunRow {
  run_id: string;
  trigger: string;
  slot: string | null;
  started_at: string;
  finished_at: string | null;
  outcome: "running" | "succeeded" | "failed" | "refused" | "blocked" | "skipped" | "missed" | "waiting";
  run_as: string;
  withheld: boolean;
  rows_read: number | null;
  nodes_created: number | null;
  nodes_referenced: number | null;
  edges_created: number | null;
  rows_rejected: number | null;
  rows_held: number | null;
  load_id: string | null;
  failure: string | null;
  file: string | null;
  metering: Metering | null;
  /** 0.7.6 item 8.14: who undid the run, and when (a person's id, as `run_as` is); null while it stands. */
  undone_by?: string | null;
  undone_at?: string | null;
  /** 077 (D-284): why it was undone, in the undoer's words; null while it stands, and for a run undone before it was kept. */
  undo_reason?: string | null;
  /** 0.7.7 W9 (ADR-140 Amendment 31): who allowed a waiting run its size, and when (a person's id, as `run_as` is); null while no one has. */
  size_allowed_by?: string | null;
  size_allowed_at?: string | null;
  /** 0.7.6 item 8.12: the run's number within its pipeline (a label, never withheld), and v8's three counts: what it created, what it
   * merged into or marked no longer in the source, and what a full snapshot withdrew. Null for a run from before they were recorded. */
  run_number?: number | null;
  items_added?: number | null;
  items_changed?: number | null;
  items_removed?: number | null;
}

interface Metering {
  wall_ms: number;
  rows_read: number;
  rows_staged?: number | null;
  parquet_bytes?: number | null;
  object_store_bytes?: number | null;
  graph_writes: number;
}

export type DayState = "succeeded" | "attention" | "running" | "scheduled" | "other" | "none";

export interface DayCell {
  day: string;
  state: DayState;
  runs: RunRow[];
}

// A waiting run (ADR-140 Amendment 31) needs a person too: someone who may run pipelines starts it again, allowing its size.
const NEEDS_A_PERSON = new Set(["failed", "refused", "blocked", "waiting"]);

function dayOf(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/** The last `count` days ending `today`, oldest first (React's `lastDays`). */
export function lastDays(today: Date, count: number): string[] {
  const days: string[] = [];
  for (let back = count - 1; back >= 0; back -= 1) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - back));
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

/** A day's state from its runs (React's `stateOf`). */
export function stateOf(runs: readonly RunRow[], scheduledToday: boolean): DayState {
  if (runs.length === 0) return scheduledToday ? "scheduled" : "none";
  if (runs.some((r) => r.outcome === "running")) return "running";
  if (runs.some((r) => NEEDS_A_PERSON.has(r.outcome) || (r.rows_held ?? 0) > 0)) return "attention";
  if (runs.some((r) => r.outcome === "succeeded")) return "succeeded";
  return "other";
}

/** A pipeline's row of cells over `days` (React's `rowCells`). */
export function rowCells(runs: readonly RunRow[], days: readonly string[], scheduled: boolean): DayCell[] {
  const today = days[days.length - 1];
  return days.map((day) => {
    const onDay = runs.filter((r) => dayOf(r.started_at) === day);
    return { day, state: stateOf(onDay, scheduled && day === today), runs: onDay };
  });
}

/** What a cell says in words (React's `STATE_WORDS`). */
export const STATE_WORDS: Record<DayState, string> = {
  succeeded: "succeeded",
  attention: "needs a person",
  running: "running",
  scheduled: "scheduled, not yet run",
  other: "skipped or missed",
  none: "no run",
};

/** How many days the grid shows, today last (React's `GRID_DAYS`, the prototype's nine). */
export const GRID_DAYS = 9;

const OUTCOME: Record<RunRow["outcome"], string> = {
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  refused: "Refused",
  blocked: "Blocked",
  skipped: "Skipped",
  missed: "Missed",
  waiting: "Waiting: past its change limit, so nothing was saved",
};

/** Why a run's counts are not shown (React's `COUNTS_WITHHELD_REASON`): a withheld count says that it withholds, never a zero. */
const COUNTS_WITHHELD_REASON = "some of what it loaded is above your clearance or restricted to another unit";

function meteringInWords(m: Metering): string {
  const seconds = (m.wall_ms / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 });
  const measured = (n: number | null | undefined, what: string): string => (n === null || n === undefined ? `${what} not measured` : `${n} ${what}`);
  return [
    `took ${seconds} s`,
    `${m.rows_read} rows read`,
    measured(m.rows_staged, "rows staged"),
    measured(m.parquet_bytes, "bytes to Parquet"),
    measured(m.object_store_bytes, "bytes to the object store"),
    `${m.graph_writes} graph writes`,
  ].join(", ");
}

/** One run's outcome in words (React's `runInWords`). */
export function runInWords(run: RunRow): string {
  const outcome = OUTCOME[run.outcome] ?? run.outcome;
  if (run.withheld) return `${outcome}: counts withheld — ${COUNTS_WITHHELD_REASON}`;
  if (run.rows_read !== null && run.rows_read !== undefined) {
    return (
      `${outcome}: ${run.rows_read} rows read, ${run.nodes_created ?? 0} created, ` +
      `${run.nodes_referenced ?? 0} referenced, ${run.rows_rejected ?? 0} rejected` +
      (run.rows_held ? `, ${run.rows_held} held` : "") +
      (run.metering ? ` (${meteringInWords(run.metering)})` : "")
    );
  }
  return run.failure ? `${outcome}: ${run.failure}` : outcome;
}

/** What started a run (React's `triggerInWords`): a watched run names its file. */
export function triggerInWords(run: RunRow): string {
  if (run.trigger === "watch") return run.file ? `watch, ${run.file}` : "watch";
  if (run.trigger === "source_refresh") return run.file ? `source refresh, ${run.file}` : "source refresh";
  return run.trigger;
}

/** A day as a column header says it: "Mon 23 Nov", in UTC, as the ledger keeps its days. */
export function dayInWords(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${day}T00:00:00Z`))
    .replace(",", "");
}

/** A run's time in UTC, said so ("06:00 UTC"): never the reader's local time. */
export function timeInWords(iso: string): string {
  const when = new Date(iso);
  return `${String(when.getUTCHours()).padStart(2, "0")}:${String(when.getUTCMinutes()).padStart(2, "0")} UTC`;
}

/**
 * The revert, as the operator runs it (React's `revertCommand`, `RunsTab.tsx`; slice IS5d2). There is no revert route and no button: a
 * revert runs with the Conduit stopped. The username is React's placeholder when none is known, and the page knows none (`GET /v1/me`
 * has no username, and the page reads no token's claims: the brief's question 1, (a)).
 */
export function revertCommand(datasetId: string | null, loadId: string, username: string | null): string {
  const pack = datasetId?.startsWith("prison-intelligence") ? "prison-intelligence" : "ledger";
  return `python -m scripts.seed_internal ${pack} --revert-load ${loadId} --reverted-by ${username || "<your username>"} --stop-api`;
}

/** One run as a line of the day's list (React's: the time, the trigger, who it ran as, the outcome). */
export const runLine = (run: RunRow): string => `${timeInWords(run.started_at)} — ${triggerInWords(run)}, as ${run.run_as}: ${runInWords(run)}`;

const isOutcome = (value: unknown): value is RunRow["outcome"] => typeof value === "string" && value in OUTCOME;
const countOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** A run read whole, or `undefined` for one the page cannot read (it is then left out, and the row says its runs could not be read). */
export function readRun(value: unknown): RunRow | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const r = value as Record<string, unknown>;
  if (typeof r["run_id"] !== "string" || typeof r["started_at"] !== "string" || Number.isNaN(Date.parse(r["started_at"])) || !isOutcome(r["outcome"])) return undefined;
  const metering = r["metering"];
  return {
    run_id: r["run_id"],
    trigger: textOrNull(r["trigger"]) ?? "manual",
    slot: textOrNull(r["slot"]),
    started_at: r["started_at"],
    finished_at: textOrNull(r["finished_at"]),
    outcome: r["outcome"],
    run_as: textOrNull(r["run_as"]) ?? "",
    withheld: r["withheld"] === true,
    rows_read: countOrNull(r["rows_read"]),
    nodes_created: countOrNull(r["nodes_created"]),
    nodes_referenced: countOrNull(r["nodes_referenced"]),
    edges_created: countOrNull(r["edges_created"]),
    rows_rejected: countOrNull(r["rows_rejected"]),
    rows_held: countOrNull(r["rows_held"]),
    load_id: textOrNull(r["load_id"]),
    failure: textOrNull(r["failure"]),
    file: textOrNull(r["file"]),
    metering: typeof metering === "object" && metering !== null ? (metering as Metering) : null,
    undone_by: textOrNull(r["undone_by"]),
    undone_at: textOrNull(r["undone_at"]),
    undo_reason: textOrNull(r["undo_reason"]),
    size_allowed_by: textOrNull(r["size_allowed_by"]),
    size_allowed_at: textOrNull(r["size_allowed_at"]),
    run_number: countOrNull(r["run_number"]),
    items_added: countOrNull(r["items_added"]),
    items_changed: countOrNull(r["items_changed"]),
    items_removed: countOrNull(r["items_removed"]),
  };
}

export const RUNS_WORDS = {
  title: "Load data · Runs",
  heading: (dataset: string) => `Runs for ${dataset}`,
  intro: "One row per deployed pipeline, one cell per day. Choose a cell for that day's run reports.",
  pipeline: "Pipeline",
  noneDeployed: "No pipeline of this dataset is deployed yet. Test one in Test before loading, then deploy it in Deploy and run now.",
  noDataset: "No dataset is open, so there are no runs to show.",
  unreadable: "Its runs could not be read.",
  pipelinesUnreadable: "The pipelines could not be read. Try again in a few minutes.",
  readWhat: "Reading the runs",
  pipelinesWhat: "Reading the pipelines",
  legendTitle: "What each cell says",
  legend: [
    "succeeded: every run that day loaded cleanly",
    "needs a person: rows held, or a run failed, was refused or was blocked",
    "running: a run has not finished",
    "scheduled, not yet run: today, a schedule or watch is set and nothing has run yet",
    "skipped or missed: only skipped or missed slots",
    "no run: nothing ran that day",
  ],
  runOrSchedule: "Run now or schedule",
  runOrScheduleOne: (label: string, version: string) => `Run now or schedule ${label} (${version})`,
  readAgain: "Read the runs again",
  promotions: "Promotions from cases",
  /** A run that held rows: the way to them, in Load data (WP-DS item 3, Q1). */
  heldRows: "Review its held rows",
  drawnMerge: "Merge this drawing into a dataset",
  external: "External orchestration and quota",
  externalOne: (label: string) => `External orchestration and quota for ${label}`,
  scheduledToday: "Scheduled, not yet run today.",
  noRunThatDay: "No run that day.",
  dayHeading: (label: string, day: string) => `${label} · ${day}`,
  cellName: (label: string, day: string) => `${label}, ${day}: `,
  rowHeader: (label: string, version: string, status: string) => `${label} · ${version} · ${status}`,
  // A load's revert (slice IS5d2), React's words.
  revertLabel: "Revert this load, from OspreyFlow_Core:",
  revertIsACommand:
    "A revert is the operator's command, not a button: it runs with the Conduit stopped, so nothing it takes back is put back while it works.",
  revertRightsUnknown: "Your rights could not be read, so a revert command is not shown. Try again in a few minutes.",
} as const;

// ------------------------------------------------------------------------------------------------- the list of runs (0.7.5 group 1)

/**
 * Runs as a list (the binding prototype's `Runs`: "Every load into the dataset, newest first", a run opened to "One run, and undoing it").
 * Built from the runs the frame's strip already read, so no read is added. A run's counts are the Conduit's own: one it withheld says
 * so, one it did not give says "Not counted", never a zero (rule 2).
 */
export const RUN_LIST_WORDS = {
  // v8's Runs: "Every load into ‹dataset›, newest first."
  intro: (dataset: string) => `Every load into ${dataset}, newest first.`,
  /** Under the heading of both lists as a hint, and as each run link's title and hidden text (sol2 012). */
  hint: "Open a run to see what it did and how to undo it.",
  caption: "Every run, newest first",
  // 0.7.6 item 8.12 (p53 obs 3 and 5): v8's columns. A run's held rows are reached from the run itself.
  columns: ["Run", "Pipeline", "When", "Added", "Changed", "Removed", "Started by", "Result"],
  /** The run's own number within its pipeline (023 point 3): "Run 12", the pipeline in its own column. */
  run: (n: number) => `Run ${n}`,
  /** A count from before 8.12 recorded it: said so, never 0 (023 point 2). */
  notRecorded: "Not recorded",
  chooseRun: "Choose a run.",
  noRuns: "No run has been recorded yet. A pipeline's runs are listed here once it has run.",
  unreadSome: (names: readonly string[]) =>
    `The runs of ${names.join(", ")} could not be read just now, so they are not in this list. Read the runs again in a few minutes.`,
  withheld: "Withheld",
  notCounted: "Not counted",
  noneHeld: "None",
  heldRows: "Review held rows",
  byDay: "By day",
  byDayIntro: "The same runs, a cell for each pipeline and day.",
  heldRowsOf: (n: number) => `${n} held`,
  succeededHeld: "Succeeded, rows held",
  /** 0.7.6 item 8.14: a run undone, as the prototype tags it. */
  undone: "Undone",
} as const;

/** What one run's page says (the prototype's "One run, and undoing it"). */
export const ONE_RUN_WORDS = {
  title: "Load data · One run, and undoing it",
  /** 023 point 3: "Prison records, run 12"; a run with no number is named by its pipeline and time, never its id (p53 obs 1). */
  heading: (pipeline: string, label: string) => `${pipeline}, ${label}`,
  numbered: (n: number) => `run ${n}`,
  back: "All runs",
  chooseAnother: "Choose another run",
  rows: {
    pipeline: "Pipeline",
    started: "Started",
    finished: "Finished",
    startedBy: "Started by",
    runAs: "Ran as",
    result: "Result",
    /** The run's own id (sol2 007: on the run's page, never the list's text), for quoting to whoever looks after the service. */
    reference: "Reference",
    added: "Added",
    changed: "Changed",
    removed: "Removed",
    read: "Rows read",
    items: "Items added",
    links: "Links added",
    referenced: "Items already there",
    rejected: "Rows rejected",
    held: "Rows held",
    load: "Load",
    undone: "Undone",
    // 077 (D-284): with why, in the undoer's words, where the run's record keeps it.
    undoneBy: (who: string, at: string, reason?: string | null) => `${at}, by ${who}${reason ? `: ${reason}` : ""}`,
    running: "Not finished",
    notRecorded: "Not recorded",
  },
  /** 0.7.6 item 8.23p (p54): the rows the run held, inside the run, for every reader of held rows. */
  held: {
    heading: "Rows this run held",
    columns: { row: "Row", file: "File", why: "Why it was held", now: "Now" },
    status: { held: "Waiting for a decision", released: "Released and loaded", rejected: "Rejected" } as Readonly<Record<string, string>>,
    /** Rule 7: what the Conduit left out is said, never counted. */
    someWithheld: "This run held other rows that are marked above your clearance or restricted to another unit, so they are not listed.",
    allWithheld: "This run held rows that are marked above your clearance or restricted to another unit, so they are not listed.",
    unreadable: "The rows this run held could not be read just now. Try again in a few minutes.",
    rightsUnknown: "Your rights could not be read, so the rows this run held are not shown. Try again in a few minutes.",
    readWhat: "the rows this run held",
  },
  undoHeading: "Undo this run",
  /** 088 (D-314; v9 screen 25): the run as the page's h1, "Run 12: Prison records"; a run with no number keeps its pipeline and time. */
  runTitle: (n: number, pipeline: string) => `Run ${n}: ${pipeline}`,
  /** 088: the open summary, v9's When and What (and the Pipeline); the rest is in Technical details, folded below Undo. */
  summary: { when: "When", what: "What", pipeline: "Pipeline" },
  startedBy: {
    manual: "started by hand",
    schedule: "started by its schedule",
    watch: "started by a file arriving",
    release: "started by a release",
    source_refresh: "started by a source refresh",
    external: "started from outside the service",
    dataset_load: "started by a dataset load",
  } as Readonly<Record<string, string>>,
  whatThree: (added: number, changed: number, removed: number) => `Added ${added} items, changed ${changed} and removed ${removed}.`,
  whatTwo: (items: number, links: number) => `Added ${items} items and ${links} links.`,
  whatWithheld: "Its counts are withheld: it loaded rows marked above your clearance or restricted to another unit.",
  whatNone: "Nothing recorded.",
  technical: "Technical details",
  howToUndo: "How to undo this run",
  whoUndoes: "Only a person with the Revert loads right can undo a run.",
  /** 088 (D-314): v9's warning over the Why and the red button, its first sentence the strong one. */
  undoWarning: (items: string, links: string) => ({
    strong: `This takes the run's ${items} and ${links} out of the dataset.`,
    rest: "Cases that use them will show them as removed. The run stays in this list as Undone, and the analysts' submitted data shows it as reverted. It can't itself be undone: load again instead.",
  }),
  noLoad: "This run made no load, so there is nothing in the dataset to undo.",
  // 0.7.6 item 8.14 (ADR-127 Amendment 50): Undo is a button, under Revert loads; the operator's command stays, for operators.
  undoButton: "Undo this run",
  undoIsFinal: "This can't itself be undone: load again instead.",
  // 077 (D-284; v9's "One run, and undoing it"): why, above the red button, recorded in the audit and shown to the analysts.
  reasonLabel: "Why are you undoing it?",
  reasonHint: "Recorded in the audit and shown to the analysts.",
  reasonProblem: "Say why you are undoing this run, in 500 characters or fewer.",
  alreadyUndone: "This run has been undone. It can't itself be undone: load again instead.",
  withheld: "This run loaded rows marked above your clearance, or restricted to another unit, so it can be undone only by someone who may read all of them.",
  operatorCommand: "The operator's command, instead",
  done: "The run was undone: what it loaded was taken out of the dataset, its held rows were discarded, and every open case was told.",
  doneHeading: "Done",
  problemHeading: "There is a problem",
  refusedBecause: "This run can't be undone, because:",
  problems: {
    busy: "A run of this dataset is running, or another undo of it is under way. Wait for it to finish, then undo this run.",
    incomplete: "The undo stopped part way. Nothing it did is lost: undo the run again to complete it.",
    clearance: "This run loaded rows marked above your clearance, or restricted to another unit, so it can be undone only by someone who may read all of them.",
    right: "You need the Revert loads right to undo a run.",
    composite: "This dataset is a composite, which is read-only: a run can't be undone here.",
    moved: "That run is no longer in the list, or has already been undone, so nothing was undone.",
    notConfirmed: "The undo could not be confirmed. Read the run again: if it is not marked Undone, undo it again.",
    // 0.7.7 W9: what the route can refuse when a stopped run is let carry on, each in the page's own words.
    sizeRight: "You need the Run pipelines right to allow a run's size.",
    sizeClearance: "This run read rows marked above your clearance, or restricted to another unit, so it can be started again only by someone who may read all of them.",
    sizeMoved: "That run is not waiting for its size any more, or is no longer in the list, so nothing was started.",
    sizeChanged: "The pipeline has changed since this run stopped, or is no longer published, or its source is above your clearance. Run it again from its pipeline.",
    sizeComposite: "This dataset is a composite or a drawn dataset, which is not loaded: a run can't be started again here.",
    sizeNotConfirmed: "Starting the run again could not be confirmed. Read the run again: if its size is not marked as allowed, allow it again.",
  } as Readonly<Record<string, string>>,
} as const;

/** 0.7.7 W9 (the owner's drawing "Let a stopped run carry on"): what a run waiting for its size says, and the control that lets it carry on. */
export const SIZE_WORDS = {
  waiting: "Waiting for someone to allow its size",
  /** The run's own words, with the limit when the run's record gives it. */
  why: (limit: number | null) => `This run would change more rows than the dataset's load rules allow one run${limit === null ? "" : ` (${limit})`}, so it stopped before anything was saved.`,
  button: "Allow its size and run it again",
  rules: "Change the load rules instead",
  question: "Run it again, allowing its size this once?",
  explain: (limit: number | null) => `It reads the same file again and starts as a new run, in your name. The limit stays${limit === null ? "" : ` at ${limit}`} for every other run. You can undo the new run from its page.`,
  go: "Allow it and run",
  cancel: "Cancel",
  who: "Only a person who may run pipelines can allow its size.",
  rightsUnknown: "Your rights could not be read, so letting this run carry on is not offered. Try again in a few minutes.",
  withheld: "This run read rows marked above your clearance, or restricted to another unit, so it can be started again only by someone who may read all of them.",
  allowedBy: (who: string, at: string) => `Its size was allowed by ${who}, ${at}`,
  done: "Its size was allowed, and the run was started again.",
  startedAs: (n: number) => `Started again as run ${n}`,
  startedAsNew: "Started again as a new run",
  heading: "Let this run carry on",
} as const;

/** The limit a waiting run's record names ("... allow one run (500) ..."); null where it does not. */
export function sizeLimitOf(run: RunRow): number | null {
  const found = /allow one run \((\d+)\)/.exec(run.failure ?? "");
  return found === null ? null : Number(found[1]);
}

export type Tone = "green" | "red" | "yellow" | "blue" | "grey";

export interface RunListRow {
  /** The run's own id: the link's address and the run's page, never the list's text (sol2 007). */
  name: string;
  /** What the list calls the run: "Run 12", its pipeline's number (0.7.6 item 8.12); its time for a run with no number. */
  label: string;
  /** Whether the label is the run's number ("Run 12"), held on one line; a time label wraps. */
  numbered: boolean;
  runId: string;
  pipelineId: string;
  /** The load the run made, when it made one: what its held rows are found by (hand-off 085). */
  loadId: string | null;
  pipeline: string;
  when: string;
  added: string;
  changed: string;
  removed: string;
  held: { count: number; text: string };
  startedBy: string;
  result: { text: string; tone: Tone };
  startedAt: string;
}

const TONE: Record<RunRow["outcome"], Tone> = { running: "blue", succeeded: "green", failed: "red", refused: "red", blocked: "red", skipped: "grey", missed: "grey", waiting: "yellow" };

/** A moment as the list says it: "Mon 23 Nov, 06:00 UTC". */
export function whenInWords(iso: string): string {
  return `${dayInWords(new Date(iso).toISOString().slice(0, 10))}, ${timeInWords(iso)}`;
}

const countIn = (run: RunRow, n: number | null): string => (run.withheld ? RUN_LIST_WORDS.withheld : n === null ? RUN_LIST_WORDS.notCounted : String(n));
/** v8's three counts (0.7.6 item 8.12): withheld as the run's other counts are; one not recorded says so, never 0 (023 point 2). */
const recordedIn = (run: RunRow, n: number | null | undefined): string =>
  run.withheld ? RUN_LIST_WORDS.withheld : n === null || n === undefined ? RUN_LIST_WORDS.notRecorded : String(n);

/** The run's number within its pipeline, when the Conduit gave one. */
const numberOf = (run: RunRow): number | null => (typeof run.run_number === "number" && run.run_number > 0 ? run.run_number : null);

/** One run's heading: "Prison records, run 12" (023 point 3), or its pipeline and time. */
/** 088 (D-314): the page's h1, "Run 3: Subscribers"; a run with no number is named as its heading names it. */
export const oneRunTitle = (run: RunRow, pipeline: string): string => {
  const n = numberOf(run);
  return n === null ? oneRunHeading(run, pipeline) : ONE_RUN_WORDS.runTitle(n, pipeline);
};

/** 088 (D-314; v9 screen 25): When (finished, else started, and what started it), What (in one sentence) and the Pipeline. No id. */
export function oneRunSummary(run: RunRow, pipelineName: string): { key: string; value: string }[] {
  const S = ONE_RUN_WORDS.summary;
  const by = ONE_RUN_WORDS.startedBy[run.trigger] ?? `started by ${run.trigger}`;
  const watched = run.trigger === "watch" && run.file ? ` (${run.file})` : "";
  const when = `${whenInWords(run.finished_at ?? run.started_at)}, ${by}${watched}`;
  const known = (v: number | null | undefined): v is number => typeof v === "number";
  const what = run.withheld
    ? ONE_RUN_WORDS.whatWithheld
    : known(run.items_added) && known(run.items_changed) && known(run.items_removed)
      ? ONE_RUN_WORDS.whatThree(run.items_added, run.items_changed, run.items_removed)
      : known(run.nodes_created) && known(run.edges_created)
        ? ONE_RUN_WORDS.whatTwo(run.nodes_created, run.edges_created)
        : ONE_RUN_WORDS.whatNone;
  return [
    { key: S.when, value: when },
    { key: S.what, value: what },
    { key: S.pipeline, value: pipelineName },
  ];
}

export const oneRunHeading = (run: RunRow, pipeline: string): string => {
  const n = numberOf(run);
  return ONE_RUN_WORDS.heading(pipeline, n === null ? whenInWords(run.started_at) : ONE_RUN_WORDS.numbered(n));
};

/** 0.7.6 item 8.23p: one row a run held, as its page draws it: never its load's id, which the read does not carry. */
export interface RunHeldLine {
  row: string;
  file: string;
  why: string;
  now: string;
}

const isText = (v: unknown): v is string => typeof v === "string";

/** 8.23's answer (`RunHeldRows`) read as the page draws it; `undefined` when it is not one, which is said as unreadable. */
export function readRunHeld(body: unknown): { lines: RunHeldLine[]; withheld: boolean } | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b["rows"]) || typeof b["withheld"] !== "boolean") return undefined;
  const lines: RunHeldLine[] = [];
  for (const raw of b["rows"] as unknown[]) {
    if (typeof raw !== "object" || raw === null) return undefined;
    const r = raw as Record<string, unknown>;
    const fields = r["row"];
    if (typeof r["row_index"] !== "number" || !isText(r["file"]) || !isText(r["reason"]) || !isText(r["status"]) || typeof fields !== "object" || fields === null) return undefined;
    const said = Object.entries(fields as Record<string, unknown>).map(([k, v]) => `${k} ${String(v)}`).join(" · ");
    lines.push({
      row: `Row ${r["row_index"] + 1}: ${said}`,
      file: r["file"],
      why: r["reason"],
      now: ONE_RUN_WORDS.held.status[r["status"]] ?? r["status"],
    });
  }
  return { lines, withheld: b["withheld"] as boolean };
}

/** Whether the run was undone (0.7.6 item 8.14): the ledger says who and when. */
export const isUndone = (run: RunRow): boolean => typeof run.undone_at === "string" && run.undone_at !== "";

/** One run as a row of the list. */
export function listRowOf(run: RunRow, pipeline: { id: string; name: string }): RunListRow {
  const held = run.rows_held ?? 0;
  const succeededHeld = run.outcome === "succeeded" && held > 0;
  return {
    // The run's own id, never its load's: a load id is shown only to a holder of `revert_loads` (rule 3's twin; scenario RN13).
    name: run.run_id,
    label: numberOf(run) === null ? whenInWords(run.started_at) : RUN_LIST_WORDS.run(numberOf(run) as number),
    numbered: numberOf(run) !== null,
    runId: run.run_id,
    pipelineId: pipeline.id,
    pipeline: pipeline.name,
    when: whenInWords(run.started_at),
    added: recordedIn(run, run.items_added),
    changed: recordedIn(run, run.items_changed),
    removed: recordedIn(run, run.items_removed),
    held: { count: held, text: held === 0 ? RUN_LIST_WORDS.noneHeld : RUN_LIST_WORDS.heldRowsOf(held) },
    startedBy: triggerInWords(run),
    result: isUndone(run)
      ? { text: RUN_LIST_WORDS.undone, tone: "grey" }
      : { text: succeededHeld ? RUN_LIST_WORDS.succeededHeld : (OUTCOME[run.outcome] ?? run.outcome), tone: succeededHeld ? "yellow" : (TONE[run.outcome] ?? "grey") },
    loadId: run.load_id,
    startedAt: run.started_at,
  };
}

/** Every run of every pipeline, newest first; ties by run id so the order never depends on how the Conduit listed them. */
export function listOf(entries: readonly { pipeline: { id: string; name: string }; runs: readonly RunRow[] }[]): RunListRow[] {
  return entries
    .flatMap((e) => e.runs.map((run) => listRowOf(run, e.pipeline)))
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : a.runId < b.runId ? 1 : -1));
}

/** One run's page rows, in words. */
export function oneRunRows(run: RunRow, pipelineName: string, mayRevert: boolean): { key: string; value: string }[] {
  const W = ONE_RUN_WORDS.rows;
  const n = (v: number | null): string => countIn(run, v);
  const rows: { key: string; value: string }[] = [
    { key: W.pipeline, value: pipelineName },
    { key: W.reference, value: run.run_id },
    { key: W.started, value: whenInWords(run.started_at) },
    { key: W.finished, value: run.finished_at !== null ? whenInWords(run.finished_at) : run.outcome === "running" ? W.running : W.notRecorded },
    { key: W.startedBy, value: triggerInWords(run) },
    { key: W.runAs, value: run.run_as === "" ? RUN_LIST_WORDS.notCounted : run.run_as },
    { key: W.result, value: runInWords(run) },
    // 0.7.6 item 8.12: v8's three counts first, then the run's own.
    { key: W.added, value: recordedIn(run, run.items_added) },
    { key: W.changed, value: recordedIn(run, run.items_changed) },
    { key: W.removed, value: recordedIn(run, run.items_removed) },
    { key: W.read, value: n(run.rows_read) },
    { key: W.items, value: n(run.nodes_created) },
    { key: W.links, value: n(run.edges_created) },
    { key: W.referenced, value: n(run.nodes_referenced) },
    { key: W.rejected, value: n(run.rows_rejected) },
    { key: W.held, value: n(run.rows_held) },
  ];
  if (run.load_id !== null && mayRevert) rows.push({ key: W.load, value: run.load_id });
  if (isUndone(run)) rows.push({ key: W.undone, value: W.undoneBy(run.undone_by || RUN_LIST_WORDS.notCounted, whenInWords(run.undone_at as string), run.undo_reason) });
  return rows;
}
