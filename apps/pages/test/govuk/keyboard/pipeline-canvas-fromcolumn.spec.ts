// izi 072 (the owner's choice, option b): a line that starts at a source column's dot carries the column: the line form's optional `from_column`
// (dfl 017 draws the fields `from_column` and `to_item`; here it is put on the page the way the server will draw it) is filled with the column's name and sent; a line from the
// box's own dot sends none. By pointer and by keyboard (J, J again, the arrows, Enter). Packed assets.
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

/** The page as dfl 028 draws it: the line form carries the optional `from_column` and `to_item`; every posted body is kept. */
async function open(page: Page, base: string): Promise<string[]> {
  const posted: string[] = [];
  await page.route("**/studio/pipelines**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") posted.push(request.postData() ?? "");
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT}`);
  // The line form draws its own optional `from_column` and `to_item` (dfl 028, disabled until a column line fills them): nothing is put on the page here.
  return posted;
}

/** Drag from one dot to another, zoomed out so that both are in the visible area (as PC91). */
async function drag(page: Page, from: string, to: string, zoomOuts = 3): Promise<void> {
  // The drawing opens at D-193's floor (50%) and Zoom out is then disabled (it says so): press it only while it can be, so a drawing already at the least stays.
  for (let i = 0; i < zoomOuts; i += 1) {
    const out = page.locator("figure.pipeline-canvas").getByRole("button", { name: "Zoom out" });
    if ((await out.getAttribute("aria-disabled")) === "true") break;
    await out.click();
  }
  const a = page.locator(`figure.pipeline-canvas [aria-label='${from}']`);
  const b = page.locator(`figure.pipeline-canvas [aria-label='${to}']`);
  await a.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const scroll = document.querySelector("figure.pipeline-canvas .pipeline-canvas__scroll") as HTMLElement;
    scroll.scrollLeft = 0;
  });
  const p = await a.boundingBox();
  const q = await b.boundingBox();
  if (p === null || q === null) throw new Error("a dot has no box");
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 8 });
  await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 8 });
  await page.mouse.up();
}

test("FC1 (izi 072): a drag from a column's dot sends that column as from_column", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await drag(page, "Output of Orders, column order_id", "Input of Depot names");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.get("from_column")).toBe("order_id");
    expect(body.get("from")).toBe("orders");
  } finally {
    await s.stop();
  }
});

test("FC2 (izi 072): a drag from the box's own output dot sends no from_column at all", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await drag(page, "Output of Orders", "Input of Depot names");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(new URLSearchParams(posted[0]).has("from_column"), posted[0]).toBe(false);
  } finally {
    await s.stop();
  }
});

test("FC3 (izi 072; rule 13): by keyboard, J then J again holds a column's output and Enter on the target sends it as from_column", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await page.locator("figure.pipeline-canvas a[data-open='open:orders']").evaluate((a) => (a as unknown as SVGElement).focus());
    await page.keyboard.press("j");
    await page.keyboard.press("j");
    await expect(page.locator("#pipeline-canvas-says")).toHaveText("Output of Orders, column order_id, chosen: now choose a step or an item, or press Escape.");
    for (let i = 0; i < 40 && (await page.evaluate(() => document.activeElement?.getAttribute("data-open") ?? "")) !== "open:lookup_depot"; i += 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(new URLSearchParams(posted[0]).get("from_column")).toBe("order_id");
  } finally {
    await s.stop();
  }
});

// sol2 015: the editor opens zoomed to fit, so the item is within a drag of the source with no wide window and no zoom (the 2,800 px window and the
// four zoom-outs are gone). A small pipeline stands for a real one; the large one in the other cases opens at the zoom's least.
const SMALL = {
  nodes: [STEPS.domain, STEPS.orders, node("filter_open", "filter", "Open orders", { input: "orders", keep: [{ field: "status", equals: "open" }] }), STEPS.map, STEPS.load],
  edges: [edge("domain", "orders"), edge("orders", "filter_open"), edge("filter_open", "map"), edge("map", "load")],
};

test("FC4 (izi 073; sol2 015): a drag from a column's dot onto an item sends from_column and to_item (its ref), at 1440 with no zoom and no wide window", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor({ pipelines: [supplierOrders({ pipeline: SMALL })] }), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await drag(page, "Output of Orders, column order_id", "Input of Organisation (org)", 0);
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.get("from_column")).toBe("order_id");
    expect(body.get("to")).toBe("targets");
    expect(body.get("to_item")).toBe("org");
  } finally {
    await s.stop();
  }
});

test("FC5 (izi 073; rule 13): by keyboard, J, J again, the arrows to the item and Enter send from_column and to_item", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await page.locator("figure.pipeline-canvas a[data-open='open:orders']").evaluate((a) => (a as unknown as SVGElement).focus());
    await page.keyboard.press("j");
    await page.keyboard.press("j");
    for (let i = 0; i < 40 && (await page.evaluate(() => document.activeElement?.getAttribute("data-open") ?? "")) !== "open:item:org"; i += 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.get("from_column")).toBe("order_id");
    expect(body.get("to_item")).toBe("org");
  } finally {
    await s.stop();
  }
});

test("FC6 (izi 073): a line from a column to a step sends no to_item", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await drag(page, "Output of Orders, column order_id", "Input of Depot names");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    expect(new URLSearchParams(posted[0]).has("to_item"), posted[0]).toBe(false);
  } finally {
    await s.stop();
  }
});
