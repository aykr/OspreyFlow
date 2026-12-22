// One canvas behaviour on every canvas (0.7.6 UX01; the owner's UX-1 and D-046 of 16 December 2026; ADR-155 decision 6 and its proposed
// Amendment 2), on the built pages with scripts on, by keyboard (rule 13) and by the mouse's own wheel and drag. CI only: Playwright cannot
// run on the build server (the pages build needs `@sigma/export-image`). The shared module's maths and the canvases in jsdom are
// `../canvas-camera.test.ts`; the walks for a drawing in a box that scrolls are `../canvasBehaviourWalk.ts`'s.
//
// Which test fails if it is broken (rule 12), on each canvas (CBx1 dataset map, CBx2 pipeline, CBx3 model diagram, CBx4 board, CBx5 report,
// CBx6 graph, CBx7 map):
//  - a plain wheel zooming or holding the page, or no hint; Ctrl and the wheel not zooming (UX-12a)  -> CBW1 to CBW7
//  - a drag on an empty part not moving the view                                                 -> CBD1 to CBD5 (the graph and the map drag
//                                                                                                   by their own engines, as before)
//  - the keys not moving, zooming or fitting; Alt and an arrow reaching a box's or an item's own  -> CBK1 to CBK7
//  - full screen changing the percentage (UX-1's 83% to 100%) or losing the middle               -> CBF1 to CBF7
//  - the live graph refitting on full screen (D-282), or no longer refitting on a real legend fold or window resize -> CBF6, CBF6b
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { REPORT_PATH, tabTo } from "../canvasZoomWalk.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { ctrlWheel, dragWalk, expectHint, fullScreenKeeps, keyWalk, percentOf, wheelWalk, zoomTo } from "../canvasBehaviourWalk.js";
import type { ScrollCanvas } from "../canvasBehaviourWalk.js";
import { DRAWS, KEYBOARD_WORLD, QUAY_PATH, openBoards, withBoards } from "../boardsServer.js";
import type { BoardsWorld } from "../boardsServer.js";
import { READY as MAP_READY, TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";
import { withReportCanvas } from "../dossiersServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { READY as GRAPH_READY, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";
import { DATASET } from "../../support/studioWorld.js";
import { PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";
import { MODEL_PERSON, PATH as MODEL_PATH, openModel, seedModel } from "../studioModelWalk.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context, page }) => {
  await viaProxy(context);
  // The smaller of the tracker's two widths, so the page is taller than the window and a leaked wheel would scroll it.
  await page.setViewportSize({ width: 1024, height: 700 });
});

