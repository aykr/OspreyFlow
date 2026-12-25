/**
 * The Studio's Runs place, as a page of the GOV.UK tree (slice IS5d1; `spec/09_INGEST_STUDIO.md` §6; ADR-140 decision 16; ADR-152
 * decisions 6, 7 and 12; FUNCTIONS row `studio-runs`; scenario RN). The route, and what it draws:
 *
 *   GET /studio/runs?dataset=<dataset>                                    each deployed pipeline's runs over the last nine days, as a table
 *   GET /studio/runs?dataset=<dataset>&pipeline=<id>&day=<YYYY-MM-DD>     the same, with that cell's day's runs listed under it
 *
 * The Runs place of the GOV.UK tree (`place`), in the Studio's frame. Its runs are the ones the frame's readiness strip already read,
 * as the person, kept on the frame (`runsByPipeline`), so none is read twice; the pipelines are the frame's registry, filtered to the
 * dataset as the dataset map does (DM7). The Conduit authorises each read (rules 3 and 4): a pipeline whose runs it refused or could not
 * give says so in its row, never "no run" (rule 2); when it refused every one, the page says so in one sentence, with no row and no
 * count. A `pipeline` in the address that is not one of the table's (another unit's, another dataset's, a draft, none) is drawn as
 * nothing and never echoed. Each cell is a link to its day; with scripts off that is how a day is chosen (the brief's question 1, (a)).
 *
 * A load's revert (slice IS5d2) is the operator's command, never a button, as React's screen has it: under a day's run that made a
 * load, to a person whose rights hold `revert_loads`, the command as text and React's sentence. Anyone else is told which right they
 * need, and the page holds no command and no load id; rights that could not be read show no command either.
 *
 * **Undo this run** (0.7.6 item 8.14p; ADR-127 Amendment 50; the prototype's "One run, and undoing it"): on one run's page, a button
 * that posts, drawn for a run that made a load, is not undone and whose counts the Conduit gave, to a person whose rights hold
 * `revert_loads`. Presentation only: `POST /v1/datasets/{d}/runs/{run}/undo` decides who may (the right, and the run ledger's own query,
 * rule 3). The operator's command stays, folded under the button, for operators.
 *
 *   POST /studio/runs   dataset, pipeline, run[, view=run]   only a run of the list the person reads now is sent; 303 back to the
 *                                                            run's page saying it was undone, or what stopped it, in the page's words;
 *                                                            the revert's own refusals (words, no count, no id) are drawn on the page
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import type { PageModule } from "./pages.js";
import { heldHref, heldRunHref } from "./heldRows.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { mapRows } from "./views/datasetMapWords.js";
import { identifier } from "./plainName.js";
import { GRID_DAYS, ONE_RUN_WORDS, RUNS_WORDS, RUN_LIST_WORDS, SIZE_WORDS, STATE_WORDS, dayInWords, isUndone, lastDays, listOf, oneRunHeading, oneRunRows, oneRunSummary, oneRunTitle, readRun, readRunHeld, revertCommand, rowCells, runLine, sizeLimitOf, whenInWords } from "./views/runsWords.js";
import type { RunHeldLine } from "./views/runsWords.js";
import type { DayCell, RunListRow, RunRow, Tone } from "./views/runsWords.js";
import { isDeployed, refusalWords, whyNot, type Why } from "./views/studioWords.js";
import type { Pipeline } from "./views/studioWords.js";

const PATH = "/studio/runs";

interface CellView {
  text: string;
  hidden: string;
  href: string;
  current: boolean;
}

interface RowView {
  id: string;
  header: string;
  cells: CellView[] | null;
}

interface RunsView {
  kind: "none" | "refused" | "unreadable" | "runs" | "one";
  problem: string | null;
  heading: string;
  days: string[];
  rows: RowView[];
  links: { text: string; href: string }[];
  /** Each deployed pipeline's external orchestration and quota (slice IS5d5), a page of its own under Runs. */
  external: { text: string; href: string }[];
  /** The analyst promotions into the dataset (slice IS5d3a), a page of its own under Runs; null with no dataset. */
  promotions: string | null;
  /** Merge this drawing into a dataset (slice IS5d4): for a drawn dataset the reader may merge, as the route says; null otherwise. */
  drawnMerge: string | null;
  chosen: {
    heading: string;
    /** `held`: for a run that held rows, the way to them (WP-DS item 3, Q1: released in Load data > the dataset > Runs > the run). */
    lines: { text: string; command: string | null; held: string | null }[];
    empty: string | null;
    revert: { sentence: Why; why: Why };
  } | null;
  readAgain: string;
  /** Runs as a list (0.7.5 group 1): every run of the deployed pipelines, newest first, each a link to its own page; null for `one`. */
  list: { rows: ListRowView[]; unread: string | null } | null;
  /** One run, opened from the list, and how to undo it. */
  one: OneView | null;
  /** sol2 001: the One run leaf (`view=run`) with no run chosen: the list alone, asking to choose one; no by-day grid. */
  choose: boolean;
}

