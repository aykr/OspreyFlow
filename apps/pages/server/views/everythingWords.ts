/**
 * Search results' "Everything you can open": its words, the strict reader of `POST /v1/search`'s answer and the view it is drawn from
 * (W15, hand-off 024; 0.7.6 item S.1; scenario SP19 to SP25). Nothing here is a call or a right.
 *
 * **The drawing** is the frozen 0.7.6 prototype's Search results opened from Home (`search.html`, its "everything" view): "Results for
 * “…” in every case you can open.", Show and Probable matches on the left, then each result: its kind, its name as a heading link, one
 * line ending "· in <case> and <case>", a person's records that are probably one person with the tag "N records, probably the same
 * person" and See why, and a case with "You are the Author · reads …".
 *
 * **The strict reader.** The body is read field by field against `EverythingSearchResponse`, `CaseNameMatch` and `HelpTopicMatch`
 * (`packages/schemas/search.py`); its `records` is `SearchPageResponse`, read by the case search's own reader (`readResponse`). Every
 * field the route sends must be there, of its type, and each record `record_cases` names must be among the records sent; anything else
 * is not a view, said as "could not be read", never as none found (rule 2). `EVERYTHING_CENSUS` names the fields drawn and left out,
 * as Scenario SP's "Left out, by field name" does.
 *
 * Every result, case and case of a record is drawn as the route sent it, in its order; nothing here removes, sorts or counts one
 * (decision 5; rules 3 and 7 stay with the route, which finds nothing of a case the reader may not open). Plain words, British English.
 */
import { SEARCH_WORDS, nameOf, readResponse, rightWords } from "./searchWords.js";
import type { ReadNode, SearchResponse } from "./searchWords.js";
import { caseGraphHref } from "./casesWords.js";
import type { Pager } from "./listPages.js";

/** One page of results: the case search's size. */
export const EVERYTHING_PAGE_SIZE = 20;

/** The address's `scope` for this search, and the value of Show's tick for the cases. */
export const EVERYTHING_SCOPE = "everything";
export const CASES_KIND = "cases";

/** `EverythingSearchRequest.strictness`: the route's three, Balanced its default. */
export const STRICTNESS = ["balanced", "strict", "none"] as const;
export type Strictness = (typeof STRICTNESS)[number];

export const EVERYTHING_WORDS = {
  title: SEARCH_WORDS.title,
  errorTitle: SEARCH_WORDS.errorTitle,
  againFor: SEARCH_WORDS.againFor,
  tabsLabel: SEARCH_WORDS.tabsLabel,
  tabHere: SEARCH_WORDS.tabHere,
  tabAcross: SEARCH_WORDS.tabAcross,
  /** v9: "Results for “Vance” in every case you can open." (the bold part, then the rest). */
  resultsFor: (q: string): string => `Results for “${q}”`,
  resultsRest: " in every case you can open.",
  /** v9's words when nothing is found. */
  noResults: (q: string): string => `No people, phones, vehicles, places or cases match “${q}” in the cases you can open.`,
  nonePage: SEARCH_WORDS.nonePage,
  show: "Show",
  casesKind: "Cases",
  /** v9's Probable matches. v9 says "Group at Balanced (this case's setting)": across cases there is no one case's setting (D-113),
   * so the bracket is not said (W15's question to the owner). */
  grouping: "Probable matches",
  groupingOptions: [
    { value: "balanced", label: "Group at Balanced" },
    { value: "strict", label: "Group at Strict" },
    { value: "none", label: "Don't group" },
  ],
  filter: SEARCH_WORDS.filter,
  caseKind: "Case",
  /** The cases a record is in: "· in A and B", or "· in A, B and C". */
  inCases: "in",
  grouped: SEARCH_WORDS.grouped,
  seeWhy: "See why",
  seeWhyLabel: (name: string): string => `See why the records of ${name} are probably the same person`,
  level: { viewer: "Viewer", editor: "Editor", author: "Author" } as Record<string, string>,
  youAre: (level: string): string => `You are the ${level}`,
  reads: (names: string[]): string => `reads ${andList(names)}`,
  limited: SEARCH_WORDS.limited,
  unnamedDataset: SEARCH_WORDS.unnamedDataset,
  pages: SEARCH_WORDS.pages,
  unreadable: SEARCH_WORDS.unreadable,
  needsRight: (right: string): string => `Searching everything you can open needs ${rightWords(right)}, which your account does not hold.`,
  askForRight: SEARCH_WORDS.askForRight,
  /** The frame's bar on this page (hand-off 032, answer 7): it searches everything again, as v9's sentence promises. */
  bar: { id: "everything-q", landmark: "Everything you can open", label: "Search everything you can open", placeholder: "A name, number, registration, place, case or help topic", button: "Search" },
  problem: SEARCH_WORDS.problem,
  toCase: SEARCH_WORDS.toCase,
  back: SEARCH_WORDS.back,
  errors: SEARCH_WORDS.errors,
} as const;

