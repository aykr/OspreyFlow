/**
 * The Ingest Studio's Pipelines page, read-only, as a server-rendered page of both trees (slice IS4a; ADR-140 Amendment 22 items 1
 * and 2; ADR-152 decisions 6, 7 and 12; FUNCTIONS row `studio-pipelines-place`; scenario PP of `spec/08_ACCEPTANCE_SCENARIOS.md`):
 *
 *   GET  /studio/pipelines?dataset=<dataset>                       the pipelines that load the dataset
 *   GET  /studio/pipelines?dataset=<dataset>&pipeline=<pipeline>   one pipeline's steps, in order, left to right
 *   GET  /studio/pipelines                                         the unit's datasets, each a link to its pipelines
 *
 * On the Default tree the page stands in the Studio's frame (its dataset switch, readiness strip and five places). The GOV.UK tree
 * has the Studio frame too (slice GS0), and its 3 Pipelines place links to this page. The page itself still stands on its own there,
 * as that tree's other pages do, and the dataset is chosen on it: one of the person's unit's (`GET /v1/datasets`), as the frame's is
 * (owner's ruling R102; FC14). No case is read: every read and write is the dataset's own twin route.
 *
 * **Access control is the Conduit's, and this page adds none and takes none away** (rules 3, 4 and 7). Every read is made as the
 * person (`conduit.ts`: their bearer and nothing the browser sent): the dataset's list of pipelines (`/v1/datasets/{id}/ingest/recipe-registry`)
 * and one pipeline's own read (`…/ingest/recipes/{recipe_id}`), each of which asks Edit pipelines and reads only the person's unit's
 * pipelines in the dataset. A pipeline is asked for only when that list holds it as one of this dataset's, so an identifier
 * out of an address that the list did not give is never sent on. A pipeline that is not there and one the person may not see get one
 * answer: the same words and status (the Default tree), or the page of a path nothing serves (the GOV.UK tree). A read that fails is
 * said, never drawn as an empty list or a pipeline with no steps (rule 2).
 *
 * It writes nothing and takes GET alone. No script is needed. Editing, the preview, Test, Deploy and the definition are later parts
 * of IS4; until then the page links to the Studio in the workspace.
 *
 * **A step's drawer, on the GOV.UK tree** (slice IS4b; `spec/09_INGEST_STUDIO.md` §1.5; Scenario PD):
 *
 *   GET  /studio/pipelines?dataset=<dataset>&pipeline=<pipeline>&step=<step id>|&item=<n>|&link=<n>
 *
 * Each step, and each item and link the pipeline makes, is a link to the same page with it chosen, and the chosen one's settings are
 * said in a drawer beside the steps (`views/pipelineWords.ts`). The drawer is drawn from the pipeline's own read, which the page has
 * already made, so it asks the Conduit for nothing more and its access control is that read's. The Default tree's page has none of
 * it until its twin (0.7.5).
 */
import { ROW_OUTCOME_WORDS } from "./views/verifyWords.js";
import type { Request, Response } from "express";

import { SessionEnded, requestContext } from "./door.js";
import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { MAX_FORM_BYTES } from "./pages.js";
import type { PageModule } from "./pages.js";
import { identifier } from "./plainName.js";
import { context, loadFrame, one, pagePathOf } from "./studio.js";
import { STEP_GUIDE_WORDS } from "./views/stepGuide.js";
import { LOAD_DATA_NAV_WORDS, loadDataNav } from "./views/loadDataNav.js";
import type { Frame } from "./studio.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { VERIFY_WORDS } from "./views/verifyWords.js";
import { STATUS_WORDS } from "./views/datasetMapWords.js";
import { PIPELINES_PATH, PIPELINES_WORDS, isListed, pipelineHref, pipelineLinks, readPipeline, readRegistry } from "./views/pipelinesWords.js";
import type { DrawnPipeline, DrawnStep, PipelineLink } from "./views/pipelinesWords.js";
import { DEFINITION_WORDS, definitionOf, saveDefinition } from "./pipelineDefinition.js";
import { editorPage } from "./pipelineEditor.js";
import { MAP_WORDS, drawnData, mapAsked } from "./mapStep.js";
import type { EditView } from "./pipelineEditor.js";
import { EDIT_WORDS } from "./pipelineEditing.js";
import { SUGGEST_WORDS } from "./suggestedPipeline.js";
import { ACTION_WORDS, isAction, runAction } from "./pipelineActions.js";
import { CANVAS_WORDS, canvasOf } from "./views/pipelineCanvasWords.js";
import type { CanvasView } from "./views/pipelineCanvasWords.js";
import type { Action, ActionOutcome } from "./pipelineActions.js";
import { TARGET_WORDS, templateIn, writesSomething } from "./pipelineTargets.js";
import type { DefinitionView } from "./pipelineDefinition.js";
import { PREVIEW_WORDS, previewGraphData, previewOf } from "./pipelinePreview.js";
import type { PreviewView } from "./pipelinePreview.js";
import { DRAWER_WORDS, KEY_LABELS, chosenOf, drawerOf, isWholePipeline, madeThings } from "./views/pipelineWords.js";
import type { Chosen, DrawerView, MadeThing } from "./views/pipelineWords.js";
import { stateLine, STUDIO_WORDS, unitDatasets } from "./views/studioWords.js";