interface ListRowView {
  name: string;
  label: string;
  numbered: boolean;
  href: string;
  pipeline: string;
  when: string;
  added: string;
  changed: string;
  removed: string;
  startedBy: string;
  result: { text: string; tone: Tone };
}

interface OneView {
  heading: string;
  /** 088 (D-314): When, What and the Pipeline, open; `rows` are Technical details, folded below Undo. */
  summary: { key: string; value: string }[];
  rows: { key: string; value: string }[];
  held: string | null;
  /** 0.7.6 item 8.23p: the rows the run held, inside the run; null for a run that held none. */
  heldRows: RunHeldView | null;
  undo: {
    what: { strong: string; rest: string } | null;
    noLoad: string | null;
    who: string | null;
    command: string | null;
    sentence: string | null;
    why: Why;
    /** 0.7.6 item 8.14p: the button's form, for a holder of Revert loads and a run it may undo; null otherwise. */
    form: { action: string; dataset: string; pipeline: string; run: string; view: string | null } | null;
    /** The run is undone already: said, and nothing offered. */
    undone: string | null;
    /** The run's counts were withheld from the reader: the route would refuse them, so the page says so and offers no button. */
    withheld: string | null;
  };
  /** What an undo said, after the button: done, or what stopped it (the revert's own reasons listed). */
  said: { done: string | null; problem: string | null; reasons: string[]; reason?: { problem: string | null; kept: string } } | null;
  /** 0.7.7 W9: a run waiting for its size, and the control that lets it carry on; null for any other run. */
  size: SizeView | null;
  back: string;
  backText: string;
}

interface SizeView {
  tag: { text: string; tone: Tone };
  why: string | null;
  /** Said where the control is not drawn: who may, the withheld counts, or the rights unread. */
  note: string | null;
  /** The button (a link, so it works without a script), drawn while the question is not asked. */
  button: { href: string; text: string; rules: { href: string; text: string } } | null;
  /** The question and its form, drawn when the person has asked to allow it (`allow=1`). */
  ask: { question: string; explain: string; go: string; cancel: { href: string; text: string }; form: { action: string; dataset: string; pipeline: string; run: string; view: string | null } } | null;
  /** The new run the person started, linked, once it was. */
  startedAs: { href: string; text: string } | null;
}

const pageHref = (datasetId: string, extra: Record<string, string> = {}): string => `${PATH}?${new URLSearchParams({ dataset: datasetId, ...extra }).toString()}`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A run's held rows: that run's page (its load, and the run it comes back to). The load's id is drawn to a holder of Revert loads alone
 * (RL4), so for anyone else, and for a run that made no load, the link is the dataset's own page, with no run named (hand-off 085 question).
 */
const heldFor = (datasetId: string, load: string | null, pipeline: string, run: string, mayRevert: boolean): string =>
  load === null || !mayRevert ? heldHref(datasetId) : heldRunHref(datasetId, { load, pipeline, run });

function bare(frame: Frame, kind: RunsView["kind"], problem: string | null = null): RunsView {
  return {
    kind,
    problem,
    heading: RUNS_WORDS.heading(frame.datasetName),
    days: [],
    rows: [],
    links: [],
    external: [],
    promotions: frame.datasetId !== null ? `/studio/runs/promotions?${new URLSearchParams({ dataset: frame.datasetId }).toString()}` : null,
    drawnMerge: null,
    chosen: null,
    readAgain: pageHref(frame.datasetId ?? ""),
    list: null,
    one: null,
    choose: false,
  };
}

function render(req: Request, res: Response, frame: Frame, view: RunsView, status = 200): void {
  const viewed = req.method === "POST" ? text(req.body, "view") : one(req.query["view"]);
  // 088 (D-314; v9 screen 25): one run's page is headed by the run, with All runs as the back link above it.
  const oneRun = view.kind === "one" && view.one !== null ? { heading: view.heading, studioBack: { href: view.one.back, text: view.one.backText } } : {};
  res.status(status).render("studio/runs", context(req, frame, { title: viewed === "run" ? ONE_RUN_WORDS.title : RUNS_WORDS.title, rv: view, rw: RUNS_WORDS, lw: RUN_LIST_WORDS, ow: ONE_RUN_WORDS, sw: SIZE_WORDS, ...oneRun }));
}

