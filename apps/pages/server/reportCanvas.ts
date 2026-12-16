/**
 * Reports › Reports, the report canvas, a page of the GOV.UK tree (FS6, FC12; the owner's rulings R99 and R100; the final prototype's
 * `reports` screen's Reports tab and its `reportcanvas` screen), drawn on the server and whole without a script. The prototype drags
 * blocks onto a grid; here every drag is a button or a form (R99: "every action also has a button"), and the grid is drawn as the
 * blocks' order, top to bottom.
 *
 *   GET  /reports/canvas?case=…                        the case's reports, View and, for an editor, Edit; Create a new report
 *   GET  /reports/canvas?case=…&report=…[&edit=1]      one report read, each block's figures as this reader is shown them; with `edit`,
 *                                                       its forms for an editor: Add a block, Move up, Move down, Remove, Tidy, Publish
 *   POST /reports/canvas?case=…[&report=…]             one form (`action`), one call, then a 303 back to the report, said once
 *
 * It reads through the same door a script's call takes (`conduit.ts`), as the person, and adds no access rule (decision 5): the routes
 * ask `investigate` and a Viewer's level to read a draft, and `record_assessment` and an Editor's to change one. Forms are drawn for a
 * holder of both (`dossiers.ts`'s `offers`, as the route asks); a change posted by anyone else is the route's refusal, said. A refusal
 * for want of a right says the right (REQ-044); a report not in the case is the unknown path's page (rule 3); a failure or a body the
 * strict reader cannot read is "could not be read" (502), never an empty report (rule 2).
 */
import type { Request, Response } from "express";

