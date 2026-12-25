/**
 * The Analyse panel on the case's graph (FC2; R96: "One Analyse panel: How are these two connected? (paths and connections merged),
 * Query, Metrics"; R97; the governing prototype's `graph` screen), drawn by the server in the side column's `connections` slot, where
 * Find connections stood, and complete with no script.
 *
 *   GET /cases/graph?case=<id>&analyse=connected|query|metrics[&source=<item>&target=<item>&steps=<n>]
 *
 * Its three tabs are links on the graph's own address; How are these connected? is a GET form of the items on the case's graph (its
 * working set as this reader may see it: `GET …/working-set/members`, which the page already reads for the strip), From, To and Up to
 * 3, 4, 5, 6 or 8 steps. A search asks one `POST …/paths` (`k` 1), whose route reads only what this reader may see (rule 3), and draws
 * the route as the prototype says it: the steps in order, each item by name, its link's type before it. The route's ids go to the
 * module to light on the graph (`analyseLit`), never as text; an item the route holds that the graph does not is counted. A choice the
 * form does not offer is said in words, and nothing is asked. Metrics counts each item's links on the case's graph from what the page
 * already read: no route, and nothing the reader is not sent. Query opens the query builder (`/cases/patterns`).
 *
 * Offered to a holder of `work_graph`, the one part the paths route and the members route take since S1 (`app.py`: `require_right(Right.
 * WORK_GRAPH)`, and `CASE_GRAPH_READS` as `work_graph`, R103; the review of FC2, M2): anyone else is told which right, and a reader whose rights could
 * not be read is told so (S1). The graph's items past the working-set cap (the members route's typed 409) are said in the cap's own
 * words, and items that could not be read are said so: neither is an empty graph (M3; rules 2 and 3). A refusal of the paths route is
 * said for what it is (S2).
 *
 * 028 (seat 5; v9's `graph.html`, its Analyse panel; D-225). The side column says "Analyse panel" over it. All three tabs' bodies are
 * drawn, the one asked for shown and the others `hidden`, so with scripts the module (`modules/graph/liveAnalyse.ts`) switches them in
 * place as a tab list, and without them the tabs stay links. How are these connected? says v9's hint (Shift-click 2 to 25 items) and keeps
 * Find connections and Find paths as pages of their own; Query holds the builder's first steps, Ask in words and a part to find, each a
 * plain post to the query builder's page (`/cases/patterns`), which stays their no-script route and deep link; Metrics hands the module
 * the most connected to light. Nothing new is read: what the page already read (the rights, the members) draws it.
 *
 * **Rights (D-225: by right, never role; hidden, not disabled).** Each tab is offered by the right its own page and route take
 * (`TAB_RIGHTS`): How are these connected? the paths route's (`work_graph`), Query the query builder's (`watch_in_case`), Metrics the
 * members route's (`work_graph`). A tab whose right the reader does not hold is not drawn, and with none the panel is not drawn
 * (`hidden`): never a disabled control. Ask in words is offered only with `ask_model` as well, the ask route's two rights. Rights that
 * could not be read are said so, with no tab. The routes refuse all the same (rule 4); the graph page answers a reader without
 * `work_graph` with the case's 404 page before the panel is reached (R151), so this is the panel's own guard, not the only one.
 */
import { createHmac } from "node:crypto";
import { withParts } from "@ospreyflow/glass-shared";

import { v1 } from "./conduit.js";
import type { Call, Reply } from "./conduit.js";
import { ANALYSE_WORDS } from "./views/analyseWords.js";
import { SUBMIT_RIGHTS, submitStep } from "./analyseSubmit.js";
import type { SubmitForm } from "./analyseSubmit.js";
import { CONNECT_MOST } from "./searchConnect.js";
import { capOf } from "./views/batchWords.js";
import { ASK_WORDS as PATTERN_ASK_WORDS, PATTERNS_WORDS, patternOf } from "./views/patternsWords.js";

/** FC1 part 3 (the review's M1): the check of the route the panel showed, so Add them to the case adds that route or nothing: HMAC-SHA256,
 * under the page's derived key (`app.locals["routeCheckKey"]`), of the reader (the session's subject), the case and the route's node and
 * link ids, each sorted, base64url. It names no id (rule 7). */
export function routeCheck(key: Buffer, reader: string, caseId: string, nodeIds: readonly string[], linkIds: readonly string[]): string {
  return createHmac("sha256", key).update(`route:${reader}\n${caseId}\n${[...nodeIds].sort().join(",")}\n${[...linkIds].sort().join(",")}`).digest("base64url");
}

