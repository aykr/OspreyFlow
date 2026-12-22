// The live Matrix with no browser in it (slice GG2e2; `spec/02_GLASS_FRONTEND.md` §6; scenario GW18 to GW25): GG2d's rows (the shared
// package's `entityRows`, `linkRows`, `sortRows` and `pageOf`) over the store's own graph, so the Matrix changes as the deltas arrive and
// asks nothing of its own; the selection, carried by each item's id (never its row's place, which a delta moves); and the sort's figures,
// asked once when a sort is asked, never on each delta. Once strength figures are shown, a change to the working set's links re-reads them
// for the links held then, one read for a burst (D-151, 18 December 2026: `strengthReread`). The page module draws the rows into GG2d's
// grid markup.
import { entityRows, linkRows, pageOf, sortRows } from "@ospreyflow/glass-shared";
import type { EntityRow, LinkRow, LinkValues, SortDirection, WorkingSetGraph } from "@ospreyflow/glass-shared";

import { MATRIX_WORDS, provenanceWords } from "../../server/views/matrixWords.js";
import { LIVE_ACTION_WORDS, itemLabel } from "./liveActions.js";
import { askSortTold } from "./sortClient.js";
import type { SortAnswer, SortKind } from "./sortClient.js";

const COUNT = new Intl.NumberFormat("en-GB");
const FIGURE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

export interface LiveQuery {
  entitySort: "name" | "type" | "marking" | "provenance" | "links";
  entityOrder: SortDirection;
  linkSort: "type" | "from" | "to" | "marking" | "provenance" | "strength" | "rarity";
  linkOrder: SortDirection;
  entityPage: number;
  linkPage: number;
}

export const DEFAULT_LIVE_QUERY: LiveQuery = { entitySort: "name", entityOrder: "ascending", linkSort: "type", linkOrder: "ascending", entityPage: 1, linkPage: 1 };

const HEADERS: Record<string, string> = { name: "Name", type: "Type", marking: "Marking", provenance: MATRIX_WORDS.provenance, links: "Links in view", from: "From", to: "To", strength: "Strength", rarity: "Rarity" };

export interface LiveTable {
  total: number;
  pages: number;
  caption: string;
  headers: string[];
  /** Each row: its item's or link's id, for the selection and for showing it on the graph (never written into the markup), and its cells. */
  rows: { id: string; cells: string[] }[];
}

const sortWords = (numeric: boolean, direction: SortDirection): string =>
  numeric ? (direction === "ascending" ? "fewest first" : "most first") : direction === "ascending" ? "A to Z" : "Z to A";

/** Sorted by `key`; a row with no figure for a figure column last, whichever way (GW22: "No figure" is never a zero). */
function sorted<R extends { id: string }>(rows: readonly R[], key: keyof R & string, order: SortDirection, figure: boolean): R[] {
  const all = sortRows(rows, key, order);
  if (!figure) return all;
  return [...all.filter((r) => r[key] !== null), ...all.filter((r) => r[key] === null)];
}

function table<R extends { id: string }>(title: string, rows: readonly R[], key: keyof R & string, order: SortDirection, page: number, header: string, numeric: boolean, figure: boolean, cells: (row: R) => string[], headers: string[]): LiveTable {
  const shown = pageOf(sorted(rows, key, order, figure), page - 1);
  return {
    total: shown.total,
    pages: shown.pages,
    caption: MATRIX_WORDS.caption(title, shown.total, header, sortWords(numeric, order), shown.first, shown.last),
    headers,
    rows: shown.rows.map((row) => ({ id: row.id, cells: cells(row) })),
  };
}

/** The live Matrix over the store's graph now, with the sort's figures where they were asked for. */
export function matrixOf(graph: WorkingSetGraph, query: Partial<LiveQuery> = {}, values: LinkValues = {}): { entities: LiveTable; links: LiveTable } {
  const q = { ...DEFAULT_LIVE_QUERY, ...query };
  const label = (node: { type: string; properties?: Record<string, unknown> }): string => itemLabel(node);
  const entities = entityRows(graph, label);
  const links = linkRows(graph, [], label, new Set(), values);
  const figures = (["strength", "rarity"] as const).filter((kind) => values[kind] !== undefined);
  const figure = (value: number | null): string => (value === null ? LIVE_ACTION_WORDS.noFigure : FIGURE.format(value));
  const entityHeaders = ["name", "type", "marking", "provenance", "links"].map((k) => HEADERS[k] as string);
  const linkHeaders = ["Link", "From", "To", "Marking", MATRIX_WORDS.provenance, ...figures.map((k) => HEADERS[k] as string)];
  return {
    entities: table<EntityRow>(MATRIX_WORDS.entities, entities, q.entitySort, q.entityOrder, q.entityPage, HEADERS[q.entitySort] as string, q.entitySort === "links", false,
      (r) => [r.name, r.type, r.marking ?? "", provenanceWords(r.provenance), COUNT.format(r.links)], entityHeaders),
    links: table<LinkRow>(MATRIX_WORDS.links, links, q.linkSort, q.linkOrder, q.linkPage, q.linkSort === "type" ? "Link" : (HEADERS[q.linkSort] as string), q.linkSort === "strength" || q.linkSort === "rarity", q.linkSort === "strength" || q.linkSort === "rarity",
      (r) => [r.type, r.from, r.to, r.marking ?? "", provenanceWords(r.provenance), ...figures.map((k) => figure(r[k]))], linkHeaders),
  };
}

