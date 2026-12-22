// izi 069 (the owner: "the canvas does not look anything like the prototype"): a source lists its columns, each with a dot on the right edge that
// behaves as the box's output (the line form's From is the box: the form has no column to carry); J again goes on to the next column's output;
// the palette says the prototype's one line. Packed assets.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { editorSays } from "../pipelineCanvasWalk.js";
import { DATASET, PIPELINE_ID, editor, seedPreview, startEditorService } from "../../support/pipelineEditorConduit.js";

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const PROFILE = {
  rows_sampled: 40,
  sample_is_whole_source: true,
  values_masked: false,
  columns: ["order_id", "supplier", "quantity"].map((name) => ({ name, inferred_type: "text", null_count: 0, distinct_count: 40, recognised_patterns: [] })),
};

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("BX5 (izi 069): a source's columns each have an output dot, not a tab stop, that joins as the box's output does; J again goes on to the next column", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDIT}`);
    const first = page.locator("figure.pipeline-canvas [data-dot][data-column][aria-label^='Output of Suppliers, column ']");
    const orders = page.locator("figure.pipeline-canvas [data-dot][data-column][aria-label^='Output of Orders, column ']");
    expect(await first.count() + (await orders.count()), "a source with columns has a dot for each").toBeGreaterThan(0);
    await expect(page.locator("figure.pipeline-canvas [data-dot][data-column]").first()).toHaveAttribute("tabindex", "-1");
    // Press a column's dot, then the input of Depot names: the same line the box's own output makes.
    const column = orders.first();
    await column.scrollIntoViewIfNeeded();
    await column.click();
    await expect(page.locator("#pipeline-canvas-says")).toContainText("chosen: now choose a step or an item");
    await page.locator("figure.pipeline-canvas [aria-label='Input of Depot names']").click({ force: true });
    await expect(await editorSays(page)).toContainText("Depot names now reads Orders, column ");
  } finally {
    await s.stop();
  }
});

test("BX6 (izi 069): the palette says the prototype's one line and its items are small boxes by kind", async ({ page }) => {
  const s = await startEditorService(assets);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDIT}`);
    await expect(page.locator(".pipeline-palette .govuk-hint")).toHaveText("Drag onto the canvas, or press to add. Point at an item to read about it.");
    const item = page.locator(".pipeline-palette__item--item").first();
    await expect(item).toBeVisible();
    const small = await page.locator(".pipeline-palette__item").first().evaluate((b) => ({ h: b.getBoundingClientRect().height, size: getComputedStyle(b).fontSize }));
    expect(small.h, "a compact box, not a full button").toBeLessThan(36);
    expect(small.size).toBe("13px");
  } finally {
    await s.stop();
  }
});

test("BX7 (izi 069): on a source, J holds the box's output and J again the next column's, in turn, said each time (rule 13)", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDIT}`);
    const says = page.locator("#pipeline-canvas-says");
    await page.locator("figure.pipeline-canvas a[data-open='open:orders']").evaluate((a) => (a as unknown as SVGElement).focus());
    await page.keyboard.press("j");
    await expect(says).toHaveText("Output of Orders chosen: now choose an input, or press Escape.");
    await page.keyboard.press("j");
    await expect(says).toHaveText("Output of Orders, column order_id, chosen: now choose a step or an item, or press Escape.");
    await page.keyboard.press("j");
    await expect(says).toHaveText("Output of Orders, column supplier, chosen: now choose a step or an item, or press Escape.");
  } finally {
    await s.stop();
  }
});
