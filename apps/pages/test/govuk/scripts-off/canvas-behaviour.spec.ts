// One canvas behaviour on every canvas, with scripts switched off (0.7.6 UX01; ADR-155 decision 5, a scripts-off route): nothing of the
// shared camera is claimed or applied. The drawing is the server's, whole, in a box the browser scrolls natively (no window-height hold, no
// keys said in the canvas's description, no zoom row). CI only, as `../keyboard/canvas-behaviour.spec.ts`.
//
// Which test fails if it is broken (rule 12): the camera's box hold, drag hand or keys' words drawn by the server (they would promise what
// only the script does), or the drawing not scrollable by the browser itself -> CBO1, CBO2.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DRAWS, KEYBOARD_WORLD, QUAY_PATH, openBoards, withBoards } from "../boardsServer.js";
import type { BoardsWorld } from "../boardsServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET } from "../../support/studioWorld.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

async function nothingClaimed(page: Page, scroller: string): Promise<void> {
  const box = page.locator(scroller);
  await expect(box).toBeVisible();
  await expect(page.locator("[data-canvas-scroll], [data-canvas-drag]")).toHaveCount(0);
  await expect(page.locator('[id^="canvas-keys-"]')).toHaveCount(0);
  expect(await box.getAttribute("aria-describedby")).toBeNull();
  // The browser scrolls the box itself: its own overflow, from the page's stylesheets.
  expect(await box.evaluate((el) => getComputedStyle(el).overflowX)).toMatch(/auto|scroll/);
}

test("CBO1: with scripts off the dataset map is the server's drawing in a box the browser scrolls, and nothing of the camera is claimed", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await withStudio(assets, async (base) => {
    await openStudio(page, base, `/studio/dataset-map?dataset=${DATASET}`);
    await nothingClaimed(page, ".dataset-map-drawing__scroll");
  });
});

test("CBO2: with scripts off the board is the same", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await nothingClaimed(page, "#board-region .canvas-region__scroll");
    },
    DRAWS,
    JSON.parse(JSON.stringify(KEYBOARD_WORLD)) as BoardsWorld,
  );
});
