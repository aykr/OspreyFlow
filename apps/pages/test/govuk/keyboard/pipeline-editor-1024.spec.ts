// The Pipeline editor's page at 1440 and 1024, in the theme's own stylesheet (dfl 011; trial 94's walk: the canvas works, the page
// around it does not yet). ED1: the drawing ends inside its column, which is the width it needs at 1440 and shares the row with the
// palette at 1024, How to build a pipeline under it there; the page's warning above the drawing, never on it. ED2: the palette's
// groups are short, so a transformation is in the first screen even with 25 sources. ED3: Skip to the drawing, at the top of the
// editor, reaches the drawing within a few Tabs, and the canvas comes before the help.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET, ORDERS_GRAPH, PIPELINE_ID, SOURCES, edge, editor, startEditorService, supplierOrders } from "../../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const EDITOR = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
/** Trial 94's draft: a source and the load, writing nothing yet, so the page warns. */
const TINY = supplierOrders({
  pipeline: { nodes: ORDERS_GRAPH.nodes.filter((n) => ["domain", "orders", "load"].includes((n as { id: string }).id)), edges: [edge("domain", "orders"), edge("orders", "load")] },
  row_template: { entities: [], edges: [] },
});
type Box = { x: number; y: number; width: number; height: number };
async function boxOf(page: Page, selector: string): Promise<Box> {
  const b = await page.locator(selector).first().boundingBox();
  if (b === null) throw new Error(`${selector} is not drawn`);
  return b;
}
const right = (b: Box): number => b.x + b.width;
const bottom = (b: Box): number => b.y + b.height;

async function open(page: Page, width: number, me = editor({ pipelines: [TINY] })): Promise<{ stop: () => Promise<void> }> {
  const s = await startEditorService(assets, me);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${s.base}/session/sign-in`);
  await page.goto(`${s.base}${EDITOR}`);
  await expect(page.locator(".pipeline-palette")).toBeVisible();
  return s;
}

test("ED1 (1440 x 900): the canvas has the width its drawing needs, palette and help beside it; the warning is above the drawing", async ({ page }) => {
  const s = await open(page, 1440);
  try {
    const palette = await boxOf(page, ".pipeline-palette");
    const figure = await boxOf(page, "figure.pipeline-canvas");
    const svg = await boxOf(page, "figure.pipeline-canvas svg.pipeline-canvas__drawing");
    const frame = await boxOf(page, "figure.pipeline-canvas .pipeline-canvas__scroll");
    const side = await boxOf(page, ".pipeline-workspace__side");
    expect(right(palette)).toBeLessThanOrEqual(figure.x + 1);
    // The drawing's frame ends inside its column; a drawing wider than the column scrolls inside it (dfl 013: the prototype's palette and
    // help widths leave the canvas about 565 px at 1440, so the trial's 608 px draft scrolls by about 40 px at 100%).
    expect(right(frame), "the drawing's frame ends inside its column").toBeLessThanOrEqual(right(figure) + 1);
    expect(right(figure), "and the column ends before the help").toBeLessThanOrEqual(side.x + 1);
    const warning = await boxOf(page, ".pipeline-canvas__warning");
    expect(bottom(warning), "the warning is above the drawing, not on it").toBeLessThanOrEqual(svg.y + 1);
    expect(await page.locator("svg.pipeline-canvas__drawing text.pipeline-canvas__warning").count()).toBe(0);
  } finally {
    await s.stop();
  }
});

test("ED1 (1024 x 900): palette and canvas share the row, How to build a pipeline under the canvas, the drawing inside its column", async ({ page }) => {
  const s = await open(page, 1024);
  try {
    const palette = await boxOf(page, ".pipeline-palette");
    const figure = await boxOf(page, "figure.pipeline-canvas");
    const scroll = await boxOf(page, ".pipeline-canvas__scroll");
    const side = await boxOf(page, ".pipeline-workspace__side");
    expect(right(palette)).toBeLessThanOrEqual(figure.x + 1);
    expect(Math.abs(figure.y - palette.y), "one row").toBeLessThan(40);
    expect(figure.width, "a canvas, not a sliver").toBeGreaterThanOrEqual(440);
    expect(right(scroll), "the drawing's frame ends inside its column").toBeLessThanOrEqual(right(figure) + 1);
    expect(side.y, "the help under the canvas").toBeGreaterThanOrEqual(bottom(figure) - 1);
    expect(Math.abs(side.x - figure.x), "in the canvas's column").toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
  } finally {
    await s.stop();
  }
});

test("ED2 (1440 x 900): with 25 sources, each palette group is short and a transformation is in the first screen of the palette", async ({ page }) => {
  const added = Array.from({ length: 23 }, (_, i) => ({ ...SOURCES[0], id: `src-extra-${i}`, name: `Extra file ${i + 1}`, location: `extra-${i + 1}.csv` }));
  SOURCES.push(...(added as typeof SOURCES));
  try {
    const s = await open(page, 1440);
    try {
      await expect(page.locator(".pipeline-palette summary", { hasText: "Sources (25)" })).toBeVisible();
      await page.locator(".pipeline-palette").evaluate((p) => p.scrollIntoView({ block: "start" }));
      const transformation = await boxOf(page, ".pipeline-palette button[data-add^='step:']");
      expect(bottom(transformation), "a transformation within the first screen").toBeLessThanOrEqual(900);
      const palette = await boxOf(page, ".pipeline-palette");
      expect(palette.height, "the palette fits the window").toBeLessThanOrEqual(900);
    } finally {
      await s.stop();
    }
  } finally {
    SOURCES.splice(2);
  }
});

test("ED3 (1440 x 900): Skip to the drawing, at the top of the editor, reaches the drawing in a few Tabs; the canvas before the help", async ({ page }) => {
  const s = await open(page, 1440, editor());
  try {
    const skip = page.getByRole("link", { name: "Skip to the drawing", exact: true });
    await expect(skip).toHaveCount(1);
    // It is the first stop after the page's own (the tabs): the toolbar and the palette's buttons come after it.
    await page.evaluate(() => {
      const stops = Array.from(document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex='0']")).filter((e) => e.offsetParent !== null || e.getAttribute("href") === "#pipeline-drawing");
      const at = stops.findIndex((e) => e.getAttribute("href") === "#pipeline-drawing");
      stops[at - 1]?.focus();
    });
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    let presses = 0;
    for (; presses < 10; presses += 1) {
      if (await page.evaluate(() => document.activeElement?.closest("svg.pipeline-canvas__drawing") !== null && document.activeElement?.closest("svg") !== null)) break;
      await page.keyboard.press("Tab");
    }
    expect(presses, "the drawing within 10 Tabs of Skip to the drawing").toBeLessThan(10);
    // On from the drawing, the help, not the palette.
    for (let i = 0; i < 80 && (await page.evaluate(() => document.activeElement?.closest("figure.pipeline-canvas") !== null)); i += 1) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest(".pipeline-workspace__side") !== null)).toBe(true);
  } finally {
    await s.stop();
  }
});
