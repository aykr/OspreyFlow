// izi 071 (dfl 013; ADR-155): no paragraph of more than one sentence is drawn over the canvas: the caption, the keys and the list of what each
// line joins are for screen readers (visually hidden, still read), the keys being in the help column. Packed assets.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, PIPELINE_ID, startEditorService } from "../../support/pipelineEditorConduit.js";

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("PQ1 (izi 071): inside the canvas's figure no visible paragraph, caption or list item runs to more than one sentence; the figure keeps its name and its hidden words", async ({ page }) => {
  const s = await startEditorService(assets);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${s.base}/session/sign-in`);
    await page.goto(`${s.base}${EDIT}`);
    const found = await page.evaluate(() => {
      const visible = (el: Element): boolean => {
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== "hidden";
      };
      const sentences = (t: string): number => (t.trim().match(/[.!?](\s|$)/g) ?? []).length;
      const over: string[] = [];
      for (const el of Array.from(document.querySelectorAll("figure.pipeline-canvas p, figure.pipeline-canvas figcaption, figure.pipeline-canvas li"))) {
        if (visible(el) && sentences(el.textContent ?? "") > 1) over.push((el.textContent ?? "").slice(0, 60));
      }
      const figure = document.querySelector("figure.pipeline-canvas");
      return { over, labelled: figure?.getAttribute("aria-labelledby") ?? "", caption: document.getElementById("canvas-caption")?.textContent?.length ?? 0, said: document.querySelectorAll("figure.pipeline-canvas .pipeline-canvas__said li").length, hint: document.getElementById("pipeline-canvas-hint")?.textContent?.length ?? 0 };
    });
    expect(found.over, "no visible paragraph of more than one sentence over the canvas").toEqual([]);
    expect(found.labelled).toBe("canvas-caption");
    expect(found.caption, "the caption is still in the page, for a screen reader").toBeGreaterThan(20);
    expect(found.said, "so is the list of what each line joins").toBeGreaterThan(0);
    expect(found.hint, "and the keys").toBeGreaterThan(20);
  } finally {
    await s.stop();
  }
});
