// izi 015: an opened report draws each block's figures as the prototype's report canvas does: a dark title bar, over-time figures as bars,
// a count by something as a table with a bar in each row, and the block's place said in words only to a screen reader on the read view.
// Drawn from what the route already sends; the table of the same figures stays in the page for a screen reader.
//
// Which test fails if it is broken (rule 12): an over-time block drawn as text only -> RD1; a count by something with no bars -> RD2 (report-canvas-bars.test.ts, the harness sends no table rows);
// the grid place line shown to the eye on the read view -> RD3; a title that is not a bar -> RD4.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { withReportCanvas } from "./dossiersServer.js";
import { reportsSeed } from "./reportsSeed.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("RD1-RD4: the opened report draws bars, data bars, quiet place lines and dark title bars", async ({ page }) => {
  // The picture goes to the run's own output folder (the machine's temporary folder, never the checkout), not a path on one person's Mac.
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports/canvas?case=c-fenwick`);
    await page.getByRole("link", { name: "Throw-over weeks" }).first().click();
    await expect(page.locator(".report-chart").first()).toBeVisible();
    expect(await page.locator(".report-chart__bar").count(), "bars drawn").toBeGreaterThan(1);
    const place = await page.locator(".report-place-line").first().boundingBox();
    expect((place?.width ?? 0) * (place?.height ?? 0), "the place line is for a screen reader only").toBeLessThanOrEqual(1);
    const bg = await page.locator(".report-block h2").first().evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(bg).toBe("rgb(11, 12, 12)");
    await page.screenshot({ path: test.info().outputPath("izi_015_report.png") });
  }, "alex", reportsSeed());
});
