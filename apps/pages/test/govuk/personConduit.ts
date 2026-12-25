/**
 * A fixture Conduit for the person page (W2, 0.7.7; hand-off 014): a real HTTP server on a free port that RECORDS every call and
 * REFUSES what the real route refuses (rule 15: a fixture that only grants proves the page agrees with our hopes). Synthetic throughout
 * (rule 9).
 *
 * The route is `GET /v1/investigations/{investigation_id}/people/{node_id}` (`services/api/app.py`, `read_person_page`; the read is
 * `services/api/person_page.py`). What it refuses, in the real route's order:
 *  - the router first, on the DECODED path: a path it has not is 404 `{"detail": "Not Found"}`; the person path with another method is
 *    405. Every other path under `/v1` that is not modelled here is 500, recorded, never a 404 the real router would not give;
 *  - then who the bearer is: none, or one it does not know, is 401;
 *  - then the route-level right (`CASE_GRAPH_READS` as `require_right(Right.WORK_GRAPH)`): 403
 *    `{"detail": {"error": "right_required", "right": "work_graph"}}` (the part the route asks since S1), before the case is looked for;
 *  - then the case's gate (`InvestigationViewerDep`): no such case, another unit's case and a case the reader holds no level on are the
 *    same 404 `{"error": "investigation_not_found"}` (the exception handler's body). Viewer is the lowest level, so no level is too low;
 *  - then the record: one this case does not let the reader see (no dataset of this case holds it), or none such, is 404
 *    `{"detail": "not_found"}` (`PersonNotFound`);
 *  - a `strictness` that is none of `case`, `strict`, `balanced`, `none` is FastAPI's 422.
 *
 * What it answers: `PersonPage` (`packages/schemas/person_page.py`), read **as a principal scoped to the datasets of the cases the reader
 * may open** (rule 3, as the real read is): a record of no such case is never followed, listed, named or counted, nor is a link to one.
 * From the record asked, `SAME_AS` links at 0.80 or more are followed; the records joined at the case's strictness (Balanced: 0.95) are
 * the person, the rest `possible`. Each record says which of the reader's cases read it, and whether this case does.
 *
 * It also answers the case list (`GET /v1/investigations`, the reader's own) and, for the walk from a search result to the page, the
 * case's search (`POST …/search`), through the search page's own fixture (`searchConduit.ts`'s `answerFor`), with the same gates.
 *
 * *Bring into this case* (hand-off 018; `POST …/people/{node}/bring`, `bring_into_case`; ADR-143 Amendment 14) refuses in the real
 * route's order: `_DRAWS` (403 `right_required` naming `submit_data`, then `investigate`), the case's Editor gate (404
 * `investigation_not_found` for no level, another unit or no case; 403 with `InsufficientAccessError`'s words for a Viewer), the body
 * (FastAPI's 422 list: `BringInput`, `Grading` forbidding extras and checking a built-in scheme's parts), `own_board` (404
 * `board_not_found` for a board the reader cannot see; 403 `not_the_boards_creator` for one shared by someone else), the grade in the
 * deployment's scheme (422 `grading_scheme`), the record already in this case (409 `already_in_this_case`, in `HTTPException`'s
 * `detail`), the record outside the reader's reach or the anchor not in this case (404 `item_not_found`), the record brought into this
 * case already (409 `already_in_this_case` with the brought words: the board store's claim, 024); then `boards.declare`'s own
 * refusals (`not_in_the_model`, `above_the_ceiling`, …), given here as a canned `bring_answer`. With the reader's reads the form needs:
 * `GET /v1/me`, `GET /v1/me/rights`, `GET /v1/grading-scheme` and the case's boards.
 */
import { createServer } from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { answerFor, readRequest } from "./searchConduit.js";
import type { FixtureNode, Hit } from "./searchConduit.js";
import { withParts } from "@ospreyflow/glass-shared";

