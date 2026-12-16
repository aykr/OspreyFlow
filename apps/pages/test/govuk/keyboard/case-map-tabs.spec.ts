// The case map's seven side-column tabs by keyboard, with scripts (0.7.5 group 3; rule 13): scenario MT7. Enter on a tab shows its pane without a
// reload; the tab is then the current one and the address keeps it.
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

test.describe("the case map's side-column tabs by keyboard", () => {
  test("MT7: Tab reaches each tab and Enter opens its pane on the same page", async ({ page }) => {
    await withCaseMap(assets, async ({ base }) => walkTabs(page, base, true));
  });
  test("MT11: the Places tab's Filter is reached by Tab, narrows the table as it is typed in, says how many are shown, and clears", async ({ page }) => {
    await withCaseMap(assets, async ({ base }) => {
      await openMap(page, base, TWELVE_PATH + "&tab=places");
      const field = page.locator("#case-map-filter-input");
      await expect(field).toBeVisible();
      for (let i = 0; i < 80 && !(await field.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
      await expect(field).toBeFocused();
      await page.keyboard.type("depot e");
      await expect(page.locator("#case-map-places tbody tr:not([hidden])")).toHaveCount(1);
      await expect(page.locator("#case-map-filter-said")).toHaveText("Showing 1 of 12 places.");
      // The type column is searched too; Enter does not leave the page.
      await field.fill("zzz");
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-places tbody tr:not([hidden])")).toHaveCount(0);
      await expect(page.locator("#case-map-filter-said")).toHaveText("No place matches.");
      await expect(page).toHaveURL(/tab=places/);
      await field.fill("");
      await expect(page.locator("#case-map-places tbody tr:not([hidden])")).toHaveCount(12);
      await expect(page.locator("#case-map-filter-said")).toHaveText("");
    });
  });
});