const text = (body: unknown, name: string): string | undefined => {
  const value = typeof body === "object" && body !== null ? (body as Record<string, unknown>)[name] : undefined;
  return typeof value === "string" ? value : undefined;
};

/**
 * `POST /studio/runs`: Undo this run (8.14p). The run must be one of the list the person reads now, by the frame's own reads, and
 * stand; anything else is sent nowhere. The Conduit decides; its answer is said in the page's words, never its own, except the
 * revert's reasons, which are words already (no count, no id: ADR-127 Amendment 50, point 3).
 */
/** 077 (D-284): the longest reason an undo is given, as the route takes it. */
const UNDO_REASON_MAX = 500;

async function runsPost(req: Request, res: Response): Promise<void> {
  if (text(req.body, "do") === "allow-size") return allowSizePost(req, res);
  const pipeline = identifier(text(req.body, "pipeline"));
  const run = identifier(text(req.body, "run"));
  const viewRun = text(req.body, "view") === "run";
  if (pipeline === undefined || run === undefined) return notFound(res);
  const frame = await loadFrame(req, res, { path: PATH, place: "runs", dataset: text(req.body, "dataset") });
  if (frame === "sent") return;
  if (frame.datasetId === null || frame.conduit === undefined) return notFound(res);
  const datasetId = frame.datasetId;
  const back = (tail: Record<string, string>): void =>
    res.redirect(303, pageHref(datasetId, { ...(viewRun ? { view: "run" } : {}), pipeline, run, ...tail }));
  // Only a run of the list as the person reads it now: a deployed pipeline of the dataset, its runs read, the run among them, standing.
  const deployed = frame.registry?.list === undefined ? [] : mapRows(frame.registry.list.filter(isDeployed), datasetId).filter((row) => row.deployed);
  if (!deployed.some((row) => row.id === pipeline)) return notFound(res);
  const answered = frame.runsByPipeline?.[pipeline];
  const runs = answered?.status === 200 && answered.list !== undefined ? answered.list.map(readRun) : undefined;
  const found = runs?.find((r) => r?.run_id === run);
  if (found === undefined || found.load_id === null || isUndone(found)) return back({ problem: "moved" });
  // 077 (D-284): why, trimmed, 1 to 500 characters, as the route takes it; else said on the run's page with the box kept, nothing sent.
  const typed = text(req.body, "reason") ?? "";
  const reason = typed.trim();
  const again = (): Promise<void> =>
    draw(req, res, frame, { view: viewRun ? "run" : undefined, pipeline, day: undefined, run, choose: undefined }, { done: null, problem: null, reasons: [], reason: { problem: ONE_RUN_WORDS.reasonProblem, kept: typed.slice(0, 2000) } }, 422);
  if (reason.length < 1 || reason.length > UNDO_REASON_MAX) return again();
  let sent;
  try {
    sent = await frame.conduit({ method: "POST", path: v1("datasets", datasetId, "runs", run, "undo"), json: { reason } });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return back({ problem: "notConfirmed" });
    throw error;
  }
  if (sent.status === 200) return back({ done: "undone" });
  const detail = field(sent.json, "detail");
  const error = field(detail, "error") ?? field(sent.json, "error");
  if (sent.status === 401) return back({});
  if (sent.status === 422 && error === "undo_reason") return again();
  if (sent.status === 403 && error === "undo_needs_clearance") return back({ problem: "clearance" });
  if (sent.status === 403) return back({ problem: "right" });
  if (sent.status === 409 && error === "undo_while_running") return back({ problem: "busy" });
  if (sent.status === 409 && (error === "composite_read_only" || error === "drawn_not_loaded")) return back({ problem: "composite" });
  if (sent.status === 503 && error === "undo_incomplete") return back({ problem: "incomplete" });
  if (sent.status === 404) return back({ problem: "moved" });
  if (sent.status === 409 && error === "undo_refused") {
    const listed = field(detail, "problems");
    const reasons = Array.isArray(listed) ? listed.filter((r): r is string => typeof r === "string" && r.length <= 300).slice(0, 20) : [];
    // The run's page again, as it stands, with the revert's reasons: nothing was undone.
    return draw(req, res, frame, { view: viewRun ? "run" : undefined, pipeline, day: undefined, run, choose: undefined }, { done: null, problem: ONE_RUN_WORDS.refusedBecause, reasons }, 409);
  }
  return back({ problem: "notConfirmed" });
}

