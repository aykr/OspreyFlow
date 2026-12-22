/**
 * 5.17, changed on purpose by D-202 (hand-off 042) and again by D-204 (hand-off 043): the case list, the alert queue and the report's
 * tables come a page at a time. Measured on a throwaway
 * instance (`5.17_measured.md`), neither page capped its rows: each drew every row the Conduit sent (1,200 of 1,200, pinned here until this
 * change). The owner's D-202 answers it with pagination, not a page-side cap: the Conduit cuts a page of 100 (at most 200) and counts the
 * total as the reader in its own query (rule 3; `tests/services/api/test_case_list_pages.py`, `test_alert_queue_pages.py`), and each page
 * draws every row of the page it was sent, in the order sent, says "Showing 101 to 200 of 1,200", and offers the GOV.UK pagination
 * (Previous, the numbers with gaps, Next), each link keeping the page's filters and `q`. D-204 (hand-off 043) does the same for each of the
 * report's tables: the Conduit sends each table's asked page of 100 and its total, counted as the reader
 * (`tests/services/api/test_report_table_pages.py`); each table pages by its own address parameter (`rule_page=3`), every link keeping
 * the other tables' pages, the period and the rule; and a page past a table's last is its last page, never a 404. The Conduit's own bound
 * for the whole report (409 `limit_exceeded`) stays, and the feed (export) and the whole read (print) send every row.
 *
 * The Conduit here is a stand-in that pages as the route does (`page` 1 to 1,000,000, `page_size` 1 to 200 else 422, `level=author`,
 * `q`; for the report, `page_size` and each table's `<id>_page`, a page past the last answered as the last), over rows copied from the
 * goldens' own with a new id and name (no row is written by hand).
 *
 * Which test fails if the invariant is broken:
 *  - a page that draws fewer rows than it was sent (a slice, a cap), or more than a page          -> the first two cases
 *  - a total the page counted itself, or the wrong "Showing" line                                  -> the first two cases
 *  - a page link that drops a filter or `q`, or a page number that does not reach the Conduit     -> "the page and its filters survive the address"
 *  - a page past the last answered as an empty list                                               -> the same
 *  - a report table drawn whole, cut short, or counted by the page; a table's page link dropping
 *    another table's page, the period or the rule; a page past the last answered as an error     -> the report's two cases
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { PAGES } from "../../server/pageList.js";
import { build } from "../support/build.js";
import { goldenOf } from "../support/goldenConduit.js";
import { request, signIn } from "../support/http.js";
import { providerFor } from "../support/studioWorld.js";

const ROWS = 1200;

const stops: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (stops.length) await (stops.pop() as () => Promise<void>)();
});

type Json = any;
const golden = (route: string, world: string, reader: string, query = ""): Json => goldenOf(route, world, reader, query).body;

const alert = golden("alert-queue-route", "many", "official-analyst")[0];
const aCase = golden("case-list-route", "cases", "official-analyst")[0];
const report = golden("report-route", "cards", "official-editor", "weeks=12&page_size=100");
const rights = golden("me-rights", "me", "official-editor");

const cases: Json[] = Array.from({ length: ROWS }, (_, i) => ({ ...aCase, id: `case-${i + 1}`, name: `Synthetic case ${i + 1}`, level: i % 3 === 0 ? "author" : "editor" }));
const alerts: Json[] = Array.from({ length: ROWS }, (_, i) => ({ ...alert, kind: i % 2 === 0 ? "hotlist" : "typology", summary: `Finding number ${i + 1}`, alert: { ...alert.alert, id: `alert-${i + 1}`, words: `Finding number ${i + 1}` } }));
const bodies: Record<string, unknown> = {
  "/v1/me/rights": rights,
};

/** The report's tables whole, as the route counts them before it cuts a page: 1,200 rule groups raised and in the team view. */
const reportTables: Record<string, Json[]> = {
  ...Object.fromEntries((report.tables as Json[]).map((t) => [t.id, t.rows])),
  rule: Array.from({ length: ROWS }, (_, i) => ({ label: `rule-${i + 1}`, typology: "", counts: [1] })),
  team: Array.from({ length: ROWS }, (_, i) => ({ label: `team-${i + 1}`, typology: "", counts: [1, 0, 0, 0, 0] })),
};

