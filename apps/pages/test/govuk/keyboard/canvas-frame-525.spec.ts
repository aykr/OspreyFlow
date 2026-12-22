// The other canvases in the shared frame, with scripts on (0.7.6 item 5.25; ADR-155 decisions 5 and 6, and its proposed Amendment 2; rule
// 13): on each canvas 5.25 brought in, the frame's row by Tab and Enter, the canvas's keys, the wheel and a two-finger swipe, and full
// screen that keeps the marking, the zoom and the middle, with Esc's order. CI only: Playwright cannot run on the build server (the pages
// build needs `@sigma/export-image`). The modules in jsdom are `../canvas-frame-engines.test.ts`; that every canvas wears the frame is
// `../canvas-frame-everywhere.test.ts`. The walks are `../canvasFrame525Walk.ts`'s.
//
// Which test fails if it is broken (rule 12), on each canvas (x1 saved view, x2 Verify's graph, x3 Preview graph, x4 Map step's template,
// x5 a site plan's map, x6 Add a site's pinning map, x7 a rule's area map, x8 the Timeline page's chart):
//  - the row missing or not working by keyboard                                                       -> FR1 to FR8
//  - the keys not zooming, fitting or moving the view                                                 -> FK1 to FK7, FT8
//  - a plain wheel zooming or holding the page, or no hint; Ctrl and the wheel not zooming (UX-12a)    -> FW1, FW5, FW7, FT8
//  - full screen losing the marking or refitting; Esc leaving before a selection or drawing is cleared -> FF1 to FF8
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recording } from "../../kit/page.js";
import { fullScreenWalk, keyWalk, percentOf, rowWalk, wheelWalk } from "../canvasFrame525Walk.js";
import type { FramedCanvas } from "../canvasFrame525Walk.js";
import { tabTo } from "../canvasZoomWalk.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { previewPerson } from "../previewGraphWalk.js";
import { withRuleArea } from "../ruleAreaServer.js";
import { READY as VIEW_READY, SMALL_PATH, openView, withSavedView } from "../savedViewServer.js";
import { FRESH_PATH, READY as SITE_READY, openSites, withSites } from "../sitesServer.js";
import { VERIFY_PERSON } from "../studioVerifyWalk.js";
import { runToTheGraph, seedGraph } from "../studioVerifyGraphWalk.js";
import { withStudio } from "../studioServer.js";
import { CASE_ID, openTimeline, withTimeline } from "../timelineServer.js";
import { mapper } from "../../support/mapStepFixture.js";
import { DATASET, PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets(); // the pack's stylesheet too: full screen hides the frame's header by a rule of the theme (062)
});
test.beforeEach(async ({ context, page }) => {
  await viaProxy(context);
  await page.setViewportSize({ width: 1024, height: 700 });
});

/** A Sigma canvas: the row in its region, the camera said on the canvas (`graph/sigma-camera.ts`). */
const sigma = (page: Page, region: string, canvas: string): FramedCanvas => ({
  group: page.locator(`${region} [data-canvas-zoom]`),
  canvas: page.locator(canvas),
  region: page.locator(region),
  where: () => page.locator(canvas).getAttribute("data-camera"),
});
/** A MapLibre map: the row in its region, the focus on MapLibre's canvas, its middle said on the container (`map/map-camera.ts`). */
const maplibre = (page: Page, region: string, container: string): FramedCanvas => ({
  group: page.locator(`${region} [data-canvas-zoom]`),
  canvas: page.locator(`${container} canvas.maplibregl-canvas`),
  region: page.locator(region),
  where: () => page.locator(container).getAttribute("data-centre"),
});

// ------------------------------------------------------------------------------------------------ 1: a saved view

