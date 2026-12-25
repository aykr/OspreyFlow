// Adjustable columns on Reports (the list), Data feeds (p41) and the Provenance report (p61), by keyboard with scripts on (0.7.7 COL; D-239;
// `CLAUDE.md` rule 13), on each page's real server. Each case: a handle reached by Tab, ArrowRight widens, the width is kept on reload, and Reset
// (Enter) gives the table its own widths back. The library's own cases are `list-table-columns.spec.ts`; the scripts-off twin is
// `../scripts-off/list-table-columns-pages.spec.ts`.
//   COL1  Reports: the list's Blocks column      COL2  Data feeds: Items added or changed      COL3  the Provenance report: Items (Where the items come from)
import { test } from "@playwright/test";

import { widensKeepsAndResets } from "../columnsPages.js";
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
test.beforeEach(async ({ context, page }) => {
  await viaProxy(context);
  await page.setViewportSize({ width: 1280, height: 900 });
});

test.describe("adjustable columns, by keyboard", () => {
  test("COL1: Reports' list: Tab to the Blocks handle, ArrowRight widens, kept on reload, Reset restores", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${REPORT_CANVAS_PAGE}`);
      await widensKeepsAndResets(page, { column: "Blocks", keep: "reports-list", table: page.locator("#reports-table table") });
    });
  });

  test("COL2: Data feeds: Tab to the Items added or changed handle, ArrowRight widens, kept on reload, Reset restores", async ({ page }) => {
    await withFeeds(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/reports/data-feeds?case=${FEEDS_CASE}`);
      await widensKeepsAndResets(page, { column: "Items added or changed", keep: "data-feeds", table: page.getByRole("table", { name: "Data feeds" }) });
    });
  });

  test("COL3: the Provenance report: Tab to the Items handle, ArrowRight widens, kept on reload, Reset restores", async ({ page }) => {
    await withStudio(
      assets,
      async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${PROVENANCE}`);
        await widensKeepsAndResets(page, { column: "Items", keep: "provenance-sources", table: page.getByRole("table", { name: "Where the items come from" }) });
      },
      PROVENANCE_PERSON,
    );
  });
});