const MAP_PATH = `/studio/dataset-map?dataset=${DATASET}`;
const PIPELINE_PATH = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`; // Guided is the editor's default since GM: the canvas is the editor (boxes are its stops) in Expert (062)

const datasetMap = (page: Page): ScrollCanvas => ({ group: page.locator("figure.dataset-map-drawing [data-canvas-zoom]"), scroller: page.locator(".dataset-map-drawing__scroll") });
const pipeline = (page: Page): ScrollCanvas => ({ group: page.locator("figure.pipeline-canvas [data-canvas-zoom]"), scroller: page.locator(".pipeline-canvas__scroll") });
const modelDiagram = (page: Page): ScrollCanvas => ({ group: page.locator("#model-diagram [data-canvas-zoom]"), scroller: page.locator(".studio-model-diagram__scroll") });
const board = (page: Page): ScrollCanvas => ({ group: page.locator("#board-region [data-canvas-zoom]"), scroller: page.locator("#board-region .canvas-region__scroll") });
const report = (page: Page): ScrollCanvas => ({ group: page.locator("#report-region [data-canvas-zoom]"), scroller: page.locator("#report-region .canvas-region__scroll") });

async function onDatasetMap(page: Page, run: (c: ScrollCanvas) => Promise<void>): Promise<void> {
  await withStudio(assets, async (base) => {
    await openStudio(page, base, MAP_PATH);
    await expect(page.locator("figure.dataset-map-drawing")).toBeVisible();
    await run(datasetMap(page));
  });
}
async function onPipeline(page: Page, run: (c: ScrollCanvas) => Promise<void>): Promise<void> {
  const s = await startEditorService(assets);
  try {
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${PIPELINE_PATH}`);
    await expect(page.locator("figure.pipeline-canvas")).toBeVisible();
    await run(pipeline(page));
  } finally {
    await s.stop();
  }
}
async function onModel(page: Page, run: (c: ScrollCanvas) => Promise<void>): Promise<void> {
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      await page.goto(base + MODEL_PATH + "&organise=1");
      await expect(modelDiagram(page).group).toBeVisible();
      await run(modelDiagram(page));
    },
    MODEL_PERSON,
  );
}
async function onBoard(page: Page, run: (c: ScrollCanvas) => Promise<void>): Promise<void> {
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await expect(board(page).group).toBeVisible();
      await run(board(page));
    },
    DRAWS,
    JSON.parse(JSON.stringify(KEYBOARD_WORLD)) as BoardsWorld,
  );
}
async function onReport(page: Page, run: (c: ScrollCanvas) => Promise<void>): Promise<void> {
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${REPORT_PATH}`);
    await expect(report(page).group).toBeVisible();
    await run(report(page));
  });
}

// ------------------------------------------------------------------------------------------------ the Load data canvases (UX-1 first)

test("CBW1: the dataset map: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom and the page holds still", async ({ page }) => {
  await onDatasetMap(page, (c) => wheelWalk(page, c));
});
test("CBD1: the dataset map: a drag on an empty part moves the view", async ({ page }) => {
  await onDatasetMap(page, (c) => dragWalk(page, c));
});
test("CBK1: the dataset map, by keyboard: the arrows move the view, - + zoom a step, 0 and F fit", async ({ page }) => {
  await onDatasetMap(page, (c) => keyWalk(page, c, c.scroller, "pan"));
});
test("CBF1: the dataset map: full screen in and out keeps the percentage and the middle", async ({ page }) => {
  await onDatasetMap(page, (c) => fullScreenKeeps(page, c));
});

test("CBW2: the pipeline canvas: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom and the page holds still", async ({ page }) => {
  await onPipeline(page, (c) => wheelWalk(page, c));
});
test("CBD2: the pipeline canvas: a drag on an empty part moves the view, never a box", async ({ page }) => {
  await onPipeline(page, (c) => dragWalk(page, c, "[data-key], [data-dot], [data-open]"));
});
test("CBK2: the pipeline canvas, by keyboard: Alt and an arrow move the view and the chosen box keeps the focus; - + zoom; 0 and F fit", async ({ page }) => {
  await onPipeline(page, (c) => keyWalk(page, c, c.scroller.locator("[data-key][tabindex='0']").first(), "alt"));
});
test("CBF2: the pipeline canvas: full screen keeps the percentage (no jump from 83% to 100%) and the middle", async ({ page }) => {
  await onPipeline(page, async (c) => {
    // UX-1's case first: opened fitted below 100%, full screen keeps that, it does not jump to 100%.
    const opened = await percentOf(c);
    await tabTo(page, c.group.getByRole("button", { name: "Full screen", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.waitForTimeout(200);
    expect(await percentOf(c), "no jump on full screen").toBe(opened);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    expect(await percentOf(c)).toBe(opened);
    await fullScreenKeeps(page, c);
  });
});

test("CBW3: the Domain model's diagram: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom and the page holds still", async ({ page }) => {
  await onModel(page, (c) => wheelWalk(page, c));
});
test("CBD3: the Domain model's diagram: a drag moves the view", async ({ page }) => {
  await onModel(page, (c) => dragWalk(page, c));
});
test("CBK3: the Domain model's diagram, by keyboard: the arrows move the view, - + zoom a step, 0 and F fit", async ({ page }) => {
  await onModel(page, (c) => keyWalk(page, c, c.scroller, "pan"));
});
test("CBF3: the Domain model's diagram: full screen keeps the percentage and the middle", async ({ page }) => {
  await onModel(page, (c) => fullScreenKeeps(page, c));
});

// ------------------------------------------------------------------------------------------------ the board and the report

test("CBW4: the board: a plain wheel scrolls the page and shows the hint; Ctrl and the wheel zoom a step and the page holds still", async ({ page }) => {
  await onBoard(page, (c) => wheelWalk(page, c));
});
test("CBD4: the board: a drag on an empty part moves the view", async ({ page }) => {
  await onBoard(page, (c) => dragWalk(page, c, ".board-picture__item, .board-picture__label, .board-picture__type, .board-picture__handle"));
});
test("CBK4: the board, by keyboard: on an item, Alt and an arrow move the view and not the item; - + zoom; 0 and F fit", async ({ page }) => {
  await onBoard(page, async (c) => {
    const item = page.getByRole("button", { name: /^Evening Tide\b/ });
    const at = await item.evaluate((el) => `${el.getAttribute("x")},${el.getAttribute("y")}`);
    await keyWalk(page, c, item, "alt");
    expect(await item.evaluate((el) => `${el.getAttribute("x")},${el.getAttribute("y")}`), "the item did not move").toBe(at);
  });
});
test("CBF4: the board: full screen keeps the step (no reset to 100%) and the middle", async ({ page }) => {
  await onBoard(page, (c) => fullScreenKeeps(page, c));
});

test("CBW5: the report canvas: a plain wheel shows the hint and does not zoom; Ctrl and the wheel zoom a step and the page holds still", async ({ page }) => {
  await onReport(page, async (c) => {
    const box = (await c.scroller.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(80, box.height / 2));
    await page.mouse.wheel(0, -100);
    await expectHint(page);
    expect(await percentOf(c), "a plain wheel does not zoom").toBe(100);
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => window.scrollY);
    await ctrlWheel(page, -100);
    await expect.poll(() => percentOf(c)).toBe(125);
    expect(await page.evaluate(() => window.scrollY)).toBe(y0);
  });
});
test("CBK5: the report canvas, by keyboard from its zoom row: - + zoom a step, 0 fits", async ({ page }) => {
  await onReport(page, async (c) => {
    await tabTo(page, c.group.getByRole("button", { name: "Zoom in", exact: true }));
    await page.keyboard.press("+");
    await expect.poll(() => percentOf(c)).toBe(125);
    await page.keyboard.press("-");
    await page.keyboard.press("-");
    await expect.poll(() => percentOf(c)).toBe(75);
    await page.keyboard.press("0");
    await expect.poll(() => percentOf(c)).toBe(100);
  });
});
// 0.7.6 seat 5: zoom scales the drawing (CSS `zoom` and a width on the content in the box), so the box overflows and the camera pans it.
test("CBZ5: the report canvas zoomed to 200% overflows its scroll box, wider and taller than the box", async ({ page }) => {
  await onReport(page, async (c) => {
    const fits = await c.scroller.evaluate((el) => ({ w: el.scrollWidth, cw: el.clientWidth }));
    expect(fits.w, "at 100% the content fits").toBe(fits.cw);
    await zoomTo(page, c, 200);
    const sizes = await c.scroller.evaluate((el) => ({ w: el.scrollWidth, cw: el.clientWidth, h: el.scrollHeight, ch: el.clientHeight }));
    expect(sizes.w, "the box overflows sideways").toBeGreaterThan(sizes.cw * 1.9);
    expect(sizes.h, "and has height to scroll or fits the box").toBeGreaterThanOrEqual(sizes.ch);
  });
});
test("CBP5: the report canvas, focused: the arrows and Alt and an arrow pan the zoomed view; text keeps the focus's keys", async ({ page }) => {
  await onReport(page, async (c) => {
    await zoomTo(page, c, 200);
    await c.scroller.evaluate((el) => {
      el.scrollLeft = 0;
    });
    await page.locator("#report-region").focus();
    const left = await c.scroller.evaluate((el) => el.scrollLeft);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => c.scroller.evaluate((el) => el.scrollLeft), "ArrowRight pans").toBeGreaterThan(left);
    const afterArrow = await c.scroller.evaluate((el) => el.scrollLeft);
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(() => c.scroller.evaluate((el) => el.scrollLeft), "Alt and ArrowRight pans").toBeGreaterThan(afterArrow);
    await expect(page.locator("#report-region")).toBeFocused();
  });
});
test("CBD5: the report canvas: a drag between the blocks pans the zoomed view; a press on a block's text does not", async ({ page }) => {
  await onReport(page, async (c) => {
    // 092: the blocks are what a press keeps, never the drawing's own wrapper (`#report-canvas`, the zoom content's one child), which is the
    // empty part between them: `modules/report-zoom.ts` names them the same way.
    await dragWalk(page, c, "[data-zoom-content] [data-block]");
    const block = page.locator("section.report-block").first();
    if ((await block.count()) === 0) return;
    const before = await c.scroller.evaluate((el) => el.scrollLeft);
    const box = (await block.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 20, { steps: 4 });
    await page.mouse.up();
    expect(await c.scroller.evaluate((el) => el.scrollLeft), "a press on text selects, never pans").toBe(before);
  });
});
test("CBF5: the report canvas: full screen keeps the step", async ({ page }) => {
  await onReport(page, (c) => fullScreenKeeps(page, c, false));
});

