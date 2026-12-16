// The case map's seven side-column tabs with scripts switched off (0.7.5 group 3; rule 13; ADR-152 invariant I4): scenario MT8, the walk of
// `../keyboard/case-map-tabs.spec.ts` with each tab a page of its own.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { walkTabs } from "../caseMapTabsWalk.js";
import { TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the case map's side-column tabs with scripts switched off", () => {
  test("MT8: Tab reaches each tab and Enter opens its pane as a page of its own", async ({ page }) => {
    await withCaseMap(assets, async ({ base }) => walkTabs(page, base, false));
  });
  test("MT12: with no script the Places Filter is not offered, and the table is whole", async ({ page }) => {
    await withCaseMap(assets, async ({ base }) => {
      await openMap(page, base, TWELVE_PATH + "&tab=places");
      await expect(page.locator("#case-map-filter-input")).toBeHidden();
      await expect(page.locator("#case-map-places tbody tr")).toHaveCount(12);
    });
  });
});