/** The page's identity, the same in both trees: a page and its twin are one function (`pages.ts`). */
// The page names its Studio place (slice F1), as Model and Releases do: the frame's Pipelines tab is read from it, in each tree.
const PAGE = { id: "studio-pipelines-place", path: "/studio/pipelines", methods: ["GET"], place: { area: "studio", id: "pipelines" } } as const;

/** What the Conduit's reads come to, before either tree draws it. */
type Outcome =
  | { kind: "list"; caption: string; rows: PipelineLink[] }
  | { kind: "empty"; noneOpen?: string }
  | { kind: "pipeline"; pipeline: DrawnPipeline; body: unknown }
  | { kind: "refused" }
  | { kind: "unreadable" }
  | { kind: "ended" };

/** The pipeline an address asks for: `null` when it asks for none; no `id` when what it gives is not one plain name. */
type Asked = { id: string | undefined } | null;

const askedOf = (req: Request): Asked => askedIn(req.query);
const askedIn = (q: Record<string, unknown>): Asked => (q["pipeline"] === undefined ? null : { id: identifier(q["pipeline"]) });

/** What a POST of the GOV.UK tree's page asks (slice IS4d): its form's dataset and pipeline, on the definition's view. */
function postedQuery(req: Request): Record<string, unknown> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  // A form that carries a working copy is the editor's (slice IS4c1); any other is the definition's save (slice IS4d).
  // A form naming one of the editor's three actions is that action (slice IS4e).
  if (body["working"] === undefined && isAction(body["action"])) return { dataset: body["dataset"], pipeline: body["pipeline"], view: "actions" };
  return { dataset: body["dataset"], pipeline: body["pipeline"], view: body["working"] === undefined ? "definition" : "edit" };
}

interface Answer {
  /** 0 for a Conduit that could not be reached. */
  status: number;
  /** The body, when the status was 200. */
  json: unknown;
}

async function readAs(conduit: Conduit, path: string): Promise<Answer> {
  try {
    const reply = await conduit({ path });
    return { status: reply.status, json: reply.status === 200 ? reply.json : undefined };
  } catch (error) {
    if (error instanceof ConduitUnreachable) return { status: 0, json: undefined };
    throw error;
  }
}

/** What a status that is not 200 comes to: a 4xx is the Conduit saying no, which no retry changes; anything else is a failure. */
function failed(status: number): Outcome {
  if (status === 401) return { kind: "ended" };
  return status >= 400 && status < 500 ? { kind: "refused" } : { kind: "unreadable" };
}

interface Place {
  conduit: Conduit;
  datasetId: string;
  datasetName: string;
}

/**
 * The list, or the one pipeline asked for, from the case's list as the Conduit answered it (`registry`). The pipeline's own read is
 * made only when the list holds it as one of this dataset's.
 */
async function outcomeOf(place: Place, registry: Answer, asked: Asked): Promise<Outcome> {
  if (registry.status !== 200) return failed(registry.status);
  const listed = readRegistry(registry.json);
  if (listed === undefined) return { kind: "unreadable" };
  if (asked === null) {
    const rows = pipelineLinks(listed, place.datasetId);
    return rows.length === 0 ? { kind: "empty" } : { kind: "list", caption: PIPELINES_WORDS.caption(place.datasetName), rows };
  }
  if (asked.id === undefined || !isListed(listed, place.datasetId, asked.id)) return { kind: "refused" };
  const reply = await readAs(place.conduit, v1("datasets", place.datasetId, "ingest", "recipes", asked.id));
  if (reply.status !== 200) return failed(reply.status);
  const pipeline = readPipeline(reply.json, place.datasetId, asked.id);
  if (pipeline === "refused") return { kind: "refused" };
  // The body is kept for the GOV.UK tree's drawer (slice IS4b), which reads the chosen step from it; no template is given it.
  return pipeline === "unreadable" ? { kind: "unreadable" } : { kind: "pipeline", pipeline, body: reply.json };
}