/** The `ANALYSE_ACTIONS` ids the panel offers, each proved by a case in `keyboard/analyse.spec.ts`. */
export const OFFERED_ANALYSE_ACTIONS = [
  "find-how-two-items-are-connected-by-keyboard",
  "open-the-analyse-tabs-by-keyboard",
  // R97: Analyse on 2 to 25 chosen items, from the graph's selection bar.
  "connect-the-chosen-from-the-selection-bar-by-keyboard",
  // And from the selection's menu (\\, the ContextMenu key or Shift+F10), its item activated by Enter.
  "connect-the-chosen-from-the-selection-menu-by-keyboard",
  // FC1 (R96, C-0154): Add them to the case, under a found route with items off the graph.
  "add-a-found-routes-items-to-the-case-by-keyboard",
  // 0.7.7 W7 (FC5; C-0853): Submit a direct link, under a found route.
  "submit-a-direct-link-from-a-found-route-by-keyboard",
] as const;

export type AnalyseTab = "connected" | "query" | "metrics";
const TABS: readonly AnalyseTab[] = ["connected", "query", "metrics"];

/** 028 (D-225): the right each tab is offered by, the one its own page and route take (S1-P: the parts of `investigate` they ask): How
 * are these connected? the paths route's (`require_right(Right.WORK_GRAPH)`), Query the query builder's (`watchesInCase`, and every
 * pattern route's: `watch_in_case`), Metrics the members route's (`CASE_GRAPH_READS` as `work_graph`). A tab whose right is not held is
 * not drawn. */
export const TAB_RIGHTS: Readonly<Record<AnalyseTab, string>> = { connected: "work_graph", query: "watch_in_case", metrics: "work_graph" };
/** Ask in words takes the ask route's two rights (`POST …/patterns/ask`): `ask_model` as well as the tab's own. */
export const ASK_IN_WORDS_RIGHTS: readonly string[] = ["ask_model", "watch_in_case"];

/** The tab asked for: `null` for none (the first, How are these connected?), `undefined` for a value the panel has none of (a 404). */
export function analyseTabOf(query: Record<string, unknown>): AnalyseTab | null | undefined {
  const asked = query["analyse"];
  if (asked === undefined) return null;
  return typeof asked === "string" && (TABS as readonly string[]).includes(asked) ? (asked as AnalyseTab) : undefined;
}

interface Item {
  id: string;
  label: string;
}

interface Step {
  link: string | null;
  label: string;
}

