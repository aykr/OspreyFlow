/**
 * The fake Conduit for *Build the next pipeline for me* (hand-off 020; ADR-140 Amendment 23a): the editor's fake (`editorConduit`) with the two
 * routes it did not have, in front of it:
 *
 *  - `GET /v1/datasets/{id}/sources`, the dataset's own sources from the person's seed (the editor's fake lists a fixed pair);
 *  - `GET /v1/datasets/{id}/sources/{source}/profile`, the source's profile, as `get_dataset_source_profile` answers it: the bearer (401), the
 *    right `add_ingest_files` (403), the dataset's gate (404 alike for one the person does not reach), the source (404);
 *  - `POST /v1/datasets/{id}/ingest/recipes`, a new draft, as `create_studio_recipe_draft` makes it: the bearer, `edit_pipelines`, the dataset's
 *    gate, a body with a label and a connector (422 without), and a draft that is `ready_for_profile` only when it holds a marking, a legal basis
 *    and a location, so a later Map save of an unready one is refused as the real route refuses it (409 `recipe_not_ready_for_profile`, the
 *    editor's fake): a fixture that accepted a draft the real Conduit would not take ready would hide a pipeline that cannot be mapped (rule 15).
 *
 * Every other request goes on to the editor's fake unchanged, and each call is logged in the same `calls`. Synthetic throughout (rule 9).
 */
import { createServer, request as httpRequest } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import type { Assets, Govuk } from "../govuk/helpServer.js";
import { readsDataset } from "./fakeConduit.js";
import type { FakeConduit, Person } from "./fakeConduit.js";
import { COLUMNS, PROFILE } from "./mapStepFixture.js";
import { generateSecret } from "./secret.js";
import { editor, editorConduit } from "./pipelineEditorConduit.js";
import { DATASET } from "./studioWorld.js";

export { COLUMNS, PROFILE };

const send = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const column = (name: string, matches: { adapter: string; match_rate: number }[] = []) => ({
  name,
  sample_size: 6,
  null_count: 0,
  distinct_count: 6,
  inferred_type: "string",
  type_confidence: 1,
  sample_values: [],
  pattern_matches: matches,
});

/** A second source whose columns the profile recognises as nothing the model has: no suggestion can be made from it. */
export const NOTHING_RECOGNISED = { rows_sampled: 6, sample_is_whole_source: true, values_masked: false, columns: ["alpha", "beta"].map((n) => column(n)), anomalies: [] };
/** A source whose one recognised column sits just under the threshold (0.59): a suggestion below the profile's own 0.6 is never applied. */
export const JUST_UNDER = {
  rows_sampled: 6,
  sample_is_whole_source: true,
  values_masked: false,
  columns: [column("contact_number", [{ adapter: "msisdn", match_rate: 0.59 }]), column("delivered_at", [{ adapter: "datetime", match_rate: 0.6 }])],
  anomalies: [],
};

/** The marking the sources carry (the person registered them: the pipeline made from one inherits it and chooses none). */
export const HANDLING = { classification: "OFFICIAL", handling_code: "C", originator: "Harbour depot", owning_unit: "unit-1" };
export const LEGAL_BASIS = "Synthetic public-interest basis";

export const sourceRow = (id: string, name: string, location: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  dataset_id: "",
  connection_id: "files",
  name,
  location,
  connector_profile: "csv",
  handling: HANDLING,
  legal_basis: LEGAL_BASIS,
  version: 1,
  ...over,
});

/** The profiles by source id; a test may set its own before it starts (a map per service, `profiles`). */
export const PROFILES = new Map<string, unknown>([
  ["src-deliveries", PROFILE],
  ["src-second", PROFILE],
  ["src-unrecognised", NOTHING_RECOGNISED],
  ["src-under", JUST_UNDER],
]);

let made = 0;

