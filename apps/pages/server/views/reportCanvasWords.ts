/**
 * The words of Reports › Reports, the report canvas (FS6, FC12; R99, R100; the final prototype's `reports` screen's Reports tab and its
 * `reportcanvas` screen), and the strict readers of its routes' answers (`services/api/report_canvas_service.py`'s `ReportSummary`,
 * `ReportView` and `BlockFigures`). Every parser answers `undefined` for a body that is not the route's, and the page then says it
 * could not be read (rule 2). The figures are the reader's own, as the route computed them: the page counts nothing.
 */
import { formatDay } from "@ospreyflow/glass-shared";

import { LIST_PAGE_SIZE, pagerOf } from "./listPages.js";
import type { Pager } from "./listPages.js";

export const CANVAS_PATH = "/reports/canvas";

export const canvasHref = (caseId: string, extra = ""): string => `${CANVAS_PATH}?case=${encodeURIComponent(caseId)}${extra}`;
export const reportHref = (caseId: string, reportId: string, extra = ""): string => canvasHref(caseId, `&report=${encodeURIComponent(reportId)}${extra}`);

/** The views a block can take, in the prototype's words, by source. */
export const VIEW_CHOICES: Readonly<Record<"item" | "event", { value: string; text: string }[]>> = {
  event: [
    { value: "over_time", text: "Over time, by week" }, { value: "day_hour", text: "By day and hour" }, { value: "count", text: "Count" },
    { value: "table", text: "Table" }, { value: "map", text: "On the map" },
  ],
  item: [
    // No map for an item: the route refuses it (`VIEWS_OF["item"]`: a count, a table, a breakdown), so it is not offered (review S6).
    { value: "count", text: "Count" }, { value: "table", text: "Table" }, { value: "breakdown", text: "Breakdown by a property" },
  ],
};

