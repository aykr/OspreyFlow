// The library's `canvasFind` with scripts off (UX foundations 1.7.0; 0.7.6 S.8; the library's pattern 2 rule): a plain GET search form to the
// page's own address, which the server answers. Sample page: `../uxPartsPage.ts` (any other address there is a plain page that shows its query).
//   FO1  Tab reaches the labelled box; typing and Enter goes to the page's address with the words and the kept field; no script-only control
//   FO2  the server's words for its answer stand in the status line, and what was asked is drawn back in the box
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, drawPart, openPart, sampleOf } from "../uxPartsPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the canvasFind with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("FO1: the box is reached by Tab; Enter sends a GET to the page's address with the words and the kept field", async ({ page }) => {
    await openPart(page, drawPart("canvasFind", sampleOf("canvasFind")), "canvas-find.ts", false);
    await expect(page.getByRole("button", { name: "Find on the graph" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Close" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Find", exact: true })).toBeVisible();
    const box = page.getByRole("searchbox", { name: "Find an item on this graph" });
    await tabTo(page, box);
    await page.keyboard.type("alpha road");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + "/sample/find?case=case-sample-1&find=alpha+road");
  });

  test("FO2: the server's answer is said in the status line, and the words asked are in the box", async ({ page }) => {
    await openPart(page, drawPart("canvasFind", { ...sampleOf("canvasFind"), value: "alpha", said: "3 items in this case match." }), "canvas-find.ts", false);
    await expect(page.getByRole("status")).toHaveText("3 items in this case match.");
    await expect(page.getByRole("searchbox", { name: "Find an item on this graph" })).toHaveValue("alpha");
  });
});