function field(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>)[name] : undefined;
}

const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

/**
 * The link to merge a drawn dataset (slice IS5d4), as React's Runs tab draws its panel: only when the route answers this reader's
 * targets, which it does only for a drawn dataset and a holder of the right to merge datasets. Asked only of a reader whose rights may
 * hold it; a refusal or a failure draws no link and changes nothing else.
 */
async function drawnMergeLink(frame: Frame): Promise<string | null> {
  if (frame.datasetId === null || frame.conduit === undefined) return null;
  if (frame.rights !== null && !frame.rights.has("merge_datasets")) return null;
  try {
    const reply = await frame.conduit({ path: v1("datasets", frame.datasetId, "merge-targets") });
    return reply.status === 200 ? `/studio/runs/drawn-merge?${new URLSearchParams({ dataset: frame.datasetId }).toString()}` : null;
  } catch (error) {
    if (error instanceof ConduitUnreachable) return null;
    throw error;
  }
}

const isScheduled = (p: Pipeline): boolean => {
  const raw = p as Record<string, unknown>;
  return Boolean(raw["schedule_cron"] || raw["schedule_watch"]) && raw["schedule_paused"] !== true;
};

/** What the page is asked to draw: from the address on a GET, from the form on a refused undo. */
interface Asked {
  view: string | undefined;
  pipeline: string | undefined;
  day: string | undefined;
  run: string | undefined;
  choose: string | undefined;
  /** 0.7.7 W9: `1` asks the question before a stopped run is let carry on. */
  allow?: string | undefined;
  /** 0.7.7 W9: the new run a run let carry on started, linked from the old one's page when it is in the list. */
  again?: string | undefined;
}

const askedOf = (q: Record<string, unknown>): Asked => ({
  view: one(q["view"]),
  pipeline: one(q["pipeline"]),
  day: one(q["day"]),
  run: one(q["run"]),
  choose: one(q["choose"]),
  allow: one(q["allow"]),
  again: identifier(one(q["again"])),
});

async function runsGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, {
    path: PATH,
    place: "runs",
    dataset: one(req.query["dataset"]),
  });
  if (frame === "sent") return;
  // What an undo said (8.14p): only the page's own words, by a key it knows; anything else is drawn as nothing.
  const doneKey = one(req.query["done"]);
  const done = doneKey === "undone" || doneKey === "allowed";
  const problem = one(req.query["problem"]);
  const known = problem !== undefined && Object.hasOwn(ONE_RUN_WORDS.problems, problem) ? (ONE_RUN_WORDS.problems[problem] as string) : null;
  await draw(req, res, frame, askedOf(req.query), done || known !== null ? { done: done ? (doneKey === "allowed" ? SIZE_WORDS.done : ONE_RUN_WORDS.done) : null, problem: known, reasons: [] } : null);
}

