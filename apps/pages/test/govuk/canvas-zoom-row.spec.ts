// izi 013: the shared zoom control is one row (−, the percentage, +, fit, full screen) wherever a canvas calls canvasFrame, drawn by the
// frame and not by any page. The report canvas and the Studio's two canvases drew it as a vertical strip because the design stylesheet's
// column rule won over the theme's inline row. The graph and the case map keep their own row checks (graph-zoom-clear, case-map-zoom).
//
// Which test fails if it is broken (rule 12): the control stacked on any of these canvases at either width -> ZR1, ZR2, ZR3.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET } from "../support/studioWorld.js";
import { PIPELINE_ID, startEditorService } from "../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { withReportCanvas } from "./dossiersServer.js";
import { reportsSeed } from "./reportsSeed.js";
import { openStudio, withStudio } from "./studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function oneRow(page: Page): Promise<void> {
  const control = page.locator(".canvas-zoom").first();
  await expect(control).toBeVisible();
  const tops = await control.locator(".canvas-zoom__button, .canvas-zoom__percent").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  expect(tops.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
}

for (const width of [1440, 1024]) {
  test(`ZR1: the dataset map's zoom control is one row at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(assets, async (base) => {
      await openStudio(page, base, `/studio/dataset-map?dataset=${DATASET}`);
      await oneRow(page);
    });
  });

  test(`ZR2: the pipeline canvas's zoom control is one row at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const service = await startEditorService(assets);
    try {
      await page.goto(`${service.base}/session/sign-in`);
      await page.goto(`${service.base}/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`);
      await oneRow(page);
    } finally {
      await service.stop();
    }
  });

  test(`ZR3: the report canvas's zoom control is one row at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/reports/canvas?case=c-fenwick`);
      await page.getByRole("link", { name: "Throw-over weeks" }).first().click();
      await oneRow(page);
    }, "alex", reportsSeed());
  });
}
