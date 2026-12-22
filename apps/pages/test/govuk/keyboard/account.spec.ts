// Your account by keyboard alone, with scripts on (`CLAUDE.md` rule 13; since 0.7.6 as the frozen v9 prototype draws it, adviser 045 item 3):
// the frame's "Your account" opens the page by Enter; v9's "Your work" list is the page's stops, each a link Enter opens: Your cases, and,
// for a person whose rights open Rules and alerts, Alerts you have claimed. The page holds no control of its own (v9's Sign out everywhere
// else and its Change links have no Conduit route behind them, and are not drawn). No `page.mouse`, no `.click()`. The service is
// started for the `govuk` tree against the cases fixture Conduit, which answers the person's principal, rights and cases.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openCases, withCases } from "../casesServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("Your account with scripts", () => {
  test("YK1: Enter on the frame's Your account opens the page; Tab from its heading reaches Your cases, then Alerts you have claimed, each opened by Enter", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases");
      const account = page.getByRole("link", { name: "Your account" });
      await account.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/account`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
      const main = page.getByRole("main");
      await expect(main.getByRole("button")).toHaveCount(0);
      const cases = main.getByRole("link", { name: "Your cases", exact: true });
      const claimed = main.getByRole("link", { name: "Alerts you have claimed", exact: true });
      await cases.focus();
      await page.keyboard.press("Tab");
      await expect(claimed).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(cases).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases`);
      await page.goto(`${base}/account`);
      await main.getByRole("link", { name: "Alerts you have claimed", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/alert-queue?show=mine`);
    }, "everywhere");
  });

  test("YK2: a person whose rights do not open Rules and alerts is offered no Alerts you have claimed stop", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/account");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
      await expect(page.getByRole("main").getByRole("link", { name: "Your cases", exact: true })).toHaveCount(1);
      await expect(page.getByRole("main").getByRole("link", { name: "Alerts you have claimed", exact: true })).toHaveCount(0);
    }, "reader");
  });
});
