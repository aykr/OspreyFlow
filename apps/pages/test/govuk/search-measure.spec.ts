// izi 048 (p24 Search results): the intro lines above the results, then the results, the filters and the pager. Packed assets, so the theme's
// rules are on the page. Adviser hand-off 054 (D-215) changed this: the page stands in the wide column (v9's 1260px, centred; the window less
// the frame's 30px gutters below that) and its intro lines run the column's width, as v9's (no 640px measure).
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
  test("SM1: at " + width + " the search's intro lines run the wide column's width from its left edge; the results are not narrowed", async ({ page }) => {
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
      const column = Math.min(1260, width - 60);
      const left = Math.round((width - column) / 2);
      expect(m.again).toEqual({ left, width: column });
      expect(m.summary).toEqual({ left, width: column });
      // The results are not capped: the column holding them is wider than 640, and the filters start at the column's left.
      expect(m.results?.width).toBeGreaterThan(640);
      expect(m.side?.left).toBe(left);
    });
  });
}
