// The case map's summary line and key (izi 027, from the integrator's trial of 017): the summary line can be read, the key covers no place,
// and the key goes with the pins. Which test fails if it is broken (rule 12):
//  - the zoom row drawn over the summary line, at 1440 or 1024, normal or full screen                              -> ML1
//  - the fit's padding leaving a place under the key's corner at 1024 in full screen                               -> ML2
//  - the key's text larger than 16 px                                                                              -> ML3
//  - the key still drawn when the Places layer is switched off                                                     -> ML4
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { READY, TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const DRAWN = '#map[data-layers-state="ready"]';

async function drawn(page: Page, base: string, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await openMap(page, base, TWELVE_PATH);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
}

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error("no box");
  return b;
};
const overlap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const width of [1440, 1024]) {
  test(`ML1 at ${width}: the summary line is clear of the zoom row, normal and in full screen`, async ({ page }) => {
    await withCaseMap(assets, async ({ base }) => {
      await drawn(page, base, width);
      const summary = page.locator("#case-map-summary");
      const zoom = page.locator(".case-map__canvas-zoom");
      expect(overlap(await box(summary), await box(zoom))).toBe(false);
      await page.getByRole("button", { name: "Full screen" }).click();
      await expect(page.locator("html[data-canvas-full]")).toHaveCount(1);
      expect(overlap(await box(summary), await box(zoom))).toBe(false);
    });
  });
}

test("ML2 at 1024 in full screen: the fit leaves the key's corner clear of the places", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base, 1024);
    await page.getByRole("button", { name: "Full screen" }).click();
    await expect(page.locator("html[data-canvas-full]")).toHaveCount(1);
    await page.getByRole("button", { name: "Fit" }).first().click();
    const pad = await page.locator("#map").getAttribute("data-fit-padding");
    expect(pad, "the page reports the padding it fitted with").not.toBeNull();
    const [top, left, bottom] = (pad ?? "").split(",").map(Number) as [number, number, number];
    const map = await box(page.locator("#map"));
    const key = await box(page.locator(".case-map__legend"));
    // A place's name hangs centred under its pin (text-anchor top), up to 120 px wide: a pin fitted just right of the key puts half its name
    // (60 px) under it, so the left room is the key's edge plus that half name; the names hang below the pins, so the bottom keeps room for them.
    const HALF_NAME = 60;
    const clearLeft = left >= key.x + key.width - map.x + HALF_NAME;
    const clearTop = top >= key.y + key.height - map.y;
    expect(clearLeft || clearTop, `padding top ${top}, left ${left}; key ends ${key.x + key.width - map.x} across, ${key.y + key.height - map.y} down`).toBe(true);
    expect(bottom, "room under the lowest pins for their names").toBeGreaterThanOrEqual(56);
  });
});

test("ML3: the key's text is 16 px", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base, 1440);
    const size = await page.locator(".case-map__legend li").first().evaluate((el) => getComputedStyle(el).fontSize);
    expect(size).toBe("16px");
  });
});

test("ML4: with the Places layer off the key goes, and comes back with it on", async ({ page }) => {
  await withCaseMap(assets, async ({ base }) => {
    await drawn(page, base, 1440);
    const places = page.locator('#case-map-side input[name="layer"][value="places"]');
    await expect(page.locator(".case-map__legend")).toBeVisible();
    await places.evaluate((el: HTMLInputElement) => el.click());
    await expect(page.locator(".case-map__legend")).toBeHidden();
    await places.evaluate((el: HTMLInputElement) => el.click());
    await expect(page.locator(".case-map__legend")).toBeVisible();
  });
});
