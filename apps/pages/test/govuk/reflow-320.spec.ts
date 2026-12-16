// izi 026, check 1 (reflow at 320 CSS px; WCAG 1.4.10): the page reads in one column with no sideways scrolling of the page itself. Only a data
// table, a canvas or a map may scroll, inside its own region. Which test fails if it is broken (rule 12):
//  - the live graph's toolbar running past a 320 px window (the layout row's joined buttons not wrapping)  -> RF320a
//  - a site plan's picture (and its grid) wider than a 320 px window                                       -> RF320b
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { LIVE_PATH, openLive, withLive } from "./liveGraphServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { SITE_PATH, openSites, withSites } from "./sitesServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("RF320a: the live graph at 320 px wide does not scroll the page sideways", async ({ page }) => {
  await withLive(assets, async ({ base }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openLive(page, base, LIVE_PATH);
    await page.waitForTimeout(800);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
});

test("RF320b: a site plan's picture and its grid at 320 px wide fit the column (the points table beside them is the shared table pattern's, for uxf)", async ({ page }) => {
  await withSites(assets, async ({ base }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openSites(page, base, SITE_PATH);
    await page.waitForTimeout(500);
    const rights = await page.evaluate(() => Array.from(document.querySelectorAll(".site-plan__picture img, .site-plan__picture svg")).map((e) => Math.round(e.getBoundingClientRect().right)));
    expect(rights.length).toBeGreaterThan(0);
    for (const right of rights) expect(right).toBeLessThanOrEqual(320);
  });
});