/** The runs' page for what was asked, from the runs the frame read (`said`: what an undo said, drawn on one run's page). */
async function draw(req: Request, res: Response, frame: Frame, asked: Asked, said: OneView["said"], status = 200): Promise<void> {
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none", RUNS_WORDS.noDataset));
    return;
  }
  const registry = frame.registry;
  if (registry === null || registry.list === undefined) {
    const refused = registry !== null && registry.status >= 400 && registry.status < 500;
    render(
      req,
      res,
      frame,
      bare(frame, refused ? "refused" : "unreadable", refused ? refusalWords(registry.status, undefined, RUNS_WORDS.pipelinesWhat) : RUNS_WORDS.pipelinesUnreadable),
      refused ? registry.status : 502,
    );
    return;
  }
  const datasetId = frame.datasetId;
  const byId = new Map(registry.list.filter(isDeployed).map((p) => [String(p.recipe_id ?? ""), p]));
  const deployed = mapRows(registry.list, frame.datasetId).filter((row) => row.deployed && byId.has(row.id));
  if (deployed.length === 0) {
    render(req, res, frame, { ...bare(frame, "none", RUNS_WORDS.noneDeployed), drawnMerge: await drawnMergeLink(frame) });
    return;
  }
  const read = frame.runsByPipeline ?? {};
  const answers = deployed.map((row) => read[row.id]);
  // The Conduit refused every pipeline's runs (the right to run pipelines, or the case): one sentence, no row and no count.
  const refusedAll = answers.every((a) => a !== undefined && a.status >= 400 && a.status < 500);
  if (refusedAll) {
    const status = (answers[0] as { status: number }).status;
    render(req, res, frame, bare(frame, "refused", refusalWords(status, undefined, RUNS_WORDS.readWhat)), status);
    return;
  }
  const clock = (req.app.locals["studio"] as { clock?: () => number } | undefined)?.clock ?? Date.now;
  const days = lastDays(new Date(clock()), GRID_DAYS);
  const askedPipeline = asked.pipeline;
  const askedDay = asked.day;
  const picked: { chosen: RunsView["chosen"] } = { chosen: null };
  const rows: RowView[] = deployed.map((row) => {
    const header = RUNS_WORDS.rowHeader(row.name, row.version, row.status);
    const answered = read[row.id];
    const list = answered?.status === 200 && answered.list !== undefined ? answered.list.map(readRun) : undefined;
    if (list === undefined || list.some((r) => r === undefined)) return { id: row.id, header, cells: null };
    const cells: DayCell[] = rowCells(list as RunRow[], days, isScheduled(byId.get(row.id) as Pipeline));
    return {
      id: row.id,
      header,
      cells: cells.map((cell) => {
        const current = askedPipeline === row.id && askedDay === cell.day;
        if (current) {
          // A load's revert: the command only for a person whose rights are read and hold the right; no load id otherwise.
          const loads = cell.runs.some((r) => r.load_id !== null);
          const mayRevert = frame.rights !== null && frame.rights.has("revert_loads");
          picked.chosen = {
            heading: RUNS_WORDS.dayHeading(row.name, dayInWords(cell.day)),
            lines: cell.runs.map((r) => ({
              text: runLine(r),
              command: mayRevert && r.load_id !== null ? revertCommand(frame.datasetId, r.load_id, null) : null,
              held: (r.rows_held ?? 0) > 0 ? heldFor(datasetId, r.load_id, row.id, r.run_id, mayRevert) : null,
            })),
            empty: cell.runs.length > 0 ? null : cell.state === "scheduled" ? RUNS_WORDS.scheduledToday : RUNS_WORDS.noRunThatDay,
            revert: {
              sentence: loads && mayRevert ? RUNS_WORDS.revertIsACommand : null,
              why: !loads || mayRevert ? null : frame.rights === null ? RUNS_WORDS.revertRightsUnknown : whyNot(frame.rights, ["revert_loads"]),
            },
          };
        }
        return {
          text: STATE_WORDS[cell.state],
          hidden: RUNS_WORDS.cellName(row.name, dayInWords(cell.day)),
          href: pageHref(datasetId, { pipeline: row.id, day: cell.day }),
          current,
        };
      }),
    };
  });
  // Runs as a list (0.7.5 group 1), from the same runs the strip read: a pipeline whose runs could not be read is named, never dropped
  // as having none (rule 2).
  const parsed = deployed.map((row) => {
    const answered = read[row.id];
    const runs = answered?.status === 200 && answered.list !== undefined ? answered.list.map(readRun) : undefined;
    return { pipeline: { id: row.id, name: row.name }, runs: runs !== undefined && !runs.some((r) => r === undefined) ? (runs as RunRow[]) : undefined };
  });
  const listRows = listOf(parsed.flatMap((p) => (p.runs === undefined ? [] : [{ pipeline: p.pipeline, runs: p.runs }])));
  const unreadNames = parsed.filter((p) => p.runs === undefined).map((p) => p.pipeline.name);
  const mayRevertAll = frame.rights !== null && frame.rights.has("revert_loads");
  const asList = (r: RunListRow): ListRowView => ({
    name: r.name,
    label: r.label,
    numbered: r.numbered,
    // From the One run leaf's list the leaf stays open on the run chosen (sol2 006).
    href: pageHref(datasetId, asked.view === "run" ? { view: "run", pipeline: r.pipelineId, run: r.runId } : { pipeline: r.pipelineId, run: r.runId }),
    pipeline: r.pipeline,
    when: r.when,
    added: r.added,
    changed: r.changed,
    removed: r.removed,
    startedBy: r.startedBy,
    result: r.result,
  });
  // One run, opened from the list: only a run of the list is drawn, and nothing asked for is echoed (the same as a day of the table).
  const askedRun = asked.run;
  // sol2 006: the One run leaf (`view=run`) opens straight on the latest run's record (the list's first: newest first); "Choose another
  // run" (`choose=1`) is the list. Only a run of the list is drawn either way.
  const viewRun = asked.view === "run";
  const latest = viewRun && askedRun === undefined && asked.choose !== "1" ? listRows[0] : undefined;
  const runPipeline = latest?.pipelineId ?? askedPipeline;
  const runWanted = latest?.runId ?? askedRun;
  const found = runWanted === undefined || runPipeline === undefined ? undefined : parsed.find((p) => p.pipeline.id === runPipeline)?.runs?.find((r) => r.run_id === runWanted);
  if (found !== undefined && runPipeline !== undefined) {
    const pipelineName = parsed.find((p) => p.pipeline.id === runPipeline)?.pipeline.name ?? "";
    const mayRevert = frame.rights !== null && frame.rights.has("revert_loads");
    const made = found.load_id !== null;
    const W = ONE_RUN_WORDS.rows;
    const rows = oneRunRows(found, pipelineName, mayRevert);
    const countOf = (key: string): string => rows.find((r) => r.key === key)?.value ?? "";
    const undone = isUndone(found);
    // The button: a run that made a load, stands, and whose counts were given, for a holder of the right (the route decides all the same).
    const offered = made && mayRevert && !undone && !found.withheld;
    // 0.7.6 item 8.23p: the rows the run held, inside the run, read only for a run that held some.
    const heldRows = (found.rows_held ?? 0) > 0 ? await runHeld(frame, datasetId, found.run_id) : null;
    render(req, res, frame, {
      ...bare(frame, "one"),
      // 088 (D-314): the run itself is the page's h1.
      heading: oneRunTitle(found, pipelineName),
      one: {
        heading: oneRunHeading(found, pipelineName),
        summary: oneRunSummary(found, pipelineName),
        rows,
        held: (found.rows_held ?? 0) > 0 ? heldFor(datasetId, found.load_id, runPipeline, found.run_id, mayRevert) : null,
        heldRows,
        undo: {
          what: made && !undone ? ONE_RUN_WORDS.undoWarning(`${countOf(W.items)} items`, `${countOf(W.links)} links`) : null,
          noLoad: made ? null : ONE_RUN_WORDS.noLoad,
          // sol2 012: one line on who can undo a run, for a reader without the right (or whose rights are not known).
          who: made && !undone && !mayRevert ? ONE_RUN_WORDS.whoUndoes : null,
          // The command, as on the day's list: only for a reader whose rights are read and hold revert_loads, and no load id otherwise.
          command: made && mayRevert && !undone ? revertCommand(datasetId, found.load_id as string, null) : null,
          sentence: made && mayRevert && !undone ? RUNS_WORDS.revertIsACommand : null,
          why: !made || undone || mayRevert ? null : frame.rights === null ? RUNS_WORDS.revertRightsUnknown : whyNot(frame.rights, ["revert_loads"]),
          form: offered ? { action: PATH, dataset: datasetId, pipeline: runPipeline, run: found.run_id, view: viewRun ? "run" : null } : null,
          undone: made && undone ? ONE_RUN_WORDS.alreadyUndone : null,
          withheld: made && mayRevert && !undone && found.withheld ? ONE_RUN_WORDS.withheld : null,
        },
        size: sizeOf(frame, found, datasetId, runPipeline, viewRun, asked, parsed.find((p) => p.pipeline.id === runPipeline)?.runs ?? []),
        said,
        back: viewRun ? pageHref(datasetId, { view: "run", choose: "1" }) : pageHref(datasetId),
        backText: viewRun ? ONE_RUN_WORDS.chooseAnother : ONE_RUN_WORDS.back,
      },
      readAgain: pageHref(datasetId, viewRun ? { view: "run", pipeline: runPipeline, run: found.run_id } : { pipeline: runPipeline, run: found.run_id }),
    }, status);
    return;
  }
  // Only a day of the table is echoed back; anything else asked for is drawn as nothing.
  const valid = picked.chosen !== null && askedPipeline !== undefined && askedDay !== undefined && DAY.test(askedDay);
  render(req, res, frame, {
    ...bare(frame, "runs"),
    choose: asked.view === "run",
    list: { rows: listRows.map(asList), unread: unreadNames.length > 0 ? RUN_LIST_WORDS.unreadSome(unreadNames) : null },
    drawnMerge: await drawnMergeLink(frame),
    days: days.map(dayInWords),
    rows,
    links: deployed.map((row) => ({ text: RUNS_WORDS.runOrScheduleOne(row.name, row.version), href: `/studio/publish?${new URLSearchParams({ dataset: datasetId, pipeline: row.id }).toString()}` })),
    external: deployed.map((row) => ({ text: RUNS_WORDS.externalOne(row.name), href: `/studio/runs/external?${new URLSearchParams({ dataset: datasetId, pipeline: row.id }).toString()}` })),
    chosen: picked.chosen,
    readAgain: valid ? pageHref(datasetId, { pipeline: askedPipeline, day: askedDay }) : pageHref(datasetId),
  });
}

