// izi 007, p29 minors (13 December 2026): the case map's first screen as the frozen prototype's map: the timeline's strip starts on the first
// screen under the map, and the skip link to the table of places is not drawn as loose text until the keyboard reaches it.
// Which test fails if it is broken (rule 12): the map tall enough to push the dock below the window -> CF1 (1440x900 and 1024x900);
// the skip link seen without focus, or not seen once focused -> CF2.
import { expect, test } from "@playwright/test";

import { TWELVE_PATH, withCaseMap } from "./caseMapServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const [w, h] of [[1440, 900], [1024, 900]] as const) {
  test("CF1 at " + w + ": the timeline strip starts inside the window under the map", async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withCaseMap(assets, async ({ base }) => {
      await openMap(page, base, TWELVE_PATH);
      const strip = (await page.locator("#case-map-strip").boundingBox()) as { y: number };
      expect(strip.y, "the strip's top is on the first screen, with room for its first line").toBeLessThanOrEqual(h - 40);
    });
  });
}

test("CF2: the skip link is not drawn until the keyboard reaches it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, TWELVE_PATH);
    const skip = page.locator("#case-map-skip");
    const place = page.locator(".case-map__skip");
    expect((await place.boundingBox())?.width ?? 0, "drawn without focus").toBeLessThanOrEqual(2);
    await skip.focus();
    expect((await place.boundingBox())?.width ?? 0, "drawn with focus").toBeGreaterThan(40);
  });
});
