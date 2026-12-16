// dfl 005 (trial 90, leaf03 against the prototype's s:mappings:3), as a browser draws it, with the pack's stylesheet and the fake Conduit
// (rule 14: no dev stack).
//   MP1  the Detail panel sits beside the map at 1440, its top in the first screen, and stacks under the map at 1024
//   MP2  the filter, opened, is one labelled row: its label over a text box with its button beside it, as GOV.UK's search does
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

const PANEL = "aside.dataset-map-panel";
const FIGURE = "figure.dataset-map-drawing";

test("MP1 (1440): the Detail panel is beside the map, its top level with the map's and in the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base) => {
      await openMap(page, base);
      const figure = await page.locator(FIGURE).boundingBox();
      const panel = await page.locator(PANEL).boundingBox();
      expect(figure, "the map is drawn").not.toBeNull();
      expect(panel, "the panel is drawn").not.toBeNull();
      if (figure === null || panel === null) return;
      expect(panel.x, "the panel starts right of the map").toBeGreaterThanOrEqual(figure.x + figure.width - 1);
      expect(Math.abs(panel.y - figure.y), "the panel's top is level with the map's").toBeLessThan(40);
      expect(panel.x + panel.width, "the panel is not cut at the side").toBeLessThanOrEqual(1440);
      const top = await page.evaluate((sel) => (document.querySelector(sel)?.getBoundingClientRect().top ?? 0) + window.scrollY, PANEL);
      expect(top, "the panel starts in the first screen, not below the fold").toBeLessThan(900);
    },
    MAP_PERSON,
  );
});

test("MP1 (1024): the Detail panel stacks under the map, at its left edge", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await withStudio(
    assets,
    async (base) => {
      await openMap(page, base);
      const figure = await page.locator(FIGURE).boundingBox();
      const panel = await page.locator(PANEL).boundingBox();
      if (figure === null || panel === null) throw new Error("the map and its panel are drawn");
      expect(panel.y, "the panel is under the map").toBeGreaterThanOrEqual(figure.y + figure.height - 1);
      expect(Math.abs(panel.x - figure.x), "at the map's left edge").toBeLessThan(4);
      expect(panel.x + panel.width, "the panel is not cut at the side").toBeLessThanOrEqual(1024);
    },
    MAP_PERSON,
  );
});

for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
  test("MP2 (" + width + "): the filter, opened, is one labelled row: the label over the box, the button beside the box", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await withStudio(
      assets,
      async (base) => {
        await openMap(page, base);
        await page.locator("#dataset-map-filters > summary").click();
        const input = await page.getByLabel("Show the pipelines whose name holds").boundingBox();
        const button = await page.getByRole("button", { name: "Filter the pipelines" }).boundingBox();
        const label = await page.locator('label[for="map-filter"]').boundingBox();
        if (input === null || button === null || label === null) throw new Error("the filter's label, box and button are drawn");
        expect(button.x, "the button is beside the box").toBeGreaterThanOrEqual(input.x + input.width);
        expect(button.x - (input.x + input.width), "close beside it").toBeLessThan(32);
        // One row: the box and the button share a line (their bottoms within a few pixels: GOV.UK's button carries its shadow under it).
        expect(Math.abs(input.y + input.height - (button.y + button.height)), "the box and the button on one row").toBeLessThan(6);
        expect(label.y + label.height, "the label is over the row").toBeLessThanOrEqual(input.y + 1);
      },
      MAP_PERSON,
    );
  });
}
