// 083 step 5 (D-294; the owner's p26, the frozen v9 prototype's `graph.html`): the live graph's toolbar as v9 draws it, on one row at 1280:
// Draw your graph, Layout, Strictness, Tools, Analyse. The display group (Communities, Ranking, Grid, Labels, Icons) is in the Tools menu,
// and Analyse is a toolbar button that opens the Analyse panel in the side column. By keyboard alone, with scripts on.
//
// Which test fails if it is broken (rule 12):
//  - the display group back on the toolbar, a v9 control missing from the row, the row out of v9's order or on two lines at 1280   -> GW184
//  - Analyse not opening the Analyse panel (the side column hidden, or the panel folded), or the focus not taken there            -> GW185
//  - a display control in Tools not working by keyboard, or the menu left open after it acts                                      -> GW186
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { CASE, READY, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WORLD = {
  seq: 1, op: "snapshot", withheld: false,
  nodes: [nodeOf("ls", "Supplier", { name: "Northgate Supplies" }), nodeOf("lo", "Order", { name: "Order 4471" }), nodeOf("ld", "Delivery", { name: "Delivery 9" })],
  edges: [edgeOf("le1", "ls", "lo"), edgeOf("le2", "lo", "ld")],
};
const OPTIONS = { snapshots: [WORLD], level: "editor" as const, routeLevel: "editor" as const, rights: ["investigate", "run_analysis"] };
const DISPLAY = ["communities", "ranking-fold", "grid", "labels", "icons"];

async function opened(page: Page, base: string): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openLive(page, base, `/cases/graph?case=${CASE}`);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
}

test("GW184: one row at 1280, in v9's order: Draw your graph, Layout, Strictness, Tools, Analyse; the display group is in Tools", async ({ page }) => {
  await withLive(assets, async (server) => {
    await opened(page, server.base);
    const toolbar = page.locator(".live-graph__toolbar");
    const row = [
      toolbar.getByRole("button", { name: "Draw your graph" }),
      toolbar.locator("#live-graph-layout select, #live-graph-layout [role=combobox], #live-graph-layout button").first(),
      toolbar.locator("#live-graph-strictness"),
      toolbar.locator("#live-graph-more > summary"),
      toolbar.getByRole("button", { name: "Analyse", exact: true }),
    ];
    const boxes = [];
    for (const control of row) {
      await expect(control).toBeVisible();
      boxes.push(await control.boundingBox());
    }
    // One row: every control's middle within the first's height, and each starts right of the one before.
    const first = boxes[0];
    for (const [i, b] of boxes.entries()) {
      expect(b && first && Math.abs(b.y + b.height / 2 - (first.y + first.height / 2)), `control ${i} on the first's row`).toBeLessThan(first?.height ?? 0);
      if (i > 0) expect((b?.x ?? 0) > (boxes[i - 1]?.x ?? 0), `control ${i} after ${i - 1}`).toBe(true);
    }
    // The display group is in the Tools menu, none of it on the row.
    for (const action of DISPLAY) {
      const button = page.locator(`button[data-action="${action}"]`);
      await expect(button).toHaveCount(1);
      expect(await button.evaluate((b) => b.closest("#live-graph-more") !== null), action).toBe(true);
    }
  }, OPTIONS);
});

test("GW185: Analyse, by Enter, opens the Analyse panel in the side column and takes the focus there", async ({ page }) => {
  await withLive(assets, async (server) => {
    await opened(page, server.base);
    // The side column hidden first, as a reader may leave it.
    const hide = page.locator('[data-panel-frame="side"] button[data-action="hide-side-panel"]');
    if (await hide.isVisible()) {
      await hide.focus();
      await page.keyboard.press("Enter");
    }
    await page.getByRole("button", { name: "Analyse", exact: true }).focus();
    await page.keyboard.press("Enter");
    const panel = page.locator('[data-panel-slot="connections"]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-panel-body="connections"]')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.closest('[data-panel-slot="connections"]') !== null)).toBe(true);
  }, OPTIONS);
});

test("GW186: a display control in Tools works by keyboard, and the menu closes with the focus back on Tools", async ({ page }) => {
  await withLive(assets, async (server) => {
    await opened(page, server.base);
    const summary = page.locator("#live-graph-more > summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#live-graph-more")).toHaveAttribute("open", "");
    const communities = page.locator('button[data-action="communities"]');
    await expect(communities).toBeVisible();
    await communities.focus();
    await page.keyboard.press("Enter");
    await expect(communities).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#live-graph-more")).not.toHaveAttribute("open", "");
    await expect(summary).toBeFocused();
  }, OPTIONS);
});