/**
 * 0.7.7 W9: a run waiting for its size, and the control that lets it carry on (`POST …/runs/{run}/allow-size`, under `run_pipelines`).
 * Drawn for a person whose rights hold it, on a run that waits, no one has allowed and whose counts were not withheld; the route decides
 * all the same. Anyone else is told, in words, why there is no control. Presentation only: no right is added or changed.
 */
function sizeOf(frame: Frame, found: RunRow, datasetId: string, pipeline: string, viewRun: boolean, asked: Asked, runs: RunRow[]): SizeView | null {
  const limit = sizeLimitOf(found);
  const tail: Record<string, string> = viewRun ? { view: "run" } : {};
  const here = (extra: Record<string, string> = {}): string => pageHref(datasetId, { ...tail, pipeline, run: found.run_id, ...extra });
  if (found.size_allowed_by !== null && found.size_allowed_by !== undefined && found.size_allowed_by !== "") {
    const who = frame.meId !== null && found.size_allowed_by === frame.meId ? "you" : found.size_allowed_by;
    const at = found.size_allowed_at ? whenInWords(found.size_allowed_at) : "";
    const next = asked.again === undefined ? undefined : runs.find((r) => r.run_id === asked.again);
    return {
      tag: { text: at === "" ? "Its size was allowed by " + who : SIZE_WORDS.allowedBy(who, at), tone: "green" },
      why: null,
      note: null,
      button: null,
      ask: null,
      startedAs: next === undefined ? null : { href: pageHref(datasetId, { ...tail, pipeline, run: next.run_id }), text: next.run_number === null || next.run_number === undefined ? SIZE_WORDS.startedAsNew : SIZE_WORDS.startedAs(next.run_number) },
    };
  }
  if (found.outcome !== "waiting" || isUndone(found)) return null;
  const base: SizeView = { tag: { text: SIZE_WORDS.waiting, tone: "yellow" }, why: SIZE_WORDS.why(limit), note: null, button: null, ask: null, startedAs: null };
  if (frame.rights === null) return { ...base, note: SIZE_WORDS.rightsUnknown };
  if (!frame.rights.has("run_pipelines")) return { ...base, note: SIZE_WORDS.who };
  if (found.withheld) return { ...base, note: SIZE_WORDS.withheld };
  if (asked.allow === "1") {
    return {
      ...base,
      ask: { question: SIZE_WORDS.question, explain: SIZE_WORDS.explain(limit), go: SIZE_WORDS.go, cancel: { href: here(), text: SIZE_WORDS.cancel }, form: { action: PATH, dataset: datasetId, pipeline, run: found.run_id, view: viewRun ? "run" : null } },
    };
  }
  return {
    ...base,
    button: { href: here({ allow: "1" }) + "#allow-size", text: SIZE_WORDS.button, rules: { href: "/studio/load-rules?" + new URLSearchParams({ dataset: datasetId, pipeline }).toString(), text: SIZE_WORDS.rules } },
  };
}

