// izi 014: the case map's turn and tilt controls are the prototype's small column of glyph buttons (turn left, turn right, north, 3D), not a
// ten-rem stack of word buttons that looks like an open menu over the map. Each keeps its spoken name.
//
// Which test fails if it is broken (rule 12): the camera's column wider than a small control -> CM1; a button that lost its spoken name -> CM2.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test(`CM1 at ${width}: the camera's turn and tilt column is narrow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withCaseMap(assets, async ({ base }) => {
      await openMap(page, base, TWELVE_PATH);
      const box = await page.locator(".case-map__controls").boundingBox();
      expect(box, "the camera's column").not.toBeNull();
      expect(box?.width ?? 999, "its width").toBeLessThanOrEqual(64);
    });
  });
}

test("CM2: each camera button keeps its spoken name", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, TWELVE_PATH);
    for (const name of ["Turn left", "Turn right", "North up, flat", "3D"]) {
      await expect(page.locator(".case-map__controls").getByRole("button", { name, exact: true })).toBeVisible();
    }
  });
});
