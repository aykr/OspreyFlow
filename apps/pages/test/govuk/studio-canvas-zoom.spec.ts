// The shared zoom and full-screen control on the Studio's two drawn canvases: the dataset map and the pipeline canvas (ADR-155 decision 6;
// hand-off 001 A), on the built pages. −, the percentage, +, fit and full screen, each with its spoken name; the drawing is scaled by its
// width and height; in full screen the marking stays, the side panel is hidden and brought back by "Show side column", and Esc leaves.
//
// Which test fails if it is broken (rule 12):
//  - a canvas drawn without the shared control, or a button without its spoken name                                    -> SZ1, SZ2
//  - the percentage or the drawing's size not following + and −, or Fit not bringing the whole drawing inside its box  -> SZ1, SZ2
//  - full screen hiding the protective marking, or leaving the header or footer, or not hiding the side panel          -> SZ3, SZ4
//  - "Show side column" not bringing the panel back, or Esc not leaving                                                 -> SZ3
//  - any of it unreachable by keyboard alone                                                                            -> SZ5
//  - the control offered, or drawn, with no script (it would do nothing)                                                -> SZ6
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET } from "../support/studioWorld.js";
import { PIPELINE_ID, startEditorService } from "../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openStudio, withStudio } from "./studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const MAP = `/studio/dataset-map?dataset=${DATASET}`;
const PIPELINE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`;
const zoomGroup = (page: Page) => page.getByRole("group", { name: "Zoom", exact: true });
const percent = async (page: Page): Promise<number> => Number(((await page.locator("[data-zoom-percent]").textContent()) ?? "0").replace("%", ""));
const drawingWidth = async (page: Page, svg: string): Promise<number> => Number(await page.locator(svg).getAttribute("width"));

async function withMap(page: Page, run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(assets, async (base) => {
    await openStudio(page, base, MAP);
    await expect(page.locator("figure.dataset-map-drawing")).toBeVisible();
    await run();
  });
}

async function withPipeline(page: Page, run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await startEditorService(assets);
  try {
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${PIPELINE}`);
    await expect(page.locator("figure.pipeline-canvas")).toBeVisible();
    await run();
  } finally {
    await s.stop();
  }
}

async function zoomWalk(page: Page, svg: string): Promise<void> {
  const group = zoomGroup(page);
  for (const name of ["Zoom out", "Zoom in", "Fit to view", "Full screen"]) await expect(group.getByRole("button", { name, exact: true })).toBeVisible();
  const natural = await drawingWidth(page, svg);
  await expect.poll(() => percent(page)).toBe(100);
  await group.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(() => percent(page)).toBe(125);
  expect(await drawingWidth(page, svg)).toBe(Math.round(natural * 1.25));
  await group.getByRole("button", { name: "Zoom out", exact: true }).click();
  await group.getByRole("button", { name: "Zoom out", exact: true }).click();
  await expect.poll(() => percent(page)).toBe(80);
  await group.getByRole("button", { name: "Fit to view", exact: true }).click();
  const scroll = page.locator(svg).locator("xpath=..");
  const room = await scroll.evaluate((el) => el.clientWidth);
  expect(await drawingWidth(page, svg)).toBeLessThanOrEqual(room);
  expect(await percent(page)).toBeLessThanOrEqual(100);
}

test("SZ1: the dataset map has the shared zoom: each button named, the percentage and the drawing follow + and −, Fit brings it inside its box", async ({ page }) => {
  await withMap(page, async () => zoomWalk(page, ".dataset-map-drawing__svg"));
});

test("SZ2: the pipeline canvas has the shared zoom, the same", async ({ page }) => {
  await withPipeline(page, async () => zoomWalk(page, ".pipeline-canvas__drawing"));
});

test("SZ3: the dataset map in full screen keeps the marking, hides the panel until Show side column, and Esc leaves", async ({ page }) => {
  await withMap(page, async () => {
    const marking = page.locator(".app-marking-pin");
    await expect(marking).toBeVisible();
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await expect(marking).toBeVisible();
    await expect(page.locator(".govuk-footer")).toBeHidden();
    await expect(page.locator(".dataset-map-panel")).toBeHidden();
    const drawing = (await page.locator("figure.dataset-map-drawing").boundingBox())!;
    const pin = (await marking.boundingBox())!;
    expect(drawing.y).toBeGreaterThanOrEqual(pin.y + pin.height - 1);
    expect(drawing.width).toBeGreaterThan(1000);
    await page.getByRole("button", { name: "Show side column" }).click();
    await expect(page.locator(".dataset-map-panel")).toBeVisible();
    await page.getByRole("button", { name: "Hide side column" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    await expect(page.locator(".dataset-map-panel")).toBeVisible();
  });
});

test("SZ4: the pipeline canvas in full screen keeps the marking, and Exit full screen (Esc) leaves", async ({ page }) => {
  await withPipeline(page, async () => {
    const marking = page.locator(".app-marking-pin");
    await zoomGroup(page).getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await expect(marking).toBeVisible();
    await expect(page.locator(".govuk-footer")).toBeHidden();
    await page.getByRole("button", { name: "Exit full screen (Esc)" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  });
});

test("SZ5: by keyboard alone on the dataset map: Tab to Zoom in, Enter changes the percentage; Full screen by Enter; Esc leaves", async ({ page }) => {
  await withMap(page, async () => {
    const tabTo = async (name: string): Promise<void> => {
      for (let i = 0; i < 150; i += 1) {
        if ((await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "")) === name) return;
        await page.keyboard.press("Tab");
      }
      throw new Error(`Tab never reached ${name}`);
    };
    await page.locator("body").focus();
    await tabTo("Zoom in");
    await page.keyboard.press("Enter");
    await expect.poll(() => percent(page)).toBe(125);
    await tabTo("Full screen");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  });
});

test("SZ6: with no script the control is not drawn on either canvas (it would do nothing)", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await viaProxy(context);
  const page = await context.newPage();
  await withStudio(assets, async (base) => {
    await openStudio(page, base, MAP);
    await expect(page.locator("figure.dataset-map-drawing")).toBeVisible();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Full screen" })).toBeHidden();
  });
  const s = await startEditorService(assets);
  try {
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${PIPELINE}`);
    await expect(page.locator("figure.pipeline-canvas")).toBeVisible();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeHidden();
  } finally {
    await s.stop();
  }
  await context.close();
});