export interface AnalyseView {
  tab: AnalyseTab;
  /** The address asked for the panel (`&analyse=`): it opens unfolded (`data-open-asked`). */
  asked: boolean;
  /** 028: the tabs the reader's rights allow (`TAB_RIGHTS`), in v9's order; none when the rights were not read. */
  tabs: { tab: AnalyseTab; text: string; href: string | null; current: boolean }[];
  /** 028 (D-225): no tab's right is held, so the panel is not drawn at all. */
  hidden?: true;
  needsRight?: string;
  /** The panel cannot analyse: the rights or the graph's items unread, or the items past the cap; said in place of the tab. */
  blocked?: string;
  items: Item[];
  form: { source: string; target: string; steps: number };
  stepChoices: readonly number[];
  said?: string;
  /** For 2 to 25 chosen: the items not joined to the first within the steps, by name. */
  unjoined?: string;
  steps?: Step[];
  offGraph?: string;
  /** FC1 (R96, C-0154): under a found route with items off the graph, to an Editor or Author: the search to add and the shown route's
   * check (the review's M1), never an id. */
  addPath?: { source: string; target: string; steps: number; route: string };
  /** FC1: what Add them to the case did, said once on the way back. */
  added?: string;
  /** 0.7.7 W7 (FC5; C-0853): under a found route whose items are all on the graph, to a person the analysis-links route would answer
   * (`submit_data` and `investigate`, at the Editor level): *Submit a direct link…*, the search and the shown route's check for its post,
   * the step's address, and, once the step is asked for (`&submit=1`), its form or why there is none. Never an id. */
  submit?: { href: string; cancelHref: string; source: string; target: string; steps: number; route: string; open: boolean; form?: SubmitForm; said?: string };
  /** 065 item 2 (p19, p21): what Save result or Cite in a dossier did, said once on the way back. */
  saved?: string;
  /** 065 item 2 (v9): under a found route, to a holder of `SAVE_RIGHTS`: the search Save result posts and, to a holder of `CITE_RIGHTS`,
   * Cite in a dossier's step. */
  save?: { source: string; target: string; steps: number; citeHref?: string };
  /** 065 item 2: Cite in a dossier's step (`&cite=1`): the case's dossiers to choose from, or why there are none to choose. */
  cite?: { dossiers: { id: string; title: string }[]; said?: string };
  /** 065 item 2 (v9): Clear, back to the empty question, under any answer. */
  clearHref?: string;
  /** 065 item 2 (p20; v9's Query tab): the pattern the query builder ran, as v9's sentence (each part's type, each link's type, in
   * order), its words as one line for a saved result's title, and the pattern itself for Run the query and Save result. */
  queryRun?: { parts: { text: string; link: boolean }[]; title: string; pattern: string; action: string };
  /** 065 item 2 (p20): under the matches, to a holder of `SAVE_RIGHTS`: the pattern Save result posts and, to a holder of
   * `CITE_RIGHTS`, Cite in a dossier's step. */
  querySave?: { pattern: string; citeHref?: string };
  problem?: string;
  /** FC3 (C-2108): over the tool's own answer to a question Ask AI's Try link put (`&via=ai`); never over a check or a refusal. */
  via?: { lead: string; rest: string };
  most?: string[];
  /** Metrics: items on the graph, but no link between any two of them (S4). */
  noLinks?: boolean;
  queryHref: string;
  /** 028: Find connections and Find paths, the pages of their own the tab keeps as deep links. */
  pages: { connections: string; paths: string };
  /** 028: Query's first steps, each a post to the query builder's page: the kinds of item on the case's graph for a part to find, and
   * Ask in words only for a holder of `ask_model` too (`ASK_IN_WORDS_RIGHTS`). The pattern they start from is the empty one. */
  query?: { action: string; pattern: string; types: string[]; ask: boolean };
  /** 028: Metrics' most connected, in the order said, for the module to light (never written as text). */
  mostIds?: string[];
  /** 028 slice b: the query builder's matches on Query: how many it sent, those on the graph by name, how many are not. */
  matched?: { said: string; names: string[]; offGraph?: string };
  /** 028 slice b: a `match=` the panel cannot take, said in place of the matches. */
  matchProblem?: string;
  /** 028 slice b: Metrics' Links between groups, by name, the first `BETWEEN_SHOWN`, and how many more (never cut silently). */
  between?: { names: string[]; more: number };
  words: typeof ANALYSE_WORDS;
  patternWords: { ask: typeof PATTERN_ASK_WORDS; typeLabel: string; addPart: string };
}

export interface Lit {
  nodes: string[];
  edges: string[];
}

const NAME_KEYS = ["name", "family_name", "value_normalised", "value_raw", "account_number", "title"] as const;

/** An item's name, by the boards' rule (`itemLabel`) on what the members route sends: its name, else its type. */
export function labelOf(node: { type?: unknown; properties?: unknown }): string {
  const properties = (typeof node.properties === "object" && node.properties !== null ? node.properties : {}) as Record<string, unknown>;
  for (const key of NAME_KEYS) {
    const value = properties[key];
    if (typeof value === "string" && value.trim()) {
      const given = properties["given_names"];
      if (key === "family_name" && typeof given === "string" && given.trim()) return `${value}, ${given}`;
      return value;
    }
  }
  return `Unnamed ${typeof node.type === "string" ? node.type : "item"}`;
}

const listOf = (body: unknown, key: string): Record<string, unknown>[] => {
  const list = (body as Record<string, unknown> | null)?.[key];
  return Array.isArray(list) ? list.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null) : [];
};

const href = (caseId: string, tab: AnalyseTab): string => `/cases/graph?case=${encodeURIComponent(caseId)}&analyse=${tab}#analyse`;

/** 065 item 2: How are these connected?'s search, as its form asks it: the address Save result and Cite in a dossier come back to. */
export const searchHref = (caseId: string, source: string, target: string, steps: number | string): string =>
  `/cases/graph?case=${encodeURIComponent(caseId)}&analyse=connected&source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}&steps=${steps}`;

/** The graph's items as the members route answered this reader: read, past the cap (its typed 409), or unread. */
export type MembersRead = { kind: "read"; json: unknown } | { kind: "over"; body: unknown } | { kind: "unread" };

