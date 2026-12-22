// The table pattern's column widths with scripts off (adviser hand-off 059, D-239): the pack draws only the frame's data, so the table is as it
// was, at its own widths, with no handle and no Reset, and nothing breaks. Sample page: `../uxPartsPage.ts`, the `listTable` contract sample.
//   LO1  the table is drawn whole at its own widths inside its frame; there is no separator and no Reset column widths; the page does not
//        scroll sideways at 1024 or at 320
//   LO2  Tab goes from the link before to the frame, and on into the table's own controls, with no stop that is not a link or a button
import { expect, test } from "@playwright/test";

import { drawPart, openPart, sampleOf } from "../uxPartsPage.js";

const BODY = drawPart("listTable", sampleOf("listTable"));

test.describe("the table pattern's column widths with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("LO1: the table at its own widths, no handle, no Reset, no sideways page at 1024 or 320", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPart(page, BODY, "list-table-columns.ts", false);
    await expect(page.getByRole("columnheader", { name: "What" })).toBeVisible();
    await expect(page.getByRole("separator")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reset column widths" })).toHaveCount(0);
    expect(await page.locator("thead th[style], table[style]").count()).toBe(0);
    const table = (await page.locator("table").boundingBox()) as { width: number };
    const frame = (await page.locator(".app-list-table").boundingBox()) as { width: number };
    expect(Math.round(table.width)).toBe(Math.round(frame.width));
    for (const width of [1024, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }
  });

  test("LO2: Tab goes from the link before to the frame, then to the table's own link and button", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPart(page, BODY, "list-table-columns.ts", false);
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("group", { name: "Submitted items, scrolls sideways" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /^Verify/ })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /^Withdraw/ })).toBeFocused();
  });
});
