// izi 048 (p24 Search results): the intro lines above the results stop at the 640px measure every other page's text keeps (040), at the frame's
// left gutter; the results, the filters and the pager stay as wide as before. Packed assets, so the theme's rules are on the page.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openSearch, withSearch } from "./searchServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test("SM1: at " + width + " the search's intro lines are at most 640px wide and start at the frame's gutter; the results are not narrowed", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withSearch(assets, async (base) => {
      await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
      await expect(page.getByRole("table", { name: "Results for ‘berth’" })).toBeVisible();
      const m = await page.evaluate(() => {
        const box = (el: Element | null) => {
          const r = el?.getBoundingClientRect();
          return r === undefined ? null : { left: Math.round(r.left), width: Math.round(r.width) };
        };
        return {
          again: box(document.querySelector("[data-search-again]")),
          summary: box(document.querySelector("[data-search-summary]")),
          results: box(document.querySelector(".search-layout__results")),
          table: box(document.querySelector(".search-layout__results table")),
          side: box(document.querySelector(".search-layout__side")),
        };
      });
      expect(m.again?.width).toBeLessThanOrEqual(640);
      expect(m.summary?.width).toBeLessThanOrEqual(640);
      expect(m.again?.left).toBe(30);
      expect(m.summary?.left).toBe(30);
      // The results are not capped: the column holding them is wider than the measure at 1440, as it was, and the table is wider than the intro.
      if (width === 1440) expect(m.results?.width).toBeGreaterThan(640);
      expect(m.table?.width).toBeGreaterThan(m.summary?.width ?? 0);
      expect(m.side?.left).toBe(30);
    });
  });
}
