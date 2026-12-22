// The Pipeline editor's page around the canvas in a browser (dfl 009; the owner's critical item; trial 92's walk). WS1: in Expert, the
// palette, the drawing and the column with How to build a pipeline side by side at 1440 and 1024, so that in a 900 px-high window the
// palette and the drawing are on screen together. WS2: stacked below about 900 px wide. WS3: after a change the focus is on what was
// changed, not the top of the page, in Guided and in Expert. PC22m (`pipeline-canvas.spec.ts`) walks the canvas from the leaf.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET, PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import { openForms } from "../pipelineCanvasWalk.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const EDITOR = (mode: string): string => `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=${mode}`;
type Box = { x: number; y: number; width: number; height: number };
async function boxOf(page: Page, selector: string): Promise<Box> {
  const b = await page.locator(selector).first().boundingBox();
  if (b === null) throw new Error(`${selector} is not drawn`);
  return b;
}

for (const width of [1440, 1024]) {
  test(`WS1 (${width} x 900): palette | drawing, How to build a pipeline beside or under, the palette and the drawing on screen together`, async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${EDITOR("expert")}`);
      await expect(page.locator(".pipeline-palette")).toBeVisible();
      await page.locator("figure.pipeline-canvas").evaluate((f) => f.scrollIntoView({ block: "start" }));
      const palette = await boxOf(page, ".pipeline-palette");
      const drawing = await boxOf(page, "figure.pipeline-canvas");
      const side = await boxOf(page, "#pipeline-how-to");
      // Side by side, in the prototype's order.
      expect(palette.x + palette.width, "the palette ends before the drawing").toBeLessThanOrEqual(drawing.x + 1);
      // At 1440 the column is beside the drawing; below about 1200 px it is under it (dfl 011; ED1 measures both in the theme).
      if (width >= 1200) expect(drawing.x + drawing.width, "the drawing ends before the column").toBeLessThanOrEqual(side.x + 1);
      else expect(side.y, "the column under the drawing").toBeGreaterThanOrEqual(drawing.y + drawing.height - 1);
      // On screen together: both begin inside the window.
      for (const [name, b] of [["palette", palette], ["drawing", drawing]] as const) {
        expect(b.y, `${name} begins inside the window`).toBeGreaterThanOrEqual(-1);
        expect(b.y, `${name} begins inside the window`).toBeLessThan(900 - 100);
      }
      expect(Math.abs(palette.y - drawing.y), "they begin level").toBeLessThan(60);
      // How to build a pipeline is open beside them while no box is.
      await expect(page.locator("#pipeline-how-to")).toHaveAttribute("open", "");
      // Nothing is wider than the window.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    } finally {
      await s.stop();
    }
  });
}

test("WS2 (800 x 900): below about 900 px wide, the palette, the drawing and the column stack", async ({ page }) => {
  const s = await startEditorService(assets);
  try {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDITOR("expert")}`);
    await expect(page.locator(".pipeline-palette")).toBeVisible();
    const palette = await boxOf(page, ".pipeline-palette");
    const drawing = await boxOf(page, "figure.pipeline-canvas");
    const side = await boxOf(page, "#pipeline-how-to");
    expect(drawing.y).toBeGreaterThanOrEqual(palette.y + palette.height - 1);
    expect(side.y).toBeGreaterThanOrEqual(drawing.y + drawing.height - 1);
  } finally {
    await s.stop();
  }
});

for (const mode of ["guided", "expert"]) {
  test(`WS3 (${mode}): Enter on a step's entry opens its drawer, and the focus is the drawer, not the top of the page`, async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${EDITOR(mode)}`);
      // dfl 021: in Expert the list is in the folded forms, opened by keyboard first.
      await openForms(page);
      const entry = page.locator("#editor .pipeline-editor__steps button:not([value^='toggle:'])", { hasText: "Open orders" }).first();
      await entry.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#drawer")).toBeVisible();
      await expect(page.locator("#drawer")).toBeFocused();
      // One Tab on is the drawer's own first field, not the page's skip link.
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.closest("#drawer") !== null)).toBe(true);
    } finally {
      await s.stop();
    }
  });
}
