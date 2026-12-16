// Reports › the report canvas as blocks, by keyboard (0.7.5 group 6; `CLAUDE.md` rule 13): a block placed and resized with the arrow keys
// (scripts on: the block is focused, an arrow moves it, Shift and an arrow resizes it, and the same block holds the focus when the
// server draws the page again), and by its Place and size form (scripts off, and with scripts too). Against the owner's seed: "Wing F
// visits", a draft of two blocks (`../reportsSeed.ts`). No `page.mouse`, no `.click()`: Tab, arrows, typing and Enter only.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { withReportCanvas } from "../dossiersServer.js";
import { buildPackedAssets, buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { reportsSeed } from "../reportsSeed.js";
import { CASE } from "../dossiersConduit.js";

let assets: Assets;
// The pointer test measures the page as a deployment draws it (the pack's stylesheet places the blocks on the grid).
let packed: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
  packed = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WING = `/reports/canvas?case=${CASE}&report=r-wing&edit=1`;

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

const placeLines = (page: Page): Locator => page.locator("main .report-place-line");

test.describe("the report canvas as blocks with scripts", () => {
  test("RCB1: a focused block is moved with the arrow keys and resized with Shift and the arrows, and holds the focus after each", async ({ page }) => {
    await withReportCanvas(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${WING}`);
      // The editing script ran: the blocks are on the grid, and its hint is said.
      await expect(page.locator("#report-canvas")).toHaveAttribute("data-canvas", "on");
      await expect(page.locator("#report-canvas-hint")).toBeVisible();
      const week = page.locator('section.report-block[data-block="b-vweek"]');
      await tabTo(page, week);
      const line = (): Locator => page.locator('section.report-block[data-block="b-vweek"] .report-place-line');
      // Each key is sent and the page drawn again before the next: wait for the server's word each time.
      const step = async (keys: string, said: string): Promise<void> => {
        await page.keyboard.press(keys);
        await expect(line()).toHaveText(said);
        await expect(page.locator('section.report-block[data-block="b-vweek"]')).toBeFocused();
      };
      await step("ArrowRight", "Column 1, row 0; 6 wide, 4 high");
      await expect(page.getByText("The block is placed.")).toBeVisible();
      await step("ArrowDown", "Column 1, row 1; 6 wide, 4 high");
      await step("Shift+ArrowRight", "Column 1, row 1; 7 wide, 4 high");
      await step("Shift+ArrowDown", "Column 1, row 1; 7 wide, 5 high");
      await step("ArrowLeft", "Column 0, row 1; 7 wide, 5 high");
      // A move past the grid's left edge is not sent: the page is not drawn again and the column stays 0.
      await page.keyboard.press("ArrowLeft");
      await expect(line()).toHaveText("Column 0, row 1; 7 wide, 5 high");
      await expect(page.locator('section.report-block[data-block="b-vweek"]')).toBeFocused();
    }, "alex", reportsSeed());
  });
});

test.describe("the report canvas as blocks, by pointer", () => {
  // The pointer's gesture is not a keyboard path (RCB1 is that); it is proved here to fill and send the same form, snapped to the grid.
  test("RCB4: a block dragged by its heading, and resized by its corner, snaps to the grid and is sent as the Place and size form", async ({ page }) => {
    await withReportCanvas(packed, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}${WING}`);
      await expect(page.locator("#report-canvas")).toHaveAttribute("data-canvas", "on");
      const block = page.locator('section.report-block[data-block="b-vweek"]');
      // The zoom control's row (ADR-155 decision 6) puts the canvas lower: the heading is brought to the top of the window first, so the
      // gesture's three rows down stay inside it (a pointer moved past the window's edge is not a gesture a reader makes).
      await block.locator("h2").evaluate((h) => h.scrollIntoView({ block: "start" }));
      const canvas = await page.locator("#report-canvas").boundingBox();
      const head = await block.locator("h2").boundingBox();
      if (!canvas || !head) throw new Error("the canvas is not drawn");
      const unit = canvas.width / 12;
      await page.mouse.move(head.x + 10, head.y + 10);
      await page.mouse.down();
      await page.mouse.move(head.x + 10 + unit * 2, head.y + 10 + 60 * 3, { steps: 4 });
      await page.mouse.up();
      await expect(page.getByText("The block is placed.")).toBeVisible();
      const line = page.locator('section.report-block[data-block="b-vweek"] .report-place-line');
      await expect(line).toHaveText("Column 2, row 3; 6 wide, 4 high");
      const corner = page.locator('section.report-block[data-block="b-vweek"] .report-resize');
      await corner.scrollIntoViewIfNeeded();
      const edge = await corner.boundingBox();
      if (!edge) throw new Error("the corner is not drawn");
      await page.mouse.move(edge.x + 4, edge.y + 4);
      await page.mouse.down();
      await page.mouse.move(edge.x + 4 + unit * 2, edge.y + 4 + 60, { steps: 4 });
      await page.mouse.up();
      await expect(line).toHaveText("Column 2, row 3; 8 wide, 5 high");
    }, "alex", reportsSeed());
  });
});

test.describe("the report canvas as blocks, Place and size by its form", () => {
  for (const scripts of [true, false]) {
    test.describe(scripts ? "with scripts" : "with scripts off", () => {
      test.use({ javaScriptEnabled: scripts });
      test(`RCB2: a block's column, row, width and height typed in its form and sent with Enter (${scripts ? "on" : "off"})`, async ({ page }) => {
        await withReportCanvas(assets, async (base) => {
          await page.goto(`${base}/session/sign-in`);
          await page.goto(`${base}${WING}`);
          if (scripts) {
            const summary = page.locator("details.report-actions > summary", { hasText: "Change VISITED: a table" });
            await tabTo(page, summary);
            await page.keyboard.press("Enter");
          }
          await tabTo(page, page.locator("#place-x-b-vtable"));
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type("2");
          await page.keyboard.press("Tab");
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type("7");
          await page.keyboard.press("Tab");
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type("10");
          await page.keyboard.press("Tab");
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type("6");
          await page.keyboard.press("Enter");
          await expect(page.getByText("The block is placed.")).toBeVisible();
          await expect(placeLines(page).nth(1)).toHaveText("Column 2, row 7; 10 wide, 6 high");
        }, "alex", reportsSeed());
      });
      test(`RCB3: a number off the grid is said at its field, by keyboard (${scripts ? "on" : "off"})`, async ({ page }) => {
        await withReportCanvas(assets, async (base) => {
          await page.goto(`${base}/session/sign-in`);
          await page.goto(`${base}${WING}`);
          if (scripts) {
            await tabTo(page, page.locator("details.report-actions > summary", { hasText: "Change VISITED: a table" }));
            await page.keyboard.press("Enter");
          }
          await tabTo(page, page.locator("#place-x-b-vtable"));
          await page.keyboard.press("ControlOrMeta+a");
          await page.keyboard.type("12");
          await page.keyboard.press("Enter");
          await expect(page.getByText("The column must be a whole number from 0 to 11").first()).toBeVisible();
          await expect(page.getByRole("heading", { name: "There is a problem" })).toBeVisible();
        }, "alex", reportsSeed());
      });
    });
  }
});
