// sol2 015 (trial 97, editor_state2: the drawing was 650 px in a 566 px column, so the Load box was cut; izi's FC4 needed a 2,800 px window and
// four zoom-outs to drag a column onto an item). The editor opens with the drawing zoomed to fit its column (never above 100%, said in the
// zoom row), and a drag near the canvas's edge scrolls it, so a column is dragged to an item at 1440 with no manual zoom and no wide window.
// Packed assets (the deployment's stylesheet), the editor's own service.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, PIPELINE_ID, STEPS, edge, editor, node, seedPreview, startEditorService, supplierOrders } from "../../support/pipelineEditorConduit.js";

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

async function open(page: Page, base: string, width: number): Promise<string[]> {
  const posted: string[] = [];
  await page.route("**/studio/pipelines**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") posted.push(request.postData() ?? "");
    await route.continue();
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT}`);
  // The line form draws its own optional `from_column` and `to_item` (dfl 028, disabled until a column line fills them): nothing is put on the page here.
  return posted;
}

/** A small pipeline (trial 97's was about 650 px wide): a source, one step, the Map and the Load, with the template's two items and link. */
const SMALL = {
  nodes: [STEPS.domain, STEPS.orders, node("filter_open", "filter", "Open orders", { input: "orders", keep: [{ field: "status", equals: "open" }] }), STEPS.map, STEPS.load],
  edges: [edge("domain", "orders"), edge("orders", "filter_open"), edge("filter_open", "map"), edge("map", "load")],
};
const smallEditor = () => editor({ pipelines: [supplierOrders({ pipeline: SMALL })] });
// The zoom's least on this canvas: D-193's floor (50%), not the shared 25%: a drawing wider than its column stops at half its size and scrolls (062).
const LEAST = 50;

const scrollOf = (page: Page) => page.locator("figure.pipeline-canvas .pipeline-canvas__scroll");

for (const width of [1440, 1024]) {
  test(`CF1 (sol2 015): at ${width} the drawing opens zoomed to fit its column, never above 100%, with the zoom said; no box is cut`, async ({ page }) => {
    const s = await startEditorService(assets, seedPreview(smallEditor(), { profile: PROFILE }));
    try {
      await open(page, s.base, width);
      const fit = await scrollOf(page).evaluate((scroll) => {
        const svg = scroll.querySelector("svg") as SVGSVGElement;
        return { drawing: Number(svg.getAttribute("width")), natural: svg.viewBox.baseVal.width, column: scroll.clientWidth, scrolls: scroll.scrollWidth > scroll.clientWidth + 1 };
      });
      const atLeast = fit.drawing <= Math.round(fit.natural * (LEAST / 100)) + 1;
      expect(fit.drawing <= fit.column || atLeast, `${width}: the drawing (${fit.drawing}px) fits its column (${fit.column}px), or is at the zoom's least`).toBe(true);
      // At the floor the drawing may be wider than its column and then scrolls, by D-193; where it fits, nothing scrolls.
      if (width === 1440 && !atLeast) expect(fit.scrolls, "1440: nothing to scroll sideways").toBe(false);
      expect(fit.drawing).toBeLessThanOrEqual(fit.natural);
      const said = await page.locator("figure.pipeline-canvas [data-zoom-percent]").first().innerText();
      const percent = Number(/(\d+)\s*%/.exec(said)?.[1]);
      expect(percent, `the zoom row says "${said}"`).toBeLessThanOrEqual(100);
      expect(Math.abs(percent - Math.round((fit.drawing / fit.natural) * 100)), `the row's ${percent}% is the drawing's`).toBeLessThanOrEqual(1);
      // The zoom buttons still work from there.
      await page.locator("figure.pipeline-canvas").getByRole("button", { name: "Zoom in" }).click();
      const after = await scrollOf(page).evaluate((scroll) => Number((scroll.querySelector("svg") as SVGSVGElement).getAttribute("width")));
      expect(after).toBeGreaterThan(fit.drawing);
    } finally {
      await s.stop();
    }
  });
}

