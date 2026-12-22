// FC2 (R96, R97): the Analyse panel on the case's graph with scripts switched off: the panel is drawn by the server, its tabs are
// links and How are these connected? a GET form, so the same walk completes by keyboard with no script, and the address keeps what was
// asked. `../keyboard/analyse.spec.ts` is the same walk with scripts on.
import { expect, test } from "@playwright/test";

import { ANALYSE_SNAPSHOT, ANALYSE_WORLD } from "../analyseWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { LIVE_PATH, openLive, withLive } from "../liveGraphServer.js";
import type { Locator, Page } from "@playwright/test";
import { focusThenEnter } from "../focusThenEnter.js";

/** Presses Tab from the top of the page until `target` has focus; fails if it never does (rule 13: by Tab, never `.focus()`). */
async function tabTo(page: Page, target: Locator, limit = 300): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached the button");
}

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the Analyse panel with scripts switched off", () => {
  test("AO1: How are these connected? completes by its form with no script; the tabs are links", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        const panel = page.locator("#analyse");
        // 082: drop-downs work without a script: chosen by their value, then the form submitted
        await panel.getByRole("combobox", { name: "From", exact: true }).selectOption("n-ryan");
        await panel.getByRole("combobox", { name: "To", exact: true }).selectOption("n-phone");
        await focusThenEnter(page, panel.getByRole("button", { name: "Find the connection" }));
        await expect(page).toHaveURL(/[?&]analyse=connected&source=n-ryan&target=n-phone&steps=6(&|$|#)/);
        await expect(page.locator("#analyse [data-analyse-steps] li")).toHaveText(["Vance, Ryan", "USES → Seized handset", "CALLED → 07700 900418"]);
        await focusThenEnter(page, page.locator("#analyse").getByRole("link", { name: "Metrics" }));
        await expect(page.locator("#analyse [data-analyse-most] li")).toHaveText(["Seized handset (2 links)", "Vance, Ryan (2 links)", "07700 900418 (1 link)"]);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 028 (item 2): with no script the panel's Query posts to the query builder's own page, its no-script route; Find connections and Find
  // paths stay pages of their own, linked from How are these connected?.
  test("AO6: Query's Add the part posts to the query builder's page by keyboard; the two pages of their own are linked", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=query`);
        const panel = page.locator("#analyse");
        await expect(panel.locator("[data-analyse-body='connected']")).toBeHidden();
        await expect(panel.getByRole("link", { name: "How are these connected?" })).toBeVisible();
        await focusThenEnter(page, panel.getByRole("button", { name: "Add the part" }));
        await expect(page).toHaveURL(/\/cases\/patterns\?case=/);
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        await expect(page.locator("#analyse").getByRole("link", { name: "Find connections by name" })).toHaveAttribute("href", /^\/cases\/connections\?case=/);
        await expect(page.locator("#analyse").getByRole("link", { name: "Find paths, more than one route" })).toHaveAttribute("href", /^\/cases\/paths\?case=/);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 028 slice b: with no script the query builder's matches are listed on Query, and Links between groups on Metrics, its link by Enter.
  test("AO7: the query builder's matches listed on Query with no script; Metrics' Links between groups by its tab link", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=query&match=n-ryan&match=n-handset&match=n-kestrel`);
        const panel = page.locator("#analyse");
        await expect(panel.locator("[data-analyse-matched]")).toHaveText("3 matches from the query builder, shown on the graph:");
        await expect(panel.locator("[data-analyse-matches] li")).toHaveText(["Vance, Ryan", "Seized handset"]);
        await focusThenEnter(page, panel.getByRole("link", { name: "Metrics" }));
        await expect(page.locator("#analyse [data-analyse-between] li")).toHaveText(["Seized handset", "Vance, Ryan"]);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // 0.7.5 P5 (the owner's 7c): the side column is two panels with scripts off, each readable, with no control of its own (the Arrange
  // control is the module's); Query and Metrics are Analyse's tabs, links reached by Tab and activated by Enter.
  test("AO3: the side column is Inspector and Analyse, readable, with no Arrange control; Query and Metrics are reached by Tab and open by Enter", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
        const side = page.locator('[data-panel-frame="side"]');
        await expect(side.getByRole("heading", { level: 2 })).toHaveText(["Inspector", "Analyse"]);
        await expect(side.getByText("Select an item or a link on the graph to see it here.")).toBeVisible();
        await expect(page.getByRole("button", { name: /^Arrange/ })).toHaveCount(0);
        await expect(page.locator("summary", { hasText: /^Arrange/ })).toHaveCount(0);
        await tabTo(page, page.locator("#analyse").getByRole("link", { name: "Query" }));
        await page.keyboard.press("Enter");
        await expect(page.locator("#analyse").getByRole("link", { name: "Build a query" })).toBeVisible();
        await tabTo(page, page.locator("#analyse").getByRole("link", { name: "Metrics" }));
        await page.keyboard.press("Enter");
        await expect(page.locator("#analyse [data-analyse-most] li").first()).toHaveText("Seized handset (2 links)");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });

  // FC1 (R96; C-0154): Add them to the case is a plain post, so it completes with no script; the way back is the same Analyse address.
  test("AO2: Add them to the case by Enter with no script: back on the same Analyse address, the add said", async ({ page }) => {
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, `${LIVE_PATH}&analyse=connected&source=n-callum&target=n-phone&steps=6`);
        // The review of part 3, S1: reached by Tab from the top of the page, never by `.focus()` (rule 13).
        await tabTo(page, page.locator("#analyse").getByRole("button", { name: "Add them to the case" }));
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/[?&]analyse=connected&source=n-callum&target=n-phone&steps=6#analyse$/);
        await expect(page.locator("#analyse [data-analyse-added]")).toHaveText("1 item added to the case. Case history records it.");
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], level: "editor" },
    );
  });
});
