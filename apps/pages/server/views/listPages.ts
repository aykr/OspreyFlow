/**
 * A list a page at a time (D-202, hand-off 042): the case list and the alert queue. The Conduit cuts the page and counts the total, as the
 * reader, in its own query (rule 3; `GET /v1/investigations?page=` and `GET /v1/investigations/{id}/alert-queue?page=`); a page counts and
 * cuts nothing itself (ADR-152 decision 5). This reads the page number from the address, reads the Conduit's page, and draws the way
 * between pages: the library's `pagination` (Previous, the page numbers with gaps, Next, GOV.UK's own pattern) and the line "Showing 101 to
 * 200 of 4,320". Every link is the page's own address with its filters and `q` kept and only `page` changed, so it works with no script,
 * and a page's address is the same page on every visit while nothing changes.
 */

/** The last page an address may name: the Conduit's own bound (`LIST_PAGE_MAX`, `packages/schemas/domain.py`). */
export const PAGE_MAX = 1_000_000;

/** A page's rows, the Conduit's own default (`LIST_PAGE_SIZE`): named by a page that must name a size to be sent pages (a report, D-204). */
export const LIST_PAGE_SIZE = 100;

/**
 * The page the address names: `1` when it names none, a whole number from 1 to `PAGE_MAX` named once, else `undefined` (the page answers
 * it as a path nothing serves, and asks nothing).
 */
export function pageAsked(value: unknown): number | undefined {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[0-9]{1,7}$/.test(value)) return undefined;
  const page = Number(value);
  return page >= 1 && page <= PAGE_MAX ? page : undefined;
}

/** The Conduit's page, read strictly: its rows unread (each page reads its own), its numbers whole and in bounds. */
export interface ListPage {
  items: unknown[];
  total: number;
  page: number;
  pageSize: number;
}

const whole = (value: unknown, least: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= least;

export function listPageOf(body: unknown): ListPage | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const { items, total, page, page_size: pageSize } = body as Record<string, unknown>;
  if (!Array.isArray(items) || !whole(total, 0) || !whole(page, 1) || !whole(pageSize, 1) || items.length > pageSize) return undefined;
  return { items, total, page, pageSize };
}

/** What the template draws under a page's table: the line and the library's `pagination` parameters (`ui/pagination.njk`). */
export interface Pager {
  showing: string;
  previous?: { href: string };
  next?: { href: string };
  items?: ({ number: number; href: string; current: boolean } | { ellipsis: true })[];
  landmarkLabel?: string;
}

const counted = (n: number): string => n.toLocaleString("en-GB");

/** "Showing 101 to 200 of 4,320", the GOV.UK way of saying where in a list a page is. */
export const showingWords = (first: number, last: number, total: number): string => `Showing ${counted(first)} to ${counted(last)} of ${counted(total)}`;

/** The pages to name: the first, the last, the current page and its neighbours, and a gap (an ellipsis) wherever pages are left out. */
function numbered(current: number, last: number): (number | "gap")[] {
  const wanted = [...new Set([1, current - 1, current, current + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  for (const n of wanted) {
    const before = out[out.length - 1];
    if (typeof before === "number" && n - before > 1) out.push("gap");
    out.push(n);
  }
  return out;
}

/**
 * The line and the way between pages for one page of a list. `hrefFor(n)` is the page's own address with `page` set to `n` (and every
 * filter kept). No pagination when the list fits on one page; no line when it holds nothing. `undefined` for a page past the last of a
 * list that holds something: the page answers it as a path nothing serves.
 */
export function pagerOf(page: ListPage, rows: number, hrefFor: (n: number) => string, landmarkLabel: string): Pager | undefined | null {
  if (page.total === 0) return null;
  const last = Math.max(1, Math.ceil(page.total / page.pageSize));
  if (page.page > last || rows === 0) return undefined;
  const first = (page.page - 1) * page.pageSize + 1;
  const showing = showingWords(first, first + rows - 1, page.total);
  if (last === 1) return { showing };
  return {
    showing,
    ...(page.page > 1 ? { previous: { href: hrefFor(page.page - 1) } } : {}),
    ...(page.page < last ? { next: { href: hrefFor(page.page + 1) } } : {}),
    items: numbered(page.page, last).map((n) => (n === "gap" ? { ellipsis: true as const } : { number: n, href: hrefFor(n), current: n === page.page })),
    landmarkLabel,
  };
}

/**
 * A page's address: `path`, its kept parameters in the order given (each named once), and `page` when it is not the first. A page of
 * several lists names each list's page its own way (D-204, hand-off 043: a report's tables, `rule_page=3`), given as `name`.
 */
export function pageHref(path: string, kept: [string, string][], page: number, name = "page"): string {
  const params = new URLSearchParams(kept);
  if (page > 1) params.set(name, String(page));
  const query = params.toString();
  return query === "" ? path : `${path}?${query}`;
}
