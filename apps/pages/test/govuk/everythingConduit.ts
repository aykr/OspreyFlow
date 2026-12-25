/**
 * A fixture Conduit for Search results' "Everything you can open" (W15, hand-off 024): a real HTTP server on a free port that RECORDS
 * every call and REFUSES what the real route refuses (rule 15). Synthetic throughout (rule 9).
 *
 * The route is `POST /v1/search` (`services/api/app.py`, `everything_search_route`; `services/api/everything_search.py`). What it refuses,
 * in the real route's order:
 *  - the router first, for anyone: a path it has not is 404 `{"detail": "Not Found"}`; the search path with another method is 405
 *    `{"detail": "Method Not Allowed"}`; every other path under `/v1` is NOT modelled: 500, recorded;
 *  - then who the bearer is: none is 401 `{"detail": "Not authenticated"}`; one it does not know is 401 with a resolver's reason;
 *  - then the route-level right (`require_right(Right.SEARCH_RECORDS)`): 403 `{"detail": {"error": "right_required", ...}}`;
 *  - then the body, as `EverythingSearchRequest` refuses it: FastAPI's 422 list (`string_too_short`, `string_too_long`, `too_long` for
 *    more than 40 groups, `greater_than_equal` and `less_than_equal` for the page and its size, `int_parsing`, `literal_error` for a
 *    strictness that is not one of the three);
 *  - then the service's own refusal (`search_service._check`, a `ValueError` the route says as a 422 with one string): a page deeper
 *    than `MAX_DEPTH`. The request names no dataset, so the dataset refusal cannot arise.
 *
 * What it answers: `EverythingSearchResponse`, **built for the reader before anything is counted** (rules 3 and 7, as the route's
 * stores do): the cases are those of the reader's unit they hold a level on (`list_for`); the records are only those in a dataset one of
 * those cases reads, at or under the reader's clearance; `cases_searched`, every count, `cases` and `record_cases` come from that alone.
 * A case the reader may not open adds nothing, however its name or its records match the words.
 *
 * Grouping (S.2): a hit's records are one result at `balanced`; at `strict` only its first `strict` records are (the rest each a result
 * of its own); at `none` each record is a result of its own.
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { withParts } from "@ospreyflow/glass-shared";

import { nodeBody, rightRefusal, UNKNOWN_BEARER } from "./searchConduit.js";
import type { Call, Canned, FixtureNode, Level } from "./searchConduit.js";

export const MAX_DEPTH = 1000;
export const MAX_QUERY_CHARS = 200;
export const MAX_GROUPS = 40;
export const TOO_DEEP = `results are listed ${MAX_DEPTH} deep at most; narrow the search to see further`;

export interface EverythingReader {
  token: string;
  unit: string;
  rights: string[];
  levels: Record<string, Level>;
  /** The highest marking the reader may see: 0 PUBLIC, 1 OFFICIAL, 2 SECRET. */
  clearance: number;
}

export interface EverythingCase {
  id: string;
  name: string;
  owning_unit: string;
  /** The datasets it reads, by id and name. */
  datasets: { id: string; name: string }[];
}

/** One result as the stores hold it: its records (the first its lead), its type, its datasets and the words that find it. */
export interface EverythingHit {
  records: FixtureNode[];
  type: string;
  why: string;
  datasets: string[];
  clearance: number;
  terms: string[];
  /** How many of `records` stay grouped at `strict` (all of them when not given). */
  strict?: number;
}

export interface EverythingConduitOptions {
  readers: EverythingReader[];
  cases: EverythingCase[];
  hits: EverythingHit[];
  /** In place of its own answer, after the gates and the body. */
  answer?: Canned;
  no_answer?: boolean;
  /** `GET /v1/me/rights`'s answer in place of its own (a failure, to show Home's box when the rights cannot be read). */
  rights_answer?: Canned;
}

export interface EverythingConduit {
  url: string;
  calls: Call[];
  stop(): Promise<void>;
}

const groupLabel = (type: string): string => (type === "Person" ? "People" : `${type}s`);

interface Asked {
  query: string;
  groups: string[] | null;
  page: number;
  size: number;
  strictness: "strict" | "balanced" | "none";
}