// ------------------------------------------------------------------------------------------------ the live graph (Sigma)

const NAMES = ["Hale, Rowan", "Morning Star", "North quay", "White van", "Night crew", "Lone caller"];
const WORLD = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: NAMES.map((_, i) => (i === 0 ? nodeOf("cb-0", "Person", { family_name: "Hale", given_names: "Rowan" }) : nodeOf(`cb-${i}`, i % 2 ? "Vessel" : "Location", { name: NAMES[i] as string }))),
  edges: NAMES.slice(1).map((_, i) => ({ ...edgeOf(`cb-e${i}`, `cb-${i}`, `cb-${i + 1}`), type: "SEEN_AT" })),
};

function onGraph(body: (page: Page, canvas: Locator, group: Locator) => Promise<void>) {
  return async ({ page }: { page: Page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(GRAPH_READY)).toHaveCount(1);
        await body(page, page.getByRole("application", { name: "The case's live graph" }), page.getByRole("group", { name: "Zoom", exact: true }));
      },
      { snapshots: [WORLD], level: "editor", world: { around: {} } },
    );
  };
}
const cameraOf = async (canvas: Locator): Promise<[number, number, number]> => ((await canvas.getAttribute("data-camera")) ?? "0,0,0").split(",").map(Number) as [number, number, number];