export const NOT_FOUND_CASE = { error: "investigation_not_found" };
export const NOT_FOUND_PERSON = { detail: "not_found" };
/** S1 (0.7.7): each route asks its part of `investigate` (015), refused in that part's name (rule 15). */
export const refusalIn = (right: string): unknown => ({ detail: { error: "right_required", right } });
/** A reader holding `right`: a holder of the whole holds every part, as the Conduit reads it (`withParts`). */
const has = (reader: { rights: string[] }, right: string): boolean => withParts(reader.rights).includes(right);

export type Level = "viewer" | "editor" | "author";

export interface PersonReader {
  token: string;
  /** Their account id (`GET /v1/me`), which names the boards they made. */
  id?: string;
  unit: string;
  rights: string[];
  levels: Record<string, Level>;
}

export interface PersonCase {
  id: string;
  name: string;
  owning_unit: string;
  datasets: string[];
}

export interface PersonRecordFixture extends FixtureNode {
  datasets: string[];
  /** The source's label as people gave it (015 ruling 1). */
  came_from: string;
}

export interface SameAs {
  id: string;
  a: string;
  b: string;
  score: number;
}

export interface OtherLink {
  record: string;
  type: string;
  inferred: boolean;
  other: PersonRecordFixture;
}

export interface PersonWorld {
  cases: PersonCase[];
  records: PersonRecordFixture[];
  sameAs: SameAs[];
  links: OtherLink[];
  /** The case's search's hits (the person among them), for the walk from a search result. */
  hits?: Hit[];
  /** The cases' boards (sketches). */
  boards?: FixtureBoard[];
  /** 024: each record brought into each case (`brought_records`, the board store's own), as `<case>\n<record>`. */
  brought?: string[];
}

