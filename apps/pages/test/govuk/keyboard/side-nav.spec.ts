// The side menu's Hide and Show by keyboard, scripts on (0.7.5, the owner's ruling on one menu and one way of hiding; `CLAUDE.md` rule 13;
// `modules/side-nav.ts`). The menu of Load data is the page; the same module and markup serve Rules and alerts (`ui/sideNav.njk`).
//   SN1  the menu is open at first, with Hide at its top; Tab reaches it, Enter hides the menu, and focus goes to Show
//   SN2  Enter on Show brings the menu back, and focus goes to Hide
//   SN3  a hidden menu stays hidden across a reload and on the next Load data page, in one setting shared by every menu
//   SN4  that setting is the menu's own: it is not the map's or the graph's column setting, and neither of theirs hides this menu
//   SN5  a value that is not "hidden" is open, never an error
// The scripts-off half is `../scripts-off/side-nav.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET } from "../../support/studioWorld.js";
import { openStudio, withStudio } from "../studioServer.js";

const KEY = "ospreyflow.side-nav";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const hide = (page: Page) => page.getByRole("button", { name: "Hide the menu" });
const show = (page: Page) => page.getByRole("button", { name: "Show the menu" });
const menu = (page: Page) => page.locator("[data-side-nav-menu]");

/** Presses Tab until `target` has focus: reached by the keyboard, never by `.focus()`. */
async function tabTo(page: Page, target: ReturnType<typeof hide>, limit = 80): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the side menu's Hide and Show by keyboard", () => {
  test("SN1: the menu is open with Hide at its top; Tab reaches Hide, Enter hides the menu, and focus goes to Show", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await expect(menu(page)).toBeVisible();
      await expect(show(page)).toBeHidden();
      await tabTo(page, hide(page));
      await page.keyboard.press("Enter");
      await expect(menu(page)).toBeHidden();
      await expect(show(page)).toBeVisible();
      await expect(show(page)).toBeFocused();
      // The content has the width the menu left.
      await expect(page.locator("[data-side-nav]")).toHaveAttribute("data-side-nav-state", "hidden");
    });
  });

  test("SN2: Enter on Show brings the menu back, and focus goes to Hide", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await tabTo(page, hide(page));
      await page.keyboard.press("Enter");
      await expect(show(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(menu(page)).toBeVisible();
      await expect(hide(page)).toBeFocused();
      await expect(page.locator("[data-side-nav]")).toHaveAttribute("data-side-nav-state", "open");
      expect(await page.evaluate((k) => window.localStorage.getItem(k), KEY)).toBeNull();
    });
  });

  test("SN3: a hidden menu stays hidden after a reload and on the next Load data page", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await tabTo(page, hide(page));
      await page.keyboard.press("Enter");
      expect(await page.evaluate((k) => window.localStorage.getItem(k), KEY)).toBe("hidden");
      await page.reload();
      await expect(menu(page)).toBeHidden();
      await expect(show(page)).toBeVisible();
      await openStudio(page, base, "/studio/sources?dataset=" + DATASET);
      await expect(menu(page)).toBeHidden();
      await expect(show(page)).toBeVisible();
    });
  });

  test("SN4: the setting is the menu's own, apart from the map's and the graph's columns", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      // The other columns' settings do not hide this menu.
      await page.evaluate(() => {
        window.localStorage.setItem("ospreyflow.map-side-column", "hidden");
        window.localStorage.setItem("ospreyflow.graph-side-column", "hidden");
      });
      await page.reload();
      await expect(menu(page)).toBeVisible();
      // Hiding this menu leaves theirs as they were.
      await tabTo(page, hide(page));
      await page.keyboard.press("Enter");
      const kept = await page.evaluate(() => [window.localStorage.getItem("ospreyflow.map-side-column"), window.localStorage.getItem("ospreyflow.graph-side-column")]);
      expect(kept).toEqual(["hidden", "hidden"]);
      expect(KEY).not.toBe("ospreyflow.map-side-column");
    });
  });

  test("SN5: a value that is not hidden is open, never an error", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await page.evaluate((k) => window.localStorage.setItem(k, "garbage"), KEY);
      await page.reload();
      await expect(menu(page)).toBeVisible();
      await expect(hide(page)).toBeVisible();
    });
  });
});