const savedView = (page: Page): FramedCanvas => sigma(page, "#saved-view-graph", "#graph");
async function onSavedView(page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  await withSavedView(assets, async ({ base }) => {
    await openView(page, base, SMALL_PATH);
    await expect(page.locator(VIEW_READY)).toHaveCount(1);
    await run(savedView(page));
  });
}
test("FR1: a saved view: the frame's row by Tab and Enter (−, the percentage, +, fit, full screen), its old text buttons gone", ({ page }) =>
  onSavedView(page, async (c) => {
    await rowWalk(page, c);
    await expect(page.locator("#saved-view-graph .govuk-button[data-action]")).toHaveCount(0);
  }));
test("FK1: a saved view: + 0 F on the canvas, Alt and an arrow move the view and never walk a link", ({ page }) =>
  onSavedView(page, async (c) => {
    await keyWalk(page, c);
    await expect(page.locator("#saved-view-panel-label"), "the focused item is the first, not a neighbour").toHaveText("Hale, Rowan");
  }));
test("FW1: a saved view: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom, the page holds", ({ page }) => onSavedView(page, (c) => wheelWalk(page, c)));
test("FF1: a saved view: full screen keeps the marking, the zoom and the middle; Esc clears the selection, then leaves", ({ page }) =>
  onSavedView(page, (c) =>
    fullScreenWalk(page, c, {
      held: async () => {
        await tabTo(page, c.canvas);
        await expect(c.canvas).toHaveAttribute("data-selected", "1");
      },
      holds: async () => (await c.canvas.getAttribute("data-selected")) !== "0",
    }),
  ));

// ------------------------------------------------------------------------------------------------ 2: Verify's graph