/** The report route's paging (`services/api/reports.py` `report_page`): each table's asked page, the last when past it, and its total. */
function reportPaged(query: URLSearchParams): { status: number; body: unknown } {
  const size = Number(query.get("page_size") ?? "100");
  const tables = (report.tables as Json[]).map((t) => {
    const rows = reportTables[t.id] as Json[];
    const last = Math.max(1, Math.ceil(rows.length / size));
    const page = Math.min(Number(query.get(`${t.id}_page`) ?? "1"), last);
    return { ...t, rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, page_size: size };
  });
  // The rule, when it is one of the reader's own groups (the route's choice; the stand-in narrows no table, which these cases do not read).
  const rule = (report.groups as Json[]).find((g) => `${g.label}:${g.typology}` === query.get("rule")) ?? null;
  return { status: 200, body: { ...report, period_weeks: Number(query.get("weeks") ?? "12"), rule, raised: ROWS, tables } };
}

/** The route's paging (`services/api/app.py` `_page_asked`): a page of `rows` when `page` or `page_size` is named, else the whole list. */
function paged(rows: Json[], query: URLSearchParams, extra: Record<string, unknown> = {}): { status: number; body: unknown } {
  if (!query.has("page") && !query.has("page_size")) return { status: 200, body: rows };
  const whole = (v: string | null, fallback: number, most: number): number | undefined => (v === null ? fallback : /^[0-9]+$/.test(v) && Number(v) >= 1 && Number(v) <= most ? Number(v) : undefined);
  const page = whole(query.get("page"), 1, 1_000_000);
  const size = whole(query.get("page_size"), 100, 200);
  if (page === undefined || size === undefined) return { status: 422, body: { detail: { error: "page_refused" } } };
  return { status: 200, body: { items: rows.slice((page - 1) * size, page * size), total: rows.length, page, page_size: size, ...extra } };
}

/** Every request the stand-in was sent, as path and query. */
const asked: string[] = [];

function answer(url: string): { status: number; body: unknown } {
  const [path, raw] = url.split("?") as [string, string | undefined];
  const query = new URLSearchParams(raw ?? "");
  asked.push(url);
  if (path === "/v1/investigations") {
    const words = (query.get("q") ?? "").toLowerCase();
    const listed = cases.filter((c) => words === "" || c.name.toLowerCase().includes(words));
    const authored = listed.filter((c) => c.level === "author");
    return paged(query.get("level") === "author" ? authored : listed, query, { listed: listed.length, authored: authored.length });
  }
  if (path === "/v1/investigations/case-1/reports") return reportPaged(query);
  if (path === "/v1/investigations/case-1/alert-queue") {
    const kinds = query.getAll("kind");
    return paged(alerts.filter((a) => kinds.length === 0 || kinds.includes(a.kind)), query);
  }
  const found = bodies[path];
  return found === undefined ? { status: 404, body: { detail: "Not Found" } } : { status: 200, body: found };
}

