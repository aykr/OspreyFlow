/**
 * Admin › API register's words and the view it is drawn from (0.7.7 item API-6; the owner's D-378 and D-381; it replaces 0.7.6 API-1's
 * API reference, whose file name this keeps). Nothing here is a call or a right: the right a route needs is what the Conduit's document says
 * (`x-osprey-right`), named in the words the rest of Admin uses. A document that is not the shape held is no view (rule 2): the page then
 * says the register could not be read, and draws no part.
 *
 * The register's own fields (D-378: area, summary, audience, used_by, reason, decision) come with seat 1's API-2. They are read OPTIONALLY,
 * so the page works before and after it merges: each is the operation's key of that name, or the same with the document's `x-osprey-`
 * prefix; one that is missing is "not recorded yet", and one that is present but empty is a statement (no page uses the route).
 */
import { rightName, rolesHolding } from "@ospreyflow/glass-shared";
import type { Right } from "@ospreyflow/glass-shared";

import CHANGES from "../apiRegisterChanges.json" with { type: "json" };

const plural = (n: number, one: string, many: string = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export const VIEWS = ["routes", "out", "changed", "kept"] as const;
export type ViewId = (typeof VIEWS)[number];
export const MODES = ["does", "who", "changed"] as const;
export type ModeId = (typeof MODES)[number];

export const ADMIN_API_REFERENCE_WORDS = {
  title: "Admin: API register",
  lede: (version: string | undefined): string =>
    `Every route the service offers in ${version === undefined ? "this release" : `release ${version}`}: what it does, the right it needs and what uses it. It is made from the release itself, so nobody can change it here.`,
  systemMap: "To see how the parts connect, open the System map.",
  tabsLabel: "API register views",
  tabs: { routes: "Routes", out: "For other systems", changed: "What changed", kept: "No page uses these" } as Record<ViewId, string>,
  filterLabel: "Filter routes",
  filterPlaceholder: "Path, words, right or page",
  filterButton: "Filter",
  areaLabel: "Area",
  allAreas: "All areas",
  allOf: (top: string): string => `All of ${top}`,
  modeLabel: "Colour shows",
  modes: { does: "What it does", who: "Who it is for", changed: "What changed in 0.7.7" } as Record<ModeId, string>,
  showAll: "Show every route",
  shown: (n: number, of: number, areas: number): string =>
    n === of ? `${plural(of, "route")} in ${plural(areas, "area")}.` : `Showing ${n} of ${plural(of, "route")} in ${plural(areas, "area")}.`,
  noMatch: "No route matches. Change the filter or the area.",
  groupCount: (n: number): string => `(${n} shown)`,
  download: "Download the register (JSON)",
  skipMap: "Go to the list of routes",
  mapHeading: "The map",
  mapHint: "One square for each route. Point at a square, or press Tab and use the arrow keys, and its details show here. Enter opens its page.",
  panelEmpty: "Choose a square",
  listHeading: "The same routes as a list",
  smaller: "smaller groups",
  columns: ["Method", "Path", "What it does", "Right needed", "Used by"],
  keptColumns: ["Method", "Path", "What it does", "Right needed", "Why it is kept"],
  outColumns: ["Account", "What it is for", "Routes it can call", "Agreed in"],
  rightNone: "None of its own",
  other: "Other",
  everythingElse: "Everything else",
  noSummary: "No summary given.",
  notRecorded: "Not recorded yet",
  noPage: "No page",
  unreadable: "The API register could not be read just now. Nothing is shown. Try again in a few minutes.",
  countLine: (n: number): string => `${plural(n, "route")} in this release`,
  kinds: { reads: "Reads", adds: "Adds", changes: "Changes", removes: "Removes", people: "People", system: "Another system", same: "Same as 0.7.6", new: "New, merged, or now on a page", unknown: "Not recorded yet" } as Record<string, string>,
  outHeading: "For other systems",
  outLede: "Every account here belongs to a system, not a person. It can call the routes listed beside it and nothing else.",
  outNone: "There is no other way in for another system.",
  outNotRecorded: "Who each route is for is not recorded in this release yet.",
  changedHeading: "Changed since 0.7.6",
  changedLede: "If a script of yours calls the service, check it against this list.",
  changedColumns: ["Change", "Route in 0.7.6", "What happened", "Use now", "Decision"],
  nothingReplaces: "Nothing replaces it",
  keptHeading: "No page uses these",
  keptLede: "Every other route is used by at least one page. These are kept for the reason given.",
  keptNotRecorded: "Which routes no page uses is not recorded in this release yet.",
  keptNone: "Every route is used by a page.",
  noReason: "No reason given.",
  registerBack: "API register",
  facts: { for: "For", right: "Right needed", reaches: "Who reaches what", usedBy: "Used by", kept: "Why it is kept", decision: "Decision" },
  send: "What you send",
  sendColumns: ["Field", "Rule"],
  refusals: "When it says no",
  refusalColumns: ["Code", "Why"],
  needed: "Needed",
  optional: "Optional",
  where: { path: "in the address", query: "in the query", header: "in a header", cookie: "in a cookie" } as Record<string, string>,
  body: "The body of the request",
} as const;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;
/** The top-level areas, in the order the map draws them. */
export const TOPS = ["Cases", "Load data", "Admin", ADMIN_API_REFERENCE_WORDS.everythingElse] as const;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";

export interface ParamView {
  name: string;
  where: string;
  required: boolean;
  description: string;
}
export interface RouteView {
  /** `GET /v1/x`: what the route's own page is asked for by. */
  key: string;
  method: string;
  path: string;
  summary: string;
  /** The finer area (the register's own word, else the tag, else the path's first words) and the top-level area it falls in. */
  area: string;
  top: string;
  /** The right's name in words, or `null` for a route with none of its own. */
  right: string | null;
  rightCode: string | null;
  /** The register's fields: `undefined` when the document does not carry them yet. */
  audience: string | undefined;
  usedBy: string[] | undefined;
  reason: string | undefined;
  decision: string | undefined;
  params: ParamView[];
  hasBody: boolean;
  bodyRequired: boolean;
  refusals: { code: string; why: string }[];
  tag: string;
}

/** A register field, by its one agreed name (D-378: area, group, summary, audience, used_by, reason, decision); `null` where it is there and not words; `undefined` where it is not there. */
const textField = (raw: Record<string, unknown>, name: string): string | null | undefined => {
  const v = raw[name];
  return v === undefined ? undefined : isString(v) ? v : null;
};
function listField(raw: Record<string, unknown>, name: string): string[] | null | undefined {
  const v = raw[name];
  if (v === undefined) return undefined;
  const items = isString(v) ? v.split(";") : Array.isArray(v) && v.every(isString) ? v : null;
  return items === null ? null : items.map((s) => s.trim()).filter((s) => s !== "");
}

function paramsOf(raw: unknown): ParamView[] {
  if (!Array.isArray(raw)) return [];
  const out: ParamView[] = [];
  for (const p of raw) {
    if (!isObject(p) || !isString(p["name"])) continue;
    out.push({ name: p["name"], where: isString(p["in"]) ? p["in"] : "query", required: p["required"] === true, description: isString(p["description"]) ? p["description"] : "" });
  }
  return out;
}
function refusalsOf(raw: unknown): { code: string; why: string }[] {
  if (!isObject(raw)) return [];
  return Object.entries(raw)
    .filter(([code]) => /^[45]\d\d$/.test(code))
    .map(([code, r]) => ({ code, why: isObject(r) && isString(r["description"]) ? r["description"] : "" }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

function routeOf(method: string, path: string, raw: unknown): RouteView | undefined {
  if (!isObject(raw)) return undefined;
  const right = raw["x-osprey-right"];
  if (right !== null && !(isString(right) && /^[a-z_]+$/.test(right))) return undefined;
  if (raw["summary"] !== undefined && !isString(raw["summary"])) return undefined;
  const tags = raw["tags"];
  if (tags !== undefined && !(Array.isArray(tags) && tags.every(isString))) return undefined;
  const area = textField(raw, "area");
  const group = textField(raw, "group");
  const audience = textField(raw, "audience");
  const reason = textField(raw, "reason");
  const decision = textField(raw, "decision");
  const usedBy = listField(raw, "used_by");
  if ([area, group, audience, reason, decision].some((v) => v === null) || usedBy === null) return undefined;
  // D-378 and the adviser's answers: `group` is one of the four top areas; `audience` is `people`, or `outside` and the system's name.
  if (typeof group === "string" && !(TOPS as readonly string[]).includes(group)) return undefined;
  if (typeof audience === "string" && audience !== "people" && !/^outside \S/.test(audience)) return undefined;
  const body = isObject(raw["requestBody"]) ? raw["requestBody"] : undefined;
  const declared: string = area !== undefined && area !== null && area !== "" ? area : ((tags as string[] | undefined)?.[0] ?? "");
  return {
    key: `${method.toUpperCase()} ${path}`,
    method: method.toUpperCase(),
    path,
    summary: isString(raw["summary"]) && raw["summary"] !== "" ? raw["summary"] : ADMIN_API_REFERENCE_WORDS.noSummary,
    // "" until `routesOf` has seen the whole document: an untagged route's area depends on how many routes share its path's words.
    area: declared,
    top: (group as string | undefined) ?? ADMIN_API_REFERENCE_WORDS.everythingElse,
    tag: declared,
    right: right === null ? null : rightName(right),
    rightCode: right,
    audience: audience as string | undefined,
    usedBy: usedBy as string[] | undefined,
    reason: reason as string | undefined,
    decision: decision as string | undefined,
    params: paramsOf(raw["parameters"]),
    hasBody: body !== undefined,
    bodyRequired: body?.["required"] === true,
    refusals: refusalsOf(raw["responses"]),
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
 * The area of each route that carries neither the register's `area` nor a tag: its path's first word ("Admin", "Investigations"); and where
 * that area holds more than `SPLIT_OVER` routes, the next word too for each word with `SPLIT_MIN` routes or more. A path with no word at all
 * is the one "Other". This is the page's fallback before API-2's `area` is in the document.
 */
function withAreas(routes: RouteView[]): RouteView[] {
  const untagged = routes.filter((r) => r.area === "");
  const perFirst = new Map<string, number>();
  const perPair = new Map<string, number>();
  for (const r of untagged) {
    const [first, next] = wordsOfPath(r.path);
    if (first === undefined) continue;
    perFirst.set(first, (perFirst.get(first) ?? 0) + 1);
    if (next !== undefined) perPair.set(`${first}\n${next}`, (perPair.get(`${first}\n${next}`) ?? 0) + 1);
  }
  return routes.map((r) => {
    if (r.area !== "") return r;
    const [first, next] = wordsOfPath(r.path);
    if (first === undefined) return { ...r, area: ADMIN_API_REFERENCE_WORDS.other };
    const split = (perFirst.get(first) ?? 0) > SPLIT_OVER && next !== undefined && (perPair.get(`${first}\n${next}`) ?? 0) >= SPLIT_MIN;
    return { ...r, area: split ? `${titled(first)}: ${titled(next)}` : titled(first) };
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

/** The routes a 0.7.7 change touches, by key: a route given a page, and the route a merged one went into. */
const CHANGED = new Set(
  (CHANGES.changes as { change: string; method: string; path: string; use: string | null }[]).flatMap((c) => (c.change === "Now on a page" ? [`${c.method} ${c.path}`] : c.use !== null ? [c.use] : [])),
);

/** What colour a route's square is, in a mode: a key of `kinds`. */
export function kindOf(r: RouteView, mode: ModeId): string {
  if (mode === "does") return r.method === "GET" || r.method === "HEAD" || r.method === "OPTIONS" ? "reads" : r.method === "POST" ? "adds" : r.method === "DELETE" ? "removes" : "changes";
  if (mode === "changed") return CHANGED.has(r.key) ? "new" : "same";
  if (r.audience === undefined) return "unknown";
  return r.audience === "people" ? "people" : "system";
}
export const KIND_ORDER: Record<ModeId, string[]> = { does: ["reads", "adds", "changes", "removes"], who: ["people", "system"], changed: ["same", "new"] };

export const usedByText = (r: RouteView): string => (r.usedBy === undefined ? ADMIN_API_REFERENCE_WORDS.notRecorded : r.usedBy.length === 0 ? ADMIN_API_REFERENCE_WORDS.noPage : r.usedBy.join(", "));

export interface BlockView {
  name: string;
  routes: RouteView[];
}
export interface TopView {
  top: string;
  /** "(3 shown)": the routes of the area left by the filter. */
  count: string;
  routes: RouteView[];
  /** The map's blocks of squares: areas of four routes or more by name, the rest together. Squares are all the area's routes, matched or not. */
  blocks: BlockView[];
  mapRoutes: RouteView[];
}
export interface ReferenceView {
  total: number;
  shown: number;
  groups: TopView[];
  /** Routes by their square's colour, in each mode, over the whole register. */
  legend: { id: string; label: string; n: number }[];
  /** The area choices: each top area and the finer areas in it. */
  choices: string[];
  matched: Set<string>;
}

export interface Filter {
  q: string;
  area: string;
}
const order = (a: RouteView, b: RouteView): number => a.path.localeCompare(b.path) || METHODS.indexOf(a.method.toLowerCase() as (typeof METHODS)[number]) - METHODS.indexOf(b.method.toLowerCase() as (typeof METHODS)[number]);

/** The area choices: the four top areas the register holds (a finer area is found by the words filter, which reads it). */
export const areaChoices = (routes: readonly RouteView[]): string[] => TOPS.filter((top) => routes.some((r) => r.top === top));
export const knownArea = (routes: readonly RouteView[], area: string): boolean => area === "" || areaChoices(routes).includes(area as (typeof TOPS)[number]);

const inArea = (r: RouteView, area: string): boolean => area === "" || r.top === area;
const holds = (r: RouteView, q: string): boolean =>
  [r.method, r.path, r.summary, r.area, r.top, r.right ?? "", r.rightCode ?? "", (r.usedBy ?? []).join(" "), r.reason ?? "", r.decision ?? ""].some((s) => s.toLowerCase().includes(q));

/** The routes that hold the words (any case) and fall in the area, by top area; the map keeps every square of each top area the filter reaches. */
export function referenceView(routes: readonly RouteView[], filter: Filter, mode: ModeId = "does"): ReferenceView {
  const q = filter.q.trim().toLowerCase();
  const kept = routes.filter((r) => inArea(r, filter.area) && (q === "" || holds(r, q)));
  const matched = new Set(kept.map((r) => r.key));
  const groups: TopView[] = TOPS.map((top) => {
    const list = kept.filter((r) => r.top === top).sort(order);
    const mapRoutes = routes.filter((r) => r.top === top && (filter.area === "" ? true : routes.some((k) => k.top === top && inArea(k, filter.area)))).sort(order);
    const by = new Map<string, RouteView[]>();
    for (const r of mapRoutes) by.set(r.area, [...(by.get(r.area) ?? []), r]);
    const big = [...by.entries()].filter(([, l]) => l.length >= 4).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    const rest = [...by.values()].filter((l) => l.length < 4).flat();
    const blocks = big.map(([name, l]) => ({ name, routes: l }));
    if (rest.length > 0) blocks.push({ name: ADMIN_API_REFERENCE_WORDS.smaller, routes: rest });
    return { top, count: ADMIN_API_REFERENCE_WORDS.groupCount(list.length), routes: list, blocks, mapRoutes };
  }).filter((g) => g.mapRoutes.length > 0 || g.routes.length > 0);
  const legend = KIND_ORDER[mode].map((id) => ({ id, label: ADMIN_API_REFERENCE_WORDS.kinds[id] ?? id, n: routes.filter((r) => kindOf(r, mode) === id).length }));
  return { total: routes.length, shown: kept.length, groups, legend, choices: areaChoices(routes), matched };
}

/** "Who each route is for" as accounts: the routes whose audience is a system outside the service, by audience. */
export function accountsOf(routes: readonly RouteView[]): { account: string; purpose: string[]; routes: RouteView[]; decisions: string[] }[] {
  const by = new Map<string, RouteView[]>();
  for (const r of routes) if (r.audience !== undefined && kindOf(r, "who") === "system") by.set(r.audience.slice("outside ".length), [...(by.get(r.audience.slice("outside ".length)) ?? []), r]);
  return [...by.entries()].map(([account, list]) => ({
    account,
    purpose: list.map((r) => r.summary),
    routes: [...list].sort(order),
    decisions: [...new Set(list.map((r) => r.decision ?? "").filter((d) => d !== ""))],
  }));
}

/** The routes the register says no page uses (an empty `used_by`), with the reason. */
export const keptRoutes = (routes: readonly RouteView[]): RouteView[] => routes.filter((r) => r.usedBy !== undefined && r.usedBy.length === 0).sort(order);
export const hasUsedBy = (routes: readonly RouteView[]): boolean => routes.some((r) => r.usedBy !== undefined);
export const hasAudience = (routes: readonly RouteView[]): boolean => routes.some((r) => r.audience !== undefined);
export const routeHref = (base: string, r: RouteView): string => `${base}&route=${encodeURIComponent(r.key)}`;

/** What the changes file says of the routes in 0.7.6 that are gone or changed: each row with the route that took its place, where the register still holds it. */
export interface ChangeRow {
  change: string;
  method: string;
  path: string;
  what: string;
  use: string | null;
  decision: string;
}
export const changeRows = (): ChangeRow[] => CHANGES.changes as ChangeRow[];

/**
 * Who reaches what, worked out from the route's right and the roles record the product already has (`help/roles.ts`, by
 * `rolesHolding`); never written by hand. A route with no right of its own asks nothing of a role.
 */
export function whoReaches(r: RouteView): string | undefined {
  if (r.rightCode === null) return undefined;
  const roles = rolesHolding(r.rightCode as Right);
  return roles.length > 0
    ? `${r.right}: the built-in roles ${roles.join(", ")}, and any role or person given it. Which records it reaches is the route's own rule.`
    : `${r.right}: no built-in role holds it; it is given singly or in a custom role.`;
}