import { SessionEnded } from "./accessToken.js";
import { ConduitUnreachable, conduitFor, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { offers } from "./dossiers.js";
import { CANVAS_ZOOM_CONTROL_WORDS } from "./views/canvasZoomWords.js";
import { placesFor, rightsOf } from "./views/reportsNav.js";
import type { PageModule } from "./pages.js";
import { identifier } from "./plainName.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { CANVAS_PATH, CANVAS_WORDS, VIEW_CHOICES, canvasHref, dossiersOf, reportHref, reportOf, reportsOf } from "./views/reportCanvasWords.js";
import type { Said } from "./views/reportCanvasWords.js";
import { RIGHT_HELP } from "./views/reportsNav.js";
import { RIGHT_NEEDED_WORDS, rightNeeded, rightRequired } from "./views/rightNeededWords.js";

declare module "express-session" {
  interface SessionData {
    /** The canvas's last change done, for the report it was done to: said once, then forgotten. */
    canvasSaid?: { reportId: string; said: Said };
  }
}

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

const W = CANVAS_WORDS;
const plain = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

function draw(res: Response, status: number, view: Record<string, unknown>, title: string = W.title, extra: Record<string, unknown> = {}): void {
  res.status(status).render("report-canvas", { title, page: "report-canvas", words: W, zoomWords: CANVAS_ZOOM_CONTROL_WORDS, viewChoices: VIEW_CHOICES, view, ...extra });
}

const rightPage = (res: Response, right: string, doing: string): void =>
  draw(res, 403, { kind: "right", title: RIGHT_NEEDED_WORDS.title, needed: rightNeeded(right, doing, RIGHT_HELP) }, RIGHT_NEEDED_WORDS.title);

async function ask(conduit: Conduit, path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", json?: unknown): Promise<Reply | undefined> {
  try {
    return await conduit({ path, method, ...(json === undefined ? {} : { json }) });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

async function conduitAs(req: Request, res: Response): Promise<Conduit | undefined> {
  const settings = req.app.locals["studio"] as Settings;
  const auth = req.session.auth;
  if (!auth || !settings.forward) {
    draw(res, 503, { kind: "unreadable" });
    return undefined;
  }
  try {
    return await conduitFor(settings.forward, auth, settings.log);
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: report canvas: the person's access could not be prepared (502)");
    draw(res, 502, { kind: "unreadable" });
    return undefined;
  }
}

/** A read the page cannot do without; `undefined` when the page has answered in its place. */
async function read(res: Response, conduit: Conduit, path: string): Promise<unknown> {
  const reply = await ask(conduit, path);
  if (reply === undefined || reply.status >= 500) return draw(res, 502, { kind: "unreadable" });
  if (reply.status === 401) return draw(res, 401, { kind: "ended" });
  const right = rightRequired(reply.status, reply.json);
  if (right !== undefined) return rightPage(res, right, W.rightDoing);
  if (reply.status >= 400) return notFound(res);
  if (reply.status !== 200) return draw(res, 502, { kind: "unreadable" });
  return reply.json ?? null;
}

interface Where {
  caseId: string;
  reportId: string | undefined;
  edit: boolean;
}

function whereOf(req: Request): Where | undefined {
  const caseId = req.query["case"];
  const reportId = req.query["report"];
  const known = new Set(["case", "report", "edit"]);
  if (!plain(caseId) || Object.keys(req.query).some((k) => !known.has(k))) return undefined;
  if (reportId !== undefined && !plain(reportId)) return undefined;
  return { caseId, reportId: reportId as string | undefined, edit: req.query["edit"] === "1" };
}

async function canvasGet(
  req: Request, res: Response, problem?: { status: number; field: string; text: string; typed: Record<string, string> },
  force: { edit?: boolean } = {},
): Promise<void> {
  const found = whereOf(req);
  if (found === undefined) return notFound(res);
  // A problem redraws the form it came from (Express's query cannot be changed, so the caller says which).
  const where = { ...found, edit: found.edit || force.edit === true };
  const conduit = await conduitAs(req, res);
  if (conduit === undefined) return;
  if (where.reportId === undefined) {
    const body = await read(res, conduit, v1("investigations", where.caseId, "canvas-reports"));
    if (body === undefined) return;
    const list = reportsOf(body);
    if (list === undefined) return draw(res, 502, { kind: "unreadable" });
    const mayChange = (await offers(conduit, where.caseId)).change;
    // FC12's tab row (relay 14:41, Q-F2): this list is the Reports leaf, current; the rest by the pages served and the reader's rights.
    const rightsRead = await ask(conduit, v1("me", "rights"));
    const rights = rightsRead?.status === 200 ? rightsOf(rightsRead.json) : undefined;
    const served = (req.app.locals["pagePaths"] as ReadonlySet<string> | undefined) ?? new Set<string>();
    return draw(res, 200, {
      kind: "list", places: placesFor(served, rights, where.caseId, "canvas"), mayChange, createAction: canvasHref(where.caseId), problem,
      rows: list.map((r) => ({ ...r, href: reportHref(where.caseId, r.id), editHref: reportHref(where.caseId, r.id, "&edit=1") })),
    });
  }
  const body = await read(res, conduit, v1("investigations", where.caseId, "canvas-reports", where.reportId));
  if (body === undefined) return;
  const report = reportOf(body);
  if (report === undefined) return draw(res, 502, { kind: "unreadable" });
  // Edit is offered on a read to one who may change the report (the prototype's read view: an Edit button for an analyst, none for a Viewer).
  const offered = (await offers(conduit, where.caseId)).change;
  const mayChange = where.edit && offered;
  const done = req.session.canvasSaid;
  delete req.session.canvasSaid;
  const said = done !== undefined && done.reportId === report.id && problem === undefined ? W.said[done.said] : undefined;
  // Cite in a dossier (the plan's group 6 row): the dossiers this reader may read, by the same read the Trends page's Cite makes; an editor only.
  let dossiers: { id: string; title: string }[] | undefined;
  if (mayChange) {
    const read = await ask(conduit, v1("investigations", where.caseId, "dossiers"));
    dossiers = read?.status === 200 ? dossiersOf(read.json) : undefined;
  }
  draw(res, problem?.status ?? 200, {
    kind: "report", report, mayChange, offered, dossiers, viewChoices: VIEW_CHOICES, action: reportHref(where.caseId, report.id),
    editHref: reportHref(where.caseId, report.id, "&edit=1"), doneHref: reportHref(where.caseId, report.id), toList: canvasHref(where.caseId),
    problem, typed: problem?.typed ?? {},
  }, report.title, { said });
}

interface Call {
  method: "POST" | "PUT" | "DELETE";
  path: string;
  json?: unknown;
  said: Said;
  field: string;
}

const field = (body: Record<string, unknown>, name: string): string => (typeof body[name] === "string" ? (body[name] as string) : "");

/** The form's one call, or a problem said at its field (nothing sent), or `undefined` for a form that is not the page's. */
function callOf(where: Where, body: Record<string, unknown>): Call | { field: string; text: string } | undefined {
  const base = v1("investigations", where.caseId, "canvas-reports");
  const action = field(body, "action");
  if (action === "create") {
    // Create a new report (the prototype's one button): an untitled report at once, its title changed on the page it opens.
    return { method: "POST", path: base, json: { title: W.untitled }, said: "started", field: "main-content" };
  }
  if (where.reportId === undefined) return undefined;
  const one = `${base}/${encodeURIComponent(where.reportId)}`;
  const block = field(body, "block");
  if (action === "title") {
    const title = field(body, "title").trim();
    return title === "" ? { field: "title", text: W.titleMissing } : { method: "PUT", path: `${one}/title`, json: { title }, said: "titled", field: "title" };
  }
  if (action === "add") {
    const source = field(body, "source");
    const kind = field(body, "kind").trim();
    const view = field(body, "view");
    if (source === "dossier") {
      const dossier = field(body, "dossier");
      if (dossier === "") return { field: "dossier", text: W.dossierMissing };
      if (!plain(dossier)) return undefined;
      return { method: "POST", path: `${one}/blocks`, said: "added", field: "dossier", json: { source: "dossier", kind: dossier, view: "summary" } };
    }
    if (source !== "event" && source !== "item") return undefined;
    if (kind === "") return { field: "kind", text: W.kindMissing };
    if (!VIEW_CHOICES[source].some((v) => v.value === view)) return { field: "view", text: W.viewNotFor(source) };
    const optional = (name: string): string | null => (field(body, name).trim() === "" ? null : field(body, name).trim());
    return { method: "POST", path: `${one}/blocks`, said: "added", field: "kind",
      json: { source, kind, view, property: optional("property"), date_from: optional("date_from"), date_to: optional("date_to") } };
  }
  if (action === "move" && plain(block)) {
    // Move up and Move down (R99): the route changes the block's place with the one before or after it in reading order, in one version.
    const direction = field(body, "direction");
    if (direction !== "up" && direction !== "down") return undefined;
    return { method: "POST", path: `${one}/blocks/${encodeURIComponent(block)}/order`, json: { direction }, said: "moved", field: "main-content" };
  }
  if (action === "change" && plain(block)) {
    // How a block shows (the prototype's Change): its view, the property of a breakdown and the dates, on the route's own change call.
    const source = field(body, "source");
    const view = field(body, "view");
    if (source !== "event" && source !== "item") return undefined;
    const at = `change-view-${block}`;
    if (!VIEW_CHOICES[source].some((v) => v.value === view)) return { field: at, text: W.viewNotFor(source) };
    const optional = (name: string): string | null => (field(body, name).trim() === "" ? null : field(body, name).trim());
    return { method: "PUT", path: `${one}/blocks/${encodeURIComponent(block)}`, said: "changed", field: at,
      json: { view, property: optional("property"), date_from: optional("date_from"), date_to: optional("date_to") } };
  }
  if (action === "place" && plain(block)) {
    // Place (R99, the prototype's drag and resize): the block's column, row, width and height on the twelve-column grid, whole numbers the
    // route's own limits bound; a number outside them is said at its field and nothing is sent (REQ-008).
    const limits = { x: [0, 11], y: [0, 999], w: [1, 12], h: [1, 12] } as const;
    const place: Record<string, number> = {};
    for (const name of ["x", "y", "w", "h"] as const) {
      const text = field(body, name).trim();
      const n = /^\d{1,4}$/.test(text) ? Number(text) : Number.NaN;
      const [lo, hi] = limits[name];
      if (!(n >= lo && n <= hi)) return { field: "place-" + name + "-" + block, text: W.placeOutside(name, lo, hi) };
      place[name] = n;
    }
    if ((place["x"] as number) + (place["w"] as number) > 12) return { field: "place-w-" + block, text: W.placeWide };
    return { method: "PUT", path: one + "/blocks/" + encodeURIComponent(block) + "/place", json: place, said: "placed", field: "place-x-" + block };
  }
  if (action === "remove" && plain(block)) return { method: "DELETE", path: `${one}/blocks/${encodeURIComponent(block)}`, said: "removed", field: "main-content" };
  if (action === "tidy") return { method: "POST", path: `${one}/tidy`, said: "tidied", field: "main-content" };
  if (action === "publish") return { method: "POST", path: `${one}/publish`, said: "published", field: "main-content" };
  return undefined;
}

/**
 * Cite in a dossier, for a block that is a query underneath (`citeable`): the block is read from the report as this person is shown it (never from
 * the form), its pattern saved as a result of the case (`POST …/results`, the Conduit running it as the person), and that result cited in the
 * chosen dossier (`POST …/dossiers/{d}/results`): the two calls the Trends page's Cite makes. A save that is not cited stays a saved result of
 * the case, which the Dossiers page lists; nothing is lost.
 */
async function citeBlock(req: Request, res: Response, where: Where, body: Record<string, unknown>): Promise<void> {
  const block = field(body, "block");
  const dossier = field(body, "dossier");
  const side = field(body, "side");
  if (where.reportId === undefined || !plain(block)) return notFound(res);
  const typed = { [`cite-dossier-${block}`]: dossier };
  if (dossier === "") return canvasGet(req, res, { status: 400, field: `cite-dossier-${block}`, text: W.dossierMissing, typed }, { edit: true });
  if (!plain(dossier) || (side !== "for" && side !== "against")) return notFound(res);
  const conduit = await conduitAs(req, res);
  if (conduit === undefined) return;
  const read = await ask(conduit, v1("investigations", where.caseId, "canvas-reports", where.reportId));
  if (read === undefined || read.status >= 500) return draw(res, 502, { kind: "write-failed" });
  if (read.status === 401) return draw(res, 401, { kind: "ended" });
  const report = read.status === 200 ? reportOf(read.json) : undefined;
  if (read.status !== 200 || report === undefined) return notFound(res);
  const found = report.blocks.find((b) => b.id === block);
  // A block that is not on the report, or is not a query underneath, is the one not-found page: the page offers no link for it.
  if (found === undefined || !found.citeable) return notFound(res);
  let sent = await ask(conduit, v1("investigations", where.caseId, "results"), "POST",
    { kind: "query", title: found.title, query: { nodes: [{ var: "n", entity_type: found.kind }], edges: [], limit: 1000 } });
  if (sent !== undefined && sent.status === 201) {
    const resultId = typeof sent.json === "object" && sent.json !== null ? (sent.json as Record<string, unknown>)["id"] : undefined;
    if (!plain(resultId)) return draw(res, 502, { kind: "unreadable" });
    sent = await ask(conduit, v1("investigations", where.caseId, "dossiers", dossier, "results"), "POST", { result_id: resultId, side, comment: "" });
    if (sent !== undefined && sent.status === 201) {
      req.session.dossiersDone = { caseId: where.caseId, done: "resultCited" };
      return res.redirect(303, `/cases/dossiers?case=${encodeURIComponent(where.caseId)}&dossier=${encodeURIComponent(dossier)}`);
    }
  }
  if (sent === undefined || sent.status >= 500) return draw(res, 502, { kind: "write-failed" });
  if (sent.status === 401) return draw(res, 401, { kind: "ended" });
  const right = rightRequired(sent.status, sent.json);
  if (right !== undefined) return rightPage(res, right, W.changeDoing);
  if (sent.status === 403) return draw(res, 403, { kind: "cannot" });
  return notFound(res);
}

async function canvasPost(req: Request, res: Response): Promise<void> {
  const where = whereOf(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (where === undefined) return notFound(res);
  if (field(body, "action") === "cite") return citeBlock(req, res, where, body);
  const call = callOf(where, body);
  if (call === undefined) return notFound(res);
  const typed = Object.fromEntries([...["title", "kind", "property", "date_from", "date_to"].map((k) => [k, field(body, k)]),
    ...["x", "y", "w", "h"].map((k) => ["place-" + k + "-" + field(body, "block"), field(body, k)])]);
  if (!("method" in call)) {
    return canvasGet(req, res, { status: 400, field: call.field, text: call.text, typed }, { edit: where.reportId !== undefined });
  }
  const conduit = await conduitAs(req, res);
  if (conduit === undefined) return;
  const reply = await ask(conduit, call.path, call.method, call.json);
  if (reply === undefined || reply.status >= 500) return draw(res, 502, { kind: "write-failed" });
  if (reply.status === 401) return draw(res, 401, { kind: "ended" });
  if (reply.status >= 200 && reply.status < 300) {
    const madeId = call.said === "started" && typeof reply.json === "object" && reply.json !== null ? (reply.json as Record<string, unknown>)["id"] : where.reportId;
    if (!plain(madeId)) return draw(res, 502, { kind: "unreadable" });
    req.session.canvasSaid = { reportId: madeId, said: call.said };
    res.redirect(303, reportHref(where.caseId, madeId, "&edit=1"));
    return;
  }
  const right = rightRequired(reply.status, reply.json);
  if (right !== undefined) return rightPage(res, right, W.changeDoing);
  if (reply.status === 403) return draw(res, 403, { kind: "cannot" });
  if (reply.status === 404) return notFound(res);
  const detail = typeof reply.json === "object" && reply.json !== null ? (reply.json as Record<string, unknown>)["detail"] : undefined;
  return canvasGet(req, res, { status: 400, field: call.field, text: typeof detail === "string" ? detail : W.writeFailed, typed },
    { edit: call.said !== "started" });
}

export const reportCanvasPage: PageModule = {
  id: "reports-canvas",
  path: CANVAS_PATH,
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: (req, res, next) => {
    (req.method === "POST" ? canvasPost(req, res) : canvasGet(req, res)).catch(next);
  },
};
