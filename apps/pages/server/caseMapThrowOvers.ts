/**
 * The Throw-overs tab's figures (0.7.5 group 3; the binding prototype's step 1, "Where and when"): the case's throw-over incidents and the
 * places they happened at, counted from the items and links the page already read for the map. No read of its own (rule 3 holds: the
 * items are those the person may see, so a throw-over the reader may not see is not counted, and nothing hints at it).
 *
 * A throw-over is an item of type `Incident` whose `category` is `throw_over` (the Prison Intelligence Dataset's incident log, ADR-127; other
 * incidents, such as an assault or a find, are not counted). It happened at the place its `OCCURRED_AT` link points to.
 */
import type { Place } from "./views/caseMapWords.js";
import type { ItemRead, LinkRead } from "./views/savedViewWords.js";

export const THROW_OVER_TYPE = "Incident";
export const THROW_OVER_CATEGORY = "throw_over";
export const THROW_OVER_LINK = "OCCURRED_AT";

export interface ThrowOvers {
  /** Every throw-over on the view. */
  total: number;
  /** Those whose place is drawn on this map, by place, most first (ties by name). */
  rows: { name: string; count: number }[];
  /** Those with no place on this map: counted, never dropped silently (rule 2). */
  elsewhere: number;
}

const isThrowOver = (n: ItemRead): boolean => n.type === THROW_OVER_TYPE && n.properties["category"] === THROW_OVER_CATEGORY;

export function throwOversOf(nodes: readonly ItemRead[], edges: readonly LinkRead[], places: readonly Place[], indexOf: ReadonlyMap<string, number>): ThrowOvers {
  const ids = new Set(nodes.filter(isThrowOver).map((n) => n.id));
  const perPlace = new Map<number, number>();
  const placed = new Set<string>();
  for (const e of edges) {
    if (e.type !== THROW_OVER_LINK || !ids.has(e.source) || placed.has(e.source)) continue;
    const at = indexOf.get(e.target);
    if (at === undefined) continue;
    placed.add(e.source);
    perPlace.set(at, (perPlace.get(at) ?? 0) + 1);
  }
  const rows = [...perPlace].map(([at, count]) => ({ name: places[at]?.name ?? "", count })).filter((r) => r.name !== "");
  rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en-GB"));
  return { total: ids.size, rows, elsewhere: ids.size - placed.size };
}
