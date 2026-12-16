// izi 004 (13 December 2026): the case map opens with the site plan on and framed on the site, and a person's choice to switch it off is
// remembered. A fresh browser (no map chosen) on a case with a pinned plan sees the layer drawn and the camera on the site; switching it off
// by keyboard sticks across a reload (the same choice cookie as Choose a map, through the route that page already posts to); a case with no
// pinned plan is as it was; the switch has its spoken name.
//
// Which test fails if it is broken (rule 12):
//  - the layer off at first for a browser with no choice, or the camera on the places, not the site, when the plan is on         -> SD1
//  - switching the plan off not remembered (the next visit draws it again), or switching it on again not remembered              -> SD2
//  - a case with no pinned plan given a layer, or its framing changed                                                           -> SD3
//  - the switch not a checkbox named "Site plan", reached and worked by the keyboard                                           -> SD2, SD4
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { CASE, READY, TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";
import type { SiteFixture } from "../caseMapConduit.js";

const DRAWN = '#map[data-layers-state="ready"]';
// A small site at the ring's centre (the depots' ring spans 0.024 by 0.012 degrees), so framing on the site is a closer view than framing the places.
const CENTRE = { lat: 51.43025, lon: -1.14905 };
const D = 0.0015;
const POINTS = [
  { px: 0, py: 0, lon: CENTRE.lon - D, lat: CENTRE.lat + D },
  { px: 600, py: 0, lon: CENTRE.lon + D, lat: CENTRE.lat + D },
  { px: 600, py: 320, lon: CENTRE.lon + D, lat: CENTRE.lat - D },
  { px: 0, py: 320, lon: CENTRE.lon - D, lat: CENTRE.lat - D },
];
const FENWICK: SiteFixture = { id: "s-fenwick", caseId: CASE, label: "Fenwick Moor Prison", marking: "OFFICIAL", points: POINTS };

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const attr = (page: Page, name: string): Promise<string | null> => page.locator("#map").getAttribute(name);
const zoomOf = async (page: Page): Promise<number> => Number(await attr(page, "data-zoom"));
/** The choice the page's cookie holds (its first part; the rest is a digest of the person), read through the context since the cookie is not the page's to read. */
async function choiceOf(page: Page): Promise<string | undefined> {
  const cookie = (await page.context().cookies()).find((c) => c.name === "ofx-map");
  return cookie?.value.split(".")[0];
}
async function ready(page: Page, base: string): Promise<void> {
  await openMap(page, base, TWELVE_PATH);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
}
async function tabTo(page: Page, selector: string): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < 150; i += 1) {
    await page.keyboard.press("Tab");
    if (await page.locator(selector).first().evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("Tab never reached " + selector);
}

test("SD1: a fresh browser sees the plan drawn and the camera on the site, not on the places around it", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await ready(page, base);
      await expect(page.locator("#map")).toHaveAttribute("data-site-plan", "on");
      await expect.poll(async () => ((await attr(page, "data-shown-layers")) ?? "").split(",")).toContain("siteplan");
      const [lng, lat] = ((await attr(page, "data-centre")) ?? "").split(",").map(Number) as [number, number];
      expect(Math.abs(lng - CENTRE.lon), "centred on the site (longitude)").toBeLessThan(D);
      expect(Math.abs(lat - CENTRE.lat), "centred on the site (latitude)").toBeLessThan(D);
      // The site is 0.003 degrees across, the places' ring eight times that: only a camera on the site is this close.
      expect(await zoomOf(page), "zoom on the site").toBeGreaterThanOrEqual(15);
    },
    { sites: [FENWICK] },
  );
});

test("SD2: by keyboard the switch takes the plan away and the next visit finds it away; Space again brings it back, and that is remembered too", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await ready(page, base);
      await tabTo(page, '#case-map-tabs a[data-tab="layers"]');
      await page.keyboard.press("Enter");
      const sw = page.getByRole("checkbox", { name: /Site plan/ });
      await expect(sw).toBeChecked();
      await tabTo(page, '#case-map-side input[value="siteplan"]');
      await page.keyboard.press("Space");
      await expect.poll(() => choiceOf(page), "the choice's own route set the cookie").toBe("streets");
      await ready(page, base);
      await expect(page.locator("#map")).toHaveAttribute("data-site-plan", "off");
      await expect.poll(async () => ((await attr(page, "data-shown-layers")) ?? "").split(",")).not.toContain("siteplan");
      await tabTo(page, '#case-map-tabs a[data-tab="layers"]');
      await page.keyboard.press("Enter");
      await tabTo(page, '#case-map-side input[value="siteplan"]');
      await page.keyboard.press("Space");
      await expect.poll(() => choiceOf(page), "and again").toBe("site");
      await ready(page, base);
      await expect(page.locator("#map")).toHaveAttribute("data-site-plan", "on");
    },
    { sites: [FENWICK] },
  );
});

test("SD3: a case with no pinned plan has no layer and no site framing", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await ready(page, base);
      await expect(page.locator("#map")).toHaveAttribute("data-site-plan", "none");
      await expect(page.locator('#case-map-side input[value="siteplan"]')).toHaveCount(0);
      expect(await zoomOf(page), "the places' own framing, wider than the site's").toBeLessThan(15);
    },
    {},
  );
});

test("SD4: the switch is a checkbox named Site plan, in the Layers pane, with its label for a screen reader", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await openMap(page, base, `${TWELVE_PATH}&tab=layers`);
      await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
      await expect(page.getByRole("checkbox", { name: /Site plan/ })).toBeVisible();
    },
    { sites: [FENWICK] },
  );
});

// Not a check: with IZI004_SHOTS naming a folder, the map as a fresh browser sees it, for the prototype check.
const SHOTS = process.env.IZI004_SHOTS;
for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test("SD5 at " + w + ": the pictures for the prototype check (only when IZI004_SHOTS names a folder)", async ({ page }) => {
    test.skip(!SHOTS, "no folder named");
    await page.setViewportSize({ width: w, height: h });
    const styled = await buildPackedAssets();
    await withCaseMap(styled, async ({ base }) => {
      await ready(page, base);
      await page.waitForTimeout(800);
      await page.screenshot({ path: SHOTS + "/product_map_siteplan_" + w + ".png" });
    }, { sites: [FENWICK] });
  });
}