export const CANVAS_WORDS = {
  title: "Reports",
  /** The list's own heading under the Reports frame's h1 (hand-off 088 item 3; v9 `reports.html`'s Reports tab). */
  listHeading: "Reports built in this case",
  lede: "Charts and tables built from this case's data to help test a hypothesis. Open one to read it, or change it with Edit.",
  ledeViewer: "Charts and tables built from this case's data to help test a hypothesis.",
  reportHead: "Report",
  blocksHead: "Blocks",
  versionHead: "Version",
  lastHead: "Last changed",
  actionHead: "Action",
  publishedTag: "Published",
  notPublishedTag: "Not published",
  view: "View",
  edit: "Edit",
  noReports: "No report has been built in this case yet.",
  create: "Create a new report",
  untitled: "Untitled report",
  // one report
  line: (version: number, marking: string, published: boolean): string =>
    `Version ${version} · Marking ${marking}${published ? " · Published" : ""}`,
  events: (n: number): string => `${n} ${n === 1 ? "event" : "events"}`,
  items: (n: number): string => `${n} ${n === 1 ? "item" : "items"}`,
  withheld: "Some of these events are withheld: their source is above your clearance. They are not counted as zero.",
  periodHead: "Period",
  countHead: "Count",
  noBlocks: "This report has no blocks yet.",
  // v9 `reportcanvas.html` (hand-off 071 item 3): the canvas's name, its empty words to an editor, and the palette beside it.
  canvasLabel: "Report canvas",
  emptyCanvas: "Drag a kind of item or event here to start.",
  paletteLabel: "What you can put on the canvas",
  paletteLede: { before: "Drag onto the canvas, or press ", add: "Add", after: ". Only this case's data." },
  paletteItems: "Kinds of item",
  paletteEvents: "Kinds of event",
  paletteDossiers: "Dossiers",
  paletteAdd: "Add",
  kindsUnread: "The kinds could not be read just now. Name one in Add a block below.",
  // Hand-off 090 fix 1: v9's `choose()`, the question a kind's Add (or a drag onto the canvas) asks, and its two buttons.
  chooseTitle: (kind: string): string => "How should " + kind + " show?",
  putOnCanvas: "Put it on the canvas",
  cancel: "Cancel",
  /** `report_canvas._checked`'s own sentence, said at the property before anything is sent. */
  breakdownNeedsProperty: "A breakdown needs the property it counts by.",
  /** D-204: the name of a table block's way between its pages (several on one page, each its own). */
  pagesOf: (title: string): string => "Pages of " + title,
  toList: "Back to the case's reports",
  // editing
  editing: "Editing",
  done: "Done",
  changeTitle: "Change the title",
  addHeading: "Add a block",
  source: "What it shows",
  sources: { event: "Kinds of event", item: "Kinds of item" } as Record<string, string>,
  kindLabel: "The kind, by its name",
  viewLabel: "Show",
  propertyLabel: "Property, for a breakdown",
  fromLabel: "From (YYYY-MM-DD)",
  toLabel: "To (YYYY-MM-DD)",
  addButton: "Add the block",
  moveUp: (title: string): string => `Move ${title} up`,
  moveDown: (title: string): string => `Move ${title} down`,
  remove: (title: string): string => `Remove ${title}`,
  tidy: "Tidy",
  canvasHint: "Drag a block by its heading to move it, or by its corner to resize it. With a block focused, the arrow keys move it and Shift with an arrow resizes it.",
  blockActions: (title: string): string => "Change " + title,
  dossierLine: (status: string, confidence: string | undefined): string => "Dossier: " + status.toLowerCase() + (confidence ? ", " + confidence + " confidence" : ""),
  dossierHeading: "Add a dossier",
  dossierLegend: "A dossier of this case to cite on the canvas",
  dossierHint: "The block shows the dossier's hypothesis, its status and its conclusion as the reader may read them. A published report shows the version published, frozen.",
  dossierButton: "Add the dossier",
  dossierMissing: "Choose the dossier to cite",
  noDossier: "This case has no dossier you can read yet. Start one in the case's Dossiers, then cite it here.",
  dossiersUnread: "The case's dossiers could not be read just now, so none can be cited here. Try again in a few minutes.",
  changeHeading: "What it shows",
  changeButton: (title: string): string => "Save how " + title + " shows",
  changeFor: (title: string): string => "Show " + title,
  citeHeading: (title: string): string => "Cite " + title + " in a dossier",
  citeDossier: "Dossier to cite it in",
  citeSide: "It is evidence",
  citeFor: "For the hypothesis",
  citeAgainst: "Against the hypothesis",
  citeButton: (title: string): string => "Cite " + title + " in a dossier",
  citeNoSide: "Say whether it is for or against the hypothesis",
  placeHeading: "Place and size",
  placeFields: { x: "Column, from the left (0 to 11)", y: "Row, from the top (0 to 999)", w: "Width, in columns (1 to 12)", h: "Height, in rows (1 to 12)" },
  placeButton: (title: string): string => "Place " + title,
  placeAt: (p: { x: number; y: number; w: number; h: number }): string => "Column " + p.x + ", row " + p.y + "; " + p.w + " wide, " + p.h + " high",
  placeOutside: (name: string, lo: number, hi: number): string =>
    ({ x: "The column", y: "The row", w: "The width", h: "The height" } as Record<string, string>)[name] + " must be a whole number from " + lo + " to " + hi,
  placeWide: "The column and the width together must fit in the twelve columns",
  publish: "Publish this version",
  saidTitle: "Done",
  said: {
    started: "The report is started.",
    titled: "The title is changed.",
    added: "The block is on the report.",
    moved: "The block is moved.",
    placed: "The block is placed.",
    changed: "The block now shows what you chose.",
    removed: "The block is removed.",
    tidied: "The blocks are laid out again.",
    published: "This version is published and frozen. Reports viewers can read it in Reports, Published.",
    imported: "The report is made from the file. It is a draft, and is not published.",
  },
  errorTitle: "There is a problem",
  titleMissing: "Give the report a title",
  kindMissing: "Say which kind the block shows",
  viewNotFor: (source: string): string => (source === "item" ? "Choose a view a kind of item can take" : "Choose a view a kind of event can take"),
  sourceItems: [{ value: "event", text: "Kinds of event" }, { value: "item", text: "Kinds of item" }],
  viewItems: [
    { value: "count", text: "Count" }, { value: "table", text: "Table" }, { value: "breakdown", text: "Breakdown by a property", hint: "Kinds of item only" },
    { value: "over_time", text: "Over time, by week", hint: "Kinds of event only" }, { value: "day_hour", text: "By day and hour", hint: "Kinds of event only" },
    { value: "map", text: "On the map", hint: "Kinds of event only" },
  ],
  // 0.7.7 W5: a report's design out as a file, and a file brought in (the drawing's control 3)
  importButton: "Bring in a report from a file",
  downloadDesign: "Download its design",
  broughtInTag: "Brought in from a file",
  designNote: "A design is the title and the blocks. It holds no data, no figures and no names. Each download is recorded.",
  importTitle: "Bring in a report from a file",
  backToReports: "Reports",
  fileLabel: "Choose the file",
  fileHint: "A report's design, downloaded from a case here or on another install.",
  seeButton: "See what it would make",
  previewTitle: "What it would make",
  makeButton: "Make this report",
  chooseFile: "Choose a file to bring in.",
  /** The route's own words for a file past its limit (`report_definition.read_definition`), said before the file is sent. */
  fileTooLarge: "The file is larger than 256 KB.",
  notText: "The file is not YAML that can be read (UTF-8, with no alias).",
  // refusals
  rightDoing: "read this case's reports",
  changeDoing: "change this case's reports",
  cannotChange: "Only an editor of this case can change its reports.",
  unreadable: "The reports could not be read just now. Nothing is shown. Try again in a few minutes.",
  writeFailed: "The change could not be made just now. Nothing has changed. Try again in a few minutes.",
  ended: "Your session has ended. Sign in again.",
  back: "Back to Home",
} as const;

