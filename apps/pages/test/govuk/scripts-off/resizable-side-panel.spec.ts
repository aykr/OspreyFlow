// The library's `resizableSidePanel` with scripts off (UX foundations 1.7.0; 0.7.6 S.8; the prototype's R250 "the column is open with no control"):
// the column is simply in the page, beside the canvas, open, its content readable and reachable, with no control. Sample page: `../uxPartsPage.ts`.
//   SO1  the column stands right of the canvas at 380px, with its title and content; there is no button and no separator
//   SO2  Tab goes from the link before to a link in the column and on to the one after, nothing in between
import { expect, test } from "@playwright/test";

import { drawPart, openPart, sampleOf } from "../uxPartsPage.js";

const BODY =
  '<div id="row" style="height:300px"><div id="canvas"><p>The canvas</p></div>' +
  drawPart("resizableSidePanel", sampleOf("resizableSidePanel"), '<p class="govuk-body"><a class="govuk-link" href="/sample/item" id="in-column">The chosen item</a></p>') +
  "</div>";

test.describe("the resizableSidePanel with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openPart(page, BODY, "resizable-side-panel.ts", false);
  });

  test("SO1: the column is open beside the canvas with its title and content, and no control", async ({ page }) => {
    const side = page.getByRole("region", { name: "Side column" });
    await expect(side).toBeVisible();
    await expect(side.getByRole("heading", { name: "Side column" })).toBeVisible();
    await expect(side.getByRole("link", { name: "The chosen item" })).toBeVisible();
    expect(Math.round(((await side.boundingBox()) as { width: number }).width)).toBe(380);
    const c = (await page.locator("#canvas").boundingBox()) as { x: number; width: number };
    expect(((await side.boundingBox()) as { x: number }).x).toBeGreaterThanOrEqual(c.x + c.width - 1);
    await expect(page.locator("#row button")).toHaveCount(0);
    await expect(page.getByRole("separator")).toHaveCount(0);
  });

  test("SO2: Tab goes from the link before, to the column's link, to the link after", async ({ page }) => {
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#in-column")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#after")).toBeFocused();
  });
});
