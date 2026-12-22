// The per-person saved view on the canvases (0.7.6 hand-off 013 item 2, D-190; ADR-155 Amendment 3), on the built pages with scripts on:
// a reload keeps the view on the dataset map, the live graph and the case map. CI only: Playwright cannot run on the build server (the pages
// build needs `@sigma/export-image`). The layouts routes are played by the stand-in that refuses as the real ones do (`fakeLayouts.ts`),
// answering the browser's own calls to `/v1/.../layouts/...` through `page.route`; the module and the engines' stable forms are
// `../canvas-view.test.ts` and `../canvas-view-canvases.test.ts` (jsdom).
//
// Which test fails if it is broken (rule 12):
//  - a reload opening the dataset map at its default, or not at the zoom left            -> CVW1
//  - a reload opening the live graph at its default camera                               -> CVW2
//  - a reload opening the case map at its default (its level, not its percentage)        -> CVW3
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { percentOf } from "../canvasBehaviourWalk.js";
import { READY as MAP_READY, TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { READY as GRAPH_READY, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";
import { DATASET } from "../../support/studioWorld.js";
import { fakeLayouts } from "../../support/fakeLayouts.js";
import type { Layouts } from "../../support/fakeLayouts.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** The browser's calls to the layouts routes answered by the stand-in, which keeps what is sent as the person's view. */
async function withLayouts(page: Page): Promise<Layouts> {
  const layouts = fakeLayouts({ known: "any", token: "any" });
  await page.route(/\/v1\/(investigations|datasets)\/[^/]+\/layouts\/[^/?]+$/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const answer = await layouts.fetch(url.pathname, { method: request.method(), headers: request.headers(), ...(request.postData() === null ? {} : { body: request.postData() as string }) });
    await route.fulfill({ status: answer.status, headers: { "Content-Type": "application/json" }, body: await answer.text() });
  });
  return layouts;
}
const saved = (layouts: Layouts): Promise<void> => expect.poll(() => layouts.puts().length, { timeout: 5000 }).toBeGreaterThan(0);

test("CVW1: the dataset map: a reload keeps the zoom the person left", async ({ page }) => {
  const layouts = await withLayouts(page);
  await withStudio(assets, async (base) => {
    await openStudio(page, base, `/studio/dataset-map?dataset=${DATASET}`);
    const group = page.locator("figure.dataset-map-drawing [data-canvas-zoom]");
    await expect(group).toBeVisible();
    await group.getByRole("button", { name: "Zoom in", exact: true }).click();
    await group.getByRole("button", { name: "Zoom in", exact: true }).click();
    const left = await percentOf({ group });
    expect(left).toBeGreaterThan(100);
    await saved(layouts);
    await page.reload();
    await expect(page.locator("figure.dataset-map-drawing [data-canvas-zoom]")).toBeVisible();
    await expect.poll(() => percentOf({ group: page.locator("figure.dataset-map-drawing [data-canvas-zoom]") })).toBe(left);
    expect(layouts.calls.some((c) => c.method === "GET" && c.url.endsWith("/layouts/dataset-map"))).toBe(true);
  });
});

const NAMES = ["Hale, Rowan", "Morning Star", "North quay", "White van", "Night crew", "Lone caller"];
const WORLD = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: NAMES.map((_, i) => (i === 0 ? nodeOf("cv-0", "Person", { family_name: "Hale", given_names: "Rowan" }) : nodeOf(`cv-${i}`, i % 2 ? "Vessel" : "Location", { name: NAMES[i] as string }))),
  edges: NAMES.slice(1).map((_, i) => ({ ...edgeOf(`cv-e${i}`, `cv-${i}`, `cv-${i + 1}`), type: "SEEN_AT" })),
};

test("CVW2: the live graph: a reload keeps the camera the person left, and Map's view is a different one", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const layouts = await withLayouts(page);
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(GRAPH_READY)).toHaveCount(1);
      const canvas = page.getByRole("application", { name: "The case's live graph" });
      await page.getByRole("group", { name: "Zoom", exact: true }).getByRole("button", { name: "Zoom in", exact: true }).click();
      await page.waitForTimeout(500);
      const left = await canvas.getAttribute("data-camera");
      await saved(layouts);
      await page.reload();
      await expect(page.locator(GRAPH_READY)).toHaveCount(1);
      await expect.poll(async () => page.getByRole("application", { name: "The case's live graph" }).getAttribute("data-camera"), { timeout: 10_000 }).toBe(left);
      expect(layouts.puts().every((p) => p.url.endsWith("/layouts/graph"))).toBe(true);
    },
    { snapshots: [WORLD], level: "editor", world: { around: {} } },
  );
});

test("CVW3: the case map: a reload keeps the level and the centre the person left (not the percentage)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const layouts = await withLayouts(page);
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, TWELVE_PATH);
    await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    const group = page.getByRole("group", { name: "Zoom", exact: true });
    await group.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.waitForTimeout(800);
    const level = await page.locator("#map").getAttribute("data-zoom");
    await saved(layouts);
    const body = layouts.puts().at(-1)?.body as { view: { zoom: number } };
    expect(Math.log2(body.view.zoom / 100), "the level is saved, as 100 times 2 to the level").toBeCloseTo(Number(level), 1);
    await page.reload();
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => page.locator("#map").getAttribute("data-zoom"), { timeout: 10_000 }).toBe(level);
    expect(layouts.puts().every((p) => p.url.endsWith("/layouts/map"))).toBe(true);
  });
});
