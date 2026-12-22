// Seat 2's 065 item 2 (p20 Query builder, pattern; ADR-161): the Analyse panel's Query tab as v9's `graph.html` draws it, at 1440 with the
// GOV.UK pack's stylesheet, when the query builder's Show on the graph brings its run back (`match=`, and now the pattern it ran,
// `pattern=`):
//   * the pattern in v9's sentence: "Find **Person** → *uses* → **Device** → *called* → **Endpoint**." (each part's type in bold, each link's
//     type in italics), then *Run the query* (a post to the query builder's own run, its no-script route);
//   * under the matches, v9's actions in one row: Save result and Cite in a dossier (to a holder of record_assessment and investigate, the
//     rights `POST …/results` takes: hidden, not disabled) and Clear; and v9's note, "A query you save keeps its question and the date it
//     ran, so it can be run again.", on the yellow band;
//   * Save result keeps the question as a saved result of kind `query` (the pattern as the builder sends it, `PatternQuery`, and its sentence
//     as the title), said once on Query's address; the Conduit works the matches out again as the person, so none is sent.
//
// Which test fails if it is broken (rule 12): the sentence missing, not v9's, or without Run the query -> AQ1; an action missing, Save or
// Cite shown to a person without the rights, or the note not v9's -> AQ2; Save result sending matches, the wrong kind, or not saying so -> AQ3.
import type { IncomingMessage, ServerResponse } from "node:http";

import { expect, test } from "@playwright/test";

import { ANALYSE_SNAPSHOT, ANALYSE_WORLD } from "./analyseWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { CASE, LIVE_PATH, openLive, withLive } from "./liveGraphServer.js";

const SAVERS = ["investigate", "record_assessment"];
/** The builder's state as its forms carry it: a person who uses a device that called an endpoint. */
const PATTERN = JSON.stringify({
  nodes: [
    { var: "a", entityType: "Person", pinnedNodeId: null, pinnedLabel: null, where: {} },
    { var: "b", entityType: "Device", pinnedNodeId: null, pinnedLabel: null, where: {} },
    { var: "c", entityType: "Endpoint", pinnedNodeId: null, pinnedLabel: null, where: {} },
  ],
  edges: [
    { edgeType: "USES", fromVar: "a", toVar: "b" },
    { edgeType: "CALLED", fromVar: "b", toVar: "c" },
  ],
});
const MATCHED = `${LIVE_PATH}&analyse=query&pattern=${encodeURIComponent(PATTERN)}&match=n-ryan&match=n-handset&match=n-phone`;

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** `POST …/results` as the Conduit answers it: record_assessment and investigate (403 `right_required`); `extra="forbid"` (422); a
 * query's kind needs its `query`, a `PatternQuery` of nodes, edges and a limit (422 otherwise). */
function saveRoute(rights: string[], sent: unknown[]) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    if (req.method !== "POST" || path !== `/v1/investigations/${CASE}/results`) return false;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const json = (status: number, body: unknown): void => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
      sent.push(body);
      for (const r of SAVERS) if (!rights.includes(r)) return json(403, { detail: { error: "right_required", right: r } });
      const q = body["query"] as Record<string, unknown> | undefined;
      if (Object.keys(body).sort().join(",") !== "kind,query,title" || body["kind"] !== "query" || typeof q !== "object" || q === null || !Array.isArray(q["nodes"]) || !Array.isArray(q["edges"])) return json(422, { detail: "bad body" });
      return json(201, { id: "r-1", kind: "query", title: body["title"], summary: "3 matches", marking: "OFFICIAL", inputs: {}, found: {}, saved_by: "acct", saved_at: "2026-12-20T00:00:00Z" });
    });
    return true;
  };
}

test("AQ1: the query's pattern in v9's sentence, each part's type bold and each link's in italics, then Run the query", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, MATCHED);
      const sentence = page.locator("#analyse-body-query [data-analyse-pattern]");
      await expect(sentence).toHaveText("Find Person → uses → Device → called → Endpoint.");
      expect(await sentence.locator("b").allTextContents()).toEqual(["Person", "Device", "Endpoint"]);
      expect(await sentence.locator("i").allTextContents()).toEqual(["uses", "called"]);
      const run = page.locator("#analyse-body-query form[data-analyse-run]");
      await expect(run.getByRole("button", { name: "Run the query" })).toHaveCount(1);
      await expect(run).toHaveAttribute("action", `/cases/patterns?case=${CASE}`);
      expect(await run.locator("input[name='step']").getAttribute("value")).toBe("run");
      expect(await run.locator("input[name='pattern']").getAttribute("value")).toBe(PATTERN);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: ["investigate"] },
  );
});

test("AQ2: under the matches, Save result, Cite in a dossier and Clear for a person with the rights, Clear alone without, and v9's note", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const acts = async (): Promise<string[]> => page.locator("#analyse-body-query .analyse-panel__acts").locator("a, button").allTextContents();
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, MATCHED);
      expect((await acts()).map((t) => t.trim())).toEqual(["Save result", "Cite in a dossier", "Clear"]);
      await expect(page.locator("#analyse-body-query .analyse-panel__acts a", { hasText: "Clear" })).toHaveAttribute("href", `/cases/graph?case=${CASE}&analyse=query#analyse`);
      const note = page.locator("#analyse-body-query .analyse-panel__note");
      await expect(note).toHaveText("A query you save keeps its question and the date it ran, so it can be run again.");
      expect(await note.evaluate((n) => getComputedStyle(n).backgroundColor)).toBe("rgb(255, 247, 191)");
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS },
  );
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, MATCHED);
      expect((await acts()).map((t) => t.trim())).toEqual(["Clear"]);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: ["investigate"] },
  );
});

test("AQ3: Save result keeps the query, the pattern and its sentence alone, as a saved result of kind query, and says so once", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent: unknown[] = [];
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, MATCHED);
      // By keyboard (the function check): the graph's page settles late, and a mouse click measured before it settles can land beside the button.
      await page.locator("#analyse-body-query .analyse-panel__acts").getByRole("button", { name: "Save result" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#analyse [data-analyse-saved]")).toHaveText("Saved. It is in this case's saved results, on Dossiers, to cite in a dossier.");
      expect(sent).toEqual([
        {
          kind: "query",
          title: "Find Person → uses → Device → called → Endpoint.",
          query: {
            nodes: [
              { var: "a", entity_type: "Person", node_id: null },
              { var: "b", entity_type: "Device", node_id: null },
              { var: "c", entity_type: "Endpoint", node_id: null },
            ],
            edges: [
              { edge_type: "USES", from_var: "a", to_var: "b" },
              { edge_type: "CALLED", from_var: "b", to_var: "c" },
            ],
            limit: 1000,
          },
        },
      ]);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS, answer: saveRoute(SAVERS, sent) },
  );
});
