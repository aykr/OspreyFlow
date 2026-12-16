/**
 * Search's results under a heading for each type (0.7.5 groups 2 and 8; the prototype's Search results: one heading and one table for each type).
 *
 * **The route's order is kept** (ADR-152 decision 5: no page filters, sorts or cuts after retrieval; `search.test.ts` SP1 and SP17 hold the
 * page to the route's order). Since group 8 the route sends the results by type, then by relevance, so each type is one run and one heading.
 * A heading still starts wherever the type changes from the row before, so the headings are of runs of the page's own rows and no result is
 * moved, left out or counted but on the page it came on (`search.test.ts` SG1b holds that a type sent twice would be drawn twice, never
 * gathered here). A Choose box keeps one number across the whole page, so no two share an id.
 */
import type { ResultRow } from "./searchWords.js";

export interface ResultGroup {
  type: string;
  rows: (ResultRow & { index: number })[];
}

export function groupsOf(rows: readonly ResultRow[]): ResultGroup[] {
  const groups: ResultGroup[] = [];
  rows.forEach((row, i) => {
    const last = groups[groups.length - 1];
    const placed = { ...row, index: i + 1 };
    if (last !== undefined && last.type === row.type) last.rows.push(placed);
    else groups.push({ type: row.type, rows: [placed] });
  });
  return groups;
}
