/** Home's fixture Conduit (moved out of `home-cards.test.ts` so the Playwright Home spec reads the same figures): the routes `loadHome` reads. */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface Stoppable {
  url: string;
  stop(): Promise<void>;
}

export const ME = "sub-home-cards";
export const CASES = [
  // Each case loads into a dataset of its own: held rows are the dataset's, read through it (WP-DS item 3).
  { id: "c-quay-0001", name: "Quay watch", level: "editor", created_at: "2026-11-20T09:00:00Z", created_by: "acct-1", dataset_ids: ["d-quay"] },
  { id: "c-ferry-0002", name: "Ferry routes", level: "viewer", created_at: "2026-11-25T09:00:00Z", created_by: "acct-2", dataset_ids: ["d-ferry"] },
];

export interface Figures {
  queue?: unknown[];
  held?: unknown[];
  system?: { name: string; ok: boolean; notice?: string }[];
}

/** The routes `loadHome` reads, answered as the real ones are, with the figures given; anything else is a 404. */
export async function homeConduit(token: string, rights: string[], figures: Figures): Promise<Stoppable> {
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://fixture").pathname;
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { detail: "Not authenticated" });
    const tail = path.replace(/^\/v1\/investigations\/[^/]+/, "");
    const quay = path.startsWith("/v1/investigations/c-quay-0001/");
    if (path === "/v1/me") return send(200, { id: ME, clearance: "OFFICIAL", org_unit: "unit-1", roles: [], receivable_handling_codes: [] });
    if (path === "/v1/me/rights") return send(200, { rights: [...rights].sort() });
    if (path === "/v1/me/needs-you") return send(200, { promotions_overdue: [], schedule_notices: [], schedule_notices_total: 0, proposals: [] });
    if (path === "/v1/handling-scheme") return send(200, { name: "synthetic", classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"] });
    if (path === "/v1/investigations") return send(200, CASES);
    if (tail === "/alert-queue") return send(200, quay ? (figures.queue ?? []) : []);
    // Held rows are the dataset's, read through the dataset's own route (WP-DS item 3); the quay's dataset holds the figures'.
    if (/^\/v1\/datasets\/[^/]+\/held-rows$/.test(path)) return send(200, path === "/v1/datasets/d-quay/held-rows" ? (figures.held ?? []) : []);
    if (/^\/v1\/datasets\/[^/]+\/ingest\/recipes$/.test(path)) return send(200, [{ status: "flagged" }]);
    // The dataset map's reads Load data's count asks (R18), now that a case names its dataset: nothing drawn, no type in the model.
    if (/^\/v1\/datasets\/[^/]+\/ingest\/recipe-registry$/.test(path)) return send(200, []);
    if (/^\/v1\/datasets\/[^/]+\/ontology$/.test(path)) return send(200, { entity_types: [], edge_types: [] });
    if (tail === "/explore/counts") return send(200, { nodes: { Person: 3 } });
    if (path === "/v1/admin/system") return send(200, { components: figures.system ?? [] });
    if (path === "/v1/admin/dashboards") return send(200, []);
    send(404, { detail: "Not Found" });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((resolve) => server.close(() => resolve())) };
}

