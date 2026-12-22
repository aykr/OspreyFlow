// Hand-off 015 (batch 5), as a browser draws it, with the pack's stylesheet and the fake Conduit (rule 14: no dev stack).
//   B5-2  p59: the dataset map's filter is folded and follows the map closely, "Add a pipeline" is whole
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { MAP_PERSON, openMap } from "../studioDatasetMapWalk.js";
import { withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
  test("B5-2 (" + width + "): the dataset map opens as a map, its filter folded, 'Add a pipeline' whole", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await withStudio(
      assets,
      async (base) => {
        await openMap(page, base);
        const filter = page.getByLabel("Show the pipelines whose name holds");
        await expect(filter, "the filter box is folded away until asked for").toBeHidden();
        // The map leads and the filter's closed bar follows it (dfl 001, p59: the prototype's map first), so the drawing is above the bar and
        // the bar is not pushed far below the map's column. (Before dfl 005 this asserted the old order and passed by a negative gap.)
        const bar = await page.locator("details.app-filters").boundingBox();
        // Draft v9.1 (hand-off 080): the map, then the run order and its Detail panel (`.dataset-map-below`), then the bar.
        const column = await page.locator(".dataset-map-below").boundingBox();
        const figure = await page.locator("figure.dataset-map-drawing").boundingBox();
        expect(bar, "the filter bar is drawn").not.toBeNull();
        expect((figure?.y ?? 0) + (figure?.height ?? 0), "the drawing comes before the filter bar").toBeLessThanOrEqual(bar?.y ?? 0);
        expect((bar?.y ?? 0) - ((column?.y ?? 0) + (column?.height ?? 0)), "the bar follows the map and its panel closely").toBeLessThan(60);
        const add = await page.getByRole("link", { name: "Add a pipeline" }).first().boundingBox();
        expect(add, "Add a pipeline is on the page").not.toBeNull();
        expect((add?.x ?? 0) + (add?.width ?? 0), "Add a pipeline is not cut at the side").toBeLessThanOrEqual(width);
      },
      MAP_PERSON,
    );
  });
}
