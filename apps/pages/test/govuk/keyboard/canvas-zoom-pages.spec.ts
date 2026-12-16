// The shared zoom and full-screen control on the drawing board and the report canvas, by keyboard with scripts on (ADR-155 decision 6;
// scenarios CZ1 to CZ5; `CLAUDE.md` rule 13). The walks are `../canvasZoomWalk.ts`'s; `../scripts-off/canvas-zoom-pages.spec.ts` is CZ6.
import { expect, test } from "@playwright/test";

import { REPORT_PATH, fullScreenWalk, tabTo, zoomWalk } from "../canvasZoomWalk.js";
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

const world = (): BoardsWorld => JSON.parse(JSON.stringify(KEYBOARD_WORLD)) as BoardsWorld;

test("CZ1: the board's zoom is -, the percentage, +, fit and full screen, worked by Tab and Enter, and the picture follows", async ({ page }) => {
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await zoomWalk(page, () => page.locator("svg.board-picture").getAttribute("width"), { up: "125%", down: "75%" });
    },
    DRAWS,
    world(),
  );
});

test("CZ2: the board's full screen, by keyboard, keeps the marking, has no side column, and Esc leaves with the focus on the board", async ({ page }) => {
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await fullScreenWalk(page, page.locator("#board-region"));
    },
    DRAWS,
    world(),
  );
});

test("CZ3: the report canvas's zoom is the same control, and the report's text follows", async ({ page }) => {
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${REPORT_PATH}`);
    await zoomWalk(page, () => page.locator("[data-zoom-content]").getAttribute("data-zoom"), { up: "125", down: "75" });
  });
});

test("CZ4: the report canvas's full screen, by keyboard, keeps the marking, and Esc leaves with the focus on the report", async ({ page }) => {
  await withReportCanvas(assets, async (base) => {
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}${REPORT_PATH}`);
    await fullScreenWalk(page, page.locator("#report-region"));
  });
});

test("CZ5: Esc on the board clears a started link first and leaves full screen only on the second press", async ({ page }) => {
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await tabTo(page, page.getByRole("group", { name: "Zoom", exact: true }).getByRole("button", { name: "Full screen", exact: true }));
      await page.keyboard.press("Enter");
      await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
      // The shared frame keeps the control one row and its own width in full screen: no bar runs the window's width (hand-off 010).
      const bar = await page.getByRole("group", { name: "Zoom", exact: true }).boundingBox();
      expect(bar?.width ?? 9999, "the zoom control is not a full-width bar").toBeLessThan(400);
      const item = page.getByRole("button", { name: /^Evening Tide\b/ });
      await tabTo(page, item);
      await page.keyboard.press("Enter");
      await expect(item).toHaveClass(/board-picture__item--from/);
      await page.keyboard.press("Escape");
      await expect(item).not.toHaveClass(/board-picture__item--from/);
      await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
      await page.keyboard.press("Escape");
      await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
    },
    DRAWS,
    world(),
  );
});
