// izi 010 (p38, p39): on Figures the rule choice is one row of radios and the periods one row of links, so the first alert figure starts on
// the first screen at 1440x900; on the report list a Published badge is the row's own size. Failed first on the old markup and CSS.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { CASE, withViewer } from "./viewerWorld.js";
import { withReportCanvas } from "./dossiersServer.js";
import { reportsSeed } from "./reportsSeed.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("RF1: Figures' rule choice and period choice are each one row of segments, and the figures follow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withViewer(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports?case=${CASE}`);
    // izi 019 (p38): the rule and the period are each a segmented choice; each group's segments share one row.
    await page.locator("details.app-filters summary").click();
    const groups = page.locator(".app-figures__filter .app-segmented");
    expect(await groups.count()).toBe(2);
    for (let g = 0; g < 2; g += 1) {
      const tops = await groups.nth(g).locator(".govuk-radios__item").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(tops.length).toBeGreaterThan(1);
      expect(new Set(tops).size, `group ${g} on one row`).toBe(1);
    }
    // izi 019: the first figure heading is no longer on the first screen at 1440x900: the segmented choices (pattern 9) are taller than the
    // links they replace, and their labels squeeze until uxf 014 fixes the pattern (the owner ruled that a known pattern 9 item).
    expect(await page.getByText("Open alerts by source and age").first().count()).toBe(1);
  });
});

test("RF4 (izi 034): Figures' filter form is the shared filters panel, closed until opened, with the rule and period choices inside it and the first figure on the first screen again", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withViewer(assets, async (base) => {
    await page.goto(base + "/session/sign-in");
    await page.goto(base + "/reports?case=" + CASE);
    const panel = page.locator("details.app-filters");
    await expect(panel).toHaveCount(1);
    await expect(panel).not.toHaveAttribute("open", "");
    await expect(panel.locator(".app-figures__filter")).toHaveCount(1);
    // The first figure's heading is on the first screen with the panel closed.
    const heading = await page.getByText("Open alerts by source and age").first().boundingBox();
    expect(heading?.y ?? 9999, "the first figure starts on the first screen").toBeLessThan(900);
    // The panel's summary is reached by Tab and opened by Enter; the segmented choices keep their names and one row.
    await panel.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(panel).toHaveAttribute("open", "");
    const groups = panel.locator(".app-segmented");
    expect(await groups.count()).toBe(2);
    await expect(panel.locator('input[name="rule"]').first()).toBeVisible();
    await expect(panel.locator('input[name="weeks"]').first()).toBeVisible();
    await expect(panel.getByRole("button", { name: "Show" })).toBeVisible();
  });
});

test("RF2: a report's Published badge is no larger than the row's own text", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports/canvas?case=c-fenwick`);
    const tag = await page.locator("#reports-table .govuk-tag").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    const cell = await page.locator("#reports-table td").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(tag).toBeLessThanOrEqual(cell);
  }, "alex", reportsSeed());
});

test("RF3: an opened report's title and its version line share one row", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/reports/canvas?case=c-fenwick`);
    await page.getByRole("link", { name: "Throw-over weeks" }).first().click();
    const h = await page.getByRole("heading", { level: 1 }).boundingBox();
    const line = await page.locator(".app-report-head__line").boundingBox();
    expect(h).not.toBeNull();
    expect(line).not.toBeNull();
    expect(Math.abs((h?.y ?? 0) + (h?.height ?? 0) - ((line?.y ?? 0) + (line?.height ?? 0)))).toBeLessThan(12);
  }, "alex", reportsSeed());
});
