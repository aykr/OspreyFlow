// The library's `toolMenu` with scripts off (UX foundations 1.3.0; 0.7.6 F12; the library's pattern 2 rule): a native disclosure that works on its
// own, its links a plain list; the actions, which need a script, are not offered. The sample page is `../uxToolMenuPage.ts`'s.
//   TO1  Tab reaches the summary; Enter opens it; the links are there and followed by Enter to a plain page; no button with aria-expanded
//   TO2  the actions are not shown, and the disclosure shuts again on Enter
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, openSample } from "../uxToolMenuPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the toolMenu with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openSample(page, false);
  });

  test("TO1: the disclosure opens by keyboard and its links go to plain pages; nothing needs a script", async ({ page }) => {
    await expect(page.locator("button[aria-expanded], button[aria-haspopup]")).toHaveCount(0);
    const summary = page.locator("summary", { hasText: "Tools" });
    await tabTo(page, summary);
    const link = page.getByRole("link", { name: "Provenance" }).first();
    await expect(link).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(link).toBeVisible();
    await expect(page.getByRole("link", { name: "The same figures as tables, on the Timeline page" }).first()).toBeVisible();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + "/sample/provenance");
  });

  test("TO2: the actions are not offered, and the disclosure shuts again on Enter", async ({ page }) => {
    const summary = page.locator("summary", { hasText: "Tools" });
    await tabTo(page, summary);
    await page.keyboard.press("Enter");
    await expect(page.locator("#graph-tools").getByText("Export the chart")).toBeHidden();
    await expect(page.locator("#graph-tools").getByText("Clear the graph")).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Provenance" }).first()).toBeHidden();
  });
});