/** Each model the page reads beyond the records' page (`searchWords.ts`' `CENSUS` holds those): drawn, and left out. */
export const EVERYTHING_CENSUS = {
  EverythingSearchResponse: { drawn: ["query", "cases", "records", "record_cases"], left: ["strictness", "cases_searched", "help", "help_searched"] },
  CaseNameMatch: { drawn: ["id", "name", "level", "reads"], left: [] },
  HelpTopicMatch: { drawn: [], left: ["slug", "title"] },
} as const;

/** "A", "A and B", "A, B and C". */
export function andList(items: readonly string[]): string {
  let out = "";
  items.forEach((item, i) => {
    out += i === 0 ? item : i === items.length - 1 ? ` and ${item}` : `, ${item}`;
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ what was asked

export interface EverythingChosen {
  q: string;
  /** The kinds ticked in Show (a record type, or `cases`); none given is every kind. */
  types: string[];
  strictness: Strictness;
  page: string;
  /** The case the tab came from, for In this case's way back; the search asks nothing of it. */
  caseId: string | undefined;
}

/** The body of `POST /v1/search` (`EverythingSearchRequest`). The record types ticked go as `groups`; with none ticked, or only the
 * cases, none is sent (the route has no kind for cases, and an empty list is every type). A page that is not a whole number goes as
 * written, for the route to refuse. */
export function everythingBody(chosen: EverythingChosen): Record<string, unknown> {
  const page = chosen.page === "" ? 1 : /^\d{1,15}$/.test(chosen.page) ? Number(chosen.page) : chosen.page;
  const body: Record<string, unknown> = { query: chosen.q, page, page_size: EVERYTHING_PAGE_SIZE, strictness: chosen.strictness };
  const groups: string[] = [];
  for (const type of chosen.types) if (type !== CASES_KIND) groups.push(type);
  if (groups.length > 0) body["groups"] = groups;
  return body;
}

/** The address of this search: its scope, the words, each choice, the case it came from, and the page. */
export function everythingHref(chosen: EverythingChosen, page: number): string {
  const query = new URLSearchParams({ scope: EVERYTHING_SCOPE, q: chosen.q });
  for (const type of chosen.types) query.append("type", type);
  if (chosen.strictness !== "balanced") query.set("strictness", chosen.strictness);
  if (chosen.caseId !== undefined) query.set("case", chosen.caseId);
  query.set("page", String(page));
  return `/cases/search?${query.toString()}`;
}

// ------------------------------------------------------------------------------------------------ the strict reader

export interface CaseMatch {
  id: string;
  name: string;
  level: string | null;
  reads: string[];
}

export interface EverythingResponse {
  query: string;
  cases: CaseMatch[];
  records: SearchResponse;
  recordCases: Map<string, CaseMatch[]>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && (value as unknown[]).every(isText);

function caseOf(body: unknown): CaseMatch | undefined {
  if (!isObject(body)) return undefined;
  const { id, name, level, reads } = body;
  if (!isText(id) || !isText(name) || !(level === null || isText(level)) || !isTexts(reads)) return undefined;
  return { id, name, level, reads };
}

function casesOf(value: unknown): CaseMatch[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: CaseMatch[] = [];
  for (const entry of value as unknown[]) {
    const one = caseOf(entry);
    if (one === undefined) return undefined;
    out.push(one);
  }
  return out;
}

function helpOf(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return (value as unknown[]).every((entry) => isObject(entry) && isText(entry["slug"]) && isText(entry["title"]));
}

/** `EverythingSearchResponse`, or `undefined` when the body is not the route's (said as a failure). */
export function readEverything(body: unknown): EverythingResponse | undefined {
  if (!isObject(body)) return undefined;
  const { query, strictness, cases_searched, cases, records, record_cases, help, help_searched } = body;
  if (!isText(query) || !STRICTNESS.some((known) => known === strictness) || !isCount(cases_searched)) return undefined;
  if (!helpOf(help) || typeof help_searched !== "boolean" || !isObject(record_cases)) return undefined;
  const readCases = casesOf(cases);
  const readRecords = readResponse(records);
  if (readCases === undefined || readRecords === undefined) return undefined;
  const recordCases = new Map<string, CaseMatch[]>();
  for (const [node, listed] of Object.entries(record_cases)) {
    // Only records the answer holds (rule 2: nothing is drawn of a record not sent).
    const read = casesOf(listed);
    if (read === undefined || !readRecords.nodes.has(node)) return undefined;
    recordCases.set(node, read);
  }
  return { query, cases: readCases, records: readRecords, recordCases };
}

// ------------------------------------------------------------------------------------------------ the view

export interface Linked {
  text: string;
  href: string;
}

export interface EverythingRow {
  kind: string;
  name: string;
  /** The name's link: a person's page, or the record on its first case's graph; none when the route named no case for it. */
  href: string | undefined;
  /** The line's first part (the datasets it is in, by name, or the case's level and reads), and the cases it is in. */
  said: string;
  /** Each case it is in, linked to the case's graph only for a reader who may open it (R54; INT's read of W15, low 3). */
  cases: { text: string; href: string | undefined }[];
  /** For records probably one person: the tag's words, and See why. */
  grouped: { tag: string; seeWhy: Linked & { label: string } | undefined } | undefined;
}

export interface Option {
  id: string;
  value: string;
  label: string;
  checked: boolean;
}

export interface EverythingView {
  kind: "results";
  limited: string | undefined;
  summaryBold: string;
  summaryRest: string;
  rows: EverythingRow[];
  nothing: string | undefined;
  pager: Pager | undefined;
}

export interface EverythingForm {
  q: string;
  caseId: string | undefined;
  types: Option[];
  strictness: Option[];
}

/** The form: Show's ticks (each kind the route counted, then the cases; a kind ticked and not offered stays, so it can be unticked),
 * and Probable matches. None ticked is every kind. */
export function everythingForm(chosen: EverythingChosen, response?: EverythingResponse): EverythingForm {
  const ticked = (value: string): boolean => chosen.types.length === 0 || chosen.types.includes(value);
  const kinds: { value: string; label: string }[] = [];
  for (const g of response?.records.groups ?? []) kinds.push({ value: g.key, label: g.label });
  for (const kept of chosen.types) if (kept !== CASES_KIND && !kinds.some((k) => k.value === kept)) kinds.push({ value: kept, label: kept });
  kinds.push({ value: CASES_KIND, label: EVERYTHING_WORDS.casesKind });
  return {
    q: chosen.q,
    caseId: chosen.caseId,
    types: kinds.map((k, i) => ({ id: `everything-type-${i + 1}`, value: k.value, label: k.label, checked: ticked(k.value) })),
    strictness: EVERYTHING_WORDS.groupingOptions.map((o, i) => ({ id: `everything-strictness-${i + 1}`, value: o.value, label: o.label, checked: o.value === chosen.strictness })),
  };
}

/** A result's datasets by the names the answer offers; one it names nowhere is said so, never by its identifier. */
function datasetNames(ids: string[], names: Map<string, string>): string[] {
  const out: string[] = [];
  let unnamed = false;
  for (const id of ids) {
    const name = names.get(id);
    if (name === undefined) unnamed = true;
    else out.push(name);
  }
  if (unnamed) out.push(EVERYTHING_WORDS.unnamedDataset);
  return out;
}

/**
 * `mayGraph`: whether the reader holds `work_graph` (read as the rights' parts), which the graph and the person page ask. Without it, no
 * name or case is a link to a page that would refuse them (R54; INT's read of W15, low 3): each is said in words. Rights that could not
 * be read leave the links as they are, as the frame's menu does.
 */
export function everythingView(chosen: EverythingChosen, response: EverythingResponse, personPage: string | undefined, mayGraph = true): EverythingView {
  const { records } = response;
  const names = new Map(records.datasets.map((d) => [d.id, d.name]));
  const recordsShown = chosen.types.length === 0 || chosen.types.some((t) => t !== CASES_KIND);
  const casesShown = chosen.types.length === 0 || chosen.types.includes(CASES_KIND);
  const rows: EverythingRow[] = [];
  if (recordsShown) {
    for (const result of records.results) {
      const lead = result.node_ids[0] as string;
      // The cases each of its records is in, once each, in the route's order.
      const cases: CaseMatch[] = [];
      for (const id of result.node_ids) for (const c of response.recordCases.get(id) ?? []) if (!cases.some((known) => known.id === c.id)) cases.push(c);
      const first = cases[0];
      const name = nameOf(records.nodes.get(lead) as ReadNode);
      const person = mayGraph && first !== undefined && result.type === "Person" && personPage !== undefined ? `${personPage}?${new URLSearchParams({ case: first.id, node: lead }).toString()}` : undefined;
      const href = first === undefined || !mayGraph ? undefined : (person ?? `${caseGraphHref(first.id)}&node=${encodeURIComponent(lead)}`);
      rows.push({
        kind: result.type,
        name,
        href,
        // Hand-off 032 (answer 5): why it matched, the route's own words, as the case's search draws them; then the datasets by name.
        said: [result.why, ...(result.datasets.length > 0 ? [datasetNames(result.datasets, names).join(", ")] : [])].join(" · "),
        cases: cases.map((c) => ({ text: c.name, href: mayGraph ? caseGraphHref(c.id) : undefined })),
        grouped: result.node_ids.length > 1 ? { tag: EVERYTHING_WORDS.grouped(result.node_ids.length), seeWhy: person === undefined ? undefined : { text: EVERYTHING_WORDS.seeWhy, href: person, label: EVERYTHING_WORDS.seeWhyLabel(name) } } : undefined,
      });
    }
  }
  if (casesShown) {
    for (const c of response.cases) {
      const level = c.level === null ? undefined : EVERYTHING_WORDS.level[c.level];
      const parts: string[] = [];
      if (level !== undefined) parts.push(EVERYTHING_WORDS.youAre(level));
      if (c.reads.length > 0) parts.push(EVERYTHING_WORDS.reads(c.reads));
      rows.push({ kind: EVERYTHING_WORDS.caseKind, name: c.name, href: mayGraph ? caseGraphHref(c.id) : undefined, said: parts.join(" · "), cases: [], grouped: undefined });
    }
  }
  return {
    kind: "results",
    limited: records.limited ? [EVERYTHING_WORDS.limited, ...(records.limited_reason === null ? [] : [records.limited_reason])].join(" ") : undefined,
    summaryBold: EVERYTHING_WORDS.resultsFor(response.query),
    summaryRest: EVERYTHING_WORDS.resultsRest,
    rows,
    nothing: rows.length > 0 ? undefined : records.page === 1 ? EVERYTHING_WORDS.noResults(response.query) : EVERYTHING_WORDS.nonePage,
    pager: pagerOf(chosen, records),
  };
}

/** Previous and Next, from the page and the route's `more` alone: v9 draws no count, so none is said here. */
function pagerOf(chosen: EverythingChosen, records: SearchResponse): Pager | undefined {
  const previous = records.page > 1 ? { href: everythingHref(chosen, records.page - 1) } : undefined;
  const next = records.more ? { href: everythingHref(chosen, records.page + 1) } : undefined;
  if (!previous && !next) return undefined;
  return { showing: "", ...(previous ? { previous } : {}), ...(next ? { next } : {}), landmarkLabel: EVERYTHING_WORDS.pages };
}

// ------------------------------------------------------------------------------------------------ a refused search

/** One entry of FastAPI's 422 list, in the page's words: the framework's own words and the value sent are never passed on. */
function listedError(entry: unknown): string {
  const { type, loc, ctx } = isObject(entry) ? entry : {};
  const field = Array.isArray(loc) ? (loc as unknown[])[1] : undefined;
  if (field === "query") {
    if (type === "string_too_short") return EVERYTHING_WORDS.errors.noWords;
    const max = isObject(ctx) ? ctx["max_length"] : undefined;
    return type === "string_too_long" && isCount(max) ? EVERYTHING_WORDS.errors.longWords(max) : EVERYTHING_WORDS.errors.words;
  }
  if (field === "groups") return EVERYTHING_WORDS.errors.group;
  if (field === "page") return EVERYTHING_WORDS.errors.page;
  return EVERYTHING_WORDS.errors.other;
}

/** The route's own sentence that names nothing but the search (`search_service._check`): said as it is. */
const TOO_DEEP = /^results are listed \d+ deep at most; narrow the search to see further$/;

/** What the route's 422 says, in the page's words; at least one sentence, whatever its shape. */
export function everythingRefusal(body: unknown): string {
  const detail = isObject(body) ? body["detail"] : undefined;
  if (Array.isArray(detail) && detail.length > 0) return listedError(detail[0]);
  if (isText(detail) && TOO_DEEP.test(detail)) return `${detail.charAt(0).toUpperCase()}${detail.substring(1)}`;
  return EVERYTHING_WORDS.errors.other;
}
