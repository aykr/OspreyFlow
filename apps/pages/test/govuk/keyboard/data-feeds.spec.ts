// The GOV.UK tree's Data feeds page by keyboard alone, with scripts on (slice GR6b; `CLAUDE.md` rule 13; scenario DF8). The page is
// read-only and its actions are links: the Reports places and the way back. The case that proves it is the tab order through the whole
// page, and that Enter on the Figures place opens the case's Figures (the Reports places' keyboard step GR3c left to the first part
// that adds a place's page). No `page.mouse`, no `.click()`.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { FEEDS_CASE, FEEDS_COLUMNS, FEEDS_TAB_ORDER, withFeeds } from "../dataFeedsServer.js";
import { withResizeStops } from "../resizeStops.js";

// Rule 13 (070 item 2): with scripts on, a resize handle for each column follows the table's frame (v9's columns, `FEEDS_COLUMNS`); the scripts-off walk keeps its list.

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the data feeds page with scripts", () => {
  test("DK1: Tab reaches the skip link, the sign-out, the Figures place and the way back, in the page's order", async ({ page }) => {
    await withFeeds(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/reports/data-feeds?case=${FEEDS_CASE}`);
      await expect(page.getByRole("heading", { level: 2, name: "Data feeds", exact: true })).toBeVisible();
      await expect(page.getByRole("table", { name: "Data feeds" }).getByRole("rowheader")).toHaveCount(5);
      expect(await tabOrder(page)).toEqual(withResizeStops(FEEDS_TAB_ORDER, "div: Data feeds table", FEEDS_COLUMNS));
    });
  });

  test("DK3 (hand-off 086, rule 13): v9's table is one stop, its frame, then its columns' resize handles, and the arrow keys widen a column", async ({ page }) => {
    await withFeeds(assets, async (base) => {
      await page.goto(base + "/session/sign-in");
      await page.goto(base + "/reports/data-feeds?case=" + FEEDS_CASE);
      await expect(page.locator("main details")).toHaveCount(0);
      await expect(page.getByRole("table", { name: "Data feeds" }).getByRole("columnheader")).toHaveText(FEEDS_COLUMNS);
      const handle = page.getByRole("separator", { name: "Resize column Items added or changed" });
      await handle.focus();
      const header = page.getByRole("columnheader", { name: "Items added or changed" });
      const before = (await header.boundingBox())?.width ?? 0;
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      expect((await header.boundingBox())?.width ?? 0).toBeGreaterThan(before);
    });
  });

  test("DK2: Enter on the Figures place follows it to the case's Figures", async ({ page }) => {
    await withFeeds(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/reports/data-feeds?case=${FEEDS_CASE}`);
      await page.getByRole("link", { name: "Figures" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/reports\\?case=${FEEDS_CASE}$`));
    });
  });
});
