// The library's scripted atoms with scripts off (UX foundations 1.1.0; 0.7.6 F1 to F3; the library's pattern 2 rule): each is a native
// control that works on its own, and nothing on the page needs a script. The sample page is `../uxAtomsPage.ts`'s; with scripts on it is
// `../keyboard/ux-atoms.spec.ts`.
//   UO1  chip select: a native select, labelled, its groups and options; the disabled option says why and cannot be chosen; no chip
//   UO2  toggle button: a native checkbox, labelled, ticked by Space; no button with aria-pressed
//   UO3  dialog: the opener is a link, followed by Enter to the plain page; the dialog is never shown; no button that opens it
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, PLAIN_PATH, openSample } from "../uxAtomsPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the library's atoms with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openSample(page, false);
  });

  test("UO1: the chip select is a native select with its groups, and the disabled option says why and is not chosen", async ({ page }) => {
    const select = page.getByLabel("Model");
    await expect(select).toBeVisible();
    expect(await select.evaluate((el) => el.tagName)).toBe("SELECT");
    expect(await select.evaluate((el) => Array.from(el.querySelectorAll("optgroup")).map((g) => g.label))).toEqual(["Recommended", "On this service", "Subscriptions"]);
    const off = select.locator("option[disabled]");
    await expect(off).toHaveCount(1);
    await expect(off).toHaveText("Cloud Summary – Your administrator has not turned this on.");
    await expect(select.selectOption("cloud-summary", { timeout: 1_000 })).rejects.toThrow();
    await expect(select).toHaveValue("harbour-small");
    await tabTo(page, select);
    await page.keyboard.press("ArrowDown");
    await expect(select).toHaveValue("harbour-large");
    await page.keyboard.press("ArrowDown");
    await expect(select).toHaveValue("harbour-large");
    await expect(page.locator("button[aria-haspopup]")).toHaveCount(0);
  });

  test("UO2: the toggle button is a native checkbox, ticked and unticked by Space", async ({ page }) => {
    const alex = page.getByRole("checkbox", { name: "Alex Morgan" });
    await expect(alex).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Sam Reed" })).not.toBeChecked();
    await tabTo(page, alex);
    await page.keyboard.press("Space");
    await expect(alex).not.toBeChecked();
    await expect(page.locator("[aria-pressed]")).toHaveCount(0);
  });

  test("UO3: the dialog's opener is a link to the plain page, and the dialog is never shown", async ({ page }) => {
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("dialog")).toBeHidden();
    await expect(page.locator("button[aria-haspopup=dialog]")).toHaveCount(0);
    const link = page.getByRole("link", { name: "Send to a dossier" });
    await tabTo(page, link);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + PLAIN_PATH);
    await expect(page.getByText("The plain page.")).toBeVisible();
  });
});
