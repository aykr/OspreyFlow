// dfl 028 (trial 99, option b): a column's line reaches the step or item it is drawn to. Trial 99 found neither did: the line form had no
// `from_column` or `to_item`, so the canvas's column line (izi 072/073, which fills those fields when the form has them) sent a bare line,
// and a column dropped on an item was refused ("Drop the column on an item to say which item it matches"). Here the form's own fields are
// filled and sent exactly as the canvas's join() fills and sends them; the POST must carry both, and the page must show the step's read
// column and the item's Match on. Fake Conduit, packed assets.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import { editorSays } from "../pipelineCanvasWalk.js";
import type { Assets } from "../helpServer.js";
import { DATASET, PIPELINE_ID, STEPS, TEMPLATE, edge, editor, seedPreview, startEditorService, supplierOrders } from "../../support/pipelineEditorConduit.js";

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const PROFILE = {
  rows_sampled: 40,
  sample_is_whole_source: true,
  values_masked: false,
  columns: ["order_id", "supplier", "quantity"].map((name) => ({ name, inferred_type: "text", null_count: 0, distinct_count: 40, recognised_patterns: [] })),
};

/** Trial 99's shape: a source straight into Map, so its columns may line into the items (a line into the items comes from Map's input). */
const DIRECT = {
  nodes: [STEPS.domain, STEPS.orders, STEPS.map, STEPS.load],
  edges: [edge("domain", "orders"), edge("orders", "map"), edge("map", "load")],
};

/** The items, the organisation matched on its real identifier (the shared fixture's "identifier" is no field the fake's model has). */
const MATCHED = { ...TEMPLATE, entities: TEMPLATE.entities.map((e) => (e.ref === "org" ? { ...e, match_on: "company_number" } : e)) };

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Every POST body the page sends. */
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
  return posted;
}

/** The line form filled as the canvas's join() fills it: From, To, then the column (and the item) in the form's own fields; then sent. */
async function lineFromColumn(page: Page, line: { from: string; to: string; column: string; item?: string }): Promise<{ fields: string[] }> {
  return page.evaluate((l) => {
    const from = document.getElementById("line-from") as HTMLSelectElement;
    const form = from.form as HTMLFormElement;
    const to = form.querySelector("select[name='to']") as HTMLSelectElement;
    from.value = l.from;
    to.value = l.to;
    const fields: string[] = [];
    const column = form.elements.namedItem("from_column");
    if (column instanceof HTMLInputElement) {
      column.value = l.column;
      column.disabled = false;
      fields.push("from_column");
    }
    const item = form.elements.namedItem("to_item");
    if (item instanceof HTMLInputElement) {
      item.value = l.item ?? "";
      item.disabled = (l.item ?? "") === "";
      fields.push("to_item");
    }
    form.requestSubmit(form.querySelector("button[name='action'][value='line']") as HTMLButtonElement);
    return { fields };
  }, line);
}

test("CL1: a column's line into a Derive carries from_column, and the Derive then reads that column", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    const { fields } = await lineFromColumn(page, { from: "orders", to: "derive_total", column: "order_id" });
    expect(fields, "the line form draws the field the canvas fills").toContain("from_column");
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.get("from_column")).toBe("order_id");
    expect(body.has("to_item"), "a line into a step names no item").toBe(false);
    await expect(await editorSays(page)).toHaveText(/Order total now reads Orders, column order_id\./);
  } finally {
    await s.stop();
  }
});

test("CL2: a column's line into an item carries from_column and to_item, and the item then matches on that column", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor({ pipelines: [supplierOrders({ pipeline: DIRECT, row_template: MATCHED })] }), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    const { fields } = await lineFromColumn(page, { from: "orders", to: "targets", column: "order_id", item: "org" });
    expect(fields, "the line form draws the fields the canvas fills").toEqual(["from_column", "to_item"]);
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.get("from_column")).toBe("order_id");
    expect(body.get("to_item")).toBe("org");
    await expect(await editorSays(page)).toHaveText(/org now matches on company_number, from the column order_id\./);
  } finally {
    await s.stop();
  }
});

test("CL3: the form's own Add the line sends neither field: the disabled fields stay out of the request", async ({ page }) => {
  const s = await startEditorService(assets, seedPreview(editor(), { profile: PROFILE }));
  try {
    const posted = await open(page, s.base);
    await page.evaluate(() => {
      const from = document.getElementById("line-from") as HTMLSelectElement;
      from.value = "orders";
      const form = from.form as HTMLFormElement;
      (form.querySelector("select[name='to']") as HTMLSelectElement).value = "derive_total";
      // The button itself, as pressing it sends the form (it sits in a folded panel at this width).
      form.requestSubmit(form.querySelector("button[name='action'][value='line']") as HTMLButtonElement);
    });
    await expect.poll(() => posted.length).toBeGreaterThan(0);
    const body = new URLSearchParams(posted[0]);
    expect(body.has("from_column")).toBe(false);
    expect(body.has("to_item")).toBe(false);
  } finally {
    await s.stop();
  }
});
