/**
 * D-202 (hand-off 042): the case list (`GET /v1/investigations`) and the alert queue (`GET /v1/investigations/{id}/alert-queue`) answer a
 * page when one is asked (`page`, `page_size`, and for the case list `level=author`), and the whole list when not (`services/api/app.py`,
 * `_page_asked`). A test's stand-in Conduit that holds a whole list answers such an ask with this: the rows of the asked page of that list,
 * with the route's own counts, as the route pages it. The route's real paging and counting are `tests/services/api/test_case_list_pages.py`'s
 * and `test_alert_queue_pages.py`'s; its refusals of a bad page are modelled by the stand-ins that need them (`casesConduit.ts`).
 */

/** Whether a request to one of the two list routes asks for a page. */
export function asksForAPage(path: string, query: URLSearchParams): boolean {
  return /^\/v1\/investigations(\/[^/]+\/alert-queue)?$/.test(path) && ["page", "page_size", "level"].some((k) => query.has(k));
}

/** A whole list as the route answers a page of it (the case list's `level=author` and its tab counts included). */
export function pagedAsTheRoute(rows: Record<string, unknown>[], query: URLSearchParams, caseList: boolean): unknown {
  const whole = (v: string | null, fallback: number): number => (v === null ? fallback : Number(v));
  const page = whole(query.get("page"), 1);
  const size = whole(query.get("page_size"), 100);
  const authored = rows.filter((r) => r["level"] === "author");
  const shown = caseList && query.get("level") === "author" ? authored : rows;
  return {
    items: shown.slice((page - 1) * size, page * size),
    total: shown.length,
    page,
    page_size: size,
    ...(caseList ? { listed: rows.length, authored: authored.length } : {}),
  };
}

/** A stand-in's answer to `path?query`: paged as the route pages it when a page is asked of a whole list, else as it is. */
export function asTheRouteAnswers(path: string, query: URLSearchParams, status: number, body: unknown): unknown {
  if (status !== 200 || !Array.isArray(body) || !asksForAPage(path, query)) return body;
  return pagedAsTheRoute(body as Record<string, unknown>[], query, path === "/v1/investigations");
}
