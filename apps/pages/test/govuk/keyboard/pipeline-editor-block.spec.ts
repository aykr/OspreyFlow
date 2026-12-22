// The Pipeline editor as the prototype's editor leaf draws it (dfl 013, with 014 and 015; the owner, 15 December: "the canvas does not
// look anything like the prototype"), in the theme's own stylesheet at 1440. EB1: one bordered editor block, its toolbar row first:
// Back to the dataset map (to the map with this pipeline chosen, dfl 015), "Pipeline:" and the name, the status tag; one h1 for the
// page, and the pipeline's name in no heading. EB2: inside the block, outside the help, no paragraph of more than one sentence
// (ADR-155); the canvas's own words are izi's (069) and are measured there. EB3: palette | canvas | How to build a pipeline, at the
// prototype's widths, the canvas at least 520 px (560 before dfl 028 widened the palette). EB4: under the canvas, Finish with its readiness line, and Save beside it.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET, PIPELINE_ID, editor, startEditorService } from "../../support/pipelineEditorConduit.js";
import { ALL_RIGHTS } from "../../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
  await context.addInitScript(() => window.sessionStorage.clear());
});

const EDITOR = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert&from=menu`;
const BLOCK = "section.pipeline-editor-block";
const BAR = `${BLOCK} .pipeline-editor-block__bar`;

async function open(page: Page): Promise<{ stop: () => Promise<void> }> {
  const s = await startEditorService(assets, editor());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${s.base}/session/sign-in`);
  await page.goto(`${s.base}${EDITOR}`);
  await expect(page.locator(".pipeline-palette")).toBeVisible();
  return s;
}

test("EB1 (1440): one editor block, its toolbar row first: Back to the dataset map, Pipeline: and its name, the status tag; one h1", async ({ page }) => {
  const s = await open(page);
  try {
    await expect(page.locator(BLOCK)).toHaveCount(1);
    const bar = page.locator(BAR);
    await expect(bar).toHaveCount(1);
    // The toolbar is the block's first child, and its items come in the prototype's order on one row.
    expect(await page.locator(BLOCK).evaluate((b) => b.firstElementChild?.classList.contains("pipeline-editor-block__bar"))).toBe(true);
    const back = bar.getByRole("link", { name: "Back to the dataset map", exact: true });
    const name = bar.locator(".pipeline-editor-block__name");
    const tag = bar.locator(".pipeline-editor-block__status");
    // A draft's name is its rename form (8.21): the label, the name as the field's value, and Rename.
    await expect(name).toContainText("Pipeline:");
    await expect(name.getByRole("textbox")).toHaveValue("Supplier orders");
    await expect(tag).toHaveText("draft");
    const [b, n, t] = await Promise.all([back.boundingBox(), name.boundingBox(), tag.boundingBox()]);
    if (b === null || n === null || t === null) throw new Error("the toolbar's items are not drawn");
    expect(b.x).toBeLessThan(n.x);
    expect(n.x).toBeLessThan(t.x);
    expect(Math.abs(b.y + b.height / 2 - (t.y + t.height / 2)), "one row").toBeLessThan(16);
    // Back goes to the map with this pipeline chosen and its detail open (dfl 015).
    expect(await back.getAttribute("href")).toBe(`/studio/dataset-map?dataset=${DATASET}&chosen=pipeline%3A${PIPELINE_ID}#detail`);
    // One h1 for the page; the pipeline's name is in the toolbar and in no heading.
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("Pipeline editor");
    const named = await page.locator("h1, h2, h3, h4").evaluateAll((hs) => hs.map((h) => h.textContent ?? "").filter((x) => x.includes("Supplier orders")));
    expect(named, "the pipeline's name in no heading").toEqual([]);
  } finally {
    await s.stop();
  }
});

test("EB2 (1440): inside the editor block, outside the help, no paragraph of more than one sentence", async ({ page }) => {
  const s = await open(page);
  try {
    const long = await page.locator(BLOCK).evaluate((block) =>
      Array.from(block.querySelectorAll("p, figcaption, .govuk-hint, .govuk-inset-text, legend"))
        .filter((el) => el.closest(".pipeline-workspace__side, figure.pipeline-canvas, .pipeline-palette") === null)
        .map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
        .filter((text) => (text.match(/[.!?](\s|$)/g) ?? []).length > 1),
    );
    expect(long).toEqual([]);
  } finally {
    await s.stop();
  }
});

