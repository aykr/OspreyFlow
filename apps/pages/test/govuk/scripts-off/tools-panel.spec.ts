// The library's `toolsPanel` with scripts off (UX foundations 1.7.0; 0.7.6 S.8; the library's pattern 2 rule): a native disclosure that works on
// its own, its links in their named groups; the actions and toggles, which need a script, are not offered. Sample page: `../uxPartsPage.ts`.
//   PO1  Tab reaches the button; Enter opens it; the link is there in its group and Enter follows it to a plain page; no toolbar
//   PO2  the actions, the toggles and the groups of actions only are not shown, and the row shuts again on Enter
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

test.describe("the toolsPanel with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openPart(page, drawPart("toolsPanel", sampleOf("toolsPanel")), "tools-panel.ts", false);
  });

  test("PO1: the disclosure opens by keyboard; its link, in its named group, goes to a plain page; there is no toolbar", async ({ page }) => {
    await expect(page.getByRole("toolbar")).toHaveCount(0);
    const summary = page.locator("summary", { hasText: "Tools" });
    await tabTo(page, summary);
    const link = page.getByRole("group", { name: "Files" }).getByRole("link", { name: "Add files" });
    await expect(link).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(link).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + "/sample/add-files");
  });

  test("PO2: the actions and toggles are not offered, nor the groups of them alone; Enter shuts the row", async ({ page }) => {
    const summary = page.locator("summary", { hasText: "Tools" });
    await tabTo(page, summary);
    await page.keyboard.press("Enter");
    for (const name of ["Communities", "Labels", "Grid", "Export the chart", "Clear the graph"]) await expect(page.getByText(name, { exact: true })).toBeHidden();
    for (const name of ["Show", "Arrange", "Links", "Graph"]) await expect(page.getByText(name, { exact: true })).toBeHidden();
    await expect(page.getByText("Files", { exact: true })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Add files" })).toBeHidden();
  });
});
