/**
 * The Data feeds page's words, and the view it is drawn from (slice GR6b; ADR-110 decision 9; FUNCTIONS row `reports-data-feeds`;
 * scenario DF). Since hand-off 086 (the owner's 13:04 review, p41) the page is v9's `reports.html` "Data feeds" tab, in its words: the
 * sentence, the columns Pipeline, Runs, Last run, Items added or changed and State (a Ran or Failed tag), "Not shown: the source is above
 * your clearance" and the closing line. Where v9 draws no such feed, React's own words (`apps/workspace/src/reports/DataFeedsTab.tsx`):
 * "Run by hand", "Not run yet", "Paused", the stopped sentence and the empty state.
 *
 * **Everything on the page is what the Conduit's data feeds route sent for this reader, and nothing else.** `readFeeds` checks the
 * route's answer is a list of `DataFeed`s, every field the route always sends present, and returns `undefined` for anything else, so
 * a body that is not the feeds is never drawn in part (rule 2). A run's counts are drawn only where the route sent them: where it
 * withheld them (the source is above the reader's clearance, rule 3) the page says so, from the route's own `withheld`, and nothing is
 * shown in their place. No identifier is drawn (rule 7): not the recipe's, the run's, the load's, who it ran as or the file's.
 */

import { pipelineParts } from "./pipelineNames.js";

export type TagKind = "good" | "bad" | "info" | "neutral" | "warning";

export const DATA_FEEDS_WORDS = {
  title: "Data feeds",
  says: "The pipelines that load into this case's dataset, and when each last ran. A run's counts show only where its source is within your clearance.",
  noFeeds: "No pipeline loads into this case's data yet.",
  // REQ-040 (0.7.5 batch 4): the next step from no feeds, loading data for the case (the place's name, REQ-050).
  noFeedsNext: "Load data for this case",
  /** R109: said in the link's place to a person whose rights do not open Load data ("dataset level features are for the data
   * engineers"). */
  loadByEngineer: "A data engineer loads data for this case in Load data.",
  caption: "Data feeds",
  /** The table's frame's name, for a screen reader and the keyboard (RT1: the list-table frame). */
  regionLabel: "Data feeds table",
  columns: ["Pipeline", "Runs", "Last run", "Items added or changed", "State"],
  /** v9's words under the table. */
  closing: "To change a pipeline, a data engineer uses Load data.",
  byHand: "Run by hand",
  paused: "Paused",
  notRun: "Not run yet",
  /** v9's, where the route withheld a run's counts (rule 3). */
  notShown: "Not shown: the source is above your clearance",
  /** A run the route sent with no items counted (a run before 0.7.6 item 8.12, or a failed one): said, never a 0. */
  notRecorded: "Not recorded",
  // REQ-058 (0.7.5 batch 4): the screens say "domain model" (ADR-140 Amendment 9 decision 1), where React's tab said "ontology".
  stopped: "Stopped: the domain model changed since it was published",
  nothing: "—",
  /** The State tag: v9's Ran and Failed on the day; the ledger's own word for any other outcome. */
  states: {
    succeeded: { text: "Ran", kind: "good" },
    failed: { text: "Failed on", kind: "bad" },
    running: { text: "Running", kind: "info" },
    refused: { text: "Refused", kind: "bad" },
    blocked: { text: "Blocked", kind: "bad" },
    skipped: { text: "Skipped", kind: "neutral" },
    missed: { text: "Missed", kind: "neutral" },
    waiting: { text: "Waiting", kind: "warning" },
  } as Record<string, { text: string; kind: TagKind }>,
  back: "Back to Home",
  notFound: { title: "Case not found", message: "This case is not one you can open." },
  // REQ-044 (0.7.5 batch 4): a refusal for want of the right is said with the right named (`rightNeededWords.ts`).
  rightDoing: "see this case's data feeds",
  unreadable: { title: "The data feeds could not be read", message: "The data feeds could not be read just now. Nothing has changed. Try again in a few minutes." },
} as const;

const OUTCOMES = Object.keys(DATA_FEEDS_WORDS.states);
const TRIGGERS = ["manual", "schedule", "watch", "release", "source_refresh", "external", "dataset_load"];