// ------------------------------------------------------------------------------------------------- the GOV.UK tree

/** What the app keeps for the pages that call the Conduit (`app.ts`: the Conduit's address and the log), settings and never a request's own. */
interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

/** A step of the GOV.UK tree's page: a link to the same page with the step chosen, and whether it is the chosen one (slice IS4b). */
type GovukStep = DrawnStep & { href: string; current: boolean };

/** One pipeline on the GOV.UK tree: its steps, what it makes, and the drawer of the step chosen, or the notice that it is not there. */
interface GovukPipeline {
  kind: "pipeline";
  pipeline: DrawnPipeline;
  steps: GovukStep[];
  made: MadeThing[];
  drawer: DrawerView | null;
  notice: string | null;
  /** Whether the address asks for the chosen step's preview (`&view=preview`). */
  previewAsked: boolean;
  /** The chosen step's preview, when asked for and the drawer is drawn (slice PV1). */
  preview: PreviewView | null;
  /** The pipeline's definition, on `&view=definition` (slice IS4d). */
  definition: DefinitionView | null;
  /** The address of the definition's view. */
  definitionHref: string;
  /** The pipeline's id and its page, for the definition's form and its way back. */
  pipelineId: string;
  backHref: string;
  /** The editor (slice IS4c1), on `&view=edit`; or the words for why there is none; and its link, where the person may edit. */
  editor: EditView | null;
  editWords: string | null;
  editHref: string | null;
  savedBanner: string | null;
  /** Why a pipeline that is not a draft is read here, not edited (dfl 006). */
  readOnlyWhy?: string;
  /** Reopen for editing, offered on a deployed pipeline's page (dfl 009): what it does, and the button's words. */
  reopen?: { why: string; button: string };
  /** What *Build the next pipeline for me* did for the person, said once (sol 020): its words and each binding it applied. */
  built: { title: string; words: string; heading: string; lede: string; head: { text: string; hidden?: boolean }[]; rows: Record<string, unknown>[][] } | null;
  /** Whether the pipeline makes no item and no link yet: the finish rule's warning (slice IS4c3). */
  writesNothing: boolean;
  /** What an action from the editor came to (slice IS4e): Test's report, or the deploy's and the run's words. */
  actionOutcome: ActionOutcome | null;
  /** The pipeline drawn by the server (slice IS4g1), or that it is too large to draw, or nothing to draw. */
  canvas: CanvasView | "tooLarge" | null;
}

/** Whether the Conduit would let the person save this pipeline: a draft (its rights are the Conduit's to say; no case level is asked). */
const may = (status: unknown): boolean => status === "draft";

type GovukView =
  | Extract<Outcome, { kind: "list" | "empty" }>
  | GovukPipeline
  | { kind: "datasets"; datasets: { name: string; href: string }[] }
  | { kind: "message"; words: string; alert?: boolean };

/** A refusal of any kind: the words and the status of a path nothing serves, the same page for every reason (rule 7). */
const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