/** `GET …/dossiers`, the dossiers this reader may read, each by its id and hypothesis; `undefined` where the body is not the route's. */
export function dossiersOf(body: unknown): { id: string; title: string }[] | undefined {
  if (!isObj(body) || !Array.isArray(body["dossiers"])) return undefined;
  const out: { id: string; title: string }[] = [];
  for (const d of body["dossiers"] as unknown[]) {
    if (!isObj(d) || !str(d["id"]) || !str(d["hypothesis"])) return undefined;
    out.push({ id: d["id"], title: d["hypothesis"] });
  }
  return out;
}

/**
 * `GET /v1/ontology`, the deployment's kinds by name: its entity types are the kinds of item, its link types the kinds of event (the
 * names a block's `kind` takes), and each kind of item's properties by name (v9's "Property, for a breakdown"; hand-off 090); `undefined`
 * where the body is not the route's.
 */
export function kindsOf(body: unknown): { item: string[]; event: string[]; properties: Record<string, string[]> } | undefined {
  if (!isObj(body) || !Array.isArray(body["entity_types"]) || !Array.isArray(body["edge_types"])) return undefined;
  const names = (list: unknown[]): string[] | undefined => {
    const out: string[] = [];
    for (const t of list) {
      if (!isObj(t) || !str(t["name"])) return undefined;
      if (t["name"].trim() !== "" && t["name"].length <= 100) out.push(t["name"]);
    }
    return out;
  };
  const item = names(body["entity_types"] as unknown[]);
  const event = names(body["edge_types"] as unknown[]);
  if (item === undefined || event === undefined) return undefined;
  const properties: Record<string, string[]> = {};
  for (const t of body["entity_types"] as Obj[]) {
    const listed = Array.isArray(t["properties"]) ? (t["properties"] as unknown[]) : [];
    properties[t["name"] as string] = listed
      .filter((p): p is Obj => isObj(p) && str(p["name"]) && p["name"].trim() !== "" && p["name"].length <= 100)
      .map((p) => p["name"] as string);
  }
  return { item, event, properties };
}

