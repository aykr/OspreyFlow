/**
 * A fixture Conduit for Admin › Markings and grading (ADR-157; 0.7.6 items UX16, UX23, UX24): `GET /v1/admin/markings` and its writes,
 * `GET`/`PUT /v1/admin/grading-scheme`, `GET /v1/me/rights` and the handling scheme the frame reads. It refuses as the routes refuse, in
 * their order (rule 15): the token, then `administer_system` (403 `right_required`), then the store's own refusals, by code:
 *  - add: a blank or over-long label 422 `label_invalid`; a label held 409 `label_taken`; a marking to put it above not there 404;
 *  - order: not exactly the list 422 `not_the_list`; a used marking moved 409 `used_order`; the lowest not lowest 409 `lowest`;
 *  - profile: one not offered 404 `profile_not_found`;
 *  - rename: not there 404; a label held 409 `label_taken`;
 *  - retire: the lowest 409 `lowest`; delete: a used marking 409 `in_use`, the lowest 409 `lowest`;
 *  - grading: a scheme not offered 422 `scheme_not_offered`.
 * Synthetic markings and labels, never a deployment's.
 */
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import type { Call } from "./adminPeopleConduit.js";

export const ADMINISTER_SYSTEM = "administer_system";

export interface Marking {
  code: string;
  label: string;
  retired: boolean;
  used: boolean;
}

export interface MarkingsConduitOptions {
  readers: { token: string; rights: string[] }[];
  markings?: Marking[];
  profiles?: Record<string, string[]>;
  grading?: { chosen: string; installed: string; choices: string[] };
}

export interface MarkingsConduit {
  url: string;
  calls: Call[];
  markings: Marking[];
  grading: { chosen: string; installed: string; choices: string[] };
  stop: () => Promise<void>;
}

export const START: Marking[] = [
  { code: "PUBLIC", label: "Public", retired: false, used: true },
  { code: "OFFICIAL", label: "Official", retired: false, used: true },
  { code: "OFFICIAL-SENSITIVE", label: "Official, sensitive", retired: false, used: false },
  { code: "SYNTHETIC-HIGH", label: "Synthetic high", retired: false, used: false },
];

const codeFor = (label: string): string => label.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
const refusal = (error: string, message: string): { detail: { error: string; message: string } } => ({ detail: { error, message } });

