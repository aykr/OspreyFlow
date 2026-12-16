// The shared zoom and full-screen control with scripts switched off (scenario CZ6; ADR-152 invariant I4): the board's picture and the
// report are whole at 100% and no part of the control is offered, because every button of it needs a script.
import { test } from "@playwright/test";

import { REPORT_PATH, offWalk } from "../canvasZoomWalk.js";
import { DRAWS, KEYBOARD_WORLD, QUAY_PATH, openBoards, withBoards } from "../boardsServer.js";
import type { BoardsWorld } from "../boardsServer.js";
import { withReportCanvas } from "../dossiersServer.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("CZ6: with scripts off the board and the report are whole and no zoom control is offered", async ({ page }) => {
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await offWalk(page, page.locator("#board-region"));
    },
    DRAWS,
    JSON.parse(JSON.stringify(KEYBOARD_WORLD)) as BoardsWorld,
  );
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${REPORT_PATH}`);
    await offWalk(page, page.locator("#report-region"));
  });
});
