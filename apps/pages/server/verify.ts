/**
 * Verify (a pipeline's Test), as a page of the GOV.UK tree, as tables (slice IS5g1; `spec/09_INGEST_STUDIO.md` §5, "Stage 4 — Verify";
 * ADR-133 decision 6 stage (d); ADR-152 decisions 6, 7 and 12; FUNCTIONS row `studio-verify`; scenario VF). The route, and what it draws:
 *
 *   GET  /studio/verify?dataset=<dataset>[&pipeline=<id>]   one Pipeline choice (the one asked for chosen, else the first) and Test it
 *   POST /studio/verify                               the Test run: `dataset`, `pipeline`, `action` test; the report drawn under the form
 *
 * The page is the frozen prototype's `p:verify` (hand-off dfl 001, p60): its intro, one Pipeline choice (radios for fewer than seven,
 * a select for more: REQ-006) and Test it, and the dry run's result under the same form, the pipeline tested still chosen.
 *
 * In the Studio's frame with Pipelines as the open place; it names no place of its own. **The Test is a POST, never a GET**: the route
 * marks the pipeline verified (`mark_verified`), which Deploy gates on, so nothing but the button's own post runs it. The report is drawn
 * in that post's response, not held and redrawn after a redirect, because nothing about it is kept (the brief's question 2, (a)). It is
 * the scripts-off half: the counts, entities, edges, rejections and would-be alerts as tables and lists. **The dry run's graph** (`nodes`,
 * `edges`; slice IS5g2) is drawn above the tables, with scripts on, by the graph module's page entry (`modules/graph/studio-verify.page.ts`)
 * from the page's data block, which holds only what the tables count, each node and link re-keyed (`graphOf`), and is written only into the
 * response of a Test that answered: a refused Test, a GET and any other render carry none. With scripts off the region says the graph needs
 * them and the tables are the content (`scripts-off-drawn-canvas`). Every read and write is made as the person and the Conduit authorises
 * each (rules 3 and 4).
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { mapRows } from "./views/datasetMapWords.js";
import { choiceRows } from "./views/pipelineChoice.js";
import type { ChoiceRow } from "./views/pipelineChoice.js";
import { VERIFY_GRAPH_WORDS, VERIFY_WORDS, graphOf, readReport, refusalOfTest } from "./views/verifyWords.js";
import type { Report, SampleGraph } from "./views/verifyWords.js";
import { refusalWords, whyNot, type Why } from "./views/studioWords.js";

const PATH = "/studio/verify";
const MAX_ID_CHARS = 200;

interface View {
  kind: "none" | "refused" | "form";
  problem: string | null;
  /** The Pipeline choice: the dataset's pipelines, the chosen one marked. */
  choices: ChoiceRow[];
  /** A Test posted with no pipeline: said on the choice. */
  choiceProblem: string | null;
  pipelineId: string | null;
  label: string;
  why: Why;
  report: Report | null;
  /** The sample's graph for the module (slice IS5g2): `too-large` past the gate, `null` with nothing to draw or no report. */
  graph: SampleGraph | "too-large" | null;
  action: string;
}

const plainId = (value: string | undefined): string | null =>
  value !== undefined && value !== "" && value.length <= MAX_ID_CHARS && /^[A-Za-z0-9._:-]+$/.test(value) && !/^\.+$/.test(value) ? value : null;

function bare(frame: Frame, kind: View["kind"], problem: string | null = null): View {
  return { kind, problem, choices: [], choiceProblem: null, pipelineId: null, label: "", why: null, report: null, graph: null, action: PATH };
}

function render(req: Request, res: Response, frame: Frame, view: View, status = 200): void {
  // The graph's data block and its module, only beside a report with a graph to draw (slice IS5g2).
  const draws = view.report !== null && view.graph !== null && view.graph !== "too-large";
  const pageData = draws ? JSON.stringify({ page: "studio-verify", graph: view.graph, words: VERIFY_GRAPH_WORDS }).replace(/</g, "\\u003c") : undefined;
  res.status(status).render("studio/verify", context(req, frame, { title: VERIFY_WORDS.title, vv: view, vw: VERIFY_WORDS, draws, pageData }));
}

/** The dataset's pipelines (DM7's filter), from the registry the frame read; null when it could not be read. */
function pipelinesOf(frame: Frame): { id: string; name: string; status: string; version: string }[] | null {
  if (frame.datasetId === null || frame.registry === null || frame.registry.list === undefined) return null;
  return mapRows(frame.registry.list, frame.datasetId).map((row) => ({ id: row.id, name: row.name, status: row.status, version: row.version }));
}

