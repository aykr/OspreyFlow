// 0.7.6 item 3b.1, Ask beside the graph: its three new actions, each proved end to end with scripts on, by keyboard (CLAUDE.md rule 13).
// The latest answer cites [G-1] (Northgate Supplies, on the graph) and [S-1] (Kestrel Haulage, `lx`, a whole-case source not on it).
//
// Which case fails if it is broken (rule 12):
//  - a source number reached by Tab and chosen by Enter not lighting its items on the graph, or lighting what is not its own,
//    or what was lit not said                                                                                        -> GBK1
//  - Bring onto the graph not reached by Tab, Enter not sending that source's items alone as the person, or not coming
//    back to the graph with Ask open and what was put said                                                            -> GBK2
//  - at a narrow width (or a high zoom) the panel not giving way, or its link to the full page not reached and followed   -> GBK3
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { citingOffGraph } from "../askConduit.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import type { ExpandWorld } from "../expandConduit.js";
import { CASE, READY, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  // The pack's stylesheet joined in, as a deployment draws the page: the panel's give-way is the pack's media query (GBK3).
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

const GRAPH = `/cases/graph?case=${CASE}`;
const WORLD = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [nodeOf("ls", "Supplier", { name: "Northgate Supplies" }), nodeOf("lo", "Order", { name: "Order 4471" }), nodeOf("ld", "Delivery", { name: "Delivery 9" })],
  edges: [edgeOf("le1", "ls", "lo"), edgeOf("le2", "lo", "ld")],
};
const canvas = (page: Page): Locator => page.locator("#graph");

const OPTIONS = { snapshots: [WORLD], level: "editor" as const, routeLevel: "editor" as const, rights: ["investigate", "ask_model", "extract_files"], ask: citingOffGraph(), analyse: { members: { nodes: WORLD.nodes, edges: WORLD.edges }, paths: {} }, world: { around: {} } as ExpandWorld };

test("GBK1: a source number by Tab and Enter lights its items on the graph and says so; one not on the graph lights nothing", async ({ page }) => {
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await expect(page.locator(READY)).toHaveCount(1);
      await tabTo(page, page.locator("#graph-ask a[data-ask-source]", { hasText: "[G-1]" }));
      await page.keyboard.press("Enter");
      await expect(canvas(page)).toHaveAttribute("data-path-lit", "1");
      await expect(canvas(page)).toHaveAttribute("data-path-quiet", "2");
      await expect(page.locator("#graph-ask-lit")).toHaveText("[G-1] is lit on the graph: 1 item.");
      await tabTo(page, page.locator("#graph-ask a[data-ask-source]", { hasText: "[S-1]" }));
      await page.keyboard.press("Enter");
      await expect(page.locator("#graph-ask-lit")).toHaveText("[S-1] is not on the graph.");
      await expect(canvas(page)).not.toHaveAttribute("data-path-lit", /.*/);
      // Nothing was sent to light them.
      expect(server.askCalls.filter((c) => c.method === "POST")).toEqual([]);
    },
    OPTIONS,
  );
});

test("GBK2: Bring onto the graph by Tab and Enter sends that source's items alone, and comes back to the graph with Ask open", async ({ page }) => {
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await expect(page.locator(READY)).toHaveCount(1);
      await tabTo(page, page.getByRole("button", { name: "Bring onto the graph: [S-1] Kestrel Haulage" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/cases/graph\\?case=${CASE}&ask=open$`));
      await expect(page.locator(READY)).toHaveCount(1);
      const added = server.askCalls.filter((c) => c.method === "POST" && c.url.split("?")[0] === `/v1/investigations/${CASE}/working-set/add-by-ids`);
      expect(added.map((c) => JSON.parse(c.body))).toEqual([{ node_ids: ["lx"], link_ids: [] }]);
      await expect(page.locator(".govuk-notification-banner").first()).toContainText("[S-1] Kestrel Haulage: 1 item put on the case's graph.");
      await expect(page.locator("#graph-ask")).toBeVisible();
    },
    OPTIONS,
  );
});

test("GBK3: at a narrow width the panel gives way: its body is not drawn, and its link to the full page is reached by Tab and followed", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await expect(page.locator(READY)).toHaveCount(1);
      await expect(page.locator("#graph-ask [data-ask-beside-body]")).toBeHidden();
      const full = page.locator("#graph-ask [data-ask-full] a");
      await expect(full).toBeVisible();
      await tabTo(page, full);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/cases/ask\\?case=${CASE}&conversation=q-cites$`));
      await expect(page.locator("h1")).toHaveText("Ask AI about this case");
    },
    OPTIONS,
  );
});