async function drawn(path: string): Promise<{ status: number; text: string }> {
  const server: Server = createServer((req, res) => {
    const { status, body } = answer(req.url ?? "");
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  stops.push(() => new Promise<void>((ok) => void server.close(() => ok())));
  const built = build({
    pages: PAGES,
    tree: "govuk",
    identityProvider: providerFor("tok-row-cap", "sub-row-cap"),
    forward: { conduitUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, bodyMaxBytes: 32 * 1024 * 1024, uploadMaxBytes: 8 * 1024 * 1024, upstreamTimeoutSeconds: 30 },
    log: () => {},
  });
  const signed = await signIn(built.app);
  const res = await request(built.app).get(path).set("Cookie", signed.cookie);
  return { status: res.status, text: res.text };
}

const bodyRows = (html: string): number => (html.match(/<tr[\s>]/g) ?? []).length - (html.match(/<thead/g) ?? []).length;
const showing = (html: string): string | undefined => /<p[^>]*data-list-showing[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1]?.trim();
/** The pagination's links, in order, as `label -> href` (`&amp;` read as `&`). */
const pageLinks = (html: string): string[] =>
  [...(/<nav class="govuk-pagination[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "").matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map(
    (m) => `${(m[2] as string).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()} -> ${(m[1] as string).replace(/&amp;/g, "&")}`,
  );
const ellipses = (html: string): number => (html.match(/govuk-pagination__item--ellipsis/g) ?? []).length;
/** One section of the report page, by its heading. */
const section = (html: string, heading: string): string => new RegExp(`<section[^>]*>\\s*<h3[^>]*>${heading}[^<]*</h3>[\\s\\S]*?</section>`).exec(html)?.[0] ?? "";

describe("the case list, the alert queue and the report's tables, a page at a time (D-202, D-204)", () => {
  it("1,200 cases: a 100-row page, the right total, and the GOV.UK pagination with gaps", async () => {
    const first = await drawn("/cases");
    expect(first.status).toBe(200);
    expect(bodyRows(first.text)).toBe(100);
    expect(first.text).toContain("Synthetic case 100");
    expect(first.text).not.toContain("Synthetic case 101<");
    expect(showing(first.text)).toBe("Showing 1 to 100 of 1,200");
    expect(pageLinks(first.text)).toEqual(["1 -> /cases", "2 -> /cases?page=2", "12 -> /cases?page=12", "Next page -> /cases?page=2"]);
    expect(ellipses(first.text)).toBe(1);
    const middle = await drawn("/cases?page=6");
    expect(bodyRows(middle.text)).toBe(100);
    expect(middle.text).toContain("Synthetic case 501");
    expect(showing(middle.text)).toBe("Showing 501 to 600 of 1,200");
    expect(pageLinks(middle.text)).toEqual(["Previous page -> /cases?page=5", "1 -> /cases", "5 -> /cases?page=5", "6 -> /cases?page=6", "7 -> /cases?page=7", "12 -> /cases?page=12", "Next page -> /cases?page=7"]);
    expect(ellipses(middle.text)).toBe(2);
    expect(middle.text).toMatch(/aria-current="page"[^>]*>\s*6\s*</);
    expect((middle.text.match(/<h1\b/g) ?? []).length).toBe(1);
    const last = await drawn("/cases?page=12");
    expect(showing(last.text)).toBe("Showing 1,101 to 1,200 of 1,200");
    expect(last.text).toContain(`Synthetic case ${ROWS}`);
    expect(pageLinks(last.text).at(-1)).toBe("12 -> /cases?page=12");
  }, 60000);

  it("1,200 alerts: a 100-row page, the right total, and the GOV.UK pagination with gaps", async () => {
    const first = await drawn("/alert-queue?case=case-1");
    expect(first.status).toBe(200);
    expect(bodyRows(first.text)).toBe(100);
    expect(showing(first.text)).toBe("Showing 1 to 100 of 1,200");
    expect(asked).toContain("/v1/investigations/case-1/alert-queue?page=1");
    const tenth = await drawn("/alert-queue?case=case-1&page=10");
    expect(bodyRows(tenth.text)).toBe(100);
    expect(tenth.text).toContain("Finding number 901");
    expect(showing(tenth.text)).toBe("Showing 901 to 1,000 of 1,200");
    expect(pageLinks(tenth.text)).toEqual([
      "Previous page -> /alert-queue?case=case-1&page=9",
      "1 -> /alert-queue?case=case-1",
      "9 -> /alert-queue?case=case-1&page=9",
      "10 -> /alert-queue?case=case-1&page=10",
      "11 -> /alert-queue?case=case-1&page=11",
      "12 -> /alert-queue?case=case-1&page=12",
      "Next page -> /alert-queue?case=case-1&page=11",
    ]);
    expect((tenth.text.match(/<h1\b/g) ?? []).length).toBe(1);
  }, 60000);

  it("the page and its filters survive the address: every page link keeps them, and a page past the last is not there", async () => {
    // The queue: a filter, the second page; the Conduit is asked for that filter and that page, and every link keeps the filter.
    asked.splice(0);
    const filtered = await drawn("/alert-queue?case=case-1&kind=hotlist&page=2");
    expect(filtered.status).toBe(200);
    expect(asked).toContain("/v1/investigations/case-1/alert-queue?kind=hotlist&page=2");
    expect(showing(filtered.text)).toBe("Showing 101 to 200 of 600");
    expect(pageLinks(filtered.text).length).toBeGreaterThan(2);
    for (const link of pageLinks(filtered.text)) expect(link, link).toMatch(/-> \/alert-queue\?case=case-1&kind=hotlist(&page=\d+)?$/);
    // The case list: the words and the Author's tab, the second page.
    asked.splice(0);
    const searched = await drawn("/cases?q=synthetic&show=author&page=2");
    expect(searched.status).toBe(200);
    expect(asked).toContain("/v1/investigations?q=synthetic&level=author&page=2");
    expect(showing(searched.text)).toBe("Showing 101 to 200 of 400");
    for (const link of pageLinks(searched.text)) expect(link, link).toMatch(/-> \/cases\?q=synthetic&show=author(&page=\d+)?$/);
    // The tabs' numbers are the Conduit's counts, and each tab starts at the first page.
    expect(searched.text).toContain("All you can open (1200)");
    expect(searched.text).toContain("You&#39;re the Author (400)");
    // Past the last page, and a page that is not a page: not there (the latter asks nothing).
    expect((await drawn("/cases?page=13")).status).toBe(404);
    expect((await drawn("/alert-queue?case=case-1&page=13")).status).toBe(404);
    asked.splice(0);
    for (const bad of ["/cases?page=0", "/cases?page=x", "/cases?page=1&page=2", "/alert-queue?case=case-1&page=-1", "/alert-queue?page=2"]) {
      expect((await drawn(bad)).status, bad).toBe(404);
    }
    expect(asked.filter((a) => a.startsWith("/v1/investigations"))).toEqual([]);
  }, 60000);

  it("1,200 rules in the report: each table a 100-row page, the right total, and the GOV.UK pagination with gaps (D-204)", async () => {
    asked.splice(0);
    const first = await drawn("/reports?case=case-1&weeks=12");
    expect(first.status).toBe(200);
    expect(asked).toContain("/v1/investigations/case-1/reports?weeks=12&page_size=100");
    const rule = section(first.text, "Raised by rule");
    expect(bodyRows(rule)).toBe(100);
    expect(rule).toContain("Rule-100<");
    expect(rule).not.toContain("Rule-101<");
    expect(showing(rule)).toBe("Showing 1 to 100 of 1,200");
    expect(pageLinks(rule)).toEqual([
      "1 -> /reports?case=case-1&weeks=12",
      "2 -> /reports?case=case-1&weeks=12&rule_page=2",
      "12 -> /reports?case=case-1&weeks=12&rule_page=12",
      "Next page -> /reports?case=case-1&weeks=12&rule_page=2",
    ]);
    expect(bodyRows(section(first.text, "Team view"))).toBe(100);
    expect(showing(section(first.text, "Team view"))).toBe("Showing 1 to 100 of 1,200");
    // A table that fits a page shows every row and no pagination.
    expect(showing(section(first.text, "Closed by outcome"))).toBeUndefined();
    expect((first.text.match(/<h1\b/g) ?? []).length).toBe(1);
    const sixth = await drawn("/reports?case=case-1&weeks=12&rule_page=6");
    expect(showing(section(sixth.text, "Raised by rule"))).toBe("Showing 501 to 600 of 1,200");
    expect(section(sixth.text, "Raised by rule")).toContain("Rule-501<");
    expect(ellipses(section(sixth.text, "Raised by rule"))).toBe(2);
    expect(section(sixth.text, "Raised by rule")).toMatch(/aria-current="page"[^>]*>\s*6\s*</);
  }, 60000);

  it("each report table pages on its own and keeps the others' pages, the period and the rule; a page past the last is the last (D-204)", async () => {
    asked.splice(0);
    const both = await drawn("/reports?case=case-1&weeks=4&rule_page=3&team_page=2");
    expect(both.status).toBe(200);
    expect(asked).toContain("/v1/investigations/case-1/reports?weeks=4&page_size=100&rule_page=3&team_page=2");
    expect(showing(section(both.text, "Raised by rule"))).toBe("Showing 201 to 300 of 1,200");
    expect(showing(section(both.text, "Team view"))).toBe("Showing 101 to 200 of 1,200");
    for (const link of pageLinks(section(both.text, "Raised by rule"))) expect(link, link).toMatch(/-> \/reports\?case=case-1&weeks=4&team_page=2(&rule_page=\d+)?$/);
    for (const link of pageLinks(section(both.text, "Team view"))) expect(link, link).toMatch(/-> \/reports\?case=case-1&weeks=4&rule_page=3(&team_page=\d+)?$/);
    // The rule and where the page was opened from are kept too, and passed to the Conduit, which chooses the rule among the reader's rows.
    asked.splice(0);
    const ruled = await drawn("/reports?case=case-1&weeks=12&rule=hotlists%3A&from=a-1&team_page=2");
    expect(asked).toContain("/v1/investigations/case-1/reports?weeks=12&page_size=100&rule=hotlists%3A&team_page=2");
    for (const link of pageLinks(section(ruled.text, "Raised by rule"))) expect(link, link).toMatch(/^.* -> \/reports\?case=case-1&weeks=12&rule=hotlists%3A&from=a-1&team_page=2(&rule_page=\d+)?$/);
    // Past the last page: the last page, drawn, never a 404.
    const past = await drawn("/reports?case=case-1&weeks=12&rule_page=13");
    expect(past.status).toBe(200);
    expect(showing(section(past.text, "Raised by rule"))).toBe("Showing 1,101 to 1,200 of 1,200");
    expect(section(past.text, "Raised by rule")).toContain(`Rule-${ROWS}<`);
    // A page that is not a page asks nothing and is a page that is not there, as on the lists.
    asked.splice(0);
    for (const bad of ["/reports?case=case-1&rule_page=0", "/reports?case=case-1&team_page=x", "/reports?case=case-1&rule_page=1&rule_page=2"]) {
      expect((await drawn(bad)).status, bad).toBe(404);
    }
    expect(asked.filter((a) => a.includes("/reports"))).toEqual([]);
  }, 60000);
});
