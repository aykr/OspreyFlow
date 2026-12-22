// 0.7.6 item 3b.1, Ask beside the graph, with scripts off: the answer stays usable. A source number leads to its row in Sources and, from
// there, to the marker's page (as on the Ask page); Bring onto the graph is a plain form; at a narrow width the panel gives way to the full
// Ask page by its link.
//
// Which case fails if it is broken (rule 12):
//  - a source number leading nowhere, or its row not leading to the marker's page                                    -> GBS1
//  - Bring onto the graph not working without a script, or not coming back to the graph with Ask open                 -> GBS2
//  - at a narrow width the panel not giving way, or its link to the full page not followed                            -> GBS3
import { expect, test } from "@playwright/test";

import { citingOffGraph } from "../askConduit.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import type { ExpandWorld } from "../expandConduit.js";
import { CASE, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

const GRAPH = `/cases/graph?case=${CASE}`;
const NODES = [nodeOf("ls", "Supplier", { name: "Northgate Supplies" }), nodeOf("lo", "Order", { name: "Order 4471" }), nodeOf("ld", "Delivery", { name: "Delivery 9" })];
const EDGES = [edgeOf("le1", "ls", "lo"), edgeOf("le2", "lo", "ld")];
const options = () => ({ level: "editor" as const, routeLevel: "editor" as const, rights: ["investigate", "ask_model", "extract_files"], ask: citingOffGraph(), analyse: { members: { nodes: NODES, edges: EDGES }, paths: {} }, world: { around: {} } as ExpandWorld });

test("GBS1: a source number leads to its row in Sources, and the row to the marker's page", async ({ page }) => {
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await page.locator("#graph-ask a[data-ask-source]", { hasText: "[S-1]" }).click();
      const row = page.locator("#graph-ask [data-ask-sources] tr", { hasText: "Kestrel Haulage" });
      await expect(row).toBeVisible();
      await row.getByRole("link", { name: "Show [S-1] on the graph" }).click();
      await expect(page).toHaveURL(new RegExp(`/cases/ask\\?case=${CASE}&answer=q-cites&marker=s1#marker$`));
      await expect(page.locator("#marker")).toContainText("Kestrel Haulage");
    },
    options(),
  );
});

test("GBS2: Bring onto the graph works with scripts off, sends that source's items alone, and comes back to the graph with Ask open", async ({ page }) => {
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await focusThenEnter(page, page.getByRole("button", { name: "Bring onto the graph: [S-1] Kestrel Haulage" }));
      await expect(page).toHaveURL(new RegExp(`/cases/graph\\?case=${CASE}&ask=open$`));
      const added = server.askCalls.filter((c) => c.method === "POST" && c.url.split("?")[0] === `/v1/investigations/${CASE}/working-set/add-by-ids`);
      expect(added.map((c) => JSON.parse(c.body))).toEqual([{ node_ids: ["lx"], link_ids: [] }]);
      await expect(page.locator(".govuk-notification-banner").first()).toContainText("[S-1] Kestrel Haulage: 1 item put on the case's graph.");
    },
    options(),
  );
});

test("GBS3: at a narrow width the panel gives way, and its link opens the answer's conversation on the Ask page", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${GRAPH}&ask=open`);
      await expect(page.locator("#graph-ask [data-ask-beside-body]")).toBeHidden();
      await page.locator("#graph-ask [data-ask-full] a").click();
      await expect(page).toHaveURL(new RegExp(`/cases/ask\\?case=${CASE}&conversation=q-cites$`));
      await expect(page.locator("h1")).toHaveText("Ask AI about this case");
    },
    options(),
  );
});