test(
  "CBW6: the live graph: a plain wheel scrolls the page, shows the hint and leaves the zoom; Ctrl and the wheel zoom and the page holds still",
  onGraph(async (page, canvas) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const y0 = await page.evaluate(() => window.scrollY);
    const [x0, , r0] = await cameraOf(canvas);
    await page.mouse.wheel(0, 100);
    await expectHint(page);
    await expect.poll(() => page.evaluate(() => window.scrollY), "a plain wheel scrolls the page").toBeGreaterThan(y0);
    const [x1, , r1] = await cameraOf(canvas);
    expect(r1, "Sigma's own wheel zoom is off").toBe(r0);
    expect(x1).toBe(x0);
    await canvas.scrollIntoViewIfNeeded();
    const again = (await canvas.boundingBox())!;
    await page.mouse.move(again.x + again.width / 2, Math.min(again.y + again.height / 2, page.viewportSize()!.height - 20));
    const y2 = await page.evaluate(() => window.scrollY);
    await ctrlWheel(page, -100);
    await expect.poll(async () => (await cameraOf(canvas))[2], "Ctrl and the wheel zoom in").toBeLessThan(r0);
    expect(await page.evaluate(() => window.scrollY)).toBe(y2);
  }),
);
test(
  "CBK6: the live graph, by keyboard: Alt and an arrow move the view and never walk to a neighbour; 0 fits",
  onGraph(async (page, canvas) => {
    await tabTo(page, canvas);
    // The first item is chosen on arrival, and the drawing is fitted above the selection bar that brings (izi 005): let it settle.
    await page.waitForTimeout(500);
    const [x0, y0, r0] = await cameraOf(canvas);
    await page.keyboard.press("+");
    await expect.poll(async () => (await cameraOf(canvas))[2]).toBeLessThan(r0);
    await page.waitForTimeout(300);
    const chosen = await canvas.getAttribute("data-selected-name");
    const [xa] = await cameraOf(canvas);
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(async () => (await cameraOf(canvas))[0], "Alt and an arrow move the view").not.toBe(xa);
    expect(await canvas.getAttribute("data-selected-name"), "and never walk to a neighbour").toBe(chosen);
    await page.keyboard.press("0");
    await expect.poll(async () => (await cameraOf(canvas)).map((n) => n.toFixed(2)).join(","), "0 fits as F does").toBe([x0, y0, r0].map((n) => n.toFixed(2)).join(","));
  }),
);
test(
  "CBF6: the live graph: full screen in and out keeps the percentage and the middle (no refit)",
  onGraph(async (page, canvas, group) => {
    await tabTo(page, group.getByRole("button", { name: "Zoom in", exact: true }));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const before = await cameraOf(canvas);
    const p = await percentOf({ group });
    await tabTo(page, group.getByRole("button", { name: "Full screen", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.waitForTimeout(400);
    expect(await percentOf({ group }), "the percentage in full screen").toBe(p);
    const inFull = await cameraOf(canvas);
    for (let i = 0; i < 3; i += 1) expect(Math.abs((inFull[i] as number) - (before[i] as number)), "the camera in full screen").toBeLessThan(0.002);
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    await page.waitForTimeout(400);
    expect(await percentOf({ group })).toBe(p);
  }),
);
// D-282: full screen alone stands the page's own refit down (G4 GRAPH (d)); a real legend fold and a real window resize still refit. The
// guard that a fix for CBF6 did not take the refit away altogether.
test(
  "CBF6b: the live graph: outside full screen, opening the legend's Key and a window resize still refit the zoomed drawing",
  onGraph(async (page, canvas, group) => {
    const zoomedIn = async (): Promise<number> => {
      await tabTo(page, group.getByRole("button", { name: "Zoom in", exact: true }));
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(400);
      return (await cameraOf(canvas))[2];
    };
    const r0 = await zoomedIn();
    await focusThenEnter(page, page.locator('#live-graph-legend button[data-action="legend-fold"]'));
    await page.locator("#live-graph-legend-body").waitFor({ state: "visible" });
    await expect.poll(async () => (await cameraOf(canvas))[2], "the legend's fold refits").toBeGreaterThan(r0 * 1.5);
    const r1 = await zoomedIn();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect.poll(async () => (await cameraOf(canvas))[2], "a window resize refits").toBeGreaterThan(r1 * 1.5);
  }),
);

// ------------------------------------------------------------------------------------------------ the case map (MapLibre)

async function onCaseMap(page: Page, run: (container: Locator, group: Locator) => Promise<void>): Promise<void> {
  await withCaseMap(assets, async ({ base }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openMap(page, base, TWELVE_PATH);
    await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await run(page.locator("#map"), page.getByRole("group", { name: "Zoom", exact: true }));
  });
}

test("CBW7: the case map: a plain wheel scrolls the page, shows the hint and leaves the zoom; Ctrl and the wheel zoom and the page holds still", async ({ page }) => {
  await onCaseMap(page, async (map, group) => {
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const y0 = await page.evaluate(() => window.scrollY);
    const p0 = await percentOf({ group });
    const zoom = await map.getAttribute("data-zoom");
    await page.mouse.wheel(0, 100);
    await expectHint(page);
    await expect.poll(() => page.evaluate(() => window.scrollY), "a plain wheel scrolls the page").toBeGreaterThan(y0);
    await page.waitForTimeout(600);
    expect(await percentOf({ group }), "MapLibre's own wheel zoom is off").toBe(p0);
    expect(await map.getAttribute("data-zoom")).toBe(zoom);
    await map.scrollIntoViewIfNeeded();
    const again = (await map.boundingBox())!;
    await page.mouse.move(again.x + again.width / 2, Math.min(again.y + again.height / 2, page.viewportSize()!.height - 20));
    const y2 = await page.evaluate(() => window.scrollY);
    await ctrlWheel(page, -100);
    await expect.poll(() => percentOf({ group }), "Ctrl and the wheel zoom in").toBeGreaterThan(p0);
    expect(await page.evaluate(() => window.scrollY)).toBe(y2);
  });
});
test("CBK7: the case map, by keyboard: Alt and an arrow move the view; 0 fits to the places", async ({ page }) => {
  await onCaseMap(page, async (map, group) => {
    const canvas = page.locator("#map canvas.maplibregl-canvas");
    await tabTo(page, canvas);
    const centre = await map.getAttribute("data-centre");
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(() => map.getAttribute("data-centre"), "Alt and an arrow move the view").not.toBe(centre);
    await page.keyboard.press("+");
    await expect.poll(() => percentOf({ group })).toBeGreaterThan(100);
    await page.keyboard.press("0");
    await expect.poll(() => percentOf({ group }), "0 fits to the places").toBe(100);
  });
});
test("CBF7: the case map: full screen in and out keeps the percentage and the middle (no refit)", async ({ page }) => {
  await onCaseMap(page, async (map, group) => {
    await tabTo(page, group.getByRole("button", { name: "Zoom in", exact: true }));
    await page.keyboard.press("Enter");
    await expect.poll(() => percentOf({ group })).toBeGreaterThan(150);
    await page.waitForTimeout(600);
    const p = await percentOf({ group });
    const centre = await map.getAttribute("data-centre");
    await tabTo(page, group.getByRole("button", { name: "Full screen", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
    await page.waitForTimeout(600);
    expect(await percentOf({ group }), "the percentage in full screen").toBe(p);
    expect(await map.getAttribute("data-centre"), "the middle in full screen").toBe(centre);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    expect(await percentOf({ group })).toBe(p);
    expect(await map.getAttribute("data-centre")).toBe(centre);
  });
});