async function show(
  req: Request,
  res: Response,
  frame: Frame,
  asked: string | null,
  over: { problem?: string; status?: number; report?: Report; graph?: View["graph"]; choiceProblem?: string } = {},
): Promise<void> {
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none"));
    return;
  }
  if (frame.datasetId === null) {
    render(req, res, frame, bare(frame, "none", VERIFY_WORDS.noDataset));
    return;
  }
  const pipelines = pipelinesOf(frame);
  if (pipelines === null) {
    const status = frame.registry?.status ?? 502;
    const refused = status >= 400 && status < 500;
    render(req, res, frame, bare(frame, "refused", refusalWords(refused ? status : 502, undefined, VERIFY_WORDS.readWhat)), refused ? status : 502);
    return;
  }
  if (pipelines.length === 0) {
    render(req, res, frame, bare(frame, "none", VERIFY_WORDS.noPipelines));
    return;
  }
  // Nothing asked for: the first is chosen, as the prototype's select opens on its first; a Test posted with none chooses none.
  const pipeline = asked === null ? (over.choiceProblem === undefined ? pipelines[0] : undefined) : pipelines.find((p) => p.id === asked);
  if (pipeline === undefined && over.choiceProblem !== undefined) {
    render(
      req,
      res,
      frame,
      { ...bare(frame, "form"), choices: choiceRows(pipelines, null), choiceProblem: over.choiceProblem, why: whyNot(frame.rights, ["verify_pipelines"]) },
      over.status ?? 400,
    );
    return;
  }
  if (pipeline === undefined) {
    // Another unit's pipeline, another dataset's or none: one sentence, alike, and nothing run.
    render(req, res, frame, bare(frame, "refused", refusalWords(404, undefined, VERIFY_WORDS.readWhat)), 404);
    return;
  }
  render(
    req,
    res,
    frame,
    {
      ...bare(frame, "form", over.problem ?? null),
      choices: choiceRows(pipelines, pipeline.id),
      pipelineId: pipeline.id,
      label: pipeline.name,
      why: whyNot(frame.rights, ["verify_pipelines"]),
      report: over.report ?? null,
      graph: over.report === undefined ? null : (over.graph ?? null),
    },
    over.status ?? 200,
  );
}

async function verifyGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, {
    path: PATH,
    place: "pipelines",
    dataset: one(req.query["dataset"]),
  });
  if (frame === "sent") return;
  const asked = req.query["pipeline"];
  // A GET never runs the Test, whatever it asks for: only the button's POST does.
  await show(req, res, frame, asked === undefined ? null : (plainId(one(asked)) ?? "\u0000"));
}

/**
 * Test, the action itself (slice IS4e exports it, so that the pipeline editor's Test and this page's are one call): `POST …/verify`
 * as the person, read as a report, or what refused it. Posted whatever a page guesses of the person's rights: the Conduit decides.
 */
export type Tested = { kind: "report"; report: Report; json?: unknown } | { kind: "gate"; words: string; status: number } | { kind: "refused"; words: string; status: number };
export async function testPipeline(conduit: Conduit, datasetId: string, pipeline: string): Promise<Tested> {
  let reply: Reply | undefined;
  try {
    reply = await conduit({ method: "POST", path: `${v1("datasets", datasetId, "ingest", "recipes", pipeline)}/verify` });
  } catch (error) {
    if (!(error instanceof ConduitUnreachable)) throw error;
  }
  const report = reply?.status === 200 ? readReport(reply.json) : undefined;
  if (report !== undefined) return { kind: "report", report, json: reply?.json };
  const coded = reply !== undefined && reply.status >= 400 && reply.status < 500 ? refusalOfTest(reply.json) : null;
  if (reply !== undefined && (reply.status === 401 || reply.status === 403 || reply.status === 404) && coded === null) {
    return { kind: "gate", words: refusalWords(reply.status, undefined, VERIFY_WORDS.testWhat), status: reply.status };
  }
  if (coded !== null) return { kind: "refused", words: coded, status: (reply as Reply).status };
  return { kind: "refused", words: refusalWords(502, undefined, VERIFY_WORDS.failed), status: 502 };
}

async function verifyPost(req: Request, res: Response): Promise<void> {
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries((req.body ?? {}) as Record<string, unknown>)) if (typeof value === "string") fields[key] = value;
  const frame = await loadFrame(req, res, { path: PATH, place: "pipelines", dataset: fields["dataset"] });
  if (frame === "sent") return;
  // A Test posted with no pipeline chosen runs nothing: the choice says what is missing (the prototype's one Pipeline choice).
  if (frame.datasetId !== null && fields["action"] === "test" && (fields["pipeline"] ?? "") === "") {
    await show(req, res, frame, null, { choiceProblem: VERIFY_WORDS.chooseProblem, status: 400 });
    return;
  }
  const pipeline = plainId(fields["pipeline"]);
  if (frame.datasetId === null || frame.conduit === undefined || pipeline === null || fields["action"] !== "test") {
    await show(req, res, frame, pipeline ?? "\u0000");
    return;
  }
  // Posted whatever the page guesses of the person's rights: the Conduit decides.
  const tested = await testPipeline(frame.conduit, frame.datasetId, pipeline);
  if (tested.kind === "report") {
    // The sample's graph, from the same answer, for the graph module (slice IS5g2).
    const graph = graphOf(tested.json);
    await show(req, res, frame, pipeline, { report: tested.report, graph: graph === undefined ? null : "tooLarge" in graph ? "too-large" : graph });
    return;
  }
  if (tested.kind === "gate") {
    render(req, res, frame, bare(frame, "refused", tested.words), tested.status);
    return;
  }
  await show(req, res, frame, pipeline, { problem: tested.words, status: tested.status });
}

export const studioVerify: PageModule = {
  id: "studio-verify",
  path: "/studio/verify",
  methods: ["GET", "POST"],
  // The GOV.UK tree's alone (slice IS5g1; the Default twin is owed for 0.7.5). Opened with Pipelines as the open place, it names no place
  // of its own: the Pipelines place is IS4a's page.
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await verifyPost(req, res);
    else await verifyGet(req, res);
  },
};
