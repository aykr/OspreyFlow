// Hand-off 004 (the owner's wider "major": hard to use for the walkthrough task): the drawing board readable, as the frozen prototype's Board
// screen (`board`: a toolbar on one row, then the tray, the canvas and the side panel, the canvas the width the grid gives it, the items
// 160 by 52). Rules 12 and 13; each case shown red against the page as it was (a 544 px canvas between two 192 px columns, items 82 px
// wide with 9 px text, Arrange five radios, a select and a button about 380 px tall above a canvas that began below the fold).
//   BR1  the canvas takes the width, at 1440 and at 1024: its picture at least 720 px wide, an item at least 130 px wide, the text on an item at
//        least 12 px as drawn, and the canvas starting within the first screen
//   BR2  the toolbar is one row: Add an item, Arrange (one segmented choice) and the Arrange button share a line, which is short
//   BR3  Arrange is one choice by keyboard: one stop, the arrow keys move it, and Hierarchy's top item is offered only while Hierarchy is chosen
//   BR4  with scripts on no control is drawn twice (one zoom group, one Arrange, one Add an item), and the Case menu's "Add items from a list"
//        opens and is followed by the keyboard
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DRAWS, KEYBOARD_WORLD, QUAY_PATH, openBoards, withBoards } from "../boardsServer.js";
import type { BoardsWorld } from "../boardsServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const fresh = (): BoardsWorld & { layout_calls: string[] } => ({ ...(JSON.parse(JSON.stringify(KEYBOARD_WORLD)) as BoardsWorld), layout_calls: [] });
const box = async (page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> => {
  const b = await page.locator(selector).first().boundingBox();
  if (b === null) throw new Error(selector + " is not drawn");
  return b;
};

for (const width of [1440, 1024]) {
  test("BR1 (" + width + "): the canvas takes the width, its items are the prototype's size and its text is at least 12 px as drawn", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withBoards(
      assets,
      async (base) => {
        await openBoards(page, base, QUAY_PATH);
        const svg = await box(page, "svg.board-picture");
        expect(svg.width, "the picture's width").toBeGreaterThanOrEqual(720);
        const scale = await page.evaluate(() => {
          const s = document.querySelector("svg.board-picture") as SVGSVGElement;
          return s.getBoundingClientRect().width / s.viewBox.baseVal.width;
        });
        const item = await box(page, ".board-picture__item");
        expect(item.width, "an item's width (the prototype's is 160)").toBeGreaterThanOrEqual(130);
        const px = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".board-picture__label") as Element).fontSize));
        expect(px * scale, "the text on an item, as drawn").toBeGreaterThanOrEqual(12);
        expect(svg.y, "the canvas starts within the first screen").toBeLessThan(width >= 1280 ? 540 : 640);
      },
      DRAWS,
      fresh(),
    );
  });

  test("BR2 (" + width + "): the toolbar is one row; Arrange is one segmented choice", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withBoards(
      assets,
      async (base) => {
        await openBoards(page, base, QUAY_PATH);
        const add = await box(page, "#board-add");
        const arrange = await box(page, "form.board-arrange button");
        const segs = await page.locator("form.board-arrange input[name='layout']").evaluateAll((els) => els.map((e) => (e.closest(".govuk-radios__item, label") as HTMLElement).getBoundingClientRect().y));
        expect(segs).toHaveLength(5);
        expect(Math.max(...segs) - Math.min(...segs), "the five choices share a line").toBeLessThanOrEqual(4);
        const mid = (b: { y: number; height: number }): number => b.y + b.height / 2;
        if (width >= 1280) expect(Math.abs(mid(add) - mid(arrange)), "Add an item and the Arrange button share a line").toBeLessThanOrEqual(16);
        const form = await box(page, "form.board-arrange");
        expect(form.height, "the Arrange form is one row").toBeLessThanOrEqual(64);
      },
      DRAWS,
      fresh(),
    );
  });
}

test("BR3 (rule 13): Arrange is one stop, the arrow keys move its choice, and the top item is offered only for Hierarchy", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      const tidy = page.getByRole("radio", { name: /^Tidy/ });
      const organic = page.getByRole("radio", { name: /^Organic/ });
      const hierarchy = page.getByRole("radio", { name: /^Hierarchy/ });
      const top = page.locator("form.board-arrange").getByRole("radio", { name: "Tall man" });
      await expect(top).toBeHidden();
      await tidy.focus();
      await page.keyboard.press("ArrowRight");
      await expect(organic).toBeChecked();
      await expect(organic).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(hierarchy).toBeChecked();
      await expect(top).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      // 071: the stop before Arrange is the toolbar's last, Same as… (v9's toolbar, 0.7.6 041, p32).
      await expect(page.getByRole("button", { name: "Same as…", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(hierarchy).toBeFocused();
    },
    DRAWS,
    fresh(),
  );
});

test("BR4: with scripts on no control is drawn twice, and the Case menu's Add items from a list opens and follows by the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withBoards(
    assets,
    async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await expect(page.getByRole("button", { name: "Arrange", exact: true })).toHaveCount(1);
      await expect(page.getByRole("group", { name: /^Zoom/ })).toHaveCount(1);
      await expect(page.getByRole("button", { name: "Add an item", exact: true })).toHaveCount(1);
      const list = page.getByRole("link", { name: "Add items from a list" });
      await expect(list).toBeHidden();
      await page.locator("summary", { hasText: /^Case/ }).focus();
      await page.keyboard.press("Enter");
      await expect(list).toBeVisible();
      await list.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/graph\/add/);
    },
    DRAWS,
    fresh(),
  );
});