export interface Call {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface Canned {
  status: number;
  body: unknown;
}

export interface PersonConduitOptions {
  readers: PersonReader[];
  world: PersonWorld;
  /** The person read's answer in place of its own, after its gates (a fault, or a body the page cannot read). */
  answer?: Canned;
  /** The person read's answer is the connection closed. */
  no_answer?: boolean;
  /** *Bring into this case*: the drawing's own refusal (`boards.declare`, after every gate the route asks first), or a fault, in place of
   * its 201. */
  bring_answer?: Canned;
  /** *Bring into this case*: the connection closed after the gates. */
  bring_no_answer?: boolean;
  /** Each body *Bring into this case* took (a 201), in order. */
  brought?: unknown[];
}

/** A board (a sketch) of a case, as the store keeps it. */
export interface FixtureBoard {
  id: string;
  case_id: string;
  name: string;
  created_by: string;
  shared: boolean;
}

/** The deployment's grading scheme (`GET /v1/grading-scheme`): 3x5x2, so a 5x5x5 grade is the route's `grading_scheme` refusal. */
export const GRADING = { scheme: "3x5x2", source: ["A", "B", "C"], intelligence: ["1", "2", "3", "4", "5"], handling: ["P", "C"] };
const BUILT_IN: Record<string, [string[], string[], string[]]> = {
  "5x5x5": [["A", "B", "C", "D", "E"], ["1", "2", "3", "4", "5"], ["1", "2", "3", "4", "5"]],
  "3x5x2": [["A", "B", "C"], ["1", "2", "3", "4", "5"], ["P", "C"]],
};
export const ALREADY_HERE = { detail: { error: "already_in_this_case", message: "This record is in this case already: place it on your sketch." } };
/** 024 point 1: the route's refusal of a second Bring of the same record into the same case. */
export const BROUGHT_ALREADY = { detail: { error: "already_in_this_case", message: "This record has already been brought into this case." } };
export const LEVEL_REFUSAL = { detail: "editor access is needed on this case; this account has viewer" };

/** `BringInput` as FastAPI reads it: a plain model (an extra key is dropped), `Grading` forbidding extras and checking a built-in
 * scheme's parts. The refusal (422, FastAPI's list), or the body as read. */
function readBring(text: string): { status: 422; body: unknown } | { anchor_id: string; board_id: string; grading: Record<string, string> } {
  const invalid = (loc: string[], type: string, msg: string): { status: 422; body: unknown } => ({ status: 422, body: { detail: [{ type, loc: ["body", ...loc], msg }] } });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return invalid([], "json_invalid", "JSON decode error");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return invalid([], "model_attributes_type", "Input should be a valid dictionary");
  const b = body as Record<string, unknown>;
  for (const key of ["anchor_id", "board_id"]) {
    if (typeof b[key] !== "string") return invalid([key], "missing", "Field required");
    if ((b[key] as string).length < 1) return invalid([key], "string_too_short", "String should have at least 1 character");
  }
  const g = b["grading"];
  if (typeof g !== "object" || g === null || Array.isArray(g)) return invalid(["grading"], "missing", "Field required");
  const grading = g as Record<string, unknown>;
  for (const key of Object.keys(grading)) if (!["scheme", "source", "intelligence", "handling"].includes(key)) return invalid(["grading", key], "extra_forbidden", "Extra inputs are not permitted");
  const scheme = grading["scheme"] ?? "5x5x5";
  if (typeof scheme !== "string" || !/^[0-9a-z][0-9a-z-]{0,39}$/.test(scheme)) return invalid(["grading", "scheme"], "string_pattern_mismatch", "String should match pattern");
  for (const key of ["source", "intelligence", "handling"]) {
    const v = grading[key];
    if (typeof v !== "string" || v.length < 1 || v.length > 16) return invalid(["grading", key], "string_too_short", "String should have at least 1 character");
  }
  const parts = BUILT_IN[scheme];
  if (parts && !(parts[0].includes(grading["source"] as string) && parts[1].includes(grading["intelligence"] as string) && parts[2].includes(grading["handling"] as string))) {
    return invalid(["grading"], "value_error", `Value error, not a grade of ${scheme}`);
  }
  return { anchor_id: b["anchor_id"] as string, board_id: b["board_id"] as string, grading: { scheme, source: grading["source"] as string, intelligence: grading["intelligence"] as string, handling: grading["handling"] as string } };
}

export interface PersonConduit {
  url: string;
  calls: Call[];
  stop(): Promise<void>;
}

const WHEN = "2026-01-01T00:00:00Z";
const POSSIBLE = 0.8;
const TAU: Record<string, number> = { strict: 0.99, balanced: 0.95 };
/** The case's own strictness (`strictness=case`): Balanced, where a case starts. */
const CASE_STRICTNESS = "balanced";

/** What `PersonPage` answers `reader` for the record `nodeId` in `caseId`, read across every case the reader may open. */
export function personAnswer(world: PersonWorld, reader: PersonReader, caseId: string, nodeId: string, strictness: string): Canned {
  const readable = world.cases.filter((c) => c.owning_unit === reader.unit && reader.levels[c.id] !== undefined);
  const here = readable.find((c) => c.id === caseId) as PersonCase;
  const reads = new Set(readable.flatMap((c) => c.datasets));
  const seen = (r: PersonRecordFixture, within: Set<string>): boolean => r.datasets.some((d) => within.has(d));
  const anchor = world.records.find((r) => r.id === nodeId);
  if (anchor === undefined || !seen(anchor, new Set(here.datasets))) return { status: 404, body: NOT_FOUND_PERSON };
  const byId = new Map(world.records.filter((r) => seen(r, reads)).map((r) => [r.id, r]));
  // The links the reader may see: both ends read (rule 3), at the possible band or above.
  const links = world.sameAs.filter((l) => l.score >= POSSIBLE && byId.has(l.a) && byId.has(l.b));
  const held = [nodeId];
  for (let i = 0; i < held.length; i += 1) {
    for (const l of links) {
      const other = l.a === held[i] ? l.b : l.b === held[i] ? l.a : undefined;
      if (other !== undefined && !held.includes(other)) held.push(other);
    }
  }
  const tau = TAU[strictness];
  const members = [nodeId];
  if (tau !== undefined) {
    for (let i = 0; i < members.length; i += 1) {
      for (const l of links) {
        if (l.score < tau) continue;
        const other = l.a === members[i] ? l.b : l.b === members[i] ? l.a : undefined;
        if (other !== undefined && !members.includes(other)) members.push(other);
      }
    }
  }
  const record = (id: string): Record<string, unknown> => {
    const r = byId.get(id) as PersonRecordFixture;
    const direct = links.find((l) => (l.a === id && l.b === nodeId) || (l.b === id && l.a === nodeId));
    const best = direct ?? links.filter((l) => (l.a === id && members.includes(l.b)) || (l.b === id && members.includes(l.a))).sort((x, y) => y.score - x.score)[0];
    const anchored = id === nodeId;
    return {
      node_id: id,
      type: r.type,
      properties: r.properties,
      datasets: r.datasets.filter((d) => reads.has(d)).sort(),
      cases: readable.filter((c) => seen(r, new Set(c.datasets))).map((c) => ({ id: c.id, name: c.name })),
      in_this_case: seen(r, new Set(here.datasets)),
      came_from: r.came_from,
      anchor: anchored,
      how_sure: anchored || best === undefined ? null : best.score,
      through_another: !anchored && direct === undefined && best !== undefined,
      link_id: anchored || best === undefined ? null : best.id,
      // 024: said only of a record of another case in this answer (so one the reader may read), from the store's claim.
      brought_here: !seen(r, new Set(here.datasets)) && (world.brought ?? []).includes(`${caseId}\n${id}`),
    };
  };
  const possible = held.filter((id) => !members.includes(id)).map(record).sort((x, y) => (y["how_sure"] as number) - (x["how_sure"] as number));
  const linked_to = world.links
    .filter((l) => members.includes(l.record) && seen(l.other, reads))
    .map((l) => ({ record_id: l.record, link_type: l.type, inferred: l.inferred, other_id: l.other.id, other_type: l.other.type, other_properties: l.other.properties }));
  return {
    status: 200,
    body: { node_id: nodeId, strictness, records: members.map(record), possible, linked_to, more: false, limited_reason: null },
  };
}

export async function personConduit(options: PersonConduitOptions): Promise<PersonConduit> {
  const calls: Call[] = [];
  const held: PersonWorld = structuredClone(options.world);
  let copies = 0;
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      calls.push({ method: req.method ?? "", url, headers: req.headers, body });
      answer(req, res, url, body);
    });
  });
  const answer = (req: IncomingMessage, res: ServerResponse, url: string, text: string): void => {
    const send = (status: number, body: unknown): void => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const [rawPath, rawQuery] = url.split("?");
    const path = decodeURIComponent(rawPath ?? "");
    const query = new URLSearchParams(rawQuery ?? "");
    const header = req.headers["authorization"];
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const reader = options.readers.find((r) => r.token === token);
    // This server's own copy of the world: a Bring writes into it, as the route writes into the case's layer.
    const world = held;
    // The case's gate (`_authorized_at(VIEWER)`): one 404 for no case, another unit's case and no level.
    const gate = (caseId: string): PersonCase | undefined => {
      const found = world.cases.find((c) => c.id === caseId);
      return found && reader && found.owning_unit === reader.unit && reader.levels[found.id] !== undefined ? found : undefined;
    };

    if (path === "/v1/investigations") {
      if (req.method !== "GET") return send(500, { detail: "the fixture Conduit does not model this route" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      const listed = world.cases.filter((c) => gate(c.id) !== undefined);
      return send(200, listed.map((c) => ({ id: c.id, name: c.name, level: reader.levels[c.id], created_at: WHEN, created_by: "acct-fixture", created_by_name: null, domains: [], tab_hidden: false, datasets: [], dataset_ids: [] })));
    }

    // The person's own reads (any signed-in person): who they are, their rights, the deployment's grading scheme.
    if (path === "/v1/me" || path === "/v1/me/rights" || path === "/v1/grading-scheme") {
      if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (path === "/v1/me/rights") return send(200, { rights: withParts(reader.rights) });
      if (path === "/v1/grading-scheme") return send(200, GRADING);
      return send(200, { id: reader.id ?? "acct-reader", clearance: "OFFICIAL", org_unit: reader.unit, roles: ["analyst"], receivable_handling_codes: [] });
    }

    // The case's boards (`list_boards`, `_READS_BOARDS`, then the Viewer gate): the reader's own and those shared with the case.
    const boardList = /^\/v1\/investigations\/([^/]+)\/boards$/.exec(path);
    if (boardList) {
      if (req.method !== "GET") return send(500, { detail: "the fixture Conduit does not model this route" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!has(reader, "work_boards")) return send(403, refusalIn("work_boards"));
      if (gate(boardList[1] as string) === undefined) return send(404, NOT_FOUND_CASE);
      const me = reader.id ?? "acct-reader";
      const seen = (world.boards ?? []).filter((b) => b.case_id === boardList[1] && (b.created_by === me || b.shared));
      return send(200, seen.map((b) => ({ id: b.id, case_id: b.case_id, name: b.name, created_by: b.created_by, created_at: WHEN, shared: b.shared, drawn: 0, start: "blank" })));
    }

    // *Bring into this case* (`bring_into_case`), in the route's order: `_DRAWS` (submit_data, then investigate), the case's Editor gate
    // (no level, another unit, no case: 404; a Viewer: 403), the body (`BringInput`), the person's own board, the grade in the
    // deployment's scheme, the record already in this case (409), the record or the anchor not seen (404), then the drawing.
    const bring = /^\/v1\/investigations\/([^/]+)\/people\/([^/]+)\/bring$/.exec(path);
    if (bring) {
      if (req.method !== "POST") return send(405, { detail: "Method Not Allowed" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!has(reader, "submit_data")) return send(403, { detail: { error: "right_required", right: "submit_data" } });
      if (!has(reader, "work_graph")) return send(403, refusalIn("work_graph"));
      const found = gate(bring[1] as string);
      if (found === undefined) return send(404, NOT_FOUND_CASE);
      if (reader.levels[found.id] === "viewer") return send(403, LEVEL_REFUSAL);
      const asked = readBring(text);
      if ("status" in asked) return send(asked.status, asked.body);
      const me = reader.id ?? "acct-reader";
      const board = (world.boards ?? []).find((b) => b.id === asked.board_id && b.case_id === found.id && (b.created_by === me || b.shared));
      if (board === undefined) return send(404, { error: "board_not_found" });
      if (board.created_by !== me) {
        return send(403, { error: "not_the_boards_creator", detail: "Only the person who made this board draws on it. Make a board of your own from this one's view to draw." });
      }
      if (asked.grading["scheme"] !== GRADING.scheme) {
        return send(422, { error: "grading_scheme", detail: `this deployment grades in ${GRADING.scheme}: not a grade of ${GRADING.scheme}` });
      }
      const here = new Set(found.datasets);
      const readable = world.cases.filter((c) => gate(c.id) !== undefined);
      const reach = new Set(readable.flatMap((c) => c.datasets));
      const record = world.records.find((r) => r.id === bring[2]);
      if (record !== undefined && record.datasets.some((d) => here.has(d))) return send(409, ALREADY_HERE);
      const anchor = world.records.find((r) => r.id === asked.anchor_id);
      if (record === undefined || !record.datasets.some((d) => reach.has(d)) || anchor === undefined || !anchor.datasets.some((d) => here.has(d))) {
        return send(404, { error: "item_not_found" });
      }
      // 024 point 1: the claim, before anything is drawn: a second Bring of the same record into the same case is refused.
      const key = `${found.id}\n${record.id}`;
      if ((world.brought ?? []).includes(key)) return send(409, BROUGHT_ALREADY);
      if (options.bring_no_answer === true) return void req.socket.destroy();
      if (options.bring_answer) return send(options.bring_answer.status, options.bring_answer.body);
      options.brought?.push(JSON.parse(text));
      // As the route writes it (`boards.declare`, then `boards.same_as`): a copy of the record's type and properties in this case's layer,
      // a new item (never the record itself, so a second try is not `already_in_this_case`: it would copy again), linked as the same as
      // the anchor at 1.0. The person read then lists the copy, in this case, "Added in" the case.
      copies += 1;
      (world.brought ??= []).push(key);
      const copyId = `p-copy-${copies}`;
      const layer = found.datasets.find((d) => d.startsWith("ds-layer-")) as string;
      world.records.push({ id: copyId, type: record.type, properties: structuredClone(record.properties), datasets: [layer], came_from: `Added in ${found.name}` });
      world.sameAs.push({ id: `l-${copyId}`, a: copyId, b: asked.anchor_id, score: 1.0 });
      return send(201, { element_id: copyId, item_id: `it-${copyId}`, same_as_edge_id: `l-${copyId}`, came_from: record.came_from });
    }

    const person = /^\/v1\/investigations\/([^/]+)\/people\/([^/]+)$/.exec(path);
    if (person) {
      if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!has(reader, "work_graph")) return send(403, refusalIn("work_graph"));
      if (gate(person[1] as string) === undefined) return send(404, NOT_FOUND_CASE);
      const strictness = query.get("strictness") ?? "case";
      if (!["case", "strict", "balanced", "none"].includes(strictness)) {
        return send(422, { detail: [{ type: "literal_error", loc: ["query", "strictness"], msg: "Input should be 'case', 'strict', 'balanced' or 'none'", input: strictness }] });
      }
      if (options.no_answer === true) return void req.socket.destroy();
      const answered = personAnswer(world, reader, person[1] as string, person[2] as string, strictness === "case" ? CASE_STRICTNESS : strictness);
      // A canned answer replaces the read's own, after its gates (the record's own 404 among them).
      if (options.answer && answered.status === 200) return send(options.answer.status, options.answer.body);
      return send(answered.status, answered.body);
    }

    const search = /^\/v1\/investigations\/([^/]+)\/search$/.exec(path);
    if (search) {
      if (req.method !== "POST") return send(405, { detail: "Method Not Allowed" });
      if (!reader) return send(401, { detail: "Not authenticated" });
      if (!has(reader, "search_records")) return send(403, refusalIn("search_records"));
      const found = gate(search[1] as string);
      if (found === undefined) return send(404, NOT_FOUND_CASE);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return send(422, { detail: [{ type: "json_invalid", loc: ["body", 0], msg: "JSON decode error", input: {} }] });
      }
      const asked = readRequest(parsed);
      if ("status" in asked) return send(asked.status, asked.body);
      const searchCase = { id: found.id, owning_unit: found.owning_unit, datasets: found.datasets.map((d) => ({ id: d, name: d })), hits: world.hits ?? [] };
      return send(200, answerFor(searchCase, { token: reader.token, unit: reader.unit, rights: reader.rights, levels: reader.levels, clearance: 1 }, asked));
    }

    if (path.startsWith("/v1/")) return send(500, { detail: "the fixture Conduit does not model this route" });
    return send(404, { detail: "Not Found" });
  };
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

// ------------------------------------------------------------------------------------------------ the synthetic world

export const UNIT = "fenwick-unit";
export const THIS_CASE = "c-throw";

const rec = (id: string, properties: Record<string, unknown>, datasets: string[], came_from: string, type = "Person"): PersonRecordFixture => ({ id, type, properties, datasets, came_from });

/** The anchor: the record a search result names, and the page is opened on. */
export const RYAN = rec("p-ryan", { family_name: "Vance", given_names: "Ryan", date_of_birth: "1991-03-14", prisoner_number: "ZZ4471", held_at: "Wing F, Fenwick Moor Prison", site_ref: "pid:fm:wing:F" }, ["ds-prison"], "Prison records");
/** In this case too (the phone records), 97% sure. */
export const R_VANCE = rec("p-rvance", { name: "R Vance", date_of_birth: "1991-03-14", phone: "Subscriber of 07700 900418" }, ["ds-phone"], "Phone subscriber records");
/** In another case the reader may open (Vance family visits), 96% sure. */
export const RYAN_CAPS = rec("p-ryancaps", { name: "Ryan VANCE", date_of_birth: "1991-03-14" }, ["ds-seizure"], "Property seizures");
/** In a case the reader holds no level on, linked at 99%: never listed, named or counted. */
export const HIDDEN = rec("p-hidden", { name: "Ryan Vance-Hidden", date_of_birth: "1991-03-14", codename: "Kestrel" }, ["ds-wingc"], "Wing C intelligence");
/** In another unit's case the reader holds a level on, linked at 99%: never listed, named or counted. */
export const ELSEWHERE = rec("p-elsewhere", { name: "Ryan Vance-Elsewhere" }, ["ds-other"], "Another unit's records");
/** Linked at 85% to R Vance: possible, not grouped at Balanced. */
export const BRYAN = rec("p-bryan", { name: "Bryan Vance" }, ["ds-phone"], "Phone subscriber records");

export const WORLD: PersonWorld = {
  cases: [
    // Each case reads its own analyst layer too, where a Bring writes its copy.
    { id: THIS_CASE, name: "Fenwick Moor throw-overs", owning_unit: UNIT, datasets: ["ds-prison", "ds-phone", "ds-layer-throw"] },
    { id: "c-visits", name: "Vance family visits", owning_unit: UNIT, datasets: ["ds-seizure"] },
    { id: "c-wingc", name: "Wing C inquiry", owning_unit: UNIT, datasets: ["ds-wingc"] },
    { id: "c-other", name: "Another unit's case", owning_unit: "other-unit", datasets: ["ds-other"] },
  ],
  records: [RYAN, R_VANCE, RYAN_CAPS, HIDDEN, ELSEWHERE, BRYAN],
  sameAs: [
    { id: "l-phone", a: "p-ryan", b: "p-rvance", score: 0.97 },
    { id: "l-seizure", a: "p-ryan", b: "p-ryancaps", score: 0.96 },
    { id: "l-hidden", a: "p-ryan", b: "p-hidden", score: 0.99 },
    { id: "l-elsewhere", a: "p-ryan", b: "p-elsewhere", score: 0.99 },
    { id: "l-bryan", a: "p-rvance", b: "p-bryan", score: 0.85 },
  ],
  links: [
    { record: "p-ryan", type: "SIBLING_OF", inferred: false, other: rec("n-callum", { family_name: "Vance", given_names: "Callum" }, ["ds-prison"], "Prison records") },
    { record: "p-ryancaps", type: "USED", inferred: true, other: rec("n-handset", { name: "Seized handset" }, ["ds-seizure"], "Property seizures", "Device") },
    { record: "p-ryan", type: "HELD_AT", inferred: false, other: rec("n-wing", { name: "Wing F" }, ["ds-prison"], "Prison records", "Location") },
    { record: "p-ryan", type: "ASSOCIATE_OF", inferred: false, other: rec("n-secret", { name: "Kestrel contact" }, ["ds-wingc"], "Wing C intelligence") },
  ],
  boards: [
    { id: "b-mine", case_id: THIS_CASE, name: "Vance associates", created_by: "acct-reader", shared: false },
    { id: "b-second", case_id: THIS_CASE, name: "Throw-over routes", created_by: "acct-reader", shared: true },
    { id: "b-theirs", case_id: THIS_CASE, name: "Wing F, shared", created_by: "acct-other", shared: true },
    { id: "b-private", case_id: THIS_CASE, name: "Someone else's private sketch", created_by: "acct-other", shared: false },
    { id: "b-visits", case_id: "c-visits", name: "Visits sketch", created_by: "acct-reader", shared: false },
  ],
  hits: [
    {
      records: [{ id: "p-ryan", type: "Person", properties: RYAN.properties }],
      type: "Person",
      band: "name_words",
      why: "Every word of the name",
      field: null,
      date: null,
      datasets: ["ds-prison"],
      clearance: 1,
      held: true,
      terms: ["vance"],
    },
    {
      records: [{ id: "n-wing", type: "Location", properties: { name: "Wing F" } }],
      type: "Location",
      band: "name_words",
      why: "Every word of the name",
      field: null,
      date: null,
      datasets: ["ds-prison"],
      clearance: 1,
      held: true,
      terms: ["vance wing"],
    },
  ],
};

/** The reader: a level on this case, on Vance family visits and on the other unit's case; none on Wing C inquiry. */
export const levelsOf = (over: Record<string, Level | undefined> = {}): Record<string, Level> =>
  Object.fromEntries(Object.entries({ [THIS_CASE]: "viewer", "c-visits": "viewer", "c-other": "author", ...over }).filter((e): e is [string, Level] => e[1] !== undefined));
