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
import { createOffer, placesFor, rightsOf } from "./views/reportsNav.js";
import type { PageModule } from "./pages.js";
import { identifier } from "./plainName.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { CANVAS_PATH, CANVAS_WORDS, VIEW_CHOICES, canvasHref, dossiersOf, eventCountsOf, itemCountsOf, kindsOf, reportHref, reportOf, reportsOf } from "./views/reportCanvasWords.js";
import type { Said } from "./views/reportCanvasWords.js";
import { RIGHT_HELP } from "./views/reportsNav.js";
import { RIGHT_NEEDED_WORDS, rightNeeded, rightRequired } from "./views/rightNeededWords.js";
import { LIST_PAGE_SIZE, pageAsked } from "./views/listPages.js";

/**
 * A table block's page link (D-204): the report's address, `edit` kept, every other table block's page kept, and this block's set (left
 * out on its first page), as the extra part of `reportHref`.
 */
function tablePages(where: Where, block: string, n: number): string {
  const kept = new URLSearchParams();
  if (where.edit) kept.set("edit", "1");
  for (const [other, page] of Object.entries(where.pages)) if (other !== block) kept.set(`${other}_page`, String(page));
  if (n > 1) kept.set(`${block}_page`, String(n));
  const query = kept.toString();
  return query === "" ? "" : `&${query}`;
}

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