function draw(res: Response, status: number, view: GovukView, datasetId: string | null, datasetName?: string): void {
  res.status(status).render("pipelines", {
    title: view.kind === "pipeline" ? `${view.pipeline.name} · ${PIPELINES_WORDS.heading}` : PIPELINES_WORDS.heading,
    page: "pipelines",
    pv: view,
    pw: PIPELINES_WORDS,
    dw: DRAWER_WORDS,
    prw: PREVIEW_WORDS,
    row_outcome_words: ROW_OUTCOME_WORDS,
    dfw: DEFINITION_WORDS,
    ew: EDIT_WORDS,
    tw: TARGET_WORDS,
    aw: ACTION_WORDS,
    cw: CANVAS_WORDS,
    mw: MAP_WORDS,
    sgw: SUGGEST_WORDS,
    // The Map step's drawn row template (slice IS4m2a): its data block, when the step is open and read.
    mapData: view.kind === "pipeline" && view.editor?.map?.drawn ? drawnData(view.editor.map.drawn) : null,
    // The graph preview (slice PV2): its data block, when the preview is a graph with something to draw.
    previewData: view.kind === "pipeline" && view.preview?.kind === "graph" && view.preview.drawing.nodes.length > 0 ? previewGraphData(view.preview.drawing) : null,
    vw: VERIFY_WORDS,
    kl: KEY_LABELS,
    datasetId,
    pipelineId: view.kind === "pipeline" ? view.pipelineId : null,
    backHref: view.kind === "pipeline" ? view.backHref : null,
    listHref: datasetId === null ? null : `${pipelineHref(datasetId)}&view=list`,
    pagePath: PIPELINES_PATH,
    // Load data's strip, menu and tabs (Amendment 29): from the pages this tree serves, asking the Conduit nothing; the same for everyone.
    ...(datasetId === null
      ? {}
      : {
          // The step bar with its statuses where the frame read them (dfl 004), else the steps alone, which ask the Conduit nothing.
          f: {
            nav: (res.locals["pipelineNav"] as ReturnType<typeof loadDataNav> | undefined) ?? loadDataNav((res.app.locals["pagePathsById"] as ReadonlyMap<string, string> | undefined) ?? new Map<string, string>(), datasetId, PIPELINES_PATH),
            ...(datasetName === undefined ? {} : { datasetName, changeHref: PIPELINES_PATH }),
            stateLine: typeof res.locals["pipelineState"] === "string" ? (res.locals["pipelineState"] as string) : null,
          },
          // The bar's crumb, "Load data › {dataset}" (`places.ts`), as the other Load data pages hand it over (dfl 004).
          ...(datasetName === undefined ? {} : { datasetName }),
          navWords: LOAD_DATA_NAV_WORDS,
        }),
  });
}