const invalid = (type: string, loc: (string | number)[], msg: string, input: unknown, ctx?: Record<string, unknown>): Canned => ({
  status: 422,
  body: { detail: [{ type, loc: ["body", ...loc], msg, input, ...(ctx ? { ctx } : {}) }] },
});

/** The body as `EverythingSearchRequest` reads it: what was asked, or the refusal. A key it has not is dropped, never refused. */
export function readEverything(body: unknown): Asked | Canned {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return invalid("model_attributes_type", [], "Input should be a valid dictionary", body);
  const b = body as Record<string, unknown>;
  const query = b["query"];
  if (typeof query !== "string") return invalid("string_type", ["query"], "Input should be a valid string", query);
  const length = [...query].length;
  if (length < 1) return invalid("string_too_short", ["query"], "String should have at least 1 character", query, { min_length: 1 });
  if (length > MAX_QUERY_CHARS) return invalid("string_too_long", ["query"], `String should have at most ${MAX_QUERY_CHARS} characters`, query, { max_length: MAX_QUERY_CHARS });
  const groups = b["groups"] ?? null;
  if (groups !== null && (!Array.isArray(groups) || !groups.every((g) => typeof g === "string"))) return invalid("list_type", ["groups"], "Input should be a valid list", groups);
  if (groups !== null && groups.length > MAX_GROUPS) return invalid("too_long", ["groups"], `List should have at most ${MAX_GROUPS} items after validation, not ${groups.length}`, groups);
  const page = b["page"] ?? 1;
  const number = typeof page === "number" ? page : typeof page === "string" && /^\s*-?\d+\s*$/.test(page) ? Number(page) : Number.NaN;
  if (!Number.isInteger(number)) return invalid("int_parsing", ["page"], "Input should be a valid integer, unable to parse string as an integer", page);
  if (number < 1) return invalid("greater_than_equal", ["page"], "Input should be greater than or equal to 1", page, { ge: 1 });
  const size = (b["page_size"] ?? 20) as number;
  if (size < 1) return invalid("greater_than_equal", ["page_size"], "Input should be greater than or equal to 1", size, { ge: 1 });
  if (size > 50) return invalid("less_than_equal", ["page_size"], "Input should be less than or equal to 50", size, { le: 50 });
  const strictness = b["strictness"] ?? "balanced";
  if (strictness !== "strict" && strictness !== "balanced" && strictness !== "none") return invalid("literal_error", ["strictness"], "Input should be 'strict', 'balanced' or 'none'", strictness, { expected: "'strict', 'balanced' or 'none'" });
  return { query, groups: groups as string[] | null, page: number, size, strictness };
}

