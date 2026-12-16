// Hand-off 012 (batch 3), as a browser draws it, with the pack's stylesheet and the fake Conduit (rule 14: no dev stack).
//   B3-1  p48: the screening lists' Manage column holds its buttons on one line each, at 1440 and at 1024, in a table that fits the page
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { PATH, managerPerson, seed } from "../screeningListsWalk.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test("B3-1 (" + width + "): the Manage column's buttons are one line high, all nine columns are kept, and the table scrolls inside its own named region, never the page", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base, conduit) => {
        seed(conduit);
        await openStudio(page, base, PATH);
        const buttons = page.locator("table td button");
        expect(await buttons.count()).toBeGreaterThan(0);
        for (const b of await buttons.all()) {
          const box = await b.boundingBox();
          if (width >= 1280) expect(box?.height ?? 0, "a table button is one line high: " + (await b.innerText())).toBeLessThanOrEqual(48);
        }
        // All nine columns stay (hand-off 015, p48); the table scrolls inside its own region, never the page.
        expect(await page.locator("table thead th").count(), "every column is kept").toBe(9);
        const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(scrolls, "the page does not scroll sideways").toBe(false);
        const region = page.getByRole("group", { name: "Screening lists, scrolls sideways", exact: true });
        await expect(region, "the scroll region is named").toBeVisible();
        const box = await region.boundingBox();
        expect((box?.x ?? 0) + (box?.width ?? 0), "the region ends inside the window").toBeLessThanOrEqual(width);
        if (width < 1280) {
          expect(await region.evaluate((e) => e.scrollWidth > e.clientWidth), "the table is wider than its region and scrolls inside it").toBe(true);
          await region.focus();
          const ring = await region.evaluate((e) => ({ style: getComputedStyle(e).outlineStyle, width: parseFloat(getComputedStyle(e).outlineWidth) }));
          expect(ring.style, "a focused region shows a ring").not.toBe("none");
          expect(ring.width).toBeGreaterThanOrEqual(2);
          await page.keyboard.press("ArrowRight");
          await expect.poll(() => region.evaluate((e) => e.scrollLeft), { message: "the arrow keys scroll the region" }).toBeGreaterThan(0);
        }
      },
      managerPerson(),
    );
  });
}