async function govukPipelinesGet(req: Request, res: Response): Promise<void> {
  const settings = req.app.locals["studio"] as Settings;
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) {
    res.status(503).render("error", { ...PIPELINES_WORDS.unavailable });
    return;
  }
  // A POST is the definition's save (slice IS4d): its dataset and pipeline are its form's, and it always names both.
  const posted = req.method === "POST";
  const q: Record<string, unknown> = posted ? postedQuery(req) : req.query;
  const wanted: unknown = q["dataset"];
  const datasetId = wanted === undefined || wanted === "" ? null : identifier(wanted);
  const asked = askedIn(q);
  // A dataset that is not one plain name, or a pipeline with no dataset, is no page here: nothing is asked.
  if (datasetId === undefined || (datasetId === null && asked !== null) || (posted && asked === null)) return notFound(res);
  let conduit: Conduit;
  try {
    const made = await door.conduit({ log: settings.log });
    // Unreachable after the check above (nothing is awaited between them); if it were reached, the page's own answer, not a crash.
    if (made === undefined) {
      res.status(503).render("error", { ...PIPELINES_WORDS.unavailable });
      return;
    }
    conduit = made;
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: pipelines: the person's access could not be prepared (502)");
    res.status(502).render("error", { ...PIPELINES_WORDS.unavailable });
    return;
  }
  // The unit's datasets (`GET /v1/datasets`): Load data's own list, never the person's cases (R102).
  const answer = await readAs(conduit, v1("datasets"));
  const datasets = answer.status === 200 ? unitDatasets(answer.json) : undefined;
  if (datasets === undefined) {
    const why = answer.status === 200 ? { kind: "unreadable" as const } : failed(answer.status);
    if (why.kind === "refused") return notFound(res);
    const ended = why.kind === "ended";
    return draw(res, ended ? 401 : 502, { kind: "message", words: ended ? PIPELINES_WORDS.ended : PIPELINES_WORDS.datasetsUnreadable }, null);
  }
  if (datasetId === null) {
    const view: GovukView =
      datasets.length === 0
        ? { kind: "message", words: PIPELINES_WORDS.noDatasets }
        : { kind: "datasets", datasets: datasets.map((d) => ({ name: d.name, href: pipelineHref(d.id) })) };
    return draw(res, 200, view, null);
  }
  // A dataset that is not one of the unit's is never asked about: the same words for another unit's and one that does not exist.
  const open = datasets.find((d) => d.id === datasetId);
  if (open === undefined) return draw(res, 404, { kind: "message", words: STUDIO_WORDS.switchRefused }, null);
  const datasetName = open.name;
  // dfl 004 (trial 90, leaf14): the step bar's statuses are the shared frame's, read as the person for this dataset of their unit, as
  // every other Load data page reads them (`loadFrame`); the page keeps its own refusals above, so the frame is asked only of a dataset
  // already found in the unit's list (`pipeline-editor-frame.test.ts` DF2, DF3).
  const frame = await loadFrame(req, res, { path: PIPELINES_PATH, place: "pipelines", dataset: datasetId });
  if (frame === "sent") return;
  if (frame.nav !== undefined && frame.nav !== null) res.locals["pipelineNav"] = frame.nav;
  // dfl 021: the editor's intro above the tabs, as the prototype's: the dataset's state in one line, from the same frame's read.
  if (frame.strip !== null && frame.strip !== undefined) res.locals["pipelineState"] = stateLine(frame.strip, frame.typesMapped);
  // The frame's own read of the pipelines, where it made one and it was a list, is the page's (one read, not two); else the page asks.
  const registry: Answer =
    frame.registry !== null && frame.registry.status === 200 && frame.registry.list !== undefined
      ? { status: 200, json: frame.registry.list }
      : await readAs(conduit, v1("datasets", datasetId, "ingest", "recipe-registry"));
  const outcome = await outcomeOf({ conduit, datasetId, datasetName }, registry, asked);
  if (outcome.kind === "refused") return notFound(res);
  if (outcome.kind === "ended") return draw(res, 401, { kind: "message", words: PIPELINES_WORDS.ended }, datasetId, datasetName);
  // izi 052 (p49 to p52; the prototype's Pipeline editor): the editor opens on a pipeline's steps, the first by name, as the prototype's does; the table of
  // them is `&view=list`, the pipeline's own "All pipelines of this dataset" link. A dataset with none draws its page.
  // dfl 006 (the owner, 15 December: the editor is critical): a draft, which the Conduit would let the person save, opens in the editor
  // with the canvas editing (Expert, named by the menu, not kept as their choice), at the page's top so the canvas is ahead of the
  // keyboard (not `#editor`, past it: PC22m); any other opens its read-only page, saying why.
  if (outcome.kind === "list" && !posted && q["view"] !== "list" && outcome.rows[0] !== undefined) {
    // dfl 009: the first draft, which the person can edit, before any deployed one (trial 92: the leaf landed on a deployed pipeline
    // while drafts existed); with no draft, the first pipeline, read-only, offering Reopen for editing.
    const first = outcome.rows.find((r) => r.status === STATUS_WORDS["draft"]) ?? outcome.rows[0];
    return void res.redirect(303, first.status === STATUS_WORDS["draft"] ? `${first.href}&view=edit&mode=expert&from=menu` : first.href);
  }
  // The leaf with no pipeline to open says so, as the prototype does, with its way to the dataset map (the table's own page keeps its words).
  if (outcome.kind === "empty" && !posted && q["view"] !== "list") return draw(res, 200, { kind: "empty", noneOpen: `/studio/dataset-map?${new URLSearchParams({ dataset: datasetId }).toString()}` }, datasetId, datasetName);
  // A drawer asked for (slice IS4b) says a pipeline that could not be read in an alert.
  // The Map step's address names its item or link (`&view=map&item=<ref>`, slice IS4m1a): that is the editor's, not a drawer.
  const chosen = asked === null ? null : q["view"] === "map" ? null : chosenOf(q);
  if (outcome.kind === "unreadable") {
    const words = asked === null ? PIPELINES_WORDS.listUnreadable : PIPELINES_WORDS.oneUnreadable;
    return draw(res, 502, chosen === null ? { kind: "message", words } : { kind: "message", words, alert: true }, datasetId, datasetName);
  }
  if (outcome.kind !== "pipeline") return draw(res, 200, outcome, datasetId, datasetName);
  // A drawer asked for reads the pipeline as a whole: an answer missing a field a pipeline must have is said, never drawn (rule 2).
  if (chosen !== null && !isWholePipeline(outcome.body)) return draw(res, 502, { kind: "message", words: DRAWER_WORDS.unreadable, alert: true }, datasetId, datasetName);
  const pipelineId = (asked as { id: string }).id;
  const where = { datasetId, pipelineId, datasetName, loadRulesPath: pagePathOf(req, "studio-checks"), sourcesPath: pagePathOf(req, "studio-sources"), preview: q["view"] === "preview" };
  const view = govukPipeline(outcome, chosen, where);
  const status = (outcome.body as Record<string, unknown>)["status"];
  // The editor (slice IS4c1): drawn only where the Conduit would let the person save; a form carrying a working copy is always
  // taken, so that a forged save is sent and its refusal said, never guessed.
  if ((q["view"] === "edit" || q["view"] === "map") && chosen === null) {
    if (!posted && !may(status)) {
      view.editWords = EDIT_WORDS.deployed;
      return draw(res, 200, view, datasetId, datasetName);
    }
    const here = pipelineHref(datasetId, pipelineId);
    const recipe = outcome.body as Record<string, unknown>;
    const answer = await editorPage(
      req,
      { conduit, datasetId, pipelineId, body: recipe, name: outcome.pipeline.name, here, datasetName, mapAsked: mapAsked(q), sourcesPath: where.sourcesPath, loadRulesPath: where.loadRulesPath },
      posted,
    );
    if (answer.kind === "tampered") return draw(res, 400, { kind: "message", words: EDIT_WORDS.tampered, alert: true }, datasetId, datasetName);
    if (answer.kind === "saved") return void res.redirect(303, answer.location);
    view.editor = answer.view;
    // In the editor the canvas is the working copy's (slice IS4g2a), not the stored pipeline's.
    view.canvas = answer.view.canvas;
    return draw(res, answer.status, view, datasetId, datasetName);
  }
  // Test, Deploy, or Deploy and run now (slice IS4e): the Test and Deploy pages' own action, its outcome on the pipeline's page.
  if (posted && q["view"] === "actions") {
    const outcome = await runAction(conduit, datasetId, pipelineId, (req.body as Record<string, unknown>)["action"] as Action);
    view.actionOutcome = outcome;
    return draw(res, outcome.kind === "report" ? 200 : outcome.status, view, datasetId, datasetName);
  }
  if (q["saved"] === "1" && q["view"] === undefined) view.savedBanner = EDIT_WORDS.saved;
  // *Build the next pipeline for me* (sol 020): what it did, once, and each binding it applied, as the person's own, to change or remove.
  const stepBuilt = req.session.stepBuilt;
  if (stepBuilt !== undefined && stepBuilt.datasetId === datasetId && stepBuilt.pipelineId === pipelineId && q["view"] === undefined) {
    delete req.session.stepBuilt;
    const here = pipelineHref(datasetId, pipelineId);
    view.built = {
      title: STEP_GUIDE_WORDS.builtTitle,
      words: stepBuilt.words,
      heading: STEP_GUIDE_WORDS.appliedHeading,
      lede: STEP_GUIDE_WORDS.appliedLede,
      head: [{ text: "Field" }, { text: "Column" }, { text: "Adapter and match" }, { text: "Action", hidden: true }],
      rows: stepBuilt.applied.map((a) => [
        { text: a.field },
        { text: a.column },
        { text: `${a.adapter} (${Math.round(a.rate * 100)}%)` },
        { actions: [{ text: "Change or remove", href: `${here}&view=map&item=${encodeURIComponent(a.ref)}`, hiddenText: ` the binding of ${a.field}` }] },
      ]),
    };
  }
  // The finish rule (slice IS4c3; ADR-140 Amendment 23 point 4), said on the pipeline's own page too.
  view.writesNothing = !writesSomething(templateIn(outcome.body as Record<string, unknown>));
  if (may(status)) view.editHref = `${pipelineHref(datasetId, pipelineId)}&view=edit#editor`;
  else view.readOnlyWhy = PIPELINES_WORDS.onlyDraft(STATUS_WORDS[String(status)] ?? String(status));
  // dfl 009: a deployed pipeline, or one that needs attention, offers Reopen for editing here, saying what it does; it lands in the
  // editor. The Conduit decides whether the person may (the Deploy page's own action, `publish.ts`; PB25).
  if (status === "published" || status === "flagged") view.reopen = { why: PIPELINES_WORDS.reopenWhy, button: PIPELINES_WORDS.reopen };
  // The definition (slice IS4d): read, or saved and then read again; a refused save keeps what was typed.
  if (q["view"] === "definition" && chosen === null) {
    const recipe = outcome.body as Record<string, unknown>;
    const at = {
      datasetId,
      pipelineId,
      name: outcome.pipeline.name,
      version: String(recipe["version"] ?? ""),
      status: recipe["status"],
    };
    if (posted) {
      const form = req.body as Record<string, unknown>;
      const text = typeof form["text"] === "string" ? form["text"] : "";
      const base = typeof form["base"] === "string" ? form["base"] : undefined;
      const problems = await saveDefinition(conduit, { datasetId, pipelineId }, text, base);
      if (problems === null) return void res.redirect(303, `${pipelineHref(datasetId, pipelineId)}&view=definition&saved=1#definition`);
      view.definition = await definitionOf(conduit, at, { saved: false, typed: text, problems, ...(base === undefined ? {} : { base }) });
      return draw(res, 422, view, datasetId, datasetName);
    }
    view.definition = await definitionOf(conduit, at, { saved: q["saved"] === "1" });
  }
  // The drawer's Preview (slice PV1): asked of the Conduit only once the drawer is drawn, so only for a step, item or link it holds.
  if (where.preview && view.drawer !== null && chosen) view.preview = await previewOf(conduit, { datasetId, pipelineId }, outcome.body as Record<string, unknown>, chosen);
  draw(res, 200, view, datasetId, datasetName);
}