/** What `EverythingSearchResponse` answers `reader` for `asked`: built from the cases they may open alone. */
export function everythingFor(options: EverythingConduitOptions, reader: EverythingReader, asked: Asked): Record<string, unknown> {
  const opened = options.cases.filter((c) => c.owning_unit === reader.unit && reader.levels[c.id] !== undefined);
  const scope = new Set(opened.flatMap((c) => c.datasets.map((d) => d.id)));
  const names = new Map(opened.flatMap((c) => c.datasets.map((d) => [d.id, d.name] as const)));
  const words = asked.query.trim().toLowerCase();
  const described = (c: EverythingCase): Record<string, unknown> => ({ id: c.id, name: c.name, level: reader.levels[c.id] ?? null, reads: c.datasets.map((d) => d.name) });
  const found = options.hits.filter((hit) => hit.clearance <= reader.clearance && hit.datasets.some((d) => scope.has(d)) && hit.terms.some((t) => t.toLowerCase().includes(words)));
  // Each hit as the results it makes at the strictness asked.
  const results = found.flatMap((hit) => {
    const kept = asked.strictness === "none" ? 1 : asked.strictness === "strict" ? (hit.strict ?? hit.records.length) : hit.records.length;
    const lead = hit.records.slice(0, Math.max(kept, 1));
    const rest = hit.records.slice(Math.max(kept, 1));
    return [lead, ...rest.map((r) => [r])].map((records) => ({ hit, records }));
  });
  const counts = new Map<string, number>();
  for (const r of results) counts.set(r.hit.type, (counts.get(r.hit.type) ?? 0) + 1);
  const ticked = asked.groups === null || asked.groups.length === 0 ? results : results.filter((r) => (asked.groups as string[]).includes(r.hit.type));
  const start = (asked.page - 1) * asked.size;
  const page = ticked.slice(start, start + asked.size);
  const nodes = page.flatMap((r) => r.records.map((record) => nodeBody(record, r.hit.datasets)));
  const recordCases: Record<string, unknown[]> = {};
  for (const r of page) {
    for (const record of r.records) {
      const inCases = opened.filter((c) => c.datasets.some((d) => r.hit.datasets.includes(d.id)));
      if (inCases.length > 0) recordCases[record.id] = inCases.map(described);
    }
  }
  const datasetCounts = new Map<string, number>();
  for (const r of results) for (const d of r.hit.datasets) if (scope.has(d)) datasetCounts.set(d, (datasetCounts.get(d) ?? 0) + 1);
  return {
    query: asked.query,
    strictness: asked.strictness,
    cases_searched: opened.length,
    cases: words === "" ? [] : opened.filter((c) => c.name.toLowerCase().includes(words)).map(described),
    records: {
      query: asked.query,
      source: "index",
      limited: false,
      limited_reason: null,
      total: results.length,
      counts_exact: true,
      groups: [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([key, count]) => ({ key, label: groupLabel(key), count })),
      filters: {
        datasets: [...names.entries()].flatMap(([id, name]) => (datasetCounts.get(id) ? [{ id, name, count: datasetCounts.get(id) }] : [])),
        dates: { earliest: null, latest: null },
      },
      page: asked.page,
      page_size: asked.size,
      more: ticked.length > start + asked.size,
      strictness: asked.strictness,
      results: page.map((r) => ({
        node_ids: r.records.map((record) => record.id),
        type: r.hit.type,
        match: { band: "name_words", why: r.hit.why, field: null },
        passage: [],
        date: null,
        datasets: r.hit.datasets.filter((d) => scope.has(d)),
        is_document: r.hit.type === "Document",
        marking: "OFFICIAL",
        on_graph: "no",
        held: false,
        how_sure: r.records.length > 1 ? 0.91 : null,
      })),
      nodes,
    },
    record_cases: recordCases,
    help: [],
    help_searched: false,
  };
}

export async function everythingConduit(options: EverythingConduitOptions): Promise<EverythingConduit> {
  const calls: Call[] = [];
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      calls.push({ method: req.method ?? "", url, headers: req.headers, body: text });
      const send = (status: number, body: unknown): void => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
      };
      const path = decodeURIComponent(url.split("?")[0] ?? "");
      // `GET /v1/me/rights` (`my_rights_route`, `RightsResponse`): the reader's own rights, for Home's choice of search (W15, hand-off
      // 032 answer 1) and the frame's places; 401 without a known bearer; any other method is the router's 405.
      if (path === "/v1/me/rights") {
        if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
        const header = req.headers["authorization"];
        const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
        const reader = options.readers.find((r) => r.token === token);
        if (!reader) return send(401, { detail: "Not authenticated" });
        if (options.rights_answer) return send(options.rights_answer.status, options.rights_answer.body);
        return send(200, { rights: reader.rights, place_order: [] });
      }
      if (path !== "/v1/search") {
        if (path.startsWith("/v1/")) return send(500, { detail: "the fixture Conduit does not model this route" });
        return send(404, { detail: "Not Found" });
      }
      if (req.method !== "POST") return send(405, { detail: "Method Not Allowed" });
      const header = req.headers["authorization"];
      const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
      if (token === undefined) return send(401, { detail: "Not authenticated" });
      const reader = options.readers.find((r) => r.token === token);
      if (!reader) return send(401, { detail: UNKNOWN_BEARER });
      if (!withParts(reader.rights).includes("search_records")) return send(403, rightRefusal("search_records"));
      let parsed: unknown;
      try {
        if (!(req.headers["content-type"] ?? "").startsWith("application/json")) throw new Error("not JSON");
        parsed = JSON.parse(text);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0], msg: "JSON decode error", input: {} }] });
      }
      const asked = readEverything(parsed);
      if ("status" in asked) return send(asked.status, asked.body);
      if (asked.page * asked.size > MAX_DEPTH) return send(422, { detail: TOO_DEEP });
      if (options.no_answer === true) return void req.socket.destroy();
      if (options.answer) return send(options.answer.status, options.answer.body);
      send(200, everythingFor(options, reader, asked));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
