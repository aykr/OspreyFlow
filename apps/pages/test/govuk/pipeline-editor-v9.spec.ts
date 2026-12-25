// 0.7.7 item 0.11 (p50; the owner's notes left from 0.7.6): the Pipeline editor's remaining differences from v9's `mappings.html` editor leaf,
// the ones CSS and a template can close. v9 draws the editor block and its canvas on white (the theme's pale blue is not in it), the palette's
// boxes white (a source in the grey band) with a 1px ink edge (2px for a target item, dashed for a link) (its 13px stays: BX6 and CU5 hold it), and Back to the
// dataset map as a button.
//
// Which test fails if it is broken (rule 12):
//  - the editor block or the canvas drawn on blue, not white                                      -> PE1
//  - a palette box on blue, a source not in the grey band, its edge not ink, or not 13px          -> PE2
//  - the drawing's boxes on blue, or its source boxes not in the grey band                        -> PE3
//  - Back to the dataset map drawn as a plain link, not v9's button                               -> PE4
import { expect, test } from "@playwright/test";

import { DATASET } from "../support/studioWorld.js";
import { startEditorService } from "../support/pipelineEditorConduit.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WHITE = "rgb(255, 255, 255)";
const GREY = "rgb(243, 242, 241)";
const INK = "rgb(11, 12, 12)";

for (const width of [1440, 1024]) {
  test(`PE1 to PE4 at ${width}: the editor as v9 draws it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const s = await startEditorService(assets);
    try {
      await page.goto(`${s.base}/session/sign-in`);
      await page.goto(`${s.base}/studio/pipelines/canvas?dataset=${DATASET}`);
      await expect(page.locator(".pipeline-palette__item").first()).toBeVisible();
      const seen = await page.evaluate(() => {
        const css = (sel: string) => {
          const el = document.querySelector(sel);
          return el === null ? null : getComputedStyle(el);
        };
        const box = (kind: string) => {
          const c = css(`.pipeline-palette__item--${kind}`);
          return c === null ? null : { bg: c.backgroundColor, edge: c.borderTopColor, width: c.borderTopWidth, style: c.borderTopStyle, size: c.fontSize };
        };
        const fill = (sel: string) => css(sel)?.fill ?? null;
        return {
          block: css(".pipeline-editor-block")?.backgroundColor,
          canvas: css(".pipeline-canvas[data-editing] .pipeline-canvas__scroll")?.backgroundColor,
          source: box("source"),
          step: box("step"),
          item: box("item"),
          link: box("link"),
          drawn: fill(".pipeline-canvas__box--step:not(.pipeline-canvas__box--source) rect"),
          drawnSource: fill(".pipeline-canvas__box--source rect"),
          back: document.querySelector(".pipeline-editor-block__bar > a")?.className ?? "",
        };
      });
      expect(seen.block, "PE1 block").toBe(WHITE);
      expect(seen.canvas, "PE1 canvas").toBe(WHITE);
      expect(seen.source?.bg, "PE2 source").toBe(GREY);
      for (const kind of ["step", "item", "link"] as const) expect(seen[kind]?.bg, `PE2 ${kind}`).toBe(WHITE);
      for (const kind of ["source", "step", "item", "link"] as const) {
        expect(seen[kind]?.edge, `PE2 ${kind} edge`).toBe(INK);
        expect(seen[kind]?.size, `PE2 ${kind} size`).toBe("13px");
      }
      expect(seen.item?.width).toBe("2px");
      expect(seen.step?.width).toBe("1px");
      expect(seen.link?.style).toBe("dashed");
      expect(seen.drawn, "PE3 box").toBe(WHITE);
      expect(seen.drawnSource, "PE3 source").toBe(GREY);
      expect(seen.back, "PE4").toContain("govuk-button");
    } finally {
      await s.stop();
    }
  });
}
