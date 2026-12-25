/**
 * A Conduit for the report canvas's pages (FS6; R99, R100), refusing what the real routes refuse (rule 15): the route table's rights and
 * levels (`services/api/app.py`'s `…/canvas-reports` routes: a draft read with `investigate` at Viewer, changed with
 * `record_assessment` at Editor; `…/published/reports` with `read_reports`), the missing case's 404 for no level, a report not in the
 * case `report_not_found`, a block not on it `block_not_found`, a Move past an end `block_at_end` (409), an empty or over-long title, a block its source cannot show, a breakdown with no property, dates the wrong way round, a 25th block of those the adder is shown, a dossier block naming a dossier the adder may not read or none (one sentence for both) or a place off the grid the route's 422 `report_refused`, a body not the route's FastAPI's 422 with a detail list, an empty reason the dossiers' 422 `invalid_dossier_text`, a
 * version published twice `already_published` (409), a withdrawn one `publication_not_found`.
 *
 * Figures are computed for each reader when read, as `ReportCanvasService` does: an event block counts the calls the reader may see and
 * says `withheld` when any is above them (`any_withheld`); its marking is the highest it counted. The world's people are
 * `dossiersConduit.ts`'s.
 *
 * A dossier block whose dossier the reader may not read (its marking above their clearance, or no such dossier) is hidden as the real
 * service hides it (`ReportCanvasService._shown`; rule 3; the F2/C4 re-clearing's N1 and its review's M1, M2 and S6): left out of the read,
 * not counted in the list or by the 24-block cap, not laid out by Tidy, never the neighbour of a Move, and `block_not_found` to Move,
 * Place, a change and Remove, word for word a block that is not there.
 */
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { CASE, PEOPLE } from "./dossiersConduit.js";
import type { Person } from "./dossiersConduit.js";
import { withParts } from "@ospreyflow/glass-shared";

const RANK = ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"];
const T = (day: number): string => `2026-12-0${day}T10:00:00Z`;
const VIEW_TITLE: Record<string, string> = {
  over_time: "over time, by week", day_hour: "by day and hour", map: "on the map", table: "a table", count: "a count", summary: "a summary",
};

/**
 * What the real route refuses of a block (`services/api/report_canvas.py`'s `VIEWS_OF`, `_checked`, `_title`, `MAX_BLOCKS`; `app.py`'s
 * `ReportBlockBody`, `ReportBlockChange`, `ReportPlaceBody`, `ReportOrderBody`; review S6, rule 15: a double that accepts what the route
 * rejects cannot show a page wrong for it). `report-canvas-double.test.ts` reads each table below from the Conduit's own source.
 */
export const VIEWS_OF: Readonly<Record<string, readonly string[]>> = {
  event: ["count", "table", "breakdown", "over_time", "day_hour", "map"],
  item: ["count", "table", "breakdown"],
  dossier: ["summary"],
};
const ALL_VIEWS = ["count", "table", "breakdown", "over_time", "day_hour", "map", "summary"];
const VIEW_WORDS: Record<string, string> = {
  count: "a count", table: "a table", breakdown: "a breakdown by a property", over_time: "over time", day_hour: "by day and hour", map: "on the map", summary: "a summary",
};
const SOURCE_WORDS: Record<string, string> = { event: "A kind of event", item: "A kind of item", dossier: "A dossier" };
/** The deployment's kinds as `/v1/ontology` names them (synthetic): the report canvas's palette lists them. */
export const ONTOLOGY = { entity_types: ["Person", "Phone number", "Vehicle"], edge_types: ["CALLED", "VISITED"] } as const;
/** Each kind of item's properties, as `/v1/ontology` gives them (`EntityTypeDef.properties`): v9's "Property, for a breakdown" (090). */
export const ONTOLOGY_PROPERTIES: Readonly<Record<string, readonly string[]>> = { Person: ["Wing", "Role"], "Phone number": ["Network"], Vehicle: ["Make"] };
const MAX_BLOCKS = 24;
const MAX_TITLE_CHARS = 200;
const GRID_COLUMNS = 12;
type Problems = { loc: (string | number)[]; msg: string }[];
const isDate = (v: unknown): boolean => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isInt = (v: unknown, lo: number, hi: number): boolean => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** FastAPI's own validation of a body (a 422 whose `detail` is a list), for the body each route takes. */
function bodyProblems(what: "add" | "change" | "place" | "order" | "title" | "reason", body: Record<string, unknown> | undefined): Problems {
  const b = body ?? {};
  const out: Problems = [];
  const bad = (field: string, msg: string): void => void out.push({ loc: ["body", field], msg });
  const optionalText = (field: string): void => { if (b[field] !== undefined && b[field] !== null && typeof b[field] !== "string") bad(field, "Input should be a valid string"); };
  const optionalDate = (field: string): void => { if (b[field] !== undefined && b[field] !== null && !isDate(b[field])) bad(field, "Input should be a valid date or datetime"); };
  if (what === "add") {
    if (!["item", "event", "dossier"].includes(b["source"] as string)) bad("source", "Input should be 'item', 'event' or 'dossier'");
    if (typeof b["kind"] !== "string") bad("kind", "Field required");
    if (!ALL_VIEWS.includes(b["view"] as string)) bad("view", "Input should be a view the route names");
  }
  if (what === "change") {
    optionalText("kind");
    if (b["view"] !== undefined && b["view"] !== null && !ALL_VIEWS.includes(b["view"] as string)) bad("view", "Input should be a view the route names");
  }
  if (what === "add" || what === "change") { optionalText("property"); optionalDate("date_from"); optionalDate("date_to"); }
  if (what === "place") {
    for (const [field, lo, hi] of [["x", 0, 11], ["y", 0, 999], ["w", 1, 12], ["h", 1, 24]] as const) if (!isInt(b[field], lo, hi)) bad(field, `Input should be an integer from ${lo} to ${hi}`);
  }
  if (what === "order" && b["direction"] !== "up" && b["direction"] !== "down") bad("direction", "Input should be 'up' or 'down'");
  if (what === "title" && typeof b["title"] !== "string") bad("title", "Field required");
  if (what === "reason" && typeof b["reason"] !== "string") bad("reason", "Field required");
  return out;
}

