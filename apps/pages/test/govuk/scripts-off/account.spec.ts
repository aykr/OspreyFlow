// Your account with scripts switched off (ADR-152 decision 6 and invariant I4; since 0.7.6 as the frozen v9 prototype draws it, adviser
// 045 item 3): the same page, reached by the frame's Your account, and its "Your work" links still open their pages by Enter, because the
// page needs no script and holds no control of its own.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openCases, withCases } from "../casesServer.js";
import { focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("Your account with scripts switched off", () => {
  test("YA1-off: the frame's Your account opens the page by Enter, and Your cases and Alerts you have claimed open theirs, with no script", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases");
      await focusThenEnter(page, page.getByRole("link", { name: "Your account" }));
      await expect(page).toHaveURL(`${base}/account`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
      await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
      await focusThenEnter(page, page.getByRole("main").getByRole("link", { name: "Your cases", exact: true }));
      await expect(page).toHaveURL(`${base}/cases`);
      await page.goto(`${base}/account`);
      await focusThenEnter(page, page.getByRole("main").getByRole("link", { name: "Alerts you have claimed", exact: true }));
      await expect(page).toHaveURL(`${base}/alert-queue?show=mine`);
    }, "everywhere");
  });
});