/** `GET …/explore/counts` (`TypeCounts`): each kind of item the reader may see in the case, counted; `undefined` where not the route's. */
export function itemCountsOf(body: unknown): Record<string, number> | undefined {
  if (!isObj(body) || !isObj(body["nodes"])) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(body["nodes"])) {
    if (!num(v) || v < 0) return undefined;
    out[k] = v;
  }
  return out;
}

/** `POST /v1/analytics/histogram`, `categorical` by `edge_type`: each kind of event of the case the reader may see, counted. */
export function eventCountsOf(body: unknown): Record<string, number> | undefined {
  if (!isObj(body) || body["bucketing"] !== "categorical" || !Array.isArray(body["buckets"])) return undefined;
  const out: Record<string, number> = {};
  for (const b of body["buckets"] as unknown[]) {
    if (!isObj(b) || !str(b["label"]) || !num(b["count"]) || b["count"] < 0) return undefined;
    out[b["label"]] = (out[b["label"]] ?? 0) + b["count"];
  }
  return out;
}

export type Said = keyof typeof CANVAS_WORDS.said;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export interface ReportRow {
  id: string;
  title: string;
  blocks: number;
  version: number;
  published: boolean;
  by: string;
  day: string;
  /** Made by an import of a file (0.7.7 W5): `ReportSummary.brought_in`, false where the answer does not say. */
  broughtIn: boolean;
}

/** `ReportList`, strictly. */
export function reportsOf(body: unknown): ReportRow[] | undefined {
  if (!isObj(body) || !Array.isArray(body["reports"])) return undefined;
  const out: ReportRow[] = [];
  for (const r of body["reports"] as unknown[]) {
    if (!isObj(r) || !str(r["id"]) || !str(r["title"]) || !num(r["blocks"]) || !num(r["version"]) || typeof r["published"] !== "boolean" || !str(r["last_at"])) return undefined;
    // `brought_in` is the Conduit's own mark of a report made by an import; an answer without it says false, one that is not a yes or no is not the route's.
    if (r["brought_in"] !== undefined && typeof r["brought_in"] !== "boolean") return undefined;
    out.push({ id: r["id"], title: r["title"], blocks: r["blocks"], version: r["version"], published: r["published"],
      by: str(r["last_by_name"]) ? r["last_by_name"] : "someone", day: formatDay(r["last_at"]), broughtIn: r["brought_in"] === true });
  }
  return out;
}

/** Each point's share of the largest value, 0 to 100 (a non-zero value is never drawn thinner than 3). */
export function barsOf(points: Obj[]): { label: string; value: string; pct: number }[] {
  const top = Math.max(0, ...points.map((p) => Number(p["value"])));
  return points.map((p) => {
    const v = Number(p["value"]);
    return { label: p["label"] as string, value: String(v), pct: top > 0 && v > 0 ? Math.max(3, Math.round((v / top) * 100)) : 0 };
  });
}

/** A table whose every row ends in a whole number is a count by something: each row's share of the largest, else nothing. */
export function rowBarsOf(rows: string[][]): number[] {
  if (rows.length === 0 || !rows.every((r) => r.length >= 2 && /^\d+$/.test(r[r.length - 1] as string))) return [];
  const top = Math.max(...rows.map((r) => Number(r[r.length - 1])));
  return rows.map((r) => (top > 0 && Number(r[r.length - 1]) > 0 ? Math.max(3, Math.round((Number(r[r.length - 1]) / top) * 100)) : 0));
}