function answer(inner: FakeConduit, req: IncomingMessage, body: string, res: ServerResponse): boolean {
  const target = new URL(req.url ?? "/", "http://conduit.test");
  const method = req.method ?? "GET";
  const profile = /^\/v1\/datasets\/([^/]+)\/sources\/([^/]+)\/profile$/.exec(target.pathname);
  const create = /^\/v1\/datasets\/([^/]+)\/ingest\/recipes$/.exec(target.pathname);
  const list = /^\/v1\/datasets\/([^/]+)\/sources$/.exec(target.pathname);
  if (!(profile && method === "GET") && !(create && method === "POST") && !(list && method === "GET")) return false;
  inner.calls.push({ method, url: req.url ?? "", path: target.pathname, query: target.searchParams, headers: req.headers, rawHeaders: req.rawHeaders, body });
  const header = req.headers["authorization"];
  const person: Person | undefined = typeof header === "string" && header.startsWith("Bearer ") ? inner.people.get(header.slice(7)) : undefined;
  if (!person) return void send(res, 401, { detail: "Not authenticated" }), true;
  const dataset = decodeURIComponent(((profile ?? create ?? list) as RegExpExecArray)[1] as string);
  if (list) {
    // The dataset's own sources, as `GET …/sources` lists them (the editor's fake lists a fixed pair of its own): the right, the gate, the role.
    if (!person.rights.includes("add_ingest_files")) return void send(res, 403, { detail: { error: "right_required", right: "add_ingest_files" } }), true;
    if (!readsDataset(person, dataset)) return void send(res, 404, { detail: "not_found" }), true;
    if (!person.rights.includes("edit_pipelines")) return void send(res, 403, { detail: "Source author role required" }), true;
    return void send(res, 200, (person.sources ?? []).filter((s) => (s["dataset_id"] ?? dataset) === dataset)), true;
  }
  if (profile) {
    if (!person.rights.includes("add_ingest_files")) return void send(res, 403, { detail: { error: "right_required", right: "add_ingest_files" } }), true;
    if (!readsDataset(person, dataset)) return void send(res, 404, { detail: "Not Found" }), true;
    const id = decodeURIComponent(profile[2] as string);
    const known = (person.sources ?? []).some((s) => s["id"] === id);
    const read = PROFILES.get(id);
    if (!known || read === undefined) return void send(res, 404, { detail: "Not Found" }), true;
    return void send(res, 200, read), true;
  }
  if (!person.rights.includes("edit_pipelines")) return void send(res, 403, { detail: { error: "right_required", right: "edit_pipelines" } }), true;
  if (!readsDataset(person, dataset)) return void send(res, 404, { detail: "Not Found" }), true;
  let sent: Record<string, unknown>;
  try {
    sent = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return void send(res, 422, { detail: [{ type: "json_invalid", loc: ["body"], msg: "JSON decode error" }] }), true;
  }
  const absent = ["label", "connector_profile"].filter((k) => typeof sent[k] !== "string");
  if (absent.length > 0) return void send(res, 422, { detail: absent.map((k) => ({ type: "missing", loc: ["body", k], msg: "Field required" })) }), true;
  const handling = typeof sent["handling"] === "object" && sent["handling"] !== null ? (sent["handling"] as Record<string, unknown>) : {};
  made += 1;
  const recipe: Record<string, unknown> = {
    recipe_id: `r-built-${made}`,
    version: 1,
    status: "draft",
    label: sent["label"],
    connector_profile: sent["connector_profile"],
    source_location: sent["source_location"] ?? null,
    handling,
    legal_basis: sent["legal_basis"] ?? null,
    dataset_id: dataset,
    owning_unit: "unit-1",
    created_by: person.id ?? "analyst-1",
    created_at: "2026-12-14T09:00:00Z",
    ready_for_profile: typeof handling["classification"] === "string" && typeof sent["legal_basis"] === "string" && typeof sent["source_location"] === "string",
    row_template: null,
    pipeline: null,
  };
  person.pipelines = [...(person.pipelines ?? []), recipe];
  return void send(res, 201, recipe), true;
}

export async function buildConduit(people: Person[]): Promise<FakeConduit> {
  const inner = await editorConduit(people);
  const upstream = new URL(inner.url);
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      if (answer(inner, req, body.toString("utf8"), res)) return;
      const onward = httpRequest({ host: upstream.hostname, port: upstream.port, method: req.method, path: req.url, headers: req.headers }, (reply) => {
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(res);
      });
      onward.on("error", () => res.destroy());
      onward.end(body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const stopInner = inner.stop;
  return Object.assign(inner, {
    url: `http://127.0.0.1:${port}`,
    stop: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await stopInner();
    },
  });
}

/** The GOV.UK pages service on this fake, for the browser cases: `me` signed in, on a free port (as `startEditorService`, with the build routes). */
export async function startBuildService(assets: Assets, me: Person): Promise<Govuk & { me: Person; conduit: FakeConduit }> {
  const token = me.token;
  const conduit = await buildConduit([me]);
  const said: string[] = [];
  const io = { log: () => undefined, error: (message: string) => void said.push(message), exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://pages.example.org",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-build-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error(`the pages server did not start: ${said.join(" ")}`);
  return {
    me,
    base: `http://127.0.0.1:${running.port}`,
    stop: async () => {
      await running.stop();
      await conduit.stop();
    },
    conduit,
  };
}

/** The person for a browser walk: the editor, two registered sources and no pipeline (a fresh dataset, never the demo's). */
export function buildConduitPerson(): Person {
  return editor({
    pipelines: [],
    sources: [sourceRow("src-deliveries", "Deliveries", "deliveries.csv", { dataset_id: DATASET }), sourceRow("src-second", "Second deliveries", "second.csv", { dataset_id: DATASET })],
  });
}