/** A drag from `from` to `to`, the pointer held at the canvas's right edge until `to` is in view, then onto it: no zoom, no wide window. */
async function dragWithEdgeScroll(page: Page, from: string, to: string): Promise<void> {
  const a = page.locator(`figure.pipeline-canvas [aria-label='${from}']`);
  const b = page.locator(`figure.pipeline-canvas [aria-label='${to}']`);
  const edge = (await scrollOf(page).boundingBox()) as { x: number; y: number; width: number; height: number };
  const p = (await a.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width - 6, p.y + p.height / 2, { steps: 10 });
  // Held still near the edge: the canvas scrolls by itself until the target is inside the visible box.
  await expect
    .poll(
      async () => {
        const q = await b.boundingBox();
        return q !== null && q.x + q.width < edge.x + edge.width - 70 && q.x > edge.x + 70;
      },
      { timeout: 8000, message: "the target dot scrolled into view while the pointer rested at the edge" },
    )
    .toBe(true);
  // As a person does: the canvas is still scrolling while the target is read, so move toward where it is now, and again, until the pointer is on it
  // (leaving the edge zone stops the scroll); then release.
  for (let i = 0; i < 3; i += 1) {
    const q = (await b.boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 4 });
  }
  await page.mouse.up();
}

async function joinsAnItem(page: Page, base: string, posted: string[], zoomIns: number): Promise<void> {
  for (let i = 0; i < zoomIns; i += 1) await page.locator("figure.pipeline-canvas").getByRole("button", { name: "Zoom in" }).click();
  await scrollOf(page).evaluate((scroll) => (scroll.scrollLeft = 0));
  await dragWithEdgeScroll(page, "Output of Orders, column order_id", "Input of Organisation (org)");
  await expect.poll(() => posted.length).toBeGreaterThan(0);
  const body = new URLSearchParams(posted[0]);
  expect(body.get("from_column"), base).toBe("order_id");
  expect(body.get("to_item")).toBe("org");
}

test("CF2 (sol2 015): at 1440, as it opens (no manual zoom, no wide window), a drag from a source column onto an item joins them", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(smallEditor(), { profile: PROFILE }));
  try {
    await joinsAnItem(page, s.base, await open(page, s.base, 1440), 0);
  } finally {
    await s.stop();
  }
});

test("CF4 (sol2 015): zoomed in (two steps from the 50% floor, D-193) so the item is out of view, holding the pointer at the edge scrolls it into reach, and the drop joins them", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(smallEditor(), { profile: PROFILE }));
  try {
    await joinsAnItem(page, s.base, await open(page, s.base, 1440), 2);
  } finally {
    await s.stop();
  }
});

test("CF3 (sol2 015): zoomed in to 100% or more, dragging near the canvas's edge scrolls it (the drawing is wider than its column)", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    await open(page, s.base, 1024);
    for (let i = 0; i < 3; i += 1) await page.locator("figure.pipeline-canvas").getByRole("button", { name: "Zoom in" }).click();
    expect(await scrollOf(page).evaluate((scroll) => scroll.scrollWidth > scroll.clientWidth + 1)).toBe(true);
    const dot = page.locator("figure.pipeline-canvas [aria-label='Output of Orders, column order_id']");
    await dot.scrollIntoViewIfNeeded();
    const before = await scrollOf(page).evaluate((scroll) => scroll.scrollLeft);
    const edge = (await scrollOf(page).boundingBox()) as { x: number; y: number; width: number; height: number };
    const p = (await dot.boundingBox()) as { x: number; y: number; width: number; height: number };
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width - 6, p.y + p.height / 2, { steps: 10 });
    await expect.poll(() => scrollOf(page).evaluate((scroll) => scroll.scrollLeft), { timeout: 5000 }).toBeGreaterThan(before + 100);
    await page.mouse.up();
  } finally {
    await s.stop();
  }
});
