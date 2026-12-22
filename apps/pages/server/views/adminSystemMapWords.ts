/**
 * Admin › System map's words and the views it is drawn from (0.7.6 item WM-1; the owner's ruling D-185; placement D-186). Nothing here is
 * a call or a right. A body that is not the shape the Conduit's `SystemMapSummary` or `SystemMapLinks` has is no view (rule 2): the page
 * then says the map could not be read, never draws a part of it.
 */

export const ADMIN_SYSTEM_MAP_WORDS = {
  title: "Admin: System map",
  /** v9's admin lede, one line (the owner's 13:04 review, 086 n04); the longer words sit behind "About this map". The map is the one cut
   * with its release and is not made again until the next is cut (089), so the lede says so and never reads as this build's own. */
  lede: (release: string): string =>
    `How the parts of release ${release} call each other, as its code stood when that release was cut. Read only. Work since then is not in it: the next map is made when the next release is cut.`,
  /** 100 (the owner's tracker review of n04): when this deployment runs another release than the map's, the lede names the one being run
   * first, read from the build (the Conduit's `build_version`, `OSPREY_RELEASE_VERSION`), and then the release the map was cut at. */
  ledeRunning: (build: string, release: string): string =>
    `Release ${build} is running. This map is of release ${release}, as its code stood when that release was cut: work since then is not in it, and this release's map is made when it is cut. Read only.`,
  aboutSummary: "About this map",
  aboutCode: "It is a map of the code, made when the release was cut. It holds no setting, address or data of this deployment.",
  release: (release: string, commit: string, made: string): string => `Map of release ${release}, from commit ${commit}, made ${made}.`,
  counts: (routes: number, pages: number, links: number): string => `${routes} routes, ${pages} pages and ${links} links between them.`,
  previous: (previous: string): string => `The story "This release" compares it with release ${previous}.`,
  noPrevious: "No earlier release's map shipped, so there is nothing to compare it with.",
  stories: "Stories",
  noRows: "Nothing to show in this story.",
  drawingHeading: "Drawing of the links",
  drawingLede: (shown: number, total: number): string => `A picture of the ${shown} links in the table below (${total} at this level and installation), the most calls first. Choose a box, in the drawing or from the list, to see who calls it and what it reaches. The table holds everything the picture shows.`,
  drawingLabel: (caption: string): string => `A picture of the links in the table below. ${caption}. The table holds the same links in words.`,
  noDrawing: "The drawing needs scripts. The links table below holds the same links, in words.",
  drawingUnreadable: "The drawing could not be made from this page's data. Nothing is drawn. The links table below still holds the links.",
  scrollLabel: "The drawing. Arrow keys move the view; plus and minus zoom.",
  viewGroup: "Show the links as",
  viewSankey: "Sankey",
  viewMatrix: "Matrix",
  download: "Download this view",
  chooseLabel: "Show the path tree of",
  /** The words the drawing's module says, written into the page's data (one place for words). */
  explorerWords: {
    chooseNone: "No box chosen",
    treeHeading: "Path tree:",
    callers: "Called by:",
    noCallers: "Nothing in this table calls it.",
    calls: "It reaches:",
    noCalls: "It calls nothing in this table.",
    drawnSankey: "Sankey of the links in the table. Bands are calls, coloured by kind: reads blue, writes red, pushes green, background work purple.",
    drawnMatrix: "Matrix of the links in the table: a caller on each row, what it calls in each column, the calls in each cell.",
    loops: "{n} links loop back or go from a box to itself: they are in the table, not in the Sankey.",
    matrixCut: "{n} rows and columns with the fewest calls are left out: they are in the table.",
    pngFailed: "The picture could not be made in this browser. The links table below holds the same links.",
    nothing: "There are no links at this level to draw.",
  },
  linksHeading: "Links",
  linksLede: "Every link at the level and for the kind of installation you choose, the most calls first. This table is the whole map.",
  levelLabel: "Level",
  profileLabel: "Installation",
  show: "Show links",
  linksCaption: (level: string, profile: string): string => `Links: ${level}, ${profile}`,
  linkColumns: ["From", "What it is", "To", "What it is", "Kind of call", "Calls"],
  shown: (from: number, to: number, total: number): string => `Links ${from} to ${to} of ${total}, the most calls first.`,
  noLinks: "There are no links at this level.",
  earlier: "Earlier links",
  later: "Later links",
  noMap: "There is no map in this build. A map is made when a release is cut, and this build was not cut as a release.",
  unreadable: "The system map could not be read just now. Nothing is shown. Try again in a few minutes.",
} as const;