const verify = (page: Page): FramedCanvas => sigma(page, "#verify-graph-drawn", "#graph");
const onVerify = (page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> =>
  withStudio(
    assets,
    async (base, conduit) => {
      seedGraph(conduit);
      await runToTheGraph(page, base);
      await run(verify(page));
    },
    VERIFY_PERSON,
  );
test("FR2: Verify's graph: the frame's row by Tab and Enter, its old text buttons gone", ({ page }) =>
  onVerify(page, async (c) => {
    await rowWalk(page, c);
    await expect(page.locator("#verify-graph .govuk-button[data-action]")).toHaveCount(0);
  }));
test("FK2: Verify's graph: + 0 F on the canvas, Alt and an arrow move the view", ({ page }) => onVerify(page, (c) => keyWalk(page, c)));
test("FF2: Verify's graph: full screen keeps the marking, the zoom and the middle; Esc leaves (nothing to clear)", ({ page }) => onVerify(page, (c) => fullScreenWalk(page, c)));

// ------------------------------------------------------------------------------------------------ 3 and 4: the pipeline's Preview and Map step graphs

const ITEM_PREVIEW = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&item=1&view=preview`;
const MAP_DELIVERY = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=map&item=delivery`;
async function onEditor(page: Page, person: Parameters<typeof startEditorService>[1], path: string, c: (page: Page) => FramedCanvas, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  const s = await startEditorService(assets, person);
  try {
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${path}`);
    const framed = c(page);
    await expect(framed.canvas).toHaveAttribute("data-graph-state", "ready");
    await run(framed);
  } finally {
    await s.stop();
  }
}
const preview = (page: Page): FramedCanvas => sigma(page, ".preview-graph", "#preview-graph-canvas");
const mapStep = (page: Page): FramedCanvas => sigma(page, ".map-template", "#map-template-canvas");
test("FR3: the Preview graph: the row, drawn hidden by the server, shown and working", ({ page }) => onEditor(page, previewPerson(), ITEM_PREVIEW, preview, (c) => rowWalk(page, c)));
test("FK3: the Preview graph: + 0 F, Alt and an arrow move the view; the arrows alone still walk the elements", ({ page }) =>
  onEditor(page, previewPerson(), ITEM_PREVIEW, preview, async (c) => {
    await keyWalk(page, c);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#preview-graph-said")).toHaveText("Organisation 2: Organisation.");
  }));
test("FF3: the Preview graph: full screen keeps the marking, the zoom and the middle; Esc leaves", ({ page }) => onEditor(page, previewPerson(), ITEM_PREVIEW, preview, (c) => fullScreenWalk(page, c)));
test("FR4: the Map step's template: the row, drawn hidden by the server, shown and working", ({ page }) => onEditor(page, mapper(), MAP_DELIVERY, mapStep, (c) => rowWalk(page, c)));
test("FK4: the Map step's template: + 0 F, Alt and an arrow move the view; Enter still opens an element's fields", ({ page }) =>
  onEditor(page, mapper(), MAP_DELIVERY, mapStep, async (c) => {
    await keyWalk(page, c);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Map: org (Organisation)" })).toBeVisible();
  }));
test("FF4: the Map step's template: full screen keeps the marking, the zoom and the middle; Esc leaves", ({ page }) => onEditor(page, mapper(), MAP_DELIVERY, mapStep, (c) => fullScreenWalk(page, c)));

// ------------------------------------------------------------------------------------------------ 5 and 6: the site plans' maps

const sitePlan = (page: Page): FramedCanvas => maplibre(page, "#site-plan-map", "#site-map");
async function onSitePlan(page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  await withSites(assets, async ({ base }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSites(page, base);
    await expect(page.locator(SITE_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator("#site-map")).toHaveAttribute("data-plan-loaded", "true", { timeout: 30_000 });
    await run(sitePlan(page));
  });
}
test("FR5: a site plan's map: the row by Tab and Enter (a whole level a step); the turn and tilt buttons stay", ({ page }) =>
  onSitePlan(page, async (c) => {
    await rowWalk(page, c);
    for (const name of ["North up", "Turn left 15°", "Turn right 15°", "Tilt 30°", "Tilt 60°", "Flat"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }));
test("FK5: a site plan's map: its own + and arrows, and the frame's 0, F and Alt and an arrow", ({ page }) => onSitePlan(page, (c) => keyWalk(page, c)));
test("FW5: a site plan's map: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom, the page holds", ({ page }) => onSitePlan(page, (c) => wheelWalk(page, c)));
test("FF5: a site plan's map: full screen keeps the marking, the zoom and the middle, and the turn buttons; Esc leaves", ({ page }) =>
  onSitePlan(page, async (c) => {
    await fullScreenWalk(page, c);
    await expect(page.getByRole("button", { name: "North up", exact: true })).toBeVisible();
  }));

const pinMap = (page: Page): FramedCanvas => maplibre(page, "#site-pin-map", "#site-pin-canvas");
async function onPinMap(page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  await withSites(assets, async ({ base }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSites(page, base, `${FRESH_PATH}&pin=1`);
    await expect(page.locator('#site-pin-canvas[data-map-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await run(pinMap(page));
  });
}
test("FR6: Add a site's pinning map: the row by Tab and Enter", ({ page }) => onPinMap(page, (c) => rowWalk(page, c)));
test("FK6: Add a site's pinning map: 0, F and Alt and an arrow", ({ page }) => onPinMap(page, (c) => keyWalk(page, c)));
test("FF6: Add a site's pinning map: full screen keeps the marking, the zoom and the middle; Esc leaves", ({ page }) => onPinMap(page, (c) => fullScreenWalk(page, c)));

// ------------------------------------------------------------------------------------------------ 7: a rule's area map

const AREA = "/rules?case=case-b4&draft=rule-ed-1&link=at_location";
const ruleArea = (page: Page): FramedCanvas => maplibre(page, "#case-map", "#map");
async function onRuleArea(page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  await withRuleArea(assets, recording("rule-editor"), async (base) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${AREA}`);
    await expect(page.locator('#map[data-map-state="ready"]')).toBeVisible({ timeout: 20_000 });
    await run(ruleArea(page));
  });
}
test("FR7: a rule's area map: the row by Tab and Enter", ({ page }) => onRuleArea(page, (c) => rowWalk(page, c)));
test("FK7: a rule's area map: 0, F and Alt and an arrow; Space still adds a corner while drawing", ({ page }) =>
  onRuleArea(page, async (c) => {
    await keyWalk(page, c);
    await tabTo(page, page.getByRole("button", { name: "Draw on the map" }));
    await page.keyboard.press("Enter");
    await page.keyboard.press(" ");
    await expect(page.locator("#map")).toHaveAttribute("data-draw-corners", "1");
  }));