async function ask(
  conduit: Conduit, path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", json?: unknown, query?: Record<string, string | number>,
): Promise<Reply | undefined> {
  try {
    return await conduit({ path, method, ...(json === undefined ? {} : { json }), ...(query === undefined ? {} : { query }) });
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
async function read(res: Response, conduit: Conduit, path: string, query?: Record<string, string | number>): Promise<unknown> {
  const reply = await ask(conduit, path, "GET", undefined, query);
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
  /** D-204 (hand-off 043): each table block's page, by its block's id (`<block>_page`), when past the first. */
  pages: Record<string, number>;
  /** Hand-off 071 item 3: the kind a palette Add chose (`source` and `kind`), or the dossier, for the Add form to open with it. */
  chosen: { source?: "item" | "event"; kind?: string; dossier?: string };
}

function whereOf(req: Request): Where | undefined {
  const caseId = req.query["case"];
  const reportId = req.query["report"];
  const known = new Set(["case", "report", "edit", "source", "kind", "dossier"]);
  const pages: Record<string, number> = {};
  for (const [key, value] of Object.entries(req.query)) {
    if (known.has(key)) continue;
    // A table block's page: a whole number from 1, or the page is one nothing serves (as 042's lists answer it), with nothing asked.
    const block = /^([A-Za-z0-9][A-Za-z0-9._-]*)_page$/.exec(key)?.[1];
    const page = block === undefined || reportId === undefined ? undefined : pageAsked(value);
    if (block === undefined || page === undefined) return undefined;
    if (page > 1) pages[block] = page;
  }
  if (!plain(caseId)) return undefined;
  if (reportId !== undefined && !plain(reportId)) return undefined;
  // A palette Add's choice (hand-off 071 item 3): a source the Add a block form offers, a kind as long as its field takes, a dossier by
  // its id. Anything else is the not-found page, as an unknown address is.
  const { source, kind, dossier } = req.query;
  const chosen: Where["chosen"] = {};
  if (source !== undefined || kind !== undefined) {
    if ((source !== "item" && source !== "event") || typeof kind !== "string" || kind.trim() === "" || kind.length > 100 || reportId === undefined) return undefined;
    chosen.source = source;
    chosen.kind = kind;
  }
  if (dossier !== undefined) {
    if (!plain(dossier) || reportId === undefined) return undefined;
    chosen.dossier = dossier;
  }
  return { caseId, reportId: reportId as string | undefined, edit: req.query["edit"] === "1", pages, chosen };
}

/** Hand-off 090 fix 1: v9's question for one kind (`choose()`): its views in v9's words and order, and, for a kind of item, its properties. */
interface Chooser {
  source: "item" | "event";
  kind: string;
  title: string;
  views: { value: string; text: string }[];
  /** The kind's properties by name, for a breakdown; `undefined` where none are known (the page then takes the property by its name). */
  properties: string[] | undefined;
  /** A kind of event has dates; a kind of item has none (`report_canvas_service`: an item block has no dates). */
  dates: boolean;
  /** The form's address: the page's own, with the kind chosen, so a problem is said on the same question. */
  action: string;
  cancelHref: string;
}

interface PaletteEntry {
  text: string;
  count: number | undefined;
  href: string;
  dialog: string | undefined;
  chooser: Chooser;
}

function chooserOf(source: "item" | "event", kind: string, kinds: { properties: Record<string, string[]> } | undefined, action: string, cancelHref: string): Chooser {
  const known = source === "item" ? kinds?.properties[kind] : undefined;
  return { source, kind, title: W.chooseTitle(kind), views: VIEW_CHOICES[source], properties: known !== undefined && known.length > 0 ? known : undefined,
    dates: source === "event", action, cancelHref };
}

/** D-204: the Conduit's ask for a report's table blocks a page at a time, 100 rows, each block's page past the first by its id. */
const pagesQuery = (where: Where): Record<string, string | number> => ({
  page_size: LIST_PAGE_SIZE,
  ...Object.fromEntries(Object.entries(where.pages).map(([block, page]) => [`${block}_page`, page])),
});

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
      kind: "list", places: placesFor(served, rights, where.caseId, "canvas", await createOffer(conduit, where.caseId)), mayChange, problem,
      rows: list.map((r) => ({ ...r, href: reportHref(where.caseId, r.id), editHref: reportHref(where.caseId, r.id, "&edit=1") })),
    });
  }
  const body = await read(res, conduit, v1("investigations", where.caseId, "canvas-reports", where.reportId), pagesQuery(where));
  if (body === undefined) return;
  const report = reportOf(body, (block, n) => reportHref(where.caseId, where.reportId as string, tablePages(where, block, n)));
  if (report === undefined) return draw(res, 502, { kind: "unreadable" });
  // Edit is offered on a read to one who may change the report (the prototype's read view: an Edit button for an analyst, none for a Viewer).
  const offered = (await offers(conduit, where.caseId)).change;
  const mayChange = where.edit && offered;
  const done = req.session.canvasSaid;
  delete req.session.canvasSaid;
  const said = done !== undefined && done.reportId === report.id && problem === undefined ? W.said[done.said] : undefined;
  // Cite in a dossier (the plan's group 6 row): the dossiers this reader may read, by the same read the Trends page's Cite makes; an editor only.
  let dossiers: { id: string; title: string }[] | undefined;
  // v9's palette (hand-off 071 item 3): the kinds of item and of event, as the deployment's ontology names them; an editor only.
  let kinds: { item: string[]; event: string[]; properties: Record<string, string[]> } | undefined;
  // Hand-off 090 fix 1: v9's counts beside each kind ("Person 8"), the reader's own, by the Conduit's existing reads, and only for one the
  // palette is drawn for: the kinds of item by `…/explore/counts` (the read an item block's Count makes), the kinds of event by the case's
  // events by `edge_type` (`/v1/analytics/histogram`, the case's own events, as an event block's filter). Either unread: no count.
  let counts: { item: Record<string, number>; event: Record<string, number> } | undefined;
  if (mayChange) {
    const [read, ontology, itemCounts, eventCounts] = await Promise.all([
      ask(conduit, v1("investigations", where.caseId, "dossiers")),
      ask(conduit, v1("ontology")),
      ask(conduit, v1("investigations", where.caseId, "explore", "counts")),
      ask(conduit, v1("analytics", "histogram"), "POST", { filter: { investigation_scope: where.caseId }, bucketing: "categorical", field: "edge_type" }),
    ]);
    dossiers = read?.status === 200 ? dossiersOf(read.json) : undefined;
    kinds = ontology?.status === 200 ? kindsOf(ontology.json) : undefined;
    const item = itemCounts?.status === 200 ? itemCountsOf(itemCounts.json) : undefined;
    const event = eventCounts?.status === 200 ? eventCountsOf(eventCounts.json) : undefined;
    counts = item === undefined || event === undefined ? undefined : { item, event };
  }
  const editHere = (extra: string): string => reportHref(where.caseId, report.id, "&edit=1" + extra);
  const chooseHref = (source: "item" | "event", k: string): string => editHere("&source=" + source + "&kind=" + encodeURIComponent(k));
  // What a palette Add chose (an editor only: one without the right is drawn no form at all). A kind chosen is asked v9's question on the
  // page (`#add-a-block`), and the palette's Adds are links to theirs; otherwise each Add opens its question in the library's dialog.
  const chosen = mayChange ? where.chosen : {};
  const choosing = chosen.kind !== undefined && chosen.source !== undefined;
  // v9's palette lists the case's own kinds (a kind with none is not listed), each with its count; with no counts, the deployment's kinds.
  const entries = (source: "item" | "event", names: string[]): PaletteEntry[] => names
    .filter((k) => counts === undefined || (counts[source][k] ?? 0) > 0)
    .map((k, n) => ({ text: k, count: counts?.[source][k], href: chooseHref(source, k) + "#add-a-block", dialog: choosing ? undefined : `pick-${source}-${n}`,
      chooser: chooserOf(source, k, kinds, chooseHref(source, k), editHere("")) }));
  const palette = mayChange ? {
    kinds: kinds === undefined ? undefined : { item: entries("item", kinds.item), event: entries("event", kinds.event) },
    // v9: a dossier's Add puts it on the canvas at once (its own form; Add a dossier below stays for one choosing by its words).
    dossiers: dossiers?.map((d) => ({ text: d.title, id: d.id, href: editHere("&dossier=" + encodeURIComponent(d.id) + "#add-a-dossier") })),
  } : undefined;
  const chooser = choosing ? chooserOf(chosen.source!, chosen.kind!, kinds, chooseHref(chosen.source!, chosen.kind!), editHere("")) : undefined;
  if (problem !== undefined && chooser !== undefined && problem.field === "kind") problem.field = "add-a-block";
  draw(res, problem?.status ?? 200, {
    kind: "report", report, mayChange, offered, dossiers, palette, chosen, chooser, dialogs: mayChange && !choosing && palette?.kinds !== undefined,
    viewChoices: VIEW_CHOICES, action: reportHref(where.caseId, report.id),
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
    // v9's question (hand-off 090): its property is for a breakdown alone, and a breakdown with none is said there, nothing sent.
    const picked = field(body, "picker") === "1";
    if (picked && view === "breakdown" && optional("property") === null) return { field: "property", text: W.breakdownNeedsProperty };
    const property = picked && view !== "breakdown" ? null : optional("property");
    return { method: "POST", path: `${one}/blocks`, said: "added", field: "kind",
      json: { source, kind, view, property, date_from: optional("date_from"), date_to: optional("date_to") } };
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
  const typed = Object.fromEntries([...["title", "kind", "view", "property", "date_from", "date_to"].map((k) => [k, field(body, k)]),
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