/** `report_canvas._title`: trimmed, not empty, at most 200 characters; the sentence when it is refused. */
function titleRefusal(title: string): string | undefined {
  const cleaned = title.trim();
  if (cleaned === "") return "A title cannot be empty.";
  return cleaned.length > MAX_TITLE_CHARS ? `A title can be at most ${MAX_TITLE_CHARS} characters.` : undefined;
}

/** `report_canvas._checked`: the sentence the route refuses a block with, or `undefined` when it holds. */
function blockRefusal(b: { source: string; view: string; property: string | null; date_from: string | null; date_to: string | null; x: number; y: number; w: number; h: number }): string | undefined {
  if (!(VIEWS_OF[b.source] ?? []).includes(b.view)) return `${SOURCE_WORDS[b.source]} cannot be shown ${VIEW_WORDS[b.view]}.`;
  if (b.view === "breakdown" && (b.property ?? "").trim() === "") return "A breakdown needs the property it counts by.";
  if (!(0 <= b.x && 1 <= b.w && b.x + b.w <= GRID_COLUMNS)) return "A block must sit on the twelve-column grid.";
  if (!(0 <= b.y && 1 <= b.h && b.h <= GRID_COLUMNS)) return "A block must sit on the twelve-column grid.";
  if (b.date_from && b.date_to && b.date_from > b.date_to) return "The dates are the wrong way round.";
  return undefined;
}

/** `report_canvas.tidied`: the blocks the person is shown (`shown`, their ids), in their order, two to a row, each half the width and four
 * high; a block they are not shown keeps its place (the re-clearing's N1). */
export function tidied(blocks: CanvasBlock[], shown: ReadonlySet<string>): CanvasBlock[] {
  const half = GRID_COLUMNS / 2;
  let n = 0;
  return blocks.map((b) => {
    if (!shown.has(b.id)) return b;
    const at = n++;
    return { ...b, x: (at % 2) * half, y: Math.floor(at / 2) * 4, w: half, h: 4 };
  });
}

/** `report_canvas.NO_SUCH_DOSSIER`: the one answer to a dossier block naming a dossier the adder may not read, or none. */
export const NO_SUCH_DOSSIER = "That dossier is not in this case.";

