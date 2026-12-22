// izi 003 (13 December 2026): the case map's dock draws what the graph's does: Speed as v9's drop-down of five (D-294, hand-off 101, in place of REQ-006's joined radios),
// Play with its triangle for the eye, the summary "N dated events · range", the strip as wide as the map. Same rules (`timeline-dock.css`,
// `themes/govuk/pages.css`); the map's markup differs (a div around the radios macro), so it has its own proof.
//
// Which test fails if it is broken (rule 12):
//  - the map's Speed not one drop-down on the row (D-294)                                                                    -> MD1
//  - Play without its triangle, or the triangle in its name                                                                  -> MD1
//  - the dock's summary not "Timeline" then "N dated events · range"                                                          -> MD2
//  - the dock narrower or wider than the map under which it sits                                                              -> MD3
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.describe.configure({ mode: "serial" });

const KEY = "ospreyflow.map-side-column";
const DRAWN = '#map[data-layers-state="ready"]';
const EVENTS: [string, number][] = [
  ["2026-03-08", 3],
  ["2026-03-10", 5],
  ["2026-03-12", 1],
  ["2026-03-15", 4],
];

async function drawn(page: Page, base: string, path = TWELVE_PATH): Promise<void> {
  await openMap(page, base, path);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator("#case-map-strip rect[data-day]").first()).toBeAttached();
}

const KEY_EVENTS: [string, number][] = [["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1], ["2026-03-15", 4]];
const SHOTS = process.env.IZI003_SHOTS;
async function drawnWithPlay(page: Page, base: string): Promise<void> {
  await openMap(page, base, TWELVE_PATH);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator("#case-map-strip rect[data-day]").first()).toBeAttached();
  // D-296 (07:14, v9's map): open as the page arrives; opened here only if a kept choice folded it.
  if ((await page.locator("#case-map-strip-fold").getAttribute("open")) === null) await page.locator("#case-map-strip-fold > summary").click();
  await expect(page.locator('#case-map-strip button[data-action="map-play"]')).toBeVisible();
}
for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test("MD1 at " + w + ": the map's Speed is one drop-down and Play has its triangle, its name staying Play", async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withCaseMap(assets, async ({ base }) => {
      await drawnWithPlay(page, base);
      // D-294 (hand-off 101): v9's drop-down, five choices, one line.
      const speed = page.locator("#case-map-strip .timeline-dock__speed select");
      await expect(speed.locator("option")).toHaveCount(5);
      const a = (await speed.boundingBox())!;
      expect(a.height, "the row's height").toBeLessThanOrEqual(40);
      expect(a.width, "a drop-down, not a row").toBeLessThanOrEqual(80);
      const play = page.getByRole("button", { name: "Play", exact: true });
      expect(await play.evaluate((el) => getComputedStyle(el, "::before").content)).toContain("\u25B6");
      if (SHOTS) {
        await page.locator("#case-map-strip").scrollIntoViewIfNeeded();
        await page.screenshot({ path: SHOTS + "/product_map_dock_" + w + ".png" });
        await page.locator("#case-map-strip").screenshot({ path: SHOTS + "/product_map_dock_alone_" + w + ".png" });
      }
    }, { eventsByDay: KEY_EVENTS });
  });
}

test("MD2: the map dock's line is Timeline, then N dated events at places on the map · range (073, v9)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await drawnWithPlay(page, base);
    await expect(page.locator("#case-map-strip > details > summary, #case-map-strip summary").first()).toHaveText(/^\s*Timeline\s+\d+ dated events? at places on the map · .+ to .+/);
  }, { eventsByDay: KEY_EVENTS });
});

test("MD3: the dock runs the whole width of the map's layout, no wider, so its edges are the layout's own", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await drawnWithPlay(page, base);
    const strip = (await page.locator("#case-map-strip").boundingBox())!;
    const layout = (await page.locator("#case-map-layout").boundingBox())!;
    expect(Math.abs(strip.x - layout.x), "left edges").toBeLessThanOrEqual(2);
    expect(Math.abs(strip.x + strip.width - (layout.x + layout.width)), "right edges").toBeLessThanOrEqual(2);
  }, { eventsByDay: KEY_EVENTS });
});
