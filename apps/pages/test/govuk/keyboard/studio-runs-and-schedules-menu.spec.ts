// Load data › Runs and schedules, by keyboard, with scripts on (sol2 001; `CLAUDE.md` rule 13): the new ways in. Releases (the page that
// says no list is kept) reaches Publish and export by its link, and the One run leaf of the menu opens the choose-a-run list. No
// `.click()`: a control is reached by Tab and pressed. The same pages with scripts off are plain links, so nothing here needs a script.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openStudio, withStudio } from "../studioServer.js";
import { press, tabTo } from "../studioReleasesWalk.js";

const DATASET = "harbour-extract";
let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("Runs and schedules, the new leaves, by keyboard", () => {
  test("SK-S2a: Releases with none made says so, and its link reaches Publish and export by keyboard", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base, `/studio/releases?dataset=${DATASET}`);
      await expect(page.getByText(/No release has been exported from this dataset or brought into it yet/)).toBeVisible();
      await tabTo(page, page.getByRole("link", { name: "Publish and export", exact: true }).last());
      await page.keyboard.press("Enter");
      await page.waitForURL(`${base}/studio/publish-export?dataset=${DATASET}`);
      await expect(page.getByRole("heading", { name: "Export", exact: true })).toBeVisible();
    });
  });

  test("SK-S2b: the One run, and undoing it leaf of the menu is reached by Tab and opens the choose-a-run list", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base, `/studio/releases?dataset=${DATASET}`);
      const leaf = page.getByRole("navigation", { name: "Load data's pages" }).getByRole("link", { name: "One run, and undoing it" });
      await tabTo(page, leaf);
      await press(leaf);
      await page.waitForURL(`${base}/studio/runs?dataset=${DATASET}&view=run`);
      // This world deploys no pipeline, so there is no run to list: the leaf is the open one, and the by-day grid is not drawn.
      await expect(page.getByRole("navigation", { name: "Load data's pages" }).locator('[aria-current="page"]')).toHaveText("One run, and undoing it");
      await expect(page.getByText("By day")).toHaveCount(0);
    });
  });
});