/** The GOV.UK tree's pipeline: each step a link to its drawer, what the pipeline makes, and the chosen one's drawer (slice IS4b). */
function govukPipeline(
  outcome: Extract<Outcome, { kind: "pipeline" }>,
  chosen: Chosen | null | undefined,
  at: { datasetId: string; pipelineId: string; datasetName: string; loadRulesPath: string | undefined; preview: boolean },
): GovukPipeline {
  const here = pipelineHref(at.datasetId, at.pipelineId);
  const steps = (outcome.pipeline.drawing?.steps ?? []).map((step) => ({
    ...step,
    // A step whose id is not one plain name cannot be asked for again by its address, so it links to its own place, as IS4a's did.
    href: identifier(step.id) === undefined ? `#step-${step.number}` : `${here}&step=${encodeURIComponent(step.id)}#drawer`,
    current: chosen?.at === "step" && chosen.id === step.id,
  }));
  const made = madeThings(outcome.body, here, chosen ?? null);
  // The canvas (slice IS4g1), from the same read: the chosen step, item or link is outlined.
  const chosenKey = chosen === null || chosen === undefined ? null : chosen.at === "step" ? `step:${chosen.id}` : `${chosen.at}:${chosen.n}`;
  const body = outcome.body;
  const canvas = typeof body === "object" && body !== null ? canvasOf(body as Record<string, unknown>, { here, datasetName: at.datasetName, chosen: chosenKey }) : null;
  const view: GovukPipeline = { kind: "pipeline", pipeline: outcome.pipeline, steps, made, drawer: null, notice: null, previewAsked: at.preview, preview: null, definition: null, definitionHref: `${here}&view=definition#definition`, pipelineId: at.pipelineId, backHref: here, editor: null, editWords: null, editHref: null, savedBanner: null, built: null, writesNothing: false, actionOutcome: null, canvas };
  if (chosen === null) return view;
  const stepAnchor = (id: string): string => `step-${steps.find((s) => s.id === id)?.number ?? ""}`;
  const drawer =
    chosen === undefined || !isWholePipeline(outcome.body)
      ? null
      : drawerOf(outcome.body, chosen, {
          pipelineHref: here,
          datasetName: at.datasetName,
          loadRulesHref:
            at.loadRulesPath === undefined ? undefined : `${at.loadRulesPath}?${new URLSearchParams({ dataset: at.datasetId, pipeline: at.pipelineId }).toString()}`,
          anchor: chosen.at === "step" ? stepAnchor(chosen.id) : `${chosen.at}-${chosen.n}`,
        });
  // One notice for every reason a drawer is not drawn: a step, item or link the pipeline does not hold, or an address naming none.
  return drawer === null ? { ...view, notice: DRAWER_WORDS.notInPipeline } : { ...view, drawer };
}

