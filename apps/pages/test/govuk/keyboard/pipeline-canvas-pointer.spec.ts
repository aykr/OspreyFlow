// The pipeline canvas by pointer (izi 064; `CLAUDE.md` rule 13's pointer twin): a line dragged from one dot to another joins them (the
// dashed line drawn during the drag took the release before), and a transformation dropped on empty canvas is not sent to be refused:
// it says what to do. Which test fails if it is broken (rule 12): the first -> PC91, the second -> PC92.
import { expect, test } from "@playwright/test";

import { DATASET, PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { editorSays } from "../pipelineCanvasWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;

test.describe("the pipeline canvas by pointer", () => {
  test("PC91 (izi 064): dragging from a box's output dot to another box's input dot joins them", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${EDIT}`);
      const out = page.locator("figure.pipeline-canvas [aria-label='Output of Suppliers']");
      const into = page.locator("figure.pipeline-canvas [aria-label='Input of Depot names']");
      // The drawing opens zoomed to fit its column (sol2 015); this one is long, so it opens at the zoom's least, with dots too small to aim at:
      // a person zooms in to the size they want (the shared control), here one step, and both boxes are still in the visible area. The canvas is
      // 533 px wide beside the menu and the drawer, and a drag held within 48 px of its edge scrolls it (sol2 015), so the two dots must be less than
      // about 437 px apart: three steps (the test's old number, 125%) put them 605 px apart and the input dot out of the box, so the release landed
      // on the list below it and joined nothing (062).
      for (let i = 0; i < 1; i += 1) await page.locator("figure.pipeline-canvas").getByRole("button", { name: "Zoom in" }).click();
      await out.scrollIntoViewIfNeeded();
      // The drawing is a scrolling area narrower than the whole graph: bring the output dot near its left edge (past the auto-scroll zone, sol2 015) so that the input dot it is dragged
      // to (about 460 px along) is inside the visible area too, as it is for a person who has the two boxes in view.
      await page.evaluate(() => {
        const scroll = document.querySelector("figure.pipeline-canvas .pipeline-canvas__scroll") as HTMLElement;
        const dot = document.querySelector("figure.pipeline-canvas [aria-label='Output of Suppliers']") as Element;
        scroll.scrollLeft += dot.getBoundingClientRect().x - scroll.getBoundingClientRect().x - 80;
      });
      const a = await out.boundingBox();
      const b = await into.boundingBox();
      if (a === null || b === null) throw new Error("a dot has no box");
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 8 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
      // The dashed line that follows the pointer is never what the release lands on (a harness page may not carry the product's stylesheet, so this is
      // the module's own doing): the release is found by the point under the pointer.
      expect(await page.evaluate(() => getComputedStyle(document.querySelector(".pipeline-canvas__pending") as Element).pointerEvents)).toBe("none");
      await page.mouse.up();
      await expect(await editorSays(page)).toHaveText("Depot names read Open orders; it now reads Suppliers.");
    } finally {
      await s.stop();
    }
  });

  test("PC92 (izi 064): a transformation dropped on empty canvas is not sent: it says to drop it on the box it should read", async ({ page }) => {
    const s = await startEditorService(assets);
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}${EDIT}`);
      const before = page.url();
      const filter = page.locator(".pipeline-palette").getByRole("button", { name: "Filter", exact: true });
      // The drag and drop events the browser raises for a palette item dragged onto the drawing (Playwright's mouse cannot carry a native
      // drag across the page), dispatched on the real elements: the module's own handlers run, as they do for a person's drag.
      await filter.evaluate((item) => {
        const data = new DataTransfer();
        item.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: data }));
        const over = document.querySelector("figure.pipeline-canvas svg") as Element;
        over.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data }));
        over.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
        item.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: data }));
      });
      await expect(page.locator("#pipeline-canvas-says")).toHaveText(/Drop it on the box it should read/);
      expect(page.url()).toBe(before);
    } finally {
      await s.stop();
    }
  });
});
