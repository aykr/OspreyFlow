/**
 * The fixture Conduit's manual link (*Confirm* alone since C-2309) and split (slice GG2h3; ADR-080; scenario GW160 to GW169 and GV42 to
 * GV47):
 * `POST /v1/investigations/{id}/resolution/link` and `…/split`. In the browser cases it is answered in front of the cases fixture by
 * `liveGraphServer.ts`'s front server; in the saved view's Vitest file by `savedViewServer.ts`'s.
 *
 * **Every body it sends is the real route's** (rule 15's second example): `manualResolutionWorld.json` holds what the real routes
 * answered, run in process (`tests/glass_trees/test_govuk_manual_resolution_routes.py`, which fails when they stop being the routes'). It
 * refuses in the routes' order, which that test holds too:
 *  - the router: `POST` alone (405 otherwise); then the bearer: none 401, one it does not know 401;
 *  - the route-level right (`require_right(Right.RESOLVE_ENTITIES)`): 403 `right_required`;
 *  - the case's Editor gate: another case, or one the reader holds no level on, 404 `investigation_not_found`; a Viewer 403;
 *  - the body (`ManualAssertionRequest`, a plain model): a reason over 1,000 characters 422, with the route's own body; an unknown key is
 *    dropped; a body it cannot read is not modelled (500, recorded), never a refusal made up here;
 *  - the service: the same item twice 422 `same_node_assertion`; then, for a link (C-2309: *Confirm* on a scored `SAME_AS` alone), a pair
 *    this reader sees no `SAME_AS` between (`joined`, each end seen) the one 422 `no_link_to_confirm`, a hidden end or link alike; for a
 *    split, an end not in the case, **or one this reader may not see**, the one 404 `node_not_in_working_set`; nothing is written;
 *  - kept: the pair and the reason recorded, the real marker sent on every open stream (`reproject`, `manual_resolution`, no group id),
 *    and the real answer's figures.
 * Synthetic throughout (rule 9).
 */
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { withParts } from "@ospreyflow/glass-shared";

type Json = Record<string, unknown>;
interface Row {
  status: number;
  body: Json;
}
const WORLD = JSON.parse(readFileSync(new URL("./manualResolutionWorld.json", import.meta.url), "utf8")) as { calls: Record<string, Row> };
const row = (name: string): Row => {
  const found = WORLD.calls[name];
  if (!found) throw new Error(`manualResolutionWorld.json has no ${name}`);
  return found;
};

export const ROUTE = /^\/v1\/investigations\/([^/]+)\/resolution\/(link|split)$/;
/** M1 (0.7.7): the kept routes the graph and the saved view now call. */
export const KEPT = /^\/v1\/investigations\/([^/]+)\/matches\/(confirm|not-the-same)$/;
export const isManualPath = (path: string): boolean => ROUTE.test(path) || KEPT.test(path);

export interface ManualReader {
  token: string;
  level?: "viewer" | "editor" | "author";
  rights: string[];
  /** The items of the case this reader may not see (their marking is above the reader's clearance). */
  hidden?: string[];
}

export interface ManualWrite {
  route: "link" | "split" | "confirm" | "not-the-same";
  body: Json;
  status: number;
}