/**
 * The canvas's own address (slice IS4g2c; `FUNCTIONS.yaml` `studio-pipeline-canvas`): two rows may not share a route, and the
 * canvas is the editor's, so this page reads nothing and sends the person on to the pipeline's editor, where every check is the
 * editor's own. A dataset or a pipeline that is not one plain name goes to the Pipelines page.
 */
function canvasAddress(req: Request, res: Response): void {
  const q = req.query as Record<string, unknown>;
  const datasetId = identifier(q["dataset"]);
  const pipelineId = identifier(q["pipeline"]);
  if (datasetId === undefined) return void res.redirect(303, PAGE.path);
  if (pipelineId === undefined) return void res.redirect(303, `${PAGE.path}?${new URLSearchParams({ dataset: datasetId }).toString()}`);
  res.redirect(303, `${pipelineHref(datasetId, pipelineId)}&view=edit#editor`);
}
/**
 * The Map step's own address (slice IS4m2b; `FUNCTIONS.yaml` `studio-map-step`), as the canvas's: two rows may not share a route,
 * so this page reads nothing and sends the person on to the pipeline's Map step (`&item=<ref>` or `&link=<n>`), or its editor.
 */
function previewAddress(req: Request, res: Response): void {
  const q = req.query as Record<string, unknown>;
  const datasetId = identifier(q["dataset"]);
  const pipelineId = identifier(q["pipeline"]);
  if (datasetId === undefined) return void res.redirect(303, PAGE.path);
  if (pipelineId === undefined) return void res.redirect(303, `${PAGE.path}?${new URLSearchParams({ dataset: datasetId }).toString()}`);
  const step = identifier(q["step"]);
  const n = (key: string): string | undefined => (typeof q[key] === "string" && /^\d{1,3}$/.test(q[key] as string) ? (q[key] as string) : undefined);
  const which = step !== undefined ? `&step=${encodeURIComponent(step)}` : n("item") !== undefined ? `&item=${n("item")}` : n("link") !== undefined ? `&link=${n("link")}` : null;
  res.redirect(303, which === null ? pipelineHref(datasetId, pipelineId) : `${pipelineHref(datasetId, pipelineId)}${which}&view=preview#drawer`);
}
/** The preview's own address (slice PV2; `FUNCTIONS.yaml` `studio-preview`), as the canvas's and the Map step's: it reads nothing. */
export const studioPreviewGovuk: PageModule = {
  id: "studio-preview",
  path: "/studio/pipelines/preview",
  methods: ["GET"],
  trees: ["govuk"],
  handler: previewAddress,
};

