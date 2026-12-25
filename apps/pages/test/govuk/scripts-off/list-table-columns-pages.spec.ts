// Adjustable columns on Reports (the list), Data feeds and the Provenance report with scripts off (0.7.7 COL; D-239): each table is as it was, at
// its own widths, with no handle and no Reset. The keyboard twin is `../keyboard/list-table-columns-pages.spec.ts`.
//   COO1  Reports   COO2  Data feeds   COO3  the Provenance report
import { test } from "@playwright/test";

import { isAsToday } from "../columnsPages.js";
import { FEEDS_CASE, withFeeds } from "../dataFeedsServer.js";
import { REPORT_CANVAS_PAGE, withReportCanvas } from "../dossiersServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { PROVENANCE, PROVENANCE_PERSON } from "../studioProvenanceWalk.js";
import { withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("adjustable columns with scripts switched off", () => {
  test("COO1: Reports' list at its own widths: no handle, no Reset", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
      await isAsToday(page, { column: "Blocks", keep: "reports-list", table: page.locator("#reports-table table") });
    });
  });

  test("COO2: Data feeds at its own widths: no handle, no Reset", async ({ page }) => {
    await withFeeds(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/reports/data-feeds?case=${FEEDS_CASE}`);
      await isAsToday(page, { column: "Items added or changed", keep: "data-feeds", table: page.getByRole("table", { name: "Data feeds" }) });
    });
  });

  test("COO3: the Provenance report at its own widths: no handle, no Reset", async ({ page }) => {
    await withStudio(
      assets,
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${PROVENANCE}`);
        await isAsToday(page, { column: "Items", keep: "provenance-sources", table: page.getByRole("table", { name: "Where the items come from" }) });
      },
      PROVENANCE_PERSON,
    );
  });
});
