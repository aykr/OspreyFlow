/**
 * The Conduit's `GET /v1/admin/api-reference` as a pure function (0.7.6 item API-1), for Admin › API reference's tests: the network-free
 * views test (`admin-api-reference-views.test.ts`) calls it as the section's Conduit, and the HTTP fixture (`adminApiReferenceConduit.ts`)
 * serves it on a port. It RECORDS every call and REFUSES what the real route refuses, in its order (rule 15), as `services/api/app.py` does:
 *  - a path it has not is 404 `{"detail": "Not Found"}`, a method it does not serve 405, for anyone;
 *  - no bearer, or one it does not know, 401; `GET /v1/me/rights` and `GET /v1/handling-scheme` (the frame's reads) take the principal alone;
 *  - `GET /v1/admin/api-reference` asks `administer_system`: 403 `{"detail": {"error": "right_required", "right": "administer_system"}}`
 *    and nothing of the document, whatever other right the reader holds.
 * Synthetic throughout (rule 9): made-up routes.
 */
export const ADMINISTER_SYSTEM = "administer_system";
export const REFERENCE_PATH = "/v1/admin/api-reference";
export const REFUSAL = { detail: { error: "right_required", right: ADMINISTER_SYSTEM } };

export interface Reader {
  token: string;
  rights: string[];
}
export interface Answer {
  status: number;
  json: unknown;
}
export interface Call {
  method: string;
  url: string;
}

const op = (tag: string, summary: string, right: string | null, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  tags: [tag],
  summary,
  operationId: summary.toLowerCase().replace(/\W+/g, "_"),
  parameters: [],
  responses: { "200": { description: "Successful Response" } },
  "x-osprey-right": right,
  ...extra,
});

/** Eight routes in three groups: one with no right of its own, one with parameters and an unusual response. */
export const DOCUMENT = {
  openapi: "3.1.0",
  info: { title: "Synthetic service", version: "9.9.1" },
  paths: {
    "/v1/cases": {
      get: op("Cases", "List the cases you may read", null, {
        parameters: [{ name: "offset", in: "query", required: false, schema: { type: "integer" } }, { name: "limit", in: "query", required: false, schema: { type: "integer" } }],
        responses: { "200": { description: "Successful Response" }, "422": { description: "Validation Error" } },
      }),
      post: op("Cases", "Open a case", "create_case", { requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } } }),
    },
    "/v1/cases/{case_id}": {
      get: op("Cases", "Read one case", null, {
        parameters: [{ name: "case_id", in: "path", required: true, schema: { type: "string" }, description: "The case's number" }],
        responses: { "200": { description: "Successful Response" }, "404": { description: "No such case" } },
      }),
      delete: op("Cases", "Remove a case", "administer_system"),
    },
    "/v1/graph/neighbours": { get: op("Graph", "Find the neighbours of an entity", null) },
    "/v1/admin/models": { get: op("Models", "List the engines", "manage_models") },
    "/v1/admin/models/keys": { put: op("Models", "Set an engine's key", "manage_models") },
    "/v1/health": { get: op("Health", "Say whether the service is up", null) },
  },
};
export const ROUTES = 8;

/** `n` routes in `tags` groups, for the size of the real document (about 585). */
export function bigDocument(n: number, tags = 40): Record<string, unknown> {
  const paths: Record<string, unknown> = {};
  for (let i = 0; i < n; i++) paths[`/v1/area${i % tags}/thing${i}`] = { get: op(`Area ${String(i % tags).padStart(2, "0")}`, `Read thing ${i}`, i % 3 === 0 ? null : "manage_models") };
  return { openapi: "3.1.0", info: { title: "Synthetic service", version: "9.9.1" }, paths };
}

export interface ReferenceWorld {
  readers: Reader[];
  /** What the route answers a holder: the document by default. */
  document?: unknown;
  /** A status to answer a holder with instead of the document. */
  fail?: number;
}
export interface ReferenceModel {
  calls: Call[];
  answer(method: string, url: string, token: string | undefined): Answer;
}

export function referenceModel(world: ReferenceWorld): ReferenceModel {
  const calls: Call[] = [];
  return {
    calls,
    answer(method, url, token) {
      calls.push({ method, url });
      const path = new URL(url, "http://fixture").pathname;
      if (![REFERENCE_PATH, "/v1/me/rights", "/v1/handling-scheme"].includes(path)) return { status: 404, json: { detail: "Not Found" } };
      if (method !== "GET") return { status: 405, json: { detail: "Method Not Allowed" } };
      const reader = world.readers.find((r) => r.token === token);
      if (reader === undefined) return { status: 401, json: { detail: "Not authenticated" } };
      if (path === "/v1/me/rights") return { status: 200, json: { rights: [...reader.rights].sort() } };
      if (path === "/v1/handling-scheme") return { status: 200, json: { scheme: "synthetic", handling: [] } };
      if (!reader.rights.includes(ADMINISTER_SYSTEM)) return { status: 403, json: REFUSAL };
      if (world.fail !== undefined) return { status: world.fail, json: { detail: "Internal Server Error" } };
      return { status: 200, json: world.document ?? DOCUMENT };
    },
  };
}