interface Run {
  outcome: string;
  withheld: boolean;
  itemsAdded: number | null;
  itemsChanged: number | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface Feed {
  label: string;
  schedule: string | null;
  nextRun: string | null;
  paused: boolean;
  flagged: boolean;
  lastRun: Run | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isTime = (value: unknown): value is string => isText(value) && !Number.isNaN(Date.parse(value));
const textOrNull = (value: unknown): value is string | null => value === null || isText(value);
const timeOrNull = (value: unknown): value is string | null => value === null || isTime(value);
const countOrNull = (value: unknown): value is number | null => value === null || (typeof value === "number" && Number.isInteger(value) && value >= 0);

/** `ScheduleRunView`, every field the route sends checked (a default included); `undefined` when it is not one. */
function runOf(value: unknown): Run | undefined {
  if (!isRecord(value)) return undefined;
  const { run_id, trigger, slot, started_at, finished_at, outcome, run_as, withheld, failure, file, load_id, metering } = value;
  if (!isText(run_id) || !TRIGGERS.includes(trigger as string) || !timeOrNull(slot) || !isTime(started_at) || !timeOrNull(finished_at)) return undefined;
  if (!OUTCOMES.includes(outcome as string) || !isText(run_as) || typeof withheld !== "boolean" || !textOrNull(failure) || !textOrNull(file) || !textOrNull(load_id)) return undefined;
  if (metering !== null && !isRecord(metering)) return undefined;
  const counts = ["rows_read", "nodes_created", "nodes_referenced", "edges_created", "rows_rejected", "rows_held", "items_added", "items_changed"].map((k) => value[k]);
  if (!counts.every((c) => c === undefined || countOrNull(c))) return undefined;
  const [itemsAdded, itemsChanged] = counts.slice(6) as (number | null | undefined)[];
  return { outcome: outcome as string, withheld, itemsAdded: itemsAdded ?? null, itemsChanged: itemsChanged ?? null, startedAt: started_at, finishedAt: finished_at };
}

/** `DataFeed`; `undefined` when it is not one. */
function feedOf(value: unknown): Feed | undefined {
  if (!isRecord(value)) return undefined;
  const { recipe_id, label, schedule, next_run, paused, flagged, last_run } = value;
  if (!isText(recipe_id) || !isText(label) || !textOrNull(schedule) || !timeOrNull(next_run) || typeof paused !== "boolean" || typeof flagged !== "boolean") return undefined;
  if (last_run === undefined) return undefined;
  const run = last_run === null ? null : runOf(last_run);
  if (run === undefined) return undefined;
  return { label, schedule, nextRun: next_run, paused, flagged, lastRun: run };
}

/** The route's feeds in the order it sent them, or `undefined` when the body is not the route's list, or any feed in it is not a feed. */
export function readFeeds(body: unknown): Feed[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const feeds: Feed[] = [];
  for (const item of body) {
    const feed = feedOf(item);
    if (feed === undefined) return undefined;
    feeds.push(feed);
  }
  return feeds;
}

/** React's `when`: "24 Nov 2026, 06:00" in the deployment's own time zone; "—" for none. */
export function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }) : DATA_FEEDS_WORDS.nothing;
}

/** v9's day in a tag: "30 Nov". */
const day = (iso: string): string => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

/** A name with its file in markdown backticks as escaped HTML with the file in `code` (hand-off 030, p41: code formatting, never backticks). */
export function codeSpans(label: string): string {
  const escape = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return label.split("`").map((part, i) => (i % 2 === 1 ? "<code>" + escape(part) + "</code>" : escape(part))).join("");
}

/** v9's Items added or changed: the run's two counts as one; v9's Not shown where the route withheld them; "—" for no run. */
function itemsOf(run: Run | null): { text: string; notShown: boolean } {
  const words = DATA_FEEDS_WORDS;
  if (run === null) return { text: words.nothing, notShown: false };
  if (run.withheld) return { text: words.notShown, notShown: true };
  if (run.itemsAdded === null && run.itemsChanged === null) return { text: words.notRecorded, notShown: false };
  return { text: ((run.itemsAdded ?? 0) + (run.itemsChanged ?? 0)).toLocaleString("en-GB"), notShown: false };
}

/** v9's State tag: Ran, Failed on the day it finished; `null` for a feed never run. */
function stateOf(run: Run | null): { text: string; kind: TagKind } | null {
  if (run === null) return null;
  const state = DATA_FEEDS_WORDS.states[run.outcome] as { text: string; kind: TagKind };
  return run.outcome === "failed" ? { text: `${state.text} ${day(run.finishedAt ?? run.startedAt)}`, kind: state.kind } : state;
}

export interface FeedRow {
  label: string;
  /** The name and the sentence after it (hand-off 021): drawn as two parts, each as escaped HTML with a file in `code` (hand-off 030). */
  title: string;
  blurb: string;
  titleHtml: string;
  blurbHtml: string;
  stopped: string | null;
  /** The schedule in words, its first letter a capital as v9's ("Every night at 02:00"), or "Run by hand". */
  runs: string;
  paused: string | null;
  lastRun: string;
  items: { text: string; notShown: boolean };
  state: { text: string; kind: TagKind } | null;
}

/** The feeds as the table's rows, in v9's words and the route's order. */
export function feedRows(feeds: Feed[]): FeedRow[] {
  const words = DATA_FEEDS_WORDS;
  return feeds.map((f) => {
    // A name the Conduit holds with markdown backticks round a file is drawn as the file's name (sweep, 13 December 2026: raw backticks in the table).
    const label = f.label.replace(/`/g, "");
    // Its name and its sentence are two parts (hand-off 021); a file in either is code, never backticks (hand-off 030).
    const parts = pipelineParts(f.label);
    const schedule = f.schedule?.replace(/`/g, "") ?? null;
    return {
      label,
      title: parts.title.replace(/`/g, ""),
      blurb: parts.blurb.replace(/`/g, ""),
      titleHtml: codeSpans(parts.title),
      blurbHtml: codeSpans(parts.blurb),
      stopped: f.flagged ? words.stopped : null,
      runs: schedule ? schedule.charAt(0).toUpperCase() + schedule.slice(1) : words.byHand,
      paused: schedule && f.paused ? words.paused : null,
      lastRun: f.lastRun ? when(f.lastRun.finishedAt ?? f.lastRun.startedAt) : words.notRun,
      items: itemsOf(f.lastRun),
      state: stateOf(f.lastRun),
    };
  });
}