/**
 * `POST /studio/runs` with `do=allow-size` (0.7.7 W9): lets a stopped run carry on, once. Only a run of the list the person reads now,
 * that waits and no one has allowed, is sent; the Conduit decides, and what it answered is said in the page's words, never its own.
 */
async function allowSizePost(req: Request, res: Response): Promise<void> {
  const pipeline = identifier(text(req.body, "pipeline"));
  const run = identifier(text(req.body, "run"));
  const viewRun = text(req.body, "view") === "run";
  if (pipeline === undefined || run === undefined) return notFound(res);
  const frame = await loadFrame(req, res, { path: PATH, place: "runs", dataset: text(req.body, "dataset") });
  if (frame === "sent") return;
  if (frame.datasetId === null || frame.conduit === undefined) return notFound(res);
  const datasetId = frame.datasetId;
  const back = (tail: Record<string, string>): void => res.redirect(303, pageHref(datasetId, { ...(viewRun ? { view: "run" } : {}), pipeline, run, ...tail }));
  const deployed = frame.registry?.list === undefined ? [] : mapRows(frame.registry.list.filter(isDeployed), datasetId).filter((row) => row.deployed);
  if (!deployed.some((row) => row.id === pipeline)) return notFound(res);
  const answered = frame.runsByPipeline?.[pipeline];
  const runs = answered?.status === 200 && answered.list !== undefined ? answered.list.map(readRun) : undefined;
  const found = runs?.find((r) => r?.run_id === run);
  if (found === undefined || found.outcome !== "waiting" || (found.size_allowed_by ?? "") !== "") return back({ problem: "sizeMoved" });
  let sent;
  try {
    sent = await frame.conduit({ method: "POST", path: v1("datasets", datasetId, "runs", run, "allow-size") });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return back({ problem: "sizeNotConfirmed" });
    throw error;
  }
  const detail = field(sent.json, "detail");
  const error = field(detail, "error") ?? field(sent.json, "error");
  if (sent.status === 200) {
    // The new run is the one that made the load the route answered; named only when the ledger gives it back.
    const loadId = field(sent.json, "load_id");
    let again: string | undefined;
    try {
      const listed = await frame.conduit({ path: v1("datasets", datasetId, "ingest", "recipes", pipeline, "runs") });
      const after = listed.status === 200 && Array.isArray(listed.json) ? listed.json.map(readRun) : [];
      again = typeof loadId === "string" ? identifier(after.find((r) => r?.load_id === loadId)?.run_id) : undefined;
    } catch (caught) {
      if (!(caught instanceof ConduitUnreachable)) throw caught;
    }
    return back({ done: "allowed", ...(again === undefined ? {} : { again }) });
  }
  if (sent.status === 401) return back({});
  if (sent.status === 403 && error === "allow_size_needs_clearance") return back({ problem: "sizeClearance" });
  if (sent.status === 403) return back({ problem: "sizeRight" });
  if (sent.status === 404) return back({ problem: "sizeMoved" });
  if (sent.status === 409 && error === "pipeline_changed_since") return back({ problem: "sizeChanged" });
  if (sent.status === 409 && error === "run_not_waiting") return back({ problem: "sizeMoved" });
  if (sent.status === 409 && (error === "composite_read_only" || error === "drawn_not_loaded")) return back({ problem: "sizeComposite" });
  return back({ problem: "sizeNotConfirmed" });
}

