// The library's `loadingOutline` with scripts off (UX foundations 1.2.0; 0.7.6 F10, owner D-048): the outline never shows and nothing is
// busy; the reader has the page's own scripts-off view, here a table. The sample page is `../loadingOutlinePage.ts`'s; with scripts on it
// is `../loading-outline.spec.ts`.
//   LF1  the outline is not shown, nothing says aria-busy, and the page's table is shown, with nothing over it
//   LF2  an outline in a part that stands with scripts off (a panel, as the Ask panel) is not shown either; the panel's own list is
import { expect, test } from "@playwright/test";

import { PANEL_OUTLINE, SAMPLE, openSample } from "../loadingOutlinePage.js";

test.describe("the loading outline with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("LF1: no outline, nothing busy, and the page's own table shows, uncovered", async ({ page }) => {
    await openSample(page, false);
    await expect(page.locator(`#${String(SAMPLE["id"])}`)).toBeHidden();
    await expect(page.getByText(String(SAMPLE["words"]))).toBeHidden();
    await expect(page.locator("[aria-busy]")).toHaveCount(0);
    const table = page.getByRole("table", { name: "The same items" });
    await expect(table).toBeVisible();
    await expect(table.getByRole("cell", { name: "Alpha" })).toBeVisible();
    // What is at the table's middle is the table's own.
    const box = await table.boundingBox();
    if (box === null) throw new Error("the table has no box");
    const own = await page.evaluate(([x, y]) => document.getElementById("plain-view")?.contains(document.elementFromPoint(x as number, y as number)) ?? false, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(own).toBe(true);
  });

  test("LF2: an outline in a panel that stands with scripts off is not shown, and the panel's own list is", async ({ page }) => {
    await openSample(page, false);
    await expect(page.locator(`#${PANEL_OUTLINE.id}`)).toBeHidden();
    await expect(page.getByText(PANEL_OUTLINE.words)).toBeHidden();
    expect(await page.locator("#sample-panel").getAttribute("aria-busy")).toBeNull();
    await expect(page.getByText("First answer")).toBeVisible();
  });
});