/** The selection, by item id: from a row (alone, or added and taken out), and from the canvas. */
export function selectionOf() {
  let chosen = new Set<string>();
  return {
    fromRow(id: string, add: boolean): void {
      if (!add) chosen = new Set([id]);
      else if (chosen.has(id)) chosen.delete(id);
      else chosen.add(id);
    },
    fromCanvas(ids: readonly string[]): void {
      chosen = new Set(ids);
    },
    has: (id: string): boolean => chosen.has(id),
    ids: (): string[] => [...chosen],
  };
}

/** The sort's figures for one page: asked once each time a sort is asked; a refusal takes that kind's figures away and is kept to say.
 * Strength's figures are also read again for the links the store holds now (`refresh`, D-151); only the latest strength read is kept. */
export function sortController(caseId: string, deps: { csrf: string }) {
  let values: LinkValues = {};
  let refused: string | null = null;
  // The links the strength figures shown were read for, and the turn of the latest strength read (an earlier answer arriving late is
  // not drawn over a later one).
  let strengthIds: ReadonlySet<string> | null = null;
  let turn = 0;
  const drop = (kind: SortKind, words: string): void => {
    const { [kind]: _dropped, ...rest } = values;
    values = rest;
    refused = words;
    if (kind === "strength") strengthIds = null;
  };
  return {
    async ask(kind: SortKind, graph: WorkingSetGraph): Promise<SortAnswer> {
      const ids = graph.edges();
      const mine = kind === "strength" ? (turn += 1) : turn;
      const { answer } = await askSortTold(kind, caseId, graph, deps, ids);
      if (kind === "strength" && mine !== turn) return answer;
      if ("values" in answer) {
        values = { ...values, ...answer.values };
        refused = null;
        if (kind === "strength") strengthIds = new Set(ids);
      } else drop(kind, answer.refused);
      return answer;
    },
    /** D-151: the strength figures shown read again over the links the graph holds now, when those are not the links they were read for;
     * `null` when nothing was read (no strength shown, the links the same, or a later read under way). A refusal (401, 403, 404) takes the
     * figures away as a sort refused does; any other failure keeps the last figures (`kept`) and the links they were read for, so the next
     * change asks again. */
    async refresh(graph: WorkingSetGraph): Promise<{ answer: SortAnswer; kept: boolean } | null> {
      if (values.strength === undefined) return null;
      const ids = graph.edges();
      if (strengthIds !== null && ids.length === strengthIds.size && ids.every((id) => strengthIds?.has(id))) return null;
      const mine = (turn += 1);
      const { answer, status } = await askSortTold("strength", caseId, graph, deps, ids);
      if (mine !== turn || values.strength === undefined) return null;
      if ("values" in answer) {
        // The figures read now replace the last ones whole: a link gone takes its figure with it.
        values = { ...values, strength: answer.values.strength ?? {} };
        strengthIds = new Set(ids);
        return { answer, kept: false };
      }
      if (status === 401 || status === 403 || status === 404) {
        drop("strength", answer.refused);
        return { answer, kept: false };
      }
      return { answer: { refused: LIVE_ACTION_WORDS.sortFailed }, kept: true };
    },
    values: (): LinkValues => values,
    refused: (): string | null => refused,
  };
}

/** How long the working set is let settle before the strength figures are read again, and the longest a steady stream of changes defers
 * the read (D-151; proposed: 250 ms and 2 s). */
export const STRENGTH_REREAD_QUIET_MS = 250;
export const STRENGTH_REREAD_LONGEST_MS = 2000;

/** D-151: the live Matrix's strength figures re-read as the working set changes, through the same read as the sort and the person's own
 * session. `changed()` is called on each change the stream makes; a burst of changes makes one read, when the changes have been quiet for
 * `STRENGTH_REREAD_QUIET_MS` (or `STRENGTH_REREAD_LONGEST_MS` after the first), and a change during a read makes one more after it.
 * Nothing is asked while no strength figures are shown. `shown` is told each answer read. */
export function strengthReread(deps: {
  sorts: ReturnType<typeof sortController>;
  graph(): WorkingSetGraph | undefined;
  shown(told: { answer: SortAnswer; kept: boolean }): void;
}): { changed(): void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstAt: number | null = null;
  let reading = false;
  let again = false;
  const fire = async (): Promise<void> => {
    timer = null;
    firstAt = null;
    const graph = deps.graph();
    if (!graph) return;
    reading = true;
    let told: { answer: SortAnswer; kept: boolean } | null = null;
    try {
      told = await deps.sorts.refresh(graph);
    } finally {
      reading = false;
    }
    if (told) deps.shown(told);
    if (again) {
      again = false;
      changed();
    }
  };
  const changed = (): void => {
    if (deps.sorts.values().strength === undefined) return;
    if (reading) {
      again = true;
      return;
    }
    const now = Date.now();
    if (firstAt === null) firstAt = now;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => void fire(), Math.max(0, Math.min(STRENGTH_REREAD_QUIET_MS, firstAt + STRENGTH_REREAD_LONGEST_MS - now)));
  };
  return { changed };
}