/** What a run's page says of the rows it held (0.7.6 item 8.23p). */
interface RunHeldView {
  lines: RunHeldLine[];
  /** One sentence, in place of rows or after them: rows left out, the right missing, a refusal or a failure. */
  said: string | null;
}

/**
 * The rows a run held, read as the person through 8.23's read of that run (`GET /v1/datasets/{d}/runs/{run}/held-rows`), which filters by
 * marking and unit in its store and says only yes or no for what it left out. Asked only of a reader holding `read_held_rows` (the route
 * decides all the same); anyone else is told which right. A refusal or failure is one sentence; nothing of the route's words is drawn.
 */
async function runHeld(frame: Frame, datasetId: string, runId: string): Promise<RunHeldView> {
  const W = ONE_RUN_WORDS.held;
  if (frame.rights === null) return { lines: [], said: W.rightsUnknown };
  const why = whyNot(frame.rights, ["read_held_rows"]);
  if (why !== null) return { lines: [], said: why.text };  // a read, not an action: the right is said (D-229 hides actions)
  if (frame.conduit === undefined) return { lines: [], said: W.unreadable };
  let reply: { status: number; json?: unknown };
  try {
    reply = await frame.conduit({ path: v1("datasets", datasetId, "runs", runId, "held-rows") });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return { lines: [], said: W.unreadable };
    throw error;
  }
  if (reply.status >= 500) return { lines: [], said: W.unreadable };
  if (reply.status >= 400) return { lines: [], said: refusalWords(reply.status, undefined, W.readWhat) };
  const read = reply.status === 200 ? readRunHeld(reply.json) : undefined;
  if (read === undefined) return { lines: [], said: W.unreadable };
  return { lines: read.lines, said: read.withheld ? (read.lines.length > 0 ? W.someWithheld : W.allWithheld) : null };
}

export const studioRuns: PageModule = {
  id: "studio-runs",
  path: "/studio/runs",
  methods: ["GET", "POST"],
  // The GOV.UK tree's alone (slice IS5d1; the Default twin is owed for 0.7.5): its Runs place. POST is Undo this run (8.14p).
  trees: ["govuk"],
  place: { area: "studio", id: "runs" },
  handler: async (req, res) => {
    if (req.method === "POST") await runsPost(req, res);
    else await runsGet(req, res);
  },
};
