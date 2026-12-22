/**
 * Admin › API reference's words and the view it is drawn from (0.7.6 item API-1; the owner's rulings D-184 and D-186). Nothing here is a
 * call or a right: the right a route needs is what the Conduit's document says (`x-osprey-right`), named in the words the rest of Admin
 * uses. A document that is not the shape held is no view (rule 2): the page then says the reference could not be read, and draws no part.
 */
import { rightName } from "@ospreyflow/glass-shared";

const plural = (n: number, one: string, many: string = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export const ADMIN_API_REFERENCE_WORDS = {
  title: "Admin: API reference",
  lede: (version: string | undefined): string =>
    `Every route the service offers in ${version === undefined ? "this release" : `release ${version}`}: what it does and the right it needs. Read only: nothing is sent from this page.`,
  filterLabel: "Filter routes",
  filterPlaceholder: "Path, words or right",
  filterButton: "Filter",
  showAll: "Show every route",
  /** The one count line: every route, or the routes the filter left, and the areas they fall in. */
  shown: (n: number, of: number, areas: number): string =>
    n === of ? `${plural(of, "route")} in ${plural(areas, "area")}.` : `Showing ${n} of ${plural(of, "route")} in ${plural(areas, "area")}.`,
  noMatch: "No route matches what you typed. Change the filter, or show every route.",
  groupCount: (n: number): string => `(${n} shown)`,
  download: "Download the list (JSON)",
  columns: ["Method", "Path", "What it does", "Right needed"],
  rightNone: "None of its own",
  other: "Other",
  noSummary: "No summary given.",
  unreadable: "The API reference could not be read just now. Nothing is shown. Try again in a few minutes.",
  countLine: (n: number): string => `${plural(n, "route")} in this release`,
} as const;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";

export interface RouteView {
  method: string;
  path: string;
  summary: string;
  tag: string;
  /** The right's name in words, or `null` for a route with none of its own. */
  right: string | null;
  rightCode: string | null;
}
export interface GroupView {
  tag: string;
  /** "(3 shown)": the routes of the group left by the filter. */
  count: string;
  routes: RouteView[];
}
export interface ReferenceView {
  total: number;
  shown: number;
  groups: GroupView[];
}

function routeOf(method: string, path: string, raw: unknown): RouteView | undefined {
  if (!isObject(raw)) return undefined;
  const right = raw["x-osprey-right"];
  if (right !== null && !(isString(right) && /^[a-z_]+$/.test(right))) return undefined;
  if (raw["summary"] !== undefined && !isString(raw["summary"])) return undefined;
  const tags = raw["tags"];
  if (tags !== undefined && !(Array.isArray(tags) && tags.every(isString))) return undefined;
  return {
    method: method.toUpperCase(),
    path,
    summary: isString(raw["summary"]) && raw["summary"] !== "" ? raw["summary"] : ADMIN_API_REFERENCE_WORDS.noSummary,
    // "" until `routesOf` has seen the whole document: an untagged route's area depends on how many routes share its path's words.
    tag: (tags as string[] | undefined)?.[0] ?? "",
    right: right === null ? null : rightName(right),
    rightCode: right,
  };
}

/** An area of more than this many routes is split by the next word of its paths (where that word has `SPLIT_MIN` routes or more). */
const SPLIT_OVER = 60;
const SPLIT_MIN = 5;

/** A path's words after `/v1`, without its `{parameters}`: `/v1/investigations/{id}/rules/x` is investigations, rules, x. */
function wordsOfPath(path: string): string[] {
  const parts = path.split("/").filter((s) => s !== "");
  if (parts[0] === "v1") parts.shift();
  return parts.filter((s) => !s.startsWith("{"));
}

const titled = (word: string): string => {
  const spaced = word.replace(/[-_]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/**
 * The area of each route that declares no tag (the live Conduit declares none): its path's first word ("Admin", "Investigations",
 * "Datasets"); and where that area holds more than `SPLIT_OVER` routes, the next word too ("Investigations: Rules") for each word that
 * has `SPLIT_MIN` routes or more, the rest staying in the area. A path with no word at all is the one "Other". A declared tag always wins.
 */
function withAreas(routes: RouteView[]): RouteView[] {
  const untagged = routes.filter((r) => r.tag === "");
  const perFirst = new Map<string, number>();
  const perPair = new Map<string, number>();
  for (const r of untagged) {
    const [first, next] = wordsOfPath(r.path);
    if (first === undefined) continue;
    perFirst.set(first, (perFirst.get(first) ?? 0) + 1);
    if (next !== undefined) perPair.set(`${first}\n${next}`, (perPair.get(`${first}\n${next}`) ?? 0) + 1);
  }
  return routes.map((r) => {
    if (r.tag !== "") return r;
    const [first, next] = wordsOfPath(r.path);
    if (first === undefined) return { ...r, tag: ADMIN_API_REFERENCE_WORDS.other };
    const split = (perFirst.get(first) ?? 0) > SPLIT_OVER && next !== undefined && (perPair.get(`${first}\n${next}`) ?? 0) >= SPLIT_MIN;
    return { ...r, tag: split ? `${titled(first)}: ${titled(next)}` : titled(first) };
  });
}

/** Every route of the document, or `undefined` when the document is not the shape held. */
export function routesOf(document: unknown): RouteView[] | undefined {
  if (!isObject(document) || !isObject(document["paths"])) return undefined;
  const routes: RouteView[] = [];
  for (const [path, item] of Object.entries(document["paths"])) {
    if (!isObject(item)) return undefined;
    for (const method of METHODS) {
      if (item[method] === undefined) continue;
      const route = routeOf(method, path, item[method]);
      if (route === undefined) return undefined;
      routes.push(route);
    }
  }
  return withAreas(routes);
}

/** The release the document names (`info.version`), if it names one in a form fit to print; otherwise `undefined`. */
export function versionOf(document: unknown): string | undefined {
  const info = isObject(document) ? document["info"] : undefined;
  const v = isObject(info) ? info["version"] : undefined;
  return isString(v) && /^[0-9A-Za-z][0-9A-Za-z.+-]{0,39}$/.test(v) ? v : undefined;
}

/** The routes that hold `query` (any case) in their method, path, summary, group or right, grouped by tag, groups and routes in order. */
export function referenceView(routes: readonly RouteView[], query: string): ReferenceView {
  const q = query.trim().toLowerCase();
  const kept = q === "" ? [...routes] : routes.filter((r) => [r.method, r.path, r.summary, r.tag, r.right ?? "", r.rightCode ?? ""].some((s) => s.toLowerCase().includes(q)));
  const byTag = new Map<string, RouteView[]>();
  for (const r of kept) byTag.set(r.tag, [...(byTag.get(r.tag) ?? []), r]);
  const groups = [...byTag.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, list]) => ({
      tag,
      count: ADMIN_API_REFERENCE_WORDS.groupCount(list.length),
      routes: [...list].sort((a, b) => a.path.localeCompare(b.path) || METHODS.indexOf(a.method.toLowerCase() as (typeof METHODS)[number]) - METHODS.indexOf(b.method.toLowerCase() as (typeof METHODS)[number])),
    }));
  return { total: routes.length, shown: kept.length, groups };
}
