/**
 * D-204 (hand-off 043): a Conduit for the report page's walks over tables of more than one page. The report route's own `cards` golden
 * (`test/goldens/report-route/`), its rule and team tables each grown to 150 rule groups, paged as the route pages them
 * (`services/api/reports.py` `report_page`: each table's asked `<id>_page`, the last when past it, `page_size` 1 to 200 else 422 in
 * words, each table's own total); the person's rights from the `me-rights` golden; an empty queue for the newest alerts; any other path
 * the Conduit's own 404. Every request is kept, as path and query.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { goldenOf } from "../support/goldenConduit.js";

export const MANY_CASE = "case-1";
export const MANY_GROUPS = 150;

type Json = Record<string, unknown>;

export interface ReportTablesConduit {
  url: string;
  asked: string[];
  stop(): Promise<void>;
}

export async function reportTablesConduit(token: string): Promise<ReportTablesConduit> {
  const report = goldenOf("report-route", "cards", "official-editor", "weeks=12&page_size=100").body as Json;
  const rights = goldenOf("me-rights", "me", "official-editor", "").body;
  const whole: Record<string, Json[]> = {
    ...Object.fromEntries((report["tables"] as Json[]).map((t) => [t["id"] as string, t["rows"] as Json[]])),
    rule: Array.from({ length: MANY_GROUPS }, (_, i) => ({ label: `rule-${i + 1}`, typology: "", counts: [1] })),
    team: Array.from({ length: MANY_GROUPS }, (_, i) => ({ label: `team-${i + 1}`, typology: "", counts: [1, 0, 0, 0, 0] })),
  };
  const asked: string[] = [];
  const answer = (path: string, query: URLSearchParams): [number, unknown] => {
    if (path === "/v1/me/rights") return [200, rights];
    if (path === `/v1/investigations/${MANY_CASE}/alert-queue`) return [200, []];
    if (path !== `/v1/investigations/${MANY_CASE}/reports`) return [404, { detail: "Not Found" }];
    const named = [...query.keys()].filter((k) => k === "page_size" || k.endsWith("_page"));
    if (named.some((k) => query.getAll(k).length !== 1 || !/^[0-9]{1,7}$/.test(query.get(k) as string) || Number(query.get(k)) < 1 || (k === "page_size" && Number(query.get(k)) > 200))) {
      return [422, { detail: { error: "page_refused" } }];
    }
    const size = Number(query.get("page_size") ?? "100");
    const tables = (report["tables"] as Json[]).map((t) => {
      const rows = whole[t["id"] as string] as Json[];
      const page = Math.min(Number(query.get(`${t["id"] as string}_page`) ?? "1"), Math.max(1, Math.ceil(rows.length / size)));
      return { ...t, rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, page_size: size };
    });
    return [200, { ...report, period_weeks: Number(query.get("weeks") ?? "12"), raised: MANY_GROUPS, tables }];
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://conduit");
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Not authenticated" }));
      return;
    }
    asked.push(`${url.pathname}${url.search}`);
    const [status, body] = answer(url.pathname, url.searchParams);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    asked,
    stop: () => new Promise<void>((ok) => void server.close(() => ok())),
  };
}