export async function markingsConduit(options: MarkingsConduitOptions): Promise<MarkingsConduit> {
  const calls: Call[] = [];
  const markings = (options.markings ?? START).map((m) => ({ ...m }));
  const profiles = options.profiles ?? { "uk-government": ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"] };
  const grading = { ...(options.grading ?? { chosen: "3x5x2", installed: "3x5x2", choices: ["3x5x2", "5x5x5"] }) };
  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    const call: Call = { method: req.method ?? "", url, headers: req.headers };
    calls.push(call);
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      call.body = Buffer.concat(chunks).toString("utf8");
      answer(req, res, url, call.body);
    });
  });
  const answer = (req: IncomingMessage, res: ServerResponse, url: string, text: string): void => {
    const send = (status: number, body?: unknown): void => {
      res.statusCode = status;
      if (body === undefined) return void res.end();
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const path = url.split("?")[0] ?? url;
    const header = req.headers["authorization"];
    const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const reader = options.readers.find((r) => r.token === token);
    if (!reader) return send(401, { detail: "Not authenticated" });
    if (path === "/v1/me/rights") return send(200, { rights: [...reader.rights].sort() });
    if (path === "/v1/handling-scheme") return send(200, { classification: markings.map((m) => m.code), handling_codes: [] });
    if (!path.startsWith("/v1/admin/markings") && path !== "/v1/admin/grading-scheme") return send(404, { detail: "Not Found" });
    if (!reader.rights.includes(ADMINISTER_SYSTEM)) return send(403, { detail: { error: "right_required", right: ADMINISTER_SYSTEM } });
    let body: Record<string, unknown> = {};
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      return send(422, { detail: "not JSON" });
    }
    const listed = () => ({ markings: markings.map((m, i) => ({ ...m, position: i })), profiles: Object.keys(profiles) });
    const taken = (label: string, except?: string) => markings.some((m) => m.code !== except && m.label.toLowerCase() === label.trim().toLowerCase());
    if (path === "/v1/admin/grading-scheme") {
      if (req.method === "GET") return send(200, grading);
      const scheme = body["scheme"];
      if (typeof scheme !== "string" || !grading.choices.includes(scheme)) {
        return send(422, refusal("scheme_not_offered", `Choose one of the schemes offered: ${grading.choices.join(", ")}.`));
      }
      grading.chosen = scheme;
      return send(200, grading);
    }
    if (path === "/v1/admin/markings" && req.method === "GET") return send(200, listed());
    if (path === "/v1/admin/markings" && req.method === "POST") {
      const label = body["label"];
      const above = body["above"];
      if (typeof label !== "string" || label.trim() === "" || label.length > 60) return send(422, refusal("label_invalid", "Give the marking a label of 60 characters or fewer."));
      if (taken(label)) return send(409, refusal("label_taken", `A marking is already called ${label.trim()}.`));
      const at = markings.findIndex((m) => m.code === above);
      if (at < 0) return send(404, refusal("not_found", "That marking is not on the list."));
      const made: Marking = { code: codeFor(label), label: label.trim(), retired: false, used: false };
      markings.splice(at + 1, 0, made);
      return send(201, { ...made, position: at + 1 });
    }
    if (path === "/v1/admin/markings/order" && req.method === "PUT") {
      const codes = body["codes"];
      if (!Array.isArray(codes) || codes.length !== markings.length || ![...markings.map((m) => m.code)].every((c) => codes.includes(c))) {
        return send(422, refusal("not_the_list", "Send every marking on the list, once each."));
      }
      if (codes[0] !== markings[0]?.code) return send(409, refusal("lowest", "The lowest marking stays lowest."));
      const usedNow = markings.filter((m) => m.used).map((m) => m.code);
      const usedAfter = (codes as string[]).filter((c) => usedNow.includes(c));
      if (usedNow.some((c, i) => markings.findIndex((m) => m.code === c) !== (codes as string[]).indexOf(c)) || usedAfter.join() !== usedNow.join()) {
        return send(409, refusal("used_order", "A marking already used keeps its place; only markings never used move."));
      }
      const byCode = new Map(markings.map((m) => [m.code, m]));
      markings.splice(0, markings.length, ...(codes as string[]).map((c) => byCode.get(c) as Marking));
      return send(200, listed());
    }
    if (path === "/v1/admin/markings/profile" && req.method === "POST") {
      const name = body["profile"];
      const wanted = typeof name === "string" ? profiles[name] : undefined;
      if (wanted === undefined) return send(404, refusal("profile_not_found", "That starting profile is not offered."));
      for (const code of wanted) if (!markings.some((m) => m.code === code)) markings.push({ code, label: code.charAt(0) + code.slice(1).toLowerCase(), retired: false, used: false });
      return send(200, listed());
    }
    const one = /^\/v1\/admin\/markings\/([^/]+)(\/retire|\/restore)?$/.exec(path);
    if (one) {
      const code = decodeURIComponent(one[1] as string);
      const at = markings.findIndex((m) => m.code === code);
      const held = markings[at];
      if (held === undefined) return send(404, refusal("not_found", "That marking is not on the list."));
      if (one[2] === "/retire" && req.method === "POST") {
        if (at === 0) return send(409, refusal("lowest", "The lowest marking cannot be retired."));
        held.retired = true;
        return send(200, { ...held, position: at });
      }
      if (one[2] === "/restore" && req.method === "POST") {
        held.retired = false;
        return send(200, { ...held, position: at });
      }
      if (one[2] === undefined && req.method === "PUT") {
        const label = body["label"];
        if (typeof label !== "string" || label.trim() === "" || label.length > 60) return send(422, refusal("label_invalid", "Give the marking a label of 60 characters or fewer."));
        if (taken(label, code)) return send(409, refusal("label_taken", `A marking is already called ${label.trim()}.`));
        held.label = label.trim();
        return send(200, { ...held, position: at });
      }
      if (one[2] === undefined && req.method === "DELETE") {
        if (at === 0) return send(409, refusal("lowest", "The lowest marking cannot be deleted."));
        if (held.used) return send(409, refusal("in_use", "That marking is in use: retire it instead."));
        markings.splice(at, 1);
        return send(204);
      }
    }
    return send(405, { detail: "Method Not Allowed" });
  };
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, calls, markings, grading, stop: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}