test("FW7: a rule's area map: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom, the page holds", ({ page }) => onRuleArea(page, (c) => wheelWalk(page, c)));
test("FF7: a rule's area map: full screen keeps the marking, the zoom, the middle and the drawing's buttons; Esc cancels a drawing, then leaves", ({ page }) =>
  onRuleArea(page, (c) =>
    fullScreenWalk(page, c, {
      held: async () => {
        await tabTo(page, page.getByRole("button", { name: "Draw on the map" }));
        await page.keyboard.press("Enter");
        await expect(page.locator("#map")).toHaveAttribute("data-drawing", "on");
      },
      holds: async () => (await page.locator("#map").getAttribute("data-drawing")) === "on",
    }),
  ));

// ------------------------------------------------------------------------------------------------ 8: the Timeline page's chart

async function onTimeline(page: Page, run: (c: FramedCanvas) => Promise<void>): Promise<void> {
  await withTimeline(assets, async (base) => {
    await openTimeline(page, base, CASE_ID);
    const box = page.locator(".timeline-canvas--density [data-timeline-canvas]");
    await expect(box).toHaveAttribute("data-canvas-scroll", "");
    await run({
      group: page.locator(".timeline-canvas--density [data-canvas-zoom]"),
      canvas: box,
      region: page.locator(".timeline-canvas--density"),
      where: () => box.evaluate((el) => String(el.scrollLeft)),
    });
  });
}
test("FR8: the Timeline chart: the row by Tab and Enter; zoomed along time, its words keep their size and the counts their height", ({ page }) =>
  onTimeline(page, async (c) => {
    const svg = c.canvas.locator("svg");
    const before = { height: (await svg.boundingBox())!.height, word: await svg.locator("text").first().evaluate((t) => getComputedStyle(t).fontSize), width: (await svg.boundingBox())!.width };
    await rowWalk(page, c);
    await tabTo(page, c.group.getByRole("button", { name: "Zoom in", exact: true }));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect.poll(() => percentOf(c)).toBe(200);
    const after = await svg.boundingBox();
    expect(after!.width).toBeGreaterThan(before.width * 1.8);
    expect(Math.abs(after!.height - before.height)).toBeLessThan(1);
    expect(await svg.locator("text").first().evaluate((t) => getComputedStyle(t).fontSize)).toBe(before.word);
  }));
test("FT8: the Timeline chart: on the box, + zooms, the arrows move along time, 0 fits; a plain wheel scrolls the page, Ctrl and the wheel zoom", ({ page }) =>
  onTimeline(page, async (c) => {
    await tabTo(page, c.canvas);
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    await expect.poll(() => percentOf(c)).toBe(150);
    const left = Number(await c.where());
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => Number(await c.where())).toBeGreaterThan(left);
    await page.keyboard.press("0");
    await expect.poll(() => percentOf(c)).toBe(100);
    await wheelWalk(page, c);
  }));
test("FF8: the Timeline chart: full screen keeps the marking and the zoom, offers the filter rail as the side column; Esc leaves", ({ page }) =>
  onTimeline(page, async (c) => {
    await tabTo(page, c.group.getByRole("button", { name: "Zoom in", exact: true }));
    await page.keyboard.press("Enter");
    const p = await percentOf(c);
    await tabTo(page, c.group.getByRole("button", { name: "Full screen", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await expect(page.locator(".app-marking-pin")).toBeVisible();
    await expect(page.getByRole("button", { name: "Show side column" })).toBeVisible();
    expect(await percentOf(c)).toBe(p);
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    expect(await percentOf(c)).toBe(p);
  }));
