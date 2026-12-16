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
  outcome: "running" | "succeeded" | "failed" | "refused" | "blocked" | "skipped" | "missed";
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

const NEEDS_A_PERSON = new Set(["failed", "refused", "blocked"]);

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
  intro: (dataset: string) => `Every run of ${dataset}, newest first.`,
  /** Under the heading of both lists as a hint, and as each run link's title and hidden text (sol2 012). */
  hint: "Open a run to see what it did and how to undo it.",
  caption: "Every run, newest first",
  columns: ["Run", "Pipeline", "When", "Items added", "Links added", "Rows held", "Started by", "Result"],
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
} as const;

/** What one run's page says (the prototype's "One run, and undoing it"). */
export const ONE_RUN_WORDS = {
  title: "Load data · One run, and undoing it",
  heading: (id: string) => `Run ${id}`,
  back: "All runs",
  chooseAnother: "Choose another run",
  rows: {
    pipeline: "Pipeline",
    started: "Started",
    finished: "Finished",
    startedBy: "Started by",
    runAs: "Ran as",
    result: "Result",
    read: "Rows read",
    items: "Items added",
    links: "Links added",
    referenced: "Items already there",
    rejected: "Rows rejected",
    held: "Rows held",
    load: "Load",
    running: "Not finished",
    notRecorded: "Not recorded",
  },
  undoHeading: "Undo this run",
  howToUndo: "How to undo this run",
  whoUndoes: "Only a person with the Revert loads right can undo a run.",
  undoWhat: (items: string, links: string) =>
    `Undoing a run takes the ${items} and ${links} it added out of the dataset. Cases that use them show them as removed, and the analysts' submitted data shows the load as reverted. The run stays in the list. An undo can't itself be undone: load again instead.`,
  noLoad: "This run made no load, so there is nothing in the dataset to undo.",
} as const;

export type Tone = "green" | "red" | "yellow" | "blue" | "grey";

export interface RunListRow {
  /** The run's own id: the link's address and the run's page, never the list's text (sol2 007). */
  name: string;
  /** What the list calls the run: its pipeline and its time (the run read carries no shorter number). */
  label: string;
  runId: string;
  pipelineId: string;
  /** The load the run made, when it made one: what its held rows are found by (hand-off 085). */
  loadId: string | null;
  pipeline: string;
  when: string;
  items: string;
  links: string;
  held: { count: number; text: string };
  startedBy: string;
  result: { text: string; tone: Tone };
  startedAt: string;
}

const TONE: Record<RunRow["outcome"], Tone> = { running: "blue", succeeded: "green", failed: "red", refused: "red", blocked: "red", skipped: "grey", missed: "grey" };

/** A moment as the list says it: "Mon 23 Nov, 06:00 UTC". */
export function whenInWords(iso: string): string {
  return `${dayInWords(new Date(iso).toISOString().slice(0, 10))}, ${timeInWords(iso)}`;
}

const countIn = (run: RunRow, n: number | null): string => (run.withheld ? RUN_LIST_WORDS.withheld : n === null ? RUN_LIST_WORDS.notCounted : String(n));

/** One run as a row of the list. */
export function listRowOf(run: RunRow, pipeline: { id: string; name: string }): RunListRow {
  const held = run.rows_held ?? 0;
  const succeededHeld = run.outcome === "succeeded" && held > 0;
  return {
    // The run's own id, never its load's: a load id is shown only to a holder of `revert_loads` (rule 3's twin; scenario RN13).
    name: run.run_id,
    label: whenInWords(run.started_at),
    runId: run.run_id,
    pipelineId: pipeline.id,
    pipeline: pipeline.name,
    when: whenInWords(run.started_at),
    items: countIn(run, run.nodes_created),
    links: countIn(run, run.edges_created),
    held: { count: held, text: held === 0 ? RUN_LIST_WORDS.noneHeld : RUN_LIST_WORDS.heldRowsOf(held) },
    startedBy: triggerInWords(run),
    result: { text: succeededHeld ? RUN_LIST_WORDS.succeededHeld : (OUTCOME[run.outcome] ?? run.outcome), tone: succeededHeld ? "yellow" : (TONE[run.outcome] ?? "grey") },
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
    { key: W.started, value: whenInWords(run.started_at) },
    { key: W.finished, value: run.finished_at !== null ? whenInWords(run.finished_at) : run.outcome === "running" ? W.running : W.notRecorded },
    { key: W.startedBy, value: triggerInWords(run) },
    { key: W.runAs, value: run.run_as === "" ? RUN_LIST_WORDS.notCounted : run.run_as },
    { key: W.result, value: runInWords(run) },
    { key: W.read, value: n(run.rows_read) },
    { key: W.items, value: n(run.nodes_created) },
    { key: W.links, value: n(run.edges_created) },
    { key: W.referenced, value: n(run.nodes_referenced) },
    { key: W.rejected, value: n(run.rows_rejected) },
    { key: W.held, value: n(run.rows_held) },
  ];
  if (run.load_id !== null && mayRevert) rows.push({ key: W.load, value: run.load_id });
  return rows;
}