export interface BlockView {
  id: string;
  title: string;
  source: string;
  total: string | undefined;
  points: { label: string; value: string }[];
  /** izi 015: each point's bar as a share of the largest (0 to 100), so the block draws its chart from the figures the route sent. */
  bars: { label: string; value: string; pct: number }[];
  /** izi 015: for a table whose last column is a count, that count's bar as a share of the largest, row by row (else empty). */
  rowBars: number[];
  rows: string[][];
  withheld: boolean;
  note: string | undefined;
  /** A dossier block's status in words, and its conclusion's confidence where it has one. */
  status: string | undefined;
  confidence: string | undefined;
  /** What the block shows, for its Change form. */
  kind: string;
  view: string;
  property: string;
  dateFrom: string;
  dateTo: string;
  /** Whether the block is a saved query underneath, so it can be cited in a dossier (`citeable`). */
  citeable: boolean;
  /** "The first 20 of N", said beside a table that draws fewer rows than it holds (rule 2; the F2/C4 review's S7), on a read of no page. */
  cut: string | undefined;
  /** D-204 (hand-off 043): a table of more than one page, the way between its pages and the line "Showing 101 to 200 of N"; else none. */
  pager: Pager | null;
  /** Its place on the grid, which Move up and Move down change. */
  place: { x: number; y: number; w: number; h: number };
}

export interface ReportRead {
  id: string;
  title: string;
  version: number;
  latest: number;
  line: string;
  blocks: BlockView[];
}

/**
 * Whether a block is a query underneath, so it can be cited in a dossier through the saved-result route (owner, 13 December 2026: no new
 * route in 0.7.5): a kind of item shown as a count or a table is the pattern "every item of this kind", which `POST …/results` saves (kind
 * `query`) and a dossier cites. Not expressible, so no cite link (the group 6 report lists them for 0.7.6): a breakdown by a property (a
 * pattern holds equality conditions, no grouping); every kind of event, which the canvas counts between fixed dates while a saved trend
 * counts weeks back from now, so a cited trend would show other figures than the block; a dossier (it cites itself, as a block or as a
 * dossier citing a dossier); a map; a day-and-hour grid.
 */
export function citeable(b: { source: unknown; view: string; property: string }): boolean {
  return b.source === "item" && (b.view === "count" || b.view === "table") && b.property === "";
}

/**
 * A table block's page as the route sent it (D-204): `page` and `page_size` whole numbers, the page one the route could send (one past the
 * last is answered as the last), and full while rows remain; `null` where the route sent none (a block that is not a table).
 */
function pagedOf(f: Obj, rows: number): { page: number; pageSize: number; total: number } | null | undefined {
  if (f["page"] === null || f["page"] === undefined) return null;
  const [page, pageSize, total] = [f["page"], f["page_size"], f["total"]];
  if (!num(page) || !num(pageSize) || !num(total) || !Number.isInteger(page) || page < 1 || pageSize !== LIST_PAGE_SIZE) return undefined;
  const last = Math.max(1, Math.ceil(total / pageSize));
  const before = (page - 1) * pageSize;
  return page <= last && before + rows === Math.min(total, before + pageSize) ? { page, pageSize, total } : undefined;
}

/** `ReportView`, strictly, its blocks in their order on the grid (top to bottom, then left to right); `hrefFor(block, n)` is a table
 *  block's page link (D-204). */