/** What the members route's reply is to the panel: a 200 read, a 409 the cap's own refusal, anything else unread. */
export function membersRead(reply: Reply | undefined): MembersRead {
  if (reply?.status === 200) return { kind: "read", json: reply.json };
  if (reply?.status === 409 && capOf(reply.json) !== undefined) return { kind: "over", body: reply.json };
  return { kind: "unread" };
}

/** A refusal of the paths route in words (S2), as `paths.ts` tells them apart: the right, the case, a request it could not take. */
function pathsRefused(status: number | undefined): string {
  const words = ANALYSE_WORDS;
  if (status === 403) return words.needsRight;
  if (status === 404) return words.caseGone;
  if (status === 422) return words.notAsked;
  return words.unreadable;
}

/** 065 item 2 (p19, p21; D-225): the rights the Conduit's `POST …/results` takes (`require_right(Right.RECORD_ASSESSMENT)` and
 * `require_right(Right.WORK_GRAPH)`), so Save result is offered only to a holder of both: hidden, not disabled. */
export const SAVE_RIGHTS = ["record_assessment", "work_graph"] as const;
/** S1-P (027, choice 5): Cite in a dossier saves the result and then cites it (`POST …/dossiers/{id}/results`, `_CHANGE_DOSSIERS` as
 * `work_dossiers`), its step reading the case's dossiers (`GET …/dossiers`, `work_dossiers`): the save's rights and the dossiers' part. */
export const CITE_RIGHTS = [...SAVE_RIGHTS, "work_dossiers"] as const;

/** 065 item 2 (p20): the pattern the query builder ran, as v9 says it: "Find **Person** → *uses* → **Device**." Each part's type (and its
 * pinned item's name, where it has one), each link's type in words, in the links' order from the first part. */
export function patternSentence(raw: unknown, caseId: string): AnalyseView["queryRun"] | undefined {
  const state = patternOf(raw);
  if (state === undefined || state.nodes.length === 0) return undefined;
  const typeOf = new Map(state.nodes.map((n) => [n.var, n.pinnedLabel !== null ? `${n.entityType} ${n.pinnedLabel}` : n.entityType]));
  const first = state.nodes[0] as { var: string };
  const parts: { text: string; link: boolean }[] = [{ text: typeOf.get(first.var) ?? "", link: false }];
  for (const e of state.edges) parts.push({ text: e.edgeType.toLowerCase().replace(/_/g, " "), link: true }, { text: typeOf.get(e.toVar) ?? "", link: false });
  const title = `${ANALYSE_WORDS.sentenceFind} ${parts.map((p) => p.text).join(" → ")}.`;
  return { parts, title, pattern: raw as string, action: `/cases/patterns?case=${encodeURIComponent(caseId)}` };
}

/** 065 item 2: a case's dossiers as `GET …/dossiers` answers them, each by its hypothesis; `undefined` where the body is not the route's. */
function dossierChoices(body: unknown): { id: string; title: string }[] | undefined {
  const list = (body as Record<string, unknown> | null)?.["dossiers"];
  if (!Array.isArray(list)) return undefined;
  const out: { id: string; title: string }[] = [];
  for (const d of list as unknown[]) {
    const row = d as Record<string, unknown> | null;
    if (row === null || typeof row !== "object" || typeof row["id"] !== "string" || typeof row["hypothesis"] !== "string") return undefined;
    out.push({ id: row["id"], title: row["hypothesis"] });
  }
  return out;
}

/** 065 item 2: Cite in a dossier's step: the case's dossiers (`GET …/dossiers`, as the person), or why there are none to choose. */
async function citeChoices(ask: (call: Call) => Promise<Reply | undefined>, caseId: string): Promise<NonNullable<AnalyseView["cite"]> | "ended"> {
  const words = ANALYSE_WORDS;
  const read = await ask({ path: v1("investigations", caseId, "dossiers") });
  if (read?.status === 401) return "ended";
  const dossiers = read?.status === 200 ? dossierChoices(read.json) : undefined;
  return dossiers === undefined ? { dossiers: [], said: words.dossiersUnread } : dossiers.length === 0 ? { dossiers, said: words.noDossiers } : { dossiers };
}

