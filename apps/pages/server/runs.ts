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
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { heldHref, heldRunHref } from "./heldRows.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { mapRows } from "./views/datasetMapWords.js";
import { GRID_DAYS, ONE_RUN_WORDS, RUNS_WORDS, RUN_LIST_WORDS, STATE_WORDS, dayInWords, lastDays, listOf, oneRunRows, readRun, revertCommand, rowCells, runLine } from "./views/runsWords.js";
import type { DayCell, RunListRow, RunRow, Tone } from "./views/runsWords.js";
import { isDeployed, refusalWords, whyNot } from "./views/studioWords.js";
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
    revert: { sentence: string | null; why: string | null };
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
  href: string;
  pipeline: string;
  when: string;
  items: string;
  links: string;
  held: { text: string; href: string | null };
  startedBy: string;
  result: { text: string; tone: Tone };
}

interface OneView {
  heading: string;
  rows: { key: string; value: string }[];
  held: string | null;
  undo: { what: string | null; noLoad: string | null; who: string | null; command: string | null; sentence: string | null; why: string | null };
  back: string;
  backText: string;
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
  res.status(status).render("studio/runs", context(req, frame, { title: one(req.query["view"]) === "run" ? ONE_RUN_WORDS.title : RUNS_WORDS.title, rv: view, rw: RUNS_WORDS, lw: RUN_LIST_WORDS, ow: ONE_RUN_WORDS }));
}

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

async function runsGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, {
    path: PATH,
    place: "runs",
    dataset: one(req.query["dataset"]),
  });
  if (frame === "sent") return;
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
  const askedPipeline = one(req.query["pipeline"]);
  const askedDay = one(req.query["day"]);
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
    // From the One run leaf's list the leaf stays open on the run chosen (sol2 006).
    href: pageHref(datasetId, one(req.query["view"]) === "run" ? { view: "run", pipeline: r.pipelineId, run: r.runId } : { pipeline: r.pipelineId, run: r.runId }),
    pipeline: r.pipeline,
    when: r.when,
    items: r.items,
    links: r.links,
    held: { text: r.held.text, href: r.held.count > 0 ? heldFor(datasetId, r.loadId, r.pipelineId, r.runId, mayRevertAll) : null },
    startedBy: r.startedBy,
    result: r.result,
  });
  // One run, opened from the list: only a run of the list is drawn, and nothing asked for is echoed (the same as a day of the table).
  const askedRun = one(req.query["run"]);
  // sol2 006: the One run leaf (`view=run`) opens straight on the latest run's record (the list's first: newest first); "Choose another
  // run" (`choose=1`) is the list. Only a run of the list is drawn either way.
  const viewRun = one(req.query["view"]) === "run";
  const latest = viewRun && askedRun === undefined && one(req.query["choose"]) !== "1" ? listRows[0] : undefined;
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
    render(req, res, frame, {
      ...bare(frame, "one"),
      heading: ONE_RUN_WORDS.heading(found.run_id),
      one: {
        heading: ONE_RUN_WORDS.heading(found.run_id),
        rows,
        held: (found.rows_held ?? 0) > 0 ? heldFor(datasetId, found.load_id, runPipeline, found.run_id, mayRevert) : null,
        undo: {
          what: made ? ONE_RUN_WORDS.undoWhat(`${countOf(W.items)} items`, `${countOf(W.links)} links`) : null,
          noLoad: made ? null : ONE_RUN_WORDS.noLoad,
          // sol2 012: one line on who can undo a run, for a reader without the right (or whose rights are not known).
          who: made && !mayRevert ? ONE_RUN_WORDS.whoUndoes : null,
          // The command, as on the day's list: only for a reader whose rights are read and hold revert_loads, and no load id otherwise.
          command: made && mayRevert ? revertCommand(datasetId, found.load_id as string, null) : null,
          sentence: made && mayRevert ? RUNS_WORDS.revertIsACommand : null,
          why: !made || mayRevert ? null : frame.rights === null ? RUNS_WORDS.revertRightsUnknown : whyNot(frame.rights, ["revert_loads"]),
        },
        back: viewRun ? pageHref(datasetId, { view: "run", choose: "1" }) : pageHref(datasetId),
        backText: viewRun ? ONE_RUN_WORDS.chooseAnother : ONE_RUN_WORDS.back,
      },
      readAgain: pageHref(datasetId, viewRun ? { view: "run", pipeline: runPipeline, run: found.run_id } : { pipeline: runPipeline, run: found.run_id }),
    });
    return;
  }
  // Only a day of the table is echoed back; anything else asked for is drawn as nothing.
  const valid = picked.chosen !== null && askedPipeline !== undefined && askedDay !== undefined && DAY.test(askedDay);
  render(req, res, frame, {
    ...bare(frame, "runs"),
    choose: one(req.query["view"]) === "run",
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

export const studioRuns: PageModule = {
  id: "studio-runs",
  path: "/studio/runs",
  methods: ["GET"],
  // The GOV.UK tree's alone (slice IS5d1; the Default twin is owed for 0.7.5): its Runs place.
  trees: ["govuk"],
  place: { area: "studio", id: "runs" },
  handler: runsGet,
};