export function reportOf(body: unknown, hrefFor: (block: string, n: number) => string = () => ""): ReportRead | undefined {
  if (!isObj(body) || !str(body["id"]) || !str(body["title"]) || !num(body["version"]) || !num(body["latest_version"]) || !str(body["marking"]))
    return undefined;
  if (!Array.isArray(body["blocks"]) || !Array.isArray(body["published"])) return undefined;
  const blocks: BlockView[] = [];
  for (const f of body["blocks"] as unknown[]) {
    if (!isObj(f) || !isObj(f["block"]) || !str(f["title"]) || typeof f["withheld"] !== "boolean") return undefined;
    const b = f["block"];
    if (!str(b["id"]) || !str(b["source"]) || !num(b["x"]) || !num(b["y"]) || !num(b["w"]) || !num(b["h"])) return undefined;
    const points = Array.isArray(f["points"]) ? (f["points"] as unknown[]).filter((p): p is Obj => isObj(p) && str(p["label"]) && num(p["value"])) : [];
    const rows = Array.isArray(f["rows"]) ? (f["rows"] as unknown[]).filter((r): r is string[] => Array.isArray(r) && r.every(str)) : [];
    const total = num(f["total"]) ? (b["source"] === "item" ? CANVAS_WORDS.items(f["total"]) : CANVAS_WORDS.events(f["total"])) : undefined;
    const paged = pagedOf(f, rows.length);
    if (paged === undefined) return undefined;
    const id = b["id"];
    const pager =
      paged === null || paged.total <= paged.pageSize
        ? null
        : (pagerOf({ items: rows, ...paged }, rows.length, (n) => hrefFor(id, n), CANVAS_WORDS.pagesOf(f["title"])) ?? null);
    blocks.push({ id: b["id"], title: f["title"], source: b["source"], total, withheld: f["withheld"], note: str(f["note"]) ? f["note"] : undefined,
      cut: str(f["cut"]) ? f["cut"] : undefined, status: str(f["status"]) ? f["status"] : undefined, confidence: str(f["confidence"]) ? f["confidence"] : undefined,
      kind: str(b["kind"]) ? b["kind"] : "", view: str(b["view"]) ? b["view"] : "", property: str(b["property"]) ? b["property"] : "",
      dateFrom: str(b["date_from"]) ? b["date_from"] : "", dateTo: str(b["date_to"]) ? b["date_to"] : "",
      citeable: citeable({ source: b["source"], view: str(b["view"]) ? b["view"] : "", property: str(b["property"]) ? b["property"] : "" }),
      points: points.map((p) => ({ label: p["label"] as string, value: String(p["value"]) })), bars: barsOf(points), rowBars: rowBarsOf(rows), rows, pager, place: { x: b["x"], y: b["y"], w: b["w"], h: b["h"] } });
  }
  blocks.sort((a, z) => a.place.y - z.place.y || a.place.x - z.place.x);
  const published = (body["published"] as unknown[]).filter(num);
  return {
    id: body["id"], title: body["title"], version: body["version"], latest: body["latest_version"],
    line: CANVAS_WORDS.line(body["version"], body["marking"], published.includes(body["version"])),
    blocks,
  };
}

/** The most bytes of a design the page takes (the route reads at most this: `MAX_DEFINITION_BYTES`). */
export const DESIGN_MAX_BYTES = 256 * 1024;

export interface DesignPreview {
  title: string;
  blocks: string[];
}

/** `ReportDefinitionPreview` or `ReportDefinitionPlan`, strictly: the title and each block's words, in order. */
export function previewOf(body: unknown): DesignPreview | undefined {
  if (!isObj(body) || !str(body["title"]) || body["lands_as"] !== "draft" || !Array.isArray(body["blocks"])) return undefined;
  const blocks: string[] = [];
  for (const b of body["blocks"] as unknown[]) {
    if (!isObj(b) || !str(b["words"])) return undefined;
    blocks.push(b["words"]);
  }
  return { title: body["title"], blocks };
}

/** The new report's id from `ReportDefinitionPlan`, once written. */
export function plannedIdOf(body: unknown): string | undefined {
  return isObj(body) && body["dry_run"] === false && str(body["report_id"]) ? body["report_id"] : undefined;
}

/** A 422 `definition_refused`: the route's `detail`, whole, in its own words (its `problems` are inside it); `undefined` for any other answer. */
export function definitionRefusal(status: number, body: unknown): string | undefined {
  return status === 422 && isObj(body) && body["error"] === "definition_refused" && str(body["detail"]) ? body["detail"] : undefined;
}