export interface CanvasBlock {
  id: string;
  source: "item" | "event" | "dossier";
  kind: string;
  view: string;
  property: string | null;
  date_from: string | null;
  date_to: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasVersion {
  version: number;
  made_by: string;
  made_at: string;
  title: string;
  blocks: CanvasBlock[];
}

export interface CanvasReport {
  id: string;
  started_by: string;
  versions: CanvasVersion[];
  /** Made by an import of a file (the Conduit's `ReportSummary.brought_in`). */
  broughtIn?: boolean;
  /** Live publications, by version. */
  published: number[];
  /** When each version was published, where a test needs the order (newest first, as the store sends); the 5th otherwise. */
  publishedAt?: Record<number, string>;
}

export interface CanvasWorld {
  /** The case's saved results, as `POST …/results` makes them and a dossier cites them (kept by the fixture). */
  saved?: { id: string; kind: string; title: string; query: unknown }[];
  /** What each dossier cites, by dossier id: the result ids and their side. */
  cited?: Record<string, { result: string; side: string }[]>;
  reports: CanvasReport[];
  /** The case's calls: when, and the classification of their source. */
  calls: { at: string; marking: string }[];
  /** The case's dossiers a block may name, each with the marking a reader must be cleared for to read it. */
  dossiers?: { id: string; marking: string; hypothesis?: string; status?: string }[];
  /**
   * Hand-off 090 (v9's palette counts): the case's items, each its kind and the classification of its source. `GET …/explore/counts`
   * counts those the reader may see (`graph.type_counts` as the case's principal), as an item block's Count does.
   */
  items?: { kind: string; marking: string }[];
  /** Hand-off 090: the two counting reads answer 500, as a store that is down does (the palette then lists its kinds with no count). */
  countsDown?: boolean;
}

export function canvasWorld(): CanvasWorld {
  const block = (id: string, view: string, y: number): CanvasBlock =>
    ({ id, source: "event", kind: "CALLED", view, property: null, date_from: "2026-03-01", date_to: "2026-04-30", x: 0, y, w: 6, h: 4 });
  return {
    reports: [
      { id: "r-calls", started_by: PEOPLE.priya!.id, published: [2], versions: [
        { version: 1, made_by: PEOPLE.priya!.id, made_at: T(4), title: "Calls around the throw-overs", blocks: [block("b-count", "count", 0)] },
        { version: 2, made_by: PEOPLE.priya!.id, made_at: T(5), title: "Calls around the throw-overs", blocks: [block("b-count", "count", 0), block("b-week", "over_time", 4)] },
      ] },
    ],
    calls: [
      ...[2, 3, 4, 5].map((d) => ({ at: `2026-03-0${d}T09:00:00Z`, marking: "OFFICIAL" })),
      { at: "2026-03-09T22:00:00Z", marking: "SECRET" },
    ],
    dossiers: [{ id: "d-open", marking: "OFFICIAL" }, { id: "d-source", marking: "SECRET" }],
    items: [
      { kind: "Person", marking: "OFFICIAL" }, { kind: "Person", marking: "OFFICIAL" }, { kind: "Person", marking: "SECRET" },
      { kind: "Phone number", marking: "OFFICIAL" }, { kind: "Phone number", marking: "OFFICIAL" },
    ],
  };
}

/** `report_definition.definition_file`'s text (its shape, for a fixture's own reading back). */
export function definitionText(v: CanvasVersion): string {
  const out = ["apiVersion: ospreyflow.io/v1", "kind: ReportDefinition", "metadata:", "  title: " + v.title, "spec:", "  blocks:"];
  for (const b of v.blocks.filter((x) => x.source !== "dossier")) {
    out.push("  - source: " + b.source, "    kind: " + b.kind, "    view: " + b.view);
    if (b.property !== null) out.push("    property: " + b.property);
    if (b.date_from !== null) out.push("    date_from: '" + b.date_from + "'");
    if (b.date_to !== null) out.push("    date_to: '" + b.date_to + "'");
  }
  return out.join("\n") + "\n";
}

/**
 * `report_definition.read_definition`, as far as a fixture needs it (each sentence the route's own): a file that names no kind, another kind or
 * another apiVersion, a title the route refuses, a dossier block, a block `_checked` refuses, more than 24 blocks, a file past 256 KB; all listed
 * and refused whole. A file is read here by its lines; a real YAML reader is the route's.
 */
export function definitionRead(text: string): { title: string; blocks: Omit<CanvasBlock, "id">[] } | string[] {
  if (Buffer.byteLength(text) > 256 * 1024) return ["The file is larger than 256 KB."];
  const one = (key: string): string | undefined => new RegExp("^" + key + ": *(.*)$", "m").exec(text)?.[1]?.trim();
  if (!/^[A-Za-z]/.test(text)) return ["The file is not a report definition: it is not a YAML mapping."];
  const kind = one("kind");
  if (kind === undefined) return ["The file is not a report definition: it names no kind."];
  if (kind !== "ReportDefinition") return ["The file is not a report definition: its kind is '" + kind + "', and a report definition's is 'ReportDefinition'."];
  if (one("apiVersion") !== "ospreyflow.io/v1") return ["This release reads report definitions of apiVersion 'ospreyflow.io/v1', not '" + (one("apiVersion") ?? "None") + "'."];
  const title = /^ {2}title: *(.*)$/m.exec(text)?.[1]?.trim() ?? "";
  const problems: string[] = [];
  const bad = titleRefusal(title);
  if (bad !== undefined) problems.push(bad);
  const parts = text.split(/^ {2}- /m).slice(1);
  if (parts.length > MAX_BLOCKS) problems.push("A report can hold at most " + String(MAX_BLOCKS) + " blocks; this file has " + String(parts.length) + ".");
  const blocks: Omit<CanvasBlock, "id">[] = [];
  parts.forEach((part, i) => {
    const f = (k: string): string | null => new RegExp("(?:^|\\n) *(?:- )?" + k + ": *'?([^'\\n]*)'?").exec(part)?.[1]?.trim() ?? null;
    const b = { source: f("source") as CanvasBlock["source"], kind: f("kind") ?? "", view: f("view") ?? "", property: f("property"), date_from: f("date_from"), date_to: f("date_to"), x: 0, y: i * 4, w: 6, h: 4 };
    if (b.source === "dossier") return void problems.push("Block " + String(i + 1) + ": a dossier block cannot be imported, since a dossier belongs to its case.");
    const refusal = blockRefusal(b);
    if (refusal !== undefined) return void problems.push("Block " + String(i + 1) + ": " + refusal);
    blocks.push(b);
  });
  return problems.length > 0 ? problems : { title, blocks };
}

export interface CanvasConduit {
  url: string;
  calls: { method: string; url: string; body?: unknown }[];
  world: CanvasWorld;
  stop(): Promise<void>;
}

const sees = (who: Person, marking: string): boolean => RANK.indexOf(marking) <= RANK.indexOf(who.clearance);
const nameOf = (id: string): string | null => Object.values(PEOPLE).find((p) => p.id === id)?.name ?? null;

export async function reportCanvasConduit(readers: { token: string; key: string }[], given?: CanvasWorld): Promise<CanvasConduit> {
  const world = given ?? canvasWorld();
  const calls: CanvasConduit["calls"] = [];
  const tokens = new Map(readers.map((r) => [r.token, PEOPLE[r.key]!]));
  let ids = 0;

  const latest = (r: CanvasReport): CanvasVersion => r.versions[r.versions.length - 1]!;
  // As `ReportCanvasService._shown`: every event and item block, and a dossier block whose dossier the reader may read.
  const readable = (who: Person): Set<string> => new Set((world.dossiers ?? []).filter((d) => sees(who, d.marking)).map((d) => d.id));
  const shownOf = (who: Person, blocks: CanvasBlock[]): CanvasBlock[] => {
    const mine = readable(who);
    return blocks.filter((b) => b.source !== "dossier" || mine.has(b.kind));
  };
  const shownIds = (who: Person, blocks: CanvasBlock[]): Set<string> => new Set(shownOf(who, blocks).map((b) => b.id));
  /**
   * D-204 (hand-off 043), as `GET …/canvas-reports/{r}?page_size=&<block>_page=` answers (`app._table_pages_asked`,
   * `ReportCanvasService._event_figures`): a table block's page of the calls the reader may see, newest first, the last page when past it,
   * and `page` and `page_size`; a page or `page_size` that is not a whole number in bounds, or named twice, is 422 `page_refused`. With no
   * page named, a table's rows are as before (none here).
   */
  const pagingOf = (query: URLSearchParams): { pages: Record<string, number>; size: number } | "refused" | null => {
    const named = [...new Set(query.keys())].filter((k) => k === "page_size" || /^[A-Za-z0-9][A-Za-z0-9._-]*_page$/.test(k));
    if (named.length === 0) return null;
    const pages: Record<string, number> = {};
    for (const k of named) {
      const given = query.getAll(k);
      const most = k === "page_size" ? 200 : 1_000_000;
      if (given.length !== 1 || !/^[0-9]{1,7}$/.test(given[0]!) || Number(given[0]) < 1 || Number(given[0]) > most) return "refused";
      if (k !== "page_size") pages[k.slice(0, -"_page".length)] = Number(given[0]);
    }
    return { pages, size: Number(query.get("page_size") ?? "100") };
  };
  const figures = (who: Person, b: CanvasBlock, paging: { pages: Record<string, number>; size: number } | null = null): Record<string, unknown> => {
    if (b.source === "dossier") {
      // As `ReportCanvasService._dossier_figures`: the dossier's hypothesis, its marking, its status in words; no count and no withheld.
      const d = (world.dossiers ?? []).find((x) => x.id === b.kind);
      return { block: b, title: d?.hypothesis ?? `Dossier ${b.kind}`, total: null, points: [], rows: [], withheld: false, marking: d?.marking ?? "OFFICIAL", note: null,
        status: d?.status === "closed" ? "Closed" : "Working", confidence: null };
    }
    const seen = world.calls.filter((c) => sees(who, c.marking));
    const marks = seen.map((c) => c.marking);
    const marking = marks.reduce((top, m) => (RANK.indexOf(m) > RANK.indexOf(top) ? m : top), "OFFICIAL");
    const withheld = seen.length < world.calls.length;
    // `ReportCanvasService._title`: a breakdown names its property (hand-off 090: the double had left it out).
    const title = b.view === "breakdown" ? b.kind + ": breakdown by " + (b.property ?? "") : b.kind + ": " + (VIEW_TITLE[b.view] ?? b.view);
    const points = b.view === "over_time" ? [{ label: "2 Mar", value: seen.filter((c) => c.at < "2026-03-09").length }, { label: "9 Mar", value: seen.filter((c) => c.at >= "2026-03-09").length }] : [];
    if (b.view === "table" && paging !== null) {
      const newest = [...seen].sort((x, y) => y.at.localeCompare(x.at));
      const page = Math.min(paging.pages[b.id] ?? 1, Math.max(1, Math.ceil(newest.length / paging.size)));
      const rows = newest.slice((page - 1) * paging.size, page * paging.size).map((c) => [c.at, "An item", "An item"]);
      return { block: b, title, total: seen.length, points, rows, withheld, marking, note: null, cut: null, page, page_size: paging.size, status: null, confidence: null };
    }
    return { block: b, title, total: seen.length, points, rows: [], withheld, marking, note: null, status: null, confidence: null };
  };
  const view = (who: Person, r: CanvasReport, v: CanvasVersion, frozen = false, paging: { pages: Record<string, number>; size: number } | null = null): Record<string, unknown> => {
    const blocks = shownOf(who, v.blocks).map((b) => figures(who, b, paging));
    const marks = blocks.map((b) => String(b["marking"]));
    return { id: r.id, version: v.version, latest_version: frozen ? v.version : latest(r).version, title: v.title,
      marking: marks.reduce((top, m) => (RANK.indexOf(m) > RANK.indexOf(top) ? m : top), "OFFICIAL"), blocks,
      published: frozen ? r.published.filter((p) => p <= v.version) : r.published, started_by: r.started_by,
      made_by: v.made_by, made_by_name: nameOf(v.made_by), made_at: v.made_at };
  };

  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const body = raw === "" ? undefined : (JSON.parse(raw) as Record<string, unknown>);
      const method = req.method ?? "GET";
      const url = new URL(req.url ?? "/", "http://fixture");
      calls.push({ method, url: `${url.pathname}${url.search}`, ...(body === undefined ? {} : { body }) });
      const send = (status: number, json: unknown): void => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      };
      const who = tokens.get((req.headers.authorization ?? "").replace(/^Bearer /, ""));
      if (who === undefined) return send(401, { detail: "Not signed in" });
      const path = url.pathname;
      if (path === "/v1/me/rights") return send(200, { rights: who.rights });
      // `GET /v1/ontology` (`get_ontology_route`): any signed-in person, deployment-wide names only (no count, no case), hidden link
      // types left out (`public_ontology`). The palette's kinds of item and of event (hand-off 071 item 3).
      if (path === "/v1/ontology" && method === "GET")
        return send(200, { version: 1, entity_types: ONTOLOGY.entity_types.map((name) => ({ name, pole_class: "object",
          properties: (ONTOLOGY_PROPERTIES[name] ?? []).map((p) => ({ name: p, type: "string" })) })),
          edge_types: ONTOLOGY.edge_types.map((name) => ({ name })), storage_aliases: {} });
      // `POST /v1/analytics/histogram` (`histogram_route`): `investigate`, then the body's case gated at Viewer exactly as a case in a path
      // is (404 for a case the account cannot see), its own events only (`_case_event_filter`); `categorical` needs its `field` (the
      // schema's 422). Modelled for hand-off 090's one ask: the case's events by `edge_type`, those the reader may see, a kind with none
      // absent (a GROUP BY has no empty group).
      if (path === "/v1/analytics/histogram" && method === "POST") {
        // S1 (0.7.7): the analytics read asks the graph's part (rule 15: refused in its name).
        if (!withParts(who.rights).includes("work_graph")) return send(403, { detail: { error: "right_required", right: "work_graph" } });
        const flt = (body?.["filter"] ?? {}) as Record<string, unknown>;
        if (flt["investigation_scope"] !== CASE || who.level === undefined) return send(404, { error: "investigation_not_found" });
        if (body?.["bucketing"] === "categorical" && typeof body?.["field"] !== "string") return send(422, { detail: [{ type: "value_error", loc: ["body"], msg: "field is required for categorical bucketing" }] });
        if (body?.["bucketing"] !== "categorical" || body?.["field"] !== "edge_type" || flt["edge_types"] !== undefined) return send(500, { detail: "not modelled: this histogram" });
        if (world.countsDown) return send(500, { detail: "Internal Server Error" });
        const seen = world.calls.filter((c) => sees(who, c.marking)).length;
        const buckets = seen === 0 ? [] : [{ label: "CALLED", count: seen }];
        return send(200, { bucketing: "categorical", buckets, total: seen });
      }
      if (path === "/v1/investigations" && method === "GET")
        return send(200, who.level === undefined ? [] : [{ id: CASE, name: "Fenwick Moor throw-overs", level: who.level, created_at: T(1) }]);
      const m = /^\/v1\/investigations\/([^/]+)(\/.*)?$/.exec(path);
      if (m === null) return send(404, { detail: "Not Found" });
      const [, caseId, rest = ""] = m;
      // S1 (0.7.7): each route asks its part of `investigate` (015): the canvas's `write_case_reports`, the dossiers' `work_dossiers`, the
      // results' and the counts' `work_graph`; a write asks `record_assessment` first, then its part (`partOf`).
      const routes: [RegExp, string, string, "viewer" | "editor"][] = [
        [/^\/canvas-reports$/, "GET", "write_case_reports", "viewer"],
        [/^\/canvas-reports$/, "POST", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+$/, "GET", "write_case_reports", "viewer"],
        // 0.7.7 W5 (`app.py`'s report-definition routes): out as a file, the preview, the import; each `_CHANGE_DOSSIERS` at Editor.
        [/^\/canvas-reports\/[^/]+\/definition$/, "GET", "record_assessment", "editor"],
        [/^\/canvas-reports\/import\/preview$/, "POST", "record_assessment", "editor"],
        [/^\/canvas-reports\/import$/, "POST", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/title$/, "PUT", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/(blocks|tidy|publish)$/, "POST", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/blocks\/[^/]+(\/place)?$/, "PUT", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/blocks\/[^/]+\/order$/, "POST", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/blocks\/[^/]+$/, "DELETE", "record_assessment", "editor"],
        [/^\/canvas-reports\/[^/]+\/publications\/\d+\/withdraw$/, "POST", "record_assessment", "editor"],
        [/^\/dossiers$/, "GET", "work_dossiers", "viewer"],
        [/^\/results$/, "POST", "record_assessment", "editor"],
        [/^\/dossiers\/[^/]+\/results$/, "POST", "record_assessment", "editor"],
        [/^\/published\/reports$/, "GET", "read_reports", "viewer"],
        [/^\/published\/reports\/[^/]+$/, "GET", "read_reports", "viewer"],
        // `explore_counts_route`: `work_graph`, the case at Viewer (hand-off 090: v9's palette counts).
        [/^\/explore\/counts$/, "GET", "work_graph", "viewer"],
      ];
      const route = routes.find(([re, verb]) => re.test(rest) && verb === method);
      if (route === undefined) return send(500, { detail: `not modelled: ${method} ${path}` });
      const [, , right, needs] = route;
      const held = withParts(who.rights);
      if (!held.includes(right)) return send(403, { detail: { error: "right_required", right } });
      // A write asks its part as well, after `record_assessment` (`app.py`'s `_CHANGE_DOSSIERS` as each route's part; the F2/C4 second
      // round's review S3).
      const partOf = rest === "/results" ? "work_graph" : /^\/dossiers\//.test(rest) ? "work_dossiers" : "write_case_reports";
      if (right === "record_assessment" && !held.includes(partOf)) return send(403, { detail: { error: "right_required", right: partOf } });
      if (caseId !== CASE || who.level === undefined) return send(404, { error: "investigation_not_found" });
      if (needs === "editor" && who.level === "viewer") return send(403, { detail: "This needs editor access to the case." });
      const text = (value: unknown, what: string): string | undefined => {
        const t = typeof value === "string" ? value.trim() : "";
        if (t === "") send(422, { error: "invalid_dossier_text", detail: `The ${what} cannot be empty.` });
        return t === "" ? undefined : t;
      };