/** The panel for this request, or `ended` when the paths route said the session has ended. `lit` is what the module lights. */
export async function analysePanel(input: {
  caseId: string;
  query: Record<string, unknown>;
  tab: AnalyseTab | null;
  held: unknown;
  members: MembersRead;
  ask: (call: Call) => Promise<Reply | undefined>;
  /** FC3 (the review's S2): whether this pair is among the latest Ask answer's own Try pairs for this reader and case; asked only for
   * `via=ai` past every check, so the label is never the address's alone. `ended` when the read said the session has ended. */
  aiNamed?: (source: string, target: string) => Promise<boolean | "ended">;
  /** FC1 (R96): whether the reader may add to the case (an Editor or Author: `add-by-ids`' own level), asked only under a found route
   * with items off the graph. The route decides all the same (rule 4). */
  mayAdd?: () => Promise<boolean | "ended">;
  /** FC1 part 3 (the review's M1): the shown route's check for this reader and case (`routeCheck`), carried in the add's form. */
  routeKey?: (nodeIds: readonly string[], linkIds: readonly string[]) => string;
  /** 0.7.7 W7: what the person had chosen on Submit a direct link's step when the route refused it, to draw the step again with it. */
  submitKept?: Record<string, string>;
}): Promise<{ view: AnalyseView; lit?: Lit } | "ended"> {
  const { caseId, query } = input;
  const tab = input.tab ?? "connected";
  const words = ANALYSE_WORDS;
  const graph = input.members.kind === "read" ? input.members.json : undefined;
  const nodes = listOf(graph, "nodes").filter((n) => typeof n["id"] === "string");
  const items: Item[] = nodes.map((n) => ({ id: n["id"] as string, label: labelOf(n) })).sort((a, b) => a.label.localeCompare(b.label, "en-GB"));
  const labels = new Map(items.map((i) => [i.id, i.label]));
  const q = `?case=${encodeURIComponent(caseId)}`;
  // S1 (0.7.7): a split whole is read as its parts, as the Conduit reads it, so each tab asks its own part.
  const held = Array.isArray(input.held) ? (withParts((input.held as unknown[]).filter((r): r is string => typeof r === "string")) as unknown[]) : undefined;
  // 028 (D-225): the tabs this reader's rights allow; the one asked for, or the first allowed when its right is not held.
  const allowed = held === undefined ? [] : TABS.filter((t) => held.includes(TAB_RIGHTS[t]));
  const shown = allowed.includes(tab) ? tab : (allowed[0] ?? tab);
  const bare: AnalyseView = {
    tab: shown,
    asked: input.tab !== null,
    tabs: allowed.map((t) => ({ tab: t, text: words.tabs[t], href: t === shown ? null : href(caseId, t), current: t === shown })),
    items: [],
    form: { source: "", target: "", steps: words.stepsDefault },
    stepChoices: words.stepChoices,
    queryHref: `/cases/patterns${q}`,
    pages: { connections: `/cases/connections${q}`, paths: `/cases/paths${q}` },
    words,
    patternWords: { ask: PATTERN_ASK_WORDS, typeLabel: PATTERNS_WORDS.typeLabel, addPart: PATTERNS_WORDS.addPart },
  };
  if (held === undefined) return { view: { ...bare, blocked: words.rightsUnread } };
  // No tab's right held: nothing of the panel is drawn, and nothing is asked (hidden, never disabled).
  if (allowed.length === 0) return { view: { ...bare, hidden: true } };
  if (input.members.kind === "over") return { view: { ...bare, blocked: `${capOf(input.members.body) ?? ""} ${words.overCap}` } };
  if (input.members.kind === "unread") return { view: { ...bare, blocked: words.itemsUnread } };
  const view: AnalyseView = { ...bare, items: allowed.includes("connected") ? items : [] };
  if (allowed.includes("query")) {
    const types = [...new Set(nodes.map((n) => n["type"]).filter((t): t is string => typeof t === "string" && t !== ""))].sort((a, b) => a.localeCompare(b, "en-GB"));
    view.query = { action: `/cases/patterns${q}`, pattern: JSON.stringify({ nodes: [], edges: [] }), types, ask: ASK_IN_WORDS_RIGHTS.every((r) => held.includes(r)) };
  }
  if (allowed.includes("metrics")) {
    const counts = new Map<string, number>();
    for (const e of listOf(graph, "edges")) {
      for (const end of [e["source"], e["target"]]) if (typeof end === "string" && labels.has(end)) counts.set(end, (counts.get(end) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || (labels.get(a[0]) ?? "").localeCompare(labels.get(b[0]) ?? "", "en-GB")).slice(0, 3);
    view.most = top.map(([id, n]) => `${labels.get(id) ?? ""} (${words.links(n)})`);
    view.mostIds = top.map(([id]) => id);
    if (top.length === 0 && items.length > 0) view.noLinks = true;
    // Slice b: Links between groups, from the same members: the items each the only way between groups of others.
    if (top.length > 0) {
      const joins = joiningItems(nodes.map((n) => n["id"] as string), listOf(graph, "edges"));
      const named = joins.map((j) => ({ ...j, label: labels.get(j.id) ?? "" })).sort((a, b) => b.pieces - a.pieces || a.label.localeCompare(b.label, "en-GB"));
      view.between = { names: named.slice(0, BETWEEN_SHOWN).map((j) => j.label), more: Math.max(0, named.length - BETWEEN_SHOWN) };
    }
  }
  // Slice b: the query builder's matches (`match=`, from its run's Show on the graph), drawn on Query alone.
  if (allowed.includes("query") && shown === "query" && query["match"] !== undefined) {
    const matched = matchedPanel(query["match"], view, labels, listOf(graph, "edges"));
    // 065 item 2 (p20; v9): the pattern the builder ran, its Run, and under the matches Save result, Cite in a dossier (by right) and Clear.
    const run = matched.view.matched ? patternSentence(query["pattern"], caseId) : undefined;
    if (run === undefined) return matched;
    const mayKeep = SAVE_RIGHTS.every((r) => held.includes(r));
    const mayCite = mayKeep && CITE_RIGHTS.every((r) => held.includes(r));
    const here = `/cases/graph?case=${encodeURIComponent(caseId)}&analyse=query&pattern=${encodeURIComponent(run.pattern)}&${choiceList(query["match"])?.map((id) => `match=${encodeURIComponent(id)}`).join("&") ?? ""}`;
    const kept: AnalyseView = { ...matched.view, queryRun: run, clearHref: href(caseId, "query"), ...(mayKeep ? { querySave: { pattern: run.pattern, ...(mayCite ? { citeHref: `${here}&cite=1#analyse` } : {}) } } : {}) };
    if (mayCite && query["cite"] === "1") {
      const cite = await citeChoices(input.ask, caseId);
      if (cite === "ended") return "ended";
      kept.cite = cite;
    }
    return { view: kept, ...(matched.lit ? { lit: matched.lit } : {}) };
  }
  if (shown !== "connected") return { view };
  // R97: 2 to 25 items chosen (Shift-click on the graph, or the case's search), as `choose=`.
  if (query["choose"] !== undefined) return chosenPanel(input, view, labels);
  const source = query["source"];
  const target = query["target"];
  const stepsAsked = query["steps"];
  if (source === undefined && target === undefined && stepsAsked === undefined) return { view };
  const steps = typeof stepsAsked === "string" && /^\d{1,2}$/.test(stepsAsked) ? Number(stepsAsked) : Number.NaN;
  const kept = { source: typeof source === "string" ? source : "", target: typeof target === "string" ? target : "", steps: Number.isNaN(steps) ? words.stepsDefault : steps };
  const asked = { ...view, form: kept };
  if (typeof source !== "string" || typeof target !== "string" || source === target) return { view: { ...asked, problem: words.sameItem } };
  if (!labels.has(source) || !labels.has(target)) return { view: { ...asked, problem: words.notOnGraph } };
  if (!(words.stepChoices as readonly number[]).includes(steps)) return { view: { ...asked, problem: words.stepsNotOffered } };
  const reply = await input.ask({ method: "POST", path: v1("investigations", caseId, "paths"), json: { source, target, max_hops: steps, k: 1 } });
  if (reply?.status === 401) return "ended";
  if (reply?.status !== 200 || !Array.isArray(reply.json)) return { view: { ...asked, problem: pathsRefused(reply?.status) } };
  const route = reply.json[0] as Record<string, unknown> | undefined;
  // FC3 (C-2108): `via=ai` changes only this label, given here, past every check and the route's own answer: never the cap or a check.
  // The review's S2: and only where the pair is among the latest answer's own Try pairs, so no hand-made address can claim it.
  const named = query["via"] === "ai" && input.aiNamed ? await input.aiNamed(source, target) : false;
  if (named === "ended") return "ended";
  const via = named ? { via: words.viaAi } : {};
  if (route === undefined) return { view: { ...asked, ...via, said: words.none(steps, labels.get(source) ?? "", labels.get(target) ?? "") } };
  const routeNodes = listOf(route, "nodes");
  const routeEdges = listOf(route, "edges");
  const stepsOf: Step[] = routeNodes.map((n, i) => ({ link: i === 0 ? null : typeof routeEdges[i - 1]?.["type"] === "string" ? (routeEdges[i - 1]?.["type"] as string) : null, label: labelOf(n) }));
  const off = routeNodes.filter((n) => !labels.has(n["id"] as string)).length;
  const holdsSubmit = held !== undefined && SUBMIT_RIGHTS.every((r) => held.includes(r));
  const editor = (off > 0 || holdsSubmit) && input.mayAdd ? await input.mayAdd() : false;
  if (editor === "ended") return "ended";
  const may = off > 0 && editor;
  const nodeIds = routeNodes.map((n) => n["id"]).filter((id): id is string => typeof id === "string");
  const linkIds = routeEdges.map((e) => e["id"]).filter((id): id is string => typeof id === "string");
  const addPath = may && input.routeKey ? { addPath: { source, target, steps, route: input.routeKey(nodeIds, linkIds) } } : {};
  // 065 item 2 (v9): Save result and Cite in a dossier, to a holder of the results route's rights; Cite's step reads the case's dossiers.
  const mayKeep = held !== undefined && SAVE_RIGHTS.every((r) => held.includes(r));
  const mayCite = mayKeep && held !== undefined && CITE_RIGHTS.every((r) => held.includes(r));
  const save = mayKeep ? { save: { source, target, steps, ...(mayCite ? { citeHref: searchHref(caseId, source, target, steps) + "&cite=1#analyse" } : {}) } } : {};
  let cite: { cite?: AnalyseView["cite"] } = {};
  if (mayCite && query["cite"] === "1") {
    const read = await citeChoices(input.ask, caseId);
    if (read === "ended") return "ended";
    cite = { cite: read };
  }
  // 0.7.7 W7: *Submit a direct link…*, only for a person the route would answer, and only over a route wholly on the graph.
  let submit: { submit?: NonNullable<AnalyseView["submit"]> } = {};
  if (holdsSubmit && editor && off === 0 && input.routeKey && nodeIds.length >= 2 && linkIds.length >= 1) {
    const open = query["submit"] === "1";
    const here = searchHref(caseId, source, target, steps);
    const offer: NonNullable<AnalyseView["submit"]> = { href: `${here}&submit=1#analyse`, cancelHref: `${here}#analyse`, source, target, steps, route: input.routeKey(nodeIds, linkIds), open };
    if (open) {
      const step = await submitStep(input.ask, caseId, input.submitKept);
      if (step === "ended") return "ended";
      if ("form" in step) offer.form = step.form;
      else offer.said = step.said;
    }
    submit = { submit: offer };
  }
  return {
    view: { ...asked, ...via, said: words.found(routeEdges.length), steps: stepsOf, ...(off > 0 ? { offGraph: words.offGraph(off) } : {}), ...addPath, ...save, ...submit, ...cite, clearHref: href(caseId, "connected") },
    lit: { nodes: routeNodes.map((n) => n["id"] as string), edges: routeEdges.map((e) => e["id"] as string) },
  };
}

/** Slice b: the most the query builder's Show on the graph sends (`patterns.ts` offers no link past it, and says so). */
export const MATCH_MOST = 100;
/** Slice b: how many of Links between groups are named; the rest are counted. */
const BETWEEN_SHOWN = 5;
const plainId = (v: unknown): v is string => typeof v === "string" && v !== "" && v !== "." && v !== ".." && !v.includes("/");

/** Slice b: the query builder's matches on Query. Only those the graph holds (its members as this reader may see them) are named and lit,
 * with the links among them alone; the rest are counted, as an id the reader may not see is not on their graph. A `match=` the panel
 * cannot take (none, more than `MATCH_MOST`, one twice, not an id) is said in words, and nothing is drawn or lit. */
function matchedPanel(raw: unknown, view: AnalyseView, labels: Map<string, string>, edges: Record<string, unknown>[]): { view: AnalyseView; lit?: Lit } {
  const words = ANALYSE_WORDS;
  const ids = choiceList(raw);
  if (ids === undefined || ids.length === 0 || ids.length > MATCH_MOST || new Set(ids).size !== ids.length || !ids.every(plainId)) return { view: { ...view, matchProblem: words.matchesBad } };
  const on = ids.filter((id) => labels.has(id));
  const held = new Set(on);
  const off = ids.length - on.length;
  const linked = edges.filter((e) => held.has(e["source"] as string) && held.has(e["target"] as string)).map((e) => e["id"]).filter((id): id is string => typeof id === "string");
  return {
    view: { ...view, matched: { said: words.matched(ids.length), names: on.map((id) => labels.get(id) ?? ""), ...(off > 0 ? { offGraph: words.offGraph(off) } : {}) } },
    ...(on.length > 0 ? { lit: { nodes: on, edges: linked } } : {}),
  };
}

/** Slice b: the items each the only way between groups of others on the case's graph (cut vertices: taking one away leaves its piece of
 * the graph in more pieces), with how many pieces it leaves. Counted from the members alone; at most the working set's cap of items. */
export function joiningItems(ids: readonly string[], edges: readonly Record<string, unknown>[]): { id: string; pieces: number }[] {
  const near = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const e of edges) {
    const a = e["source"];
    const b = e["target"];
    if (typeof a === "string" && typeof b === "string" && a !== b && near.has(a) && near.has(b)) {
      near.get(a)?.add(b);
      near.get(b)?.add(a);
    }
  }
  const out: { id: string; pieces: number }[] = [];
  for (const cut of ids) {
    const others = near.get(cut) ?? new Set<string>();
    if (others.size < 2) continue;
    // The pieces its neighbours fall into once it is taken away.
    const seen = new Set<string>([cut]);
    let pieces = 0;
    for (const start of others) {
      if (seen.has(start)) continue;
      pieces += 1;
      const stack = [start];
      seen.add(start);
      while (stack.length > 0) {
        for (const next of near.get(stack.pop() as string) ?? []) {
          if (!seen.has(next)) {
            seen.add(next);
            stack.push(next);
          }
        }
      }
    }
    if (pieces >= 2) out.push({ id: cut, pieces });
  }
  return out;
}

const choiceList = (value: unknown): string[] | undefined => {
  const list = typeof value === "string" ? [value] : Array.isArray(value) ? value : undefined;
  return list !== undefined && list.every((v): v is string => typeof v === "string") ? list : undefined;
};

/** 2 to 25 chosen items: no route connects a set (the paths route takes two ends), so one paths call from the first to each of the
 * others (at most 24), each as this reader reads it; the links found joined, lit and counted; the items no route reached named. */
async function chosenPanel(
  input: { caseId: string; query: Record<string, unknown>; ask: (call: Call) => Promise<Reply | undefined> },
  view: AnalyseView,
  labels: Map<string, string>,
): Promise<{ view: AnalyseView; lit?: Lit } | "ended"> {
  const words = ANALYSE_WORDS;
  const ids = choiceList(input.query["choose"]);
  if (ids === undefined || ids.length < 2 || ids.length > CONNECT_MOST || new Set(ids).size !== ids.length) return { view: { ...view, problem: words.chooseSome } };
  if (!ids.every((id) => labels.has(id))) return { view: { ...view, problem: words.notOnGraph } };
  const stepsAsked = input.query["steps"];
  const steps = stepsAsked === undefined ? words.stepsDefault : typeof stepsAsked === "string" && /^\d{1,2}$/.test(stepsAsked) ? Number(stepsAsked) : Number.NaN;
  if (!(words.stepChoices as readonly number[]).includes(steps)) return { view: { ...view, problem: words.stepsNotOffered } };
  const [first, ...others] = ids as [string, ...string[]];
  const nodes: string[] = [];
  const edges: string[] = [];
  const unjoined: string[] = [];
  for (const other of others) {
    const reply = await input.ask({ method: "POST", path: v1("investigations", input.caseId, "paths"), json: { source: first, target: other, max_hops: steps, k: 1 } });
    if (reply?.status === 401) return "ended";
    if (reply?.status !== 200 || !Array.isArray(reply.json)) return { view: { ...view, problem: pathsRefused(reply?.status) } };
    const route = reply.json[0] as Record<string, unknown> | undefined;
    if (route === undefined) {
      unjoined.push(labels.get(other) ?? "");
      continue;
    }
    for (const n of listOf(route, "nodes")) if (typeof n["id"] === "string" && !nodes.includes(n["id"])) nodes.push(n["id"]);
    for (const e of listOf(route, "edges")) if (typeof e["id"] === "string" && !edges.includes(e["id"])) edges.push(e["id"]);
  }
  const joined = ids.filter((id) => nodes.includes(id)).length;
  return {
    view: {
      ...view,
      form: { ...view.form, steps },
      said: words.chosen(ids.length, edges.length, joined),
      ...(unjoined.length > 0 ? { unjoined: words.unjoined(steps, unjoined) } : {}),
    },
    ...(edges.length > 0 ? { lit: { nodes, edges } } : {}),
  };
}
