/**
 * A stand-in for the Conduit's layouts routes, as the canvases' saved view calls them (0.7.6 hand-off 013 item 2; ADR-155 Amendment 3), and
 * for what they refuse (rule 15): `GET` and `PUT /v1/investigations/{case}/layouts/{graph|map|board:<id>}` and
 * `/v1/datasets/{dataset}/layouts/{dataset-map|pipeline:<id>}`. A person's view is kept under the scope and the canvas, so Graph's and Map's
 * are apart; a `PUT` leaving `view` out keeps it; there is no clearing. Refused as the real routes refuse: no anti-forgery token (403), a case
 * or dataset not known to the person (404), a canvas not kept there (422), a body with an unknown key, a string or bool for a number, a
 * non-finite number, a zoom outside 0.001 to 2e9 or a coordinate beyond 1e9 (422).
 */
export interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  keepalive: boolean;
}

export interface Kept {
  zoom: number;
  x: number;
  y: number;
}

export interface Layouts {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  calls: Call[];
  /** What is kept, by `investigations:<id>|<canvas>` or `datasets:<id>|<canvas>`. */
  kept: Map<string, Kept>;
  /** Makes every answer from now on this status, or an unreadable 200 (`"garbled"`), or a network failure (`"down"`); null: as normal. */
  refuse(how: number | "garbled" | "down" | null): void;
  puts(): Call[];
}

const CASE_CANVAS = /^(graph|map|board:[A-Za-z0-9_-]{1,64})$/;
const DATASET_CANVAS = /^(dataset-map|pipeline:[A-Za-z0-9_-]{1,64})$/;
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function fakeLayouts(options: { token?: string | "any"; known?: string[] | "any"; seeded?: Record<string, Kept> } = {}): Layouts {
  const token = options.token ?? "tok";
  const everyone = options.known === "any";
  const known = new Set(options.known === "any" ? [] : (options.known ?? ["c1", "d1"]));
  const kept = new Map<string, Kept>(Object.entries(options.seeded ?? {}));
  const calls: Call[] = [];
  let refusal: number | "garbled" | "down" | null = null;
  const answer = (status: number, body?: unknown): Response => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  return {
    calls,
    kept,
    refuse: (how) => {
      refusal = how;
    },
    puts: () => calls.filter((c) => c.method === "PUT"),
    fetch: async (url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
      calls.push({ method, url, headers, body, keepalive: init?.keepalive === true });
      if (refusal === "down") throw new TypeError("network");
      if (typeof refusal === "number") return answer(refusal, { detail: "refused" });
      const m = /^\/v1\/(investigations|datasets)\/([^/]+)\/layouts\/([^/]+)$/.exec(url);
      if (!m) return answer(404, { detail: "no such route" });
      const scope = m[1] as string;
      const id = decodeURIComponent(m[2] as string);
      const canvas = decodeURIComponent(m[3] as string);
      if (method !== "GET" && method !== "PUT") return answer(405);
      if (method === "PUT" && (token === "any" ? !headers["x-csrf-token"] : headers["x-csrf-token"] !== token)) return answer(403, { detail: "csrf" });
      if (!everyone && !known.has(id)) return answer(404, { detail: "not found" });
      if (!(scope === "investigations" ? CASE_CANVAS : DATASET_CANVAS).test(canvas)) return answer(422, { detail: "canvas not kept here" });
      const key = scope + ":" + id + "|" + canvas;
      if (method === "PUT") {
        const sent = body as { view?: unknown } | null | undefined;
        if (typeof sent !== "object" || sent === null || Object.keys(sent).some((k) => !["view", "positions", "dividers", "panels"].includes(k))) return answer(422, { detail: "unknown key" });
        if (sent.view !== undefined) {
          const v = sent.view as Record<string, unknown> | null;
          if (typeof v !== "object" || v === null || Object.keys(v).some((k) => !["zoom", "x", "y"].includes(k))) return answer(422, { detail: "view" });
          const { zoom, x, y } = v;
          if (!finite(zoom) || !finite(x) || !finite(y)) return answer(422, { detail: "view numbers" });
          if (zoom < 0.001 || zoom > 2e9 || Math.abs(x) > 1e9 || Math.abs(y) > 1e9) return answer(422, { detail: "view bounds" });
          kept.set(key, { zoom, x, y });
        }
      }
      if (refusal === "garbled") return new Response("not json {", { status: 200 });
      return answer(200, { canvas, positions: {}, dividers: {}, panels: {}, view: kept.get(key) ?? null });
    },
  };
}