/** The five levels, as the links form offers them. */
export const LEVELS = [
  { value: "0", text: "Level 0: the three tiers" },
  { value: "1", text: "Level 1: areas, groups of routes and stores" },
  { value: "2", text: "Level 2: pages" },
  { value: "3", text: "Level 3: sections and families of routes" },
  { value: "4", text: "Level 4: every section, route and store method" },
] as const;

export const PROFILES = [
  { value: "lite", text: "Lite (one server)" },
  { value: "cluster", text: "Cluster" },
] as const;

const BOX_WORDS: Record<string, string> = {
  layer: "Tier", area: "Area", page: "Page", section: "Part of a page", group: "Group of routes", "route group": "Family of routes",
  route: "Route", method: "Store method", port: "Port", store: "Store", component: "Service", adapter: "Adapter",
};
const KIND_WORDS: Record<string, string> = { read: "Reads", write: "Writes", push: "Pushes back", background: "Background work", all: "All calls" };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isCell = (v: unknown): v is string | number => isString(v) || isCount(v);

export interface StoryView {
  id: string;
  title: string;
  message: string;
  columns: string[];
  rows: (string | number)[][];
}

export type MapView =
  | { shipped: false }
  | { shipped: true; release: string; commit: string; generated: string; build: string | null; previous: string | null; routes: number; pages: number; links: number; stories: StoryView[] };

/** `SystemMapSummary`, or `undefined` for a body that is not one. */
export function mapView(body: unknown): MapView | undefined {
  if (!isObject(body) || typeof body["shipped"] !== "boolean") return undefined;
  if (body["shipped"] === false) return { shipped: false };
  const { release, commit, generated, previous, routes, pages, links, stories, build_version: build } = body;
  if (!isString(release) || !isString(commit) || !isString(generated) || !isCount(routes) || !isCount(pages) || !isCount(links)) return undefined;
  if (!(previous === null || previous === undefined || isString(previous)) || !(build === null || build === undefined || isString(build))) return undefined;
  if (!Array.isArray(stories)) return undefined;
  const views: StoryView[] = [];
  for (const s of stories) {
    if (!isObject(s) || !isString(s["id"]) || !isString(s["title"]) || !isString(s["message"]) || !isObject(s["table"])) return undefined;
    const { columns, rows } = s["table"];
    if (!Array.isArray(columns) || !columns.every(isString) || !Array.isArray(rows)) return undefined;
    if (!rows.every((r) => Array.isArray(r) && r.every(isCell))) return undefined;
    views.push({ id: s["id"], title: s["title"], message: s["message"], columns, rows: rows as (string | number)[][] });
  }
  return { shipped: true, release, commit, generated: generated.slice(0, 10), build: build ?? null, previous: previous ?? null, routes, pages, links, stories: views };
}

export interface LinksView {
  total: number;
  offset: number;
  rows: string[][];
  /** The same links for the drawing: boxes by name and kind in words, the call's own name, and its calls. */
  edges: { s: string; sk: string; t: string; tk: string; k: string; n: number }[];
}

/** `SystemMapLinks`, each link a row of words; `undefined` for a body that is not one. */
export function linksView(body: unknown): LinksView | undefined {
  if (!isObject(body) || body["shipped"] !== true || !isCount(body["total"]) || !isCount(body["offset"]) || !Array.isArray(body["links"])) return undefined;
  const rows: string[][] = [];
  const edges: LinksView["edges"] = [];
  for (const l of body["links"]) {
    if (!isObject(l) || !isString(l["source"]) || !isString(l["source_kind"]) || !isString(l["target"]) || !isString(l["target_kind"]) || !isString(l["kind"]) || !isCount(l["count"])) return undefined;
    edges.push({ s: l["source"], sk: BOX_WORDS[l["source_kind"]] ?? l["source_kind"], t: l["target"], tk: BOX_WORDS[l["target_kind"]] ?? l["target_kind"], k: l["kind"], n: l["count"] });
    rows.push([l["source"], BOX_WORDS[l["source_kind"]] ?? l["source_kind"], l["target"], BOX_WORDS[l["target_kind"]] ?? l["target_kind"], KIND_WORDS[l["kind"]] ?? l["kind"], String(l["count"])]);
  }
  return { total: body["total"], offset: body["offset"], rows, edges };
}