test("EB3 (1440): palette | canvas | How to build a pipeline inside the block, the canvas at least 520 px", async ({ page }) => {
  const s = await open(page);
  try {
    const box = async (sel: string) => {
      const b = await page.locator(sel).first().boundingBox();
      if (b === null) throw new Error(`${sel} is not drawn`);
      return b;
    };
    const block = await box(BLOCK);
    const palette = await box(`${BLOCK} .pipeline-palette`);
    const canvas = await box(`${BLOCK} figure.pipeline-canvas`);
    const help = await box(`${BLOCK} .pipeline-workspace__side`);
    expect(palette.x).toBeGreaterThanOrEqual(block.x);
    expect(help.x + help.width).toBeLessThanOrEqual(block.x + block.width);
    expect(palette.x + palette.width).toBeLessThanOrEqual(canvas.x + 1);
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(help.x + 1);
    // dfl 028 (trial 99): the palette is 12.5rem to 14rem, so a source's file name fits; the canvas gives way to it (its floor below
    // was 560 px with the 12rem palette; 520 now, and its zoom-to-fit follows the narrower width).
    expect(palette.width, "the palette at least 200 px").toBeGreaterThanOrEqual(200);
    expect(palette.width).toBeLessThanOrEqual(230);
    expect(help.width, "the help about 240 px").toBeGreaterThanOrEqual(210);
    expect(help.width).toBeLessThanOrEqual(270);
    expect(canvas.width, "the canvas at least 520 px").toBeGreaterThanOrEqual(520);
    await expect(page.locator(`${BLOCK} .pipeline-workspace__side`).getByRole("heading", { name: "Keys", exact: true })).toHaveCount(1);
  } finally {
    await s.stop();
  }
});

test("EB4 (1440): under the canvas, Finish and return to the dataset map with its readiness line, and Save beside it", async ({ page }) => {
  const s = await open(page);
  try {
    const finish = page.locator(BLOCK).getByRole("button", { name: "Finish and return to the dataset map", exact: true });
    const save = page.locator(BLOCK).getByRole("button", { name: "Save the pipeline", exact: true });
    await expect(finish).toHaveCount(1);
    await expect(save).toHaveCount(1);
    const [f, v, c] = await Promise.all([finish.boundingBox(), save.boundingBox(), page.locator(`${BLOCK} figure.pipeline-canvas`).boundingBox()]);
    if (f === null || v === null || c === null) throw new Error("Finish, Save or the canvas is not drawn");
    expect(f.y, "under the canvas").toBeGreaterThanOrEqual(c.y + c.height - 1);
    expect(Math.abs(f.y - v.y), "Save beside Finish").toBeLessThan(12);
    await expect(page.locator(`${BLOCK} .pipeline-editor-block__finish`)).toContainText(/Ready|Not ready/);
    // Each once on the page: the form section below the block does not draw them again.
    await expect(page.getByRole("button", { name: "Finish and return to the dataset map", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Save the pipeline", exact: true })).toHaveCount(1);
  } finally {
    await s.stop();
  }
});

// UX06 (hand-off 018 item 3), rule 13: v9's "Change the pipeline by form" is one native disclosure, closed while the canvas runs, opened by the
// keyboard (its summary focused, then Enter), and then holds the form work whole; Edit as SQL is a button in the bar, reached by Tab.
test("UX06 (1440): the forms disclosure opens by keyboard and holds the grid and Test and deploy; Edit as SQL is in the bar for a holder", async ({ page }) => {
  const s = await startEditorService(assets, editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDITOR}`);
    await expect(page.locator(".pipeline-palette")).toBeVisible();
    const fold = page.locator("details#pipeline-forms");
    await expect(fold).toHaveCount(1);
    await expect(fold).not.toHaveAttribute("open", "");
    await fold.locator(":scope > summary").focus(); // the fold's own summary: each box's entry has one too (062)
    await page.keyboard.press("Enter");
    await expect(fold).toHaveAttribute("open", "");
    await expect(fold.getByRole("heading", { name: "Test and deploy" })).toBeVisible();
    await expect(fold.locator("ol.pipeline-steps")).toBeVisible();
    const sql = page.locator(BAR).getByRole("button", { name: "Edit as SQL", exact: true });
    await sql.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("textarea[name='s_select']")).toBeVisible();
  } finally {
    await s.stop();
  }
});