      // A body that is not the route's is FastAPI's 422, after the dependencies (rights, level) and before the handler (review S6).
      const shape = method === "POST" && rest === "/canvas-reports" ? "title"
        : method === "PUT" && /\/title$/.test(rest) ? "title"
        : method === "POST" && /\/blocks$/.test(rest) ? "add"
        : method === "PUT" && /\/blocks\/[^/]+$/.test(rest) ? "change"
        : method === "PUT" && /\/blocks\/[^/]+\/place$/.test(rest) ? "place"
        : method === "POST" && /\/order$/.test(rest) ? "order"
        : method === "POST" && /\/withdraw$/.test(rest) ? "reason"
        : undefined;
      if (shape !== undefined) {
        const problems = bodyProblems(shape, body);
        if (problems.length > 0) return send(422, { detail: problems.map((p) => ({ type: "value_error", ...p })) });
      }
      // A refusal of the transition itself: `ReportRefusal`, a 422 `report_refused` with its sentence, nothing written.
      const refuse = (sentence: string | undefined): boolean => {
        if (sentence !== undefined) send(422, { error: "report_refused", detail: sentence });
        return sentence !== undefined;
      };

      // `GET …/explore/counts` (`TypeCounts`): each kind of item the reader may see, counted (the case's principal: their clearance), a
      // kind with none absent; the links' counts are not the page's and are left empty here.
      if (rest === "/explore/counts" && method === "GET") {
        if (world.countsDown) return send(500, { detail: "Internal Server Error" });
        const nodes: Record<string, number> = {};
        for (const i of world.items ?? []) if (sees(who, i.marking)) nodes[i.kind] = (nodes[i.kind] ?? 0) + 1;
        return send(200, { nodes, edges: {}, computed_at: T(6) });
      }
      // The case's dossiers as this reader may read them (`GET …/dossiers`, rule 3: a dossier above their clearance is not in the list).
      if (rest === "/dossiers" && method === "GET")
        return send(200, { dossiers: (world.dossiers ?? []).filter((d) => readable(who).has(d.id)).map((d) => ({ id: d.id, hypothesis: d.hypothesis ?? `Dossier ${d.id}`, status: d.status ?? "working",
          question_id: null, for_count: 0, against_count: 0, versions: 1, started_by: who.id, started_by_name: who.name, started_at: T(4) })) });
      // Saving a result, as `save_result_route` takes it (`SaveResultBody`: `extra="forbid"`, the query only, never an answer) and as
      // `cite_result_route` cites it: each refusal the real route makes, the dossier as this reader may read it (rule 3).
      if (rest === "/results" && method === "POST") {
        const q = (body?.["query"] ?? {}) as Record<string, unknown>;
        const extra = Object.keys(body ?? {}).filter((k) => !["kind", "query", "title", "connections", "trend_id"].includes(k));
        const nodes = Array.isArray(q["nodes"]) ? (q["nodes"] as Record<string, unknown>[]) : [];
        const bad = extra.length > 0 || body?.["kind"] !== "query" || nodes.length === 0 || !nodes.every((n) => typeof n["var"] === "string")
          || !Array.isArray(q["edges"]) || (q["limit"] !== undefined && !(typeof q["limit"] === "number" && q["limit"] >= 1));
        if (bad) return send(422, { detail: [{ type: "value_error", loc: ["body", "query"], msg: "Input is not a saved query" }] });
        world.saved = world.saved ?? [];
        const saved = { id: `res-new-${++ids}`, kind: "query", title: String(body?.["title"] ?? "A query"), query: q };
        world.saved.push(saved);
        return send(201, { id: saved.id, kind: saved.kind, title: saved.title });
      }
      const cm = /^\/dossiers\/([^/]+)\/results$/.exec(rest);
      if (cm !== null && method === "POST") {
        if (!readable(who).has(cm[1]!)) return send(404, { error: "dossier_not_found", detail: "That dossier is not in this case." });
        if (!["for", "against"].includes(String(body?.["side"])) || typeof body?.["result_id"] !== "string")
          return send(422, { detail: [{ type: "value_error", loc: ["body"], msg: "Input is not a citation" }] });
        if (!(world.saved ?? []).some((r) => r.id === body?.["result_id"])) return send(404, { error: "result_not_found", detail: "That saved result is not in this case." });
        world.cited = world.cited ?? {};
        const list = (world.cited[cm[1]!] = world.cited[cm[1]!] ?? []);
        if (list.some((e) => e.result === body?.["result_id"])) return send(409, { error: "already_cited", detail: "This dossier already cites that." });
        list.push({ result: String(body?.["result_id"]), side: String(body?.["side"]) });
        return send(201, { id: cm[1], cited: list.length });
      }
      if (rest === "/canvas-reports" && method === "GET")
        return send(200, { reports: world.reports.map((r) => { const v = latest(r); return { id: r.id, title: v.title, blocks: shownOf(who, v.blocks).length, version: v.version,
          published: r.published.length > 0, brought_in: r.broughtIn === true, last_by: v.made_by, last_by_name: nameOf(v.made_by), last_at: v.made_at }; }) });
      if (rest === "/canvas-reports" && method === "POST") {
        if (refuse(titleRefusal(String(body?.["title"])))) return;
        const title = String(body?.["title"]).trim();
        const r: CanvasReport = { id: `r-new-${++ids}`, started_by: who.id, published: [], versions: [{ version: 1, made_by: who.id, made_at: T(6), title, blocks: [] }] };
        world.reports.push(r);
        return send(201, view(who, r, latest(r)));
      }
      if (rest === "/published/reports")
        // R155, Published 1 (a): each row's marking as this reader's read of it works it out, as the Conduit's.
        return send(200, { published: world.reports.flatMap((r) => r.published.map((v) => ({ id: r.id, version: v, title: r.versions[v - 1]!.title,
          marking: view(who, r, r.versions[v - 1]!, true).marking,
          published_by: r.started_by, published_by_name: nameOf(r.started_by), published_at: r.publishedAt?.[v] ?? T(5) })))
          .sort((a, z) => z.published_at.localeCompare(a.published_at)) });
      const pm = /^\/published\/reports\/([^/]+)$/.exec(rest);
      if (pm !== null) {
        const r = world.reports.find((x) => x.id === pm[1]);
        // The F2/C4 review's S2, as the Conduit: a draft and no report are one answer on Published.
        if (r === undefined || r.published.length === 0)
          return send(404, { error: "publication_not_found", detail: "That version is not published, or was withdrawn already." });
        return send(200, view(who, r, r.versions[Math.max(...r.published) - 1]!, true));
      }
      // The two routes that take a file (`ReportDefinitionInput`: `file` a string, nothing else). A body that is not that is FastAPI's 422.
      if ((rest === "/canvas-reports/import" || rest === "/canvas-reports/import/preview") && method === "POST") {
        if (typeof body?.["file"] !== "string" || Object.keys(body).length !== 1)
          return send(422, { detail: [{ type: "value_error", loc: ["body", "file"], msg: "Field required" }] });
        const read = definitionRead(body["file"]);
        if (Array.isArray(read))
          return send(422, { error: "definition_refused", detail: "The file cannot be imported: " + read.join(" "), problems: read });
        const lines = read.blocks.map((b) => ({ source: b.source, kind: b.kind, view: b.view, property: b.property, date_from: b.date_from, date_to: b.date_to,
          words: [SOURCE_WORDS[b.source], b.kind, VIEW_WORDS[b.view] + (b.view === "breakdown" ? " (" + b.property + ")" : "")].join(", ") }));
        if (rest.endsWith("/preview"))
          return send(200, { lands_as: "draft", title: read.title, blocks: lines, refused: [],
            same_title: world.reports.filter((r) => latest(r).title === read.title).map((r) => r.id) });
        const made: CanvasReport = { id: "r-new-" + String(++ids), started_by: who.id, broughtIn: true, published: [], versions: [{ version: 1, made_by: who.id, made_at: T(6), title: read.title,
          blocks: read.blocks.map((b) => ({ ...b, id: "b-new-" + String(++ids) })) }] };
        world.reports.push(made);
        return send(201, { dry_run: false, lands_as: "draft", title: read.title, blocks: lines, refused: [], report_id: made.id, version: 1 });
      }
      const rm = /^\/canvas-reports\/([^/]+)(\/.*)?$/.exec(rest);
      const report = rm === null ? undefined : world.reports.find((x) => x.id === rm[1]);
      if (report === undefined) return send(404, { error: "report_not_found", detail: "That report is not in this case." });
      const tail = rm![2] ?? "";
      const now = latest(report);
      if (method === "GET" && tail === "/definition") {
        // `export_report_definition_route`: the newest version as YAML, its own Content-Disposition; a dossier block is not in it.
        res.writeHead(200, { "content-type": "application/yaml", "content-disposition": 'attachment; filename="report-' + report.id + "-v" + String(now.version) + '.report.yaml"' });
        return void res.end(definitionText(now));
      }
      if (method === "GET") {
        const asked = url.searchParams.get("version");
        const v = asked === null ? now : report.versions[Number(asked) - 1];
        if (v === undefined) return send(404, { error: "report_version_not_found", detail: "That report has no such version." });
        const paging = pagingOf(url.searchParams);
        if (paging === "refused") return send(422, { detail: { error: "page_refused", detail: "Each table's page (<table>_page) is a whole number from 1 to 1,000,000, and page_size a whole number from 1 to 200, each named at most once. A page past a table's last answers its last page." } });
        return send(200, view(who, report, v, false, paging));
      }
      const next = (change: (v: CanvasVersion) => CanvasVersion): void => {
        report.versions.push({ ...change(structuredClone(now)), version: now.version + 1, made_by: who.id, made_at: T(6) });
        send(tail === "/blocks" ? 201 : 200, view(who, report, latest(report)));
      };
      const bm = /^\/blocks\/([^/]+)(\/place|\/order)?$/.exec(tail);
      if (bm !== null && !shownIds(who, now.blocks).has(bm[1]!)) return send(404, { error: "block_not_found", detail: "That block is not on this report." });
      if (tail === "/title") {
        if (refuse(titleRefusal(String(body?.["title"])))) return;
        const title = String(body?.["title"]).trim();
        return next((v) => ({ ...v, title }));
      }
      if (tail === "/blocks") {
        // As `ReportBlock(id=…, **body)`: the model's own place, x 0, y 0, six wide and four high (`Block`'s defaults), never below the others.
        const b: CanvasBlock = { id: `b-new-${++ids}`, source: body?.["source"] as CanvasBlock["source"], kind: String(body?.["kind"]), view: String(body?.["view"]),
          property: (body?.["property"] as string | null) ?? null, date_from: (body?.["date_from"] as string | null) ?? null, date_to: (body?.["date_to"] as string | null) ?? null,
          x: 0, y: 0, w: 6, h: 4 };
        if (b.source === "dossier" && !readable(who).has(b.kind)) return void refuse(NO_SUCH_DOSSIER);
        if (shownOf(who, now.blocks).length >= MAX_BLOCKS) return void refuse(`A report can hold at most ${MAX_BLOCKS} blocks.`);
        if (refuse(blockRefusal(b))) return;
        return next((v) => ({ ...v, blocks: [...v.blocks, b] }));
      }
      if (bm !== null && method === "DELETE") return next((v) => ({ ...v, blocks: v.blocks.filter((b) => b.id !== bm[1]) }));
      if (bm !== null && bm[2] === "/order") {
        // As `report_canvas.with_block_reordered`: a direction other than up or down is FastAPI's 422; at an end, 409 `block_at_end`;
        // else the block and its neighbour in reading order exchange places (with sizes) and positions in the list, in one version.
        const direction = body?.["direction"];
        if (direction !== "up" && direction !== "down") return send(422, { detail: [{ loc: ["body", "direction"], msg: "Input should be 'up' or 'down'" }] });
        const seen = shownIds(who, now.blocks);
        const order = now.blocks.map((b, i) => ({ b, i })).filter((e) => seen.has(e.b.id)).sort((a, z) => a.b.y - z.b.y || a.b.x - z.b.x || a.i - z.i).map((e) => e.i);
        const n = now.blocks.findIndex((b) => b.id === bm[1]);
        const at = order.indexOf(n) + (direction === "up" ? -1 : 1);
        if (at < 0 || at >= order.length) return send(409, { error: "block_at_end", detail: "That block is already at that end of the report." });
        const m = order[at]!;
        return next((v) => {
          const blocks = [...v.blocks];
          const mine = blocks[n]!, theirs = blocks[m]!;
          const place = (b: CanvasBlock) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
          blocks[m] = { ...mine, ...place(theirs) };
          blocks[n] = { ...theirs, ...place(mine) };
          return { ...v, blocks };
        });
      }
      if (bm !== null) {
        // A place or a change is held to the same rules as a block added (`_replaced` → `_checked`), on the block as it would then stand.
        const was = now.blocks.find((b) => b.id === bm[1])!;
        const changed: CanvasBlock = bm[2] === "/place"
          ? { ...was, x: Number(body?.["x"]), y: Number(body?.["y"]), w: Number(body?.["w"]), h: Number(body?.["h"]) }
          : { ...was, ...Object.fromEntries(Object.entries(body ?? {}).filter(([k]) => ["kind", "view", "property", "date_from", "date_to"].includes(k))) };
        if (refuse(blockRefusal(changed))) return;
        return next((v) => ({ ...v, blocks: v.blocks.map((b) => (b.id === bm[1] ? changed : b)) }));
      }
      if (tail === "/tidy") return next((v) => ({ ...v, blocks: tidied(v.blocks, shownIds(who, v.blocks)) }));
      if (tail === "/publish") {
        if (report.published.includes(now.version)) return send(409, { error: "already_published", detail: "That version is already published." });
        report.published.push(now.version);
        return send(201, { report_id: report.id, version: now.version, published_by: who.id, published_at: T(6) });
      }
      const wm = /^\/publications\/(\d+)\/withdraw$/.exec(tail);
      if (wm !== null) {
        const reason = text(body?.["reason"], "reason");
        if (reason === undefined) return;
        const v = Number(wm[1]);
        if (!report.published.includes(v)) return send(404, { error: "publication_not_found", detail: "That version is not published, or was withdrawn already." });
        report.published = report.published.filter((x) => x !== v);
        return send(200, { report_id: report.id, version: v });
      }
      return send(500, { detail: `not modelled: ${method} ${path}` });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${port}`, calls, world, stop: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}