export function manualFixture(options: { caseId: string; readers: ManualReader[]; items: () => string[]; joined?: () => [string, string][]; push?: (frame: Json) => void }) {
  const calls: ManualWrite[] = [];
  const handle = (req: IncomingMessage, res: ServerResponse, text: string): void => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    const kept = KEPT.exec(path);
    const [, caseId, route] = kept ?? ROUTE.exec(path) ?? [];
    let parsed: Json = {};
    try {
      parsed = JSON.parse(text) as Json;
    } catch {
      parsed = {};
    }
    const call: ManualWrite = { route: route as ManualWrite["route"], body: parsed, status: 0 };
    calls.push(call);
    const send = (status: number, body: unknown): void => {
      call.status = status;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const as = (name: string): void => send(row(name).status, row(name).body);
    if (req.method !== "POST") return send(405, { detail: "Method Not Allowed" });
    const header = String(req.headers["authorization"] ?? "");
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (token === "") return send(401, { detail: "Not authenticated" });
    const reader = options.readers.find((r) => r.token === token);
    if (!reader) return send(401, { detail: "token is missing required claim: subject ('sub')" });
    if (kept) return keptRoute(route as "confirm" | "not-the-same", reader, caseId ?? "", parsed, send, as);
    if (!reader.rights.includes("resolve_entities")) return as("no_right");
    if (caseId !== options.caseId || reader.level === undefined) return as("other_case");
    if (reader.level === "viewer") return as("viewer");
    const { node_a: a, node_b: b, reason } = parsed;
    if (typeof a !== "string" || typeof b !== "string" || (reason !== undefined && reason !== null && typeof reason !== "string")) {
      return send(500, { detail: "not modelled: a body the page never sends" });
    }
    if (typeof reason === "string" && reason.length > 1000) {
      const refused = structuredClone(row("too_long").body) as { detail: { input: string }[] };
      if (refused.detail[0]) refused.detail[0].input = reason;
      return send(422, refused);
    }
    if (a === b) return as("same_node");
    const seen = (id: string): boolean => options.items().includes(id) && !(reader.hidden ?? []).includes(id);
    // C-2309: a link confirms only a SAME_AS the reader sees, read for them first; none, or one they may not see, is the one 422.
    const joined = (options.joined?.() ?? []).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    // A link naming an item not in the case: the real route's own answer (its read finds no link to it), `link_not_in_case`.
    if (route === "link" && (!options.items().includes(a) || !options.items().includes(b))) return as("link_not_in_case");
    if (route === "link" && !(joined && seen(a) && seen(b))) return as("no_link");
    if (!seen(a) || !seen(b)) return as("not_in_case");
    options.push?.({ op: "reproject", reason: "manual_resolution", affected_cluster_ids: {} });
    return as(route === "link" ? "link" : "split");
  };
  /**
   * M1 (0.7.7): `matches/not-the-same` and `matches/confirm`, in their own order, each answer the real route's (the `m1_*` rows):
   *  - the rights: *Not the same* `resolve_entities`, then `investigate`; *Confirm* `submit_data` or `resolve_entities` (Q1 (a)),
   *    refused naming `submit_data`, then `investigate`;
   *  - the case's Editor gate, as the old routes';
   *  - the body: a reason over 1,000 characters 422; *Not the same* a reason required (missing: the model's 422; blank: `reason_required`);
   *  - *Not the same*: the split's own refusals (the same item 422, an item the reader may not see or not in the case 404), then 201,
   *    `kept` only for a pair joined by a match the reader sees; *Confirm*: a pair joined by a match the reader sees, or the one 422
   *    `no_match_to_decide` (the same item too), then 201 and nothing linked at once: it waits for a second analyst (D-376).
   */
  const keptRoute = (route: "confirm" | "not-the-same", reader: ManualReader, caseId: string, parsed: Json, send: (status: number, body: unknown) => void, as: (name: string) => void): void => {
    const nts = route === "not-the-same";
    const has = (right: string): boolean => withParts(reader.rights).includes(right);
    if (nts && !has("resolve_entities")) return as("m1_nts_no_right");
    if (!nts && !has("submit_data") && !has("resolve_entities")) return as("m1_confirm_no_right");
    if (!has("work_matches")) return send(403, { detail: { error: "right_required", right: "work_matches" } });
    if (caseId !== options.caseId || reader.level === undefined) return as(nts ? "m1_nts_other_case" : "m1_confirm_other_case");
    if (reader.level === "viewer") return as(nts ? "m1_nts_viewer" : "m1_confirm_viewer");
    const { node_a: a, node_b: b, reason } = parsed;
    if (typeof a !== "string" || typeof b !== "string" || (reason !== undefined && reason !== null && typeof reason !== "string")) {
      return send(500, { detail: "not modelled: a body the page never sends" });
    }
    if (typeof reason === "string" && reason.length > 1000) {
      const refused = structuredClone(row(nts ? "m1_nts_too_long" : "m1_confirm_too_long").body) as { detail: { input: string }[] };
      if (refused.detail[0]) refused.detail[0].input = reason;
      return send(422, refused);
    }
    if (nts && typeof reason !== "string") {
      const refused = structuredClone(row("m1_nts_no_reason").body) as { detail: { input: unknown }[] };
      if (refused.detail[0]) refused.detail[0].input = parsed;
      return send(422, refused);
    }
    if (nts && (reason as string).trim() === "") return as("m1_nts_blank");
    const seen = (id: string): boolean => options.items().includes(id) && !(reader.hidden ?? []).includes(id);
    const joined = a !== b && seen(a) && seen(b) && (options.joined?.() ?? []).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    if (!nts) {
      if (!joined) return as("m1_confirm_no_link");
      return send(201, row("m1_confirm").body);
    }
    if (a === b) return as("m1_nts_same_node");
    if (!seen(a) || !seen(b)) return as("m1_nts_not_in_case");
    options.push?.({ op: "reproject", reason: "manual_resolution", affected_cluster_ids: {} });
    const answer = structuredClone(row(joined ? "m1_nts_scored" : "m1_nts_unscored").body) as Json;
    Object.assign(answer, { node_a: a, node_b: b, reason: (reason as string).trim() });
    return send(201, answer);
  };
  return { calls, handle };
}