function mapAddress(req: Request, res: Response): void {
  const q = req.query as Record<string, unknown>;
  const datasetId = identifier(q["dataset"]);
  const pipelineId = identifier(q["pipeline"]);
  if (datasetId === undefined) return void res.redirect(303, PAGE.path);
  // Hand-off 030 (p51): Data mappings with a dataset and no pipeline is the Dataset map, the prototype's first tab of the step.
  if (pipelineId === undefined) return void res.redirect(303, `/studio/dataset-map?${new URLSearchParams({ dataset: datasetId }).toString()}`);
  const item = identifier(q["item"]);
  const link = typeof q["link"] === "string" && /^\d{1,3}$/.test(q["link"]) ? q["link"] : undefined;
  if (item !== undefined) return void res.redirect(303, `${pipelineHref(datasetId, pipelineId)}&view=map&item=${encodeURIComponent(item)}#map`);
  if (link !== undefined) return void res.redirect(303, `${pipelineHref(datasetId, pipelineId)}&view=map&link=${link}#map`);
  res.redirect(303, `${pipelineHref(datasetId, pipelineId)}&view=edit#editor`);
}
export const studioMapStepGovuk: PageModule = {
  id: "studio-map-step",
  path: "/studio/pipelines/map",
  methods: ["GET"],
  trees: ["govuk"],
  // No place of its own, as the canvas's address: it sends the person on to the Pipelines place's Map step.
  handler: mapAddress,
};

export const studioPipelineCanvasGovuk: PageModule = {
  id: "studio-pipeline-canvas",
  path: "/studio/pipelines/canvas",
  methods: ["GET"],
  trees: ["govuk"],
  // No place of its own: a place is one page, and this address only sends the person on to the Pipelines place's editor.
  handler: canvasAddress,
};

// The GOV.UK tree's page takes the definition's save by POST too (slice IS4d); the Default tree's stays GET alone.
export const studioPipelinesGovuk: PageModule = { ...PAGE, methods: ["GET", "POST"], formBytes: MAX_FORM_BYTES, trees: ["govuk"], place: { area: "studio", id: "pipelines" }, handler: govukPipelinesGet };
