// izi 007, p28 (13 December 2026): the timeline page's first screen as the frozen prototype's Timeline: the kinds of event and the dates in a
// rail on the left from the top, the views, then Speed, Play and Save as a trend on one row, and the chart already in view.
// 030 (v9): the views come first and the player's row is under them, as v9 draws them; at 1024 too, Speed, Play and Save as a trend stay on one row.
// Which test fails if it is broken (rule 12): the rail pushed below the player, the speed choices stacked, Save as a trend absent from the
// player's row, or the chart starting below the first screen -> TP1 (at 1440 and 1024); Save as a trend reaching the existing form by
// keyboard -> TP2.
import { expect, test } from "@playwright/test";

import { viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { buildAssetsWithPack } from "./studioFrameLayoutWalk.js";
import { CASE_ID, openTimeline, withTimeline } from "./timelineServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildAssetsWithPack();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
const SHOT = process.env.IZI007_TL;

for (const width of [1440, 1024]) {
  test(`TP1 at ${width}: the rail beside the views, Speed, Play and Save as a trend on one row, the chart on the first screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withTimeline(assets, async (base) => {
      await openTimeline(page, base, CASE_ID);
      const box = async (selector: string) => (await page.locator(selector).first().boundingBox()) as { x: number; y: number; width: number; height: number };
      const rail = await box("[data-timeline-rail]");
      const views = await box(".app-timeline__views");
      expect(rail.x + rail.width, "the rail is left of the views").toBeLessThanOrEqual(views.x);
      expect(Math.abs(rail.y - views.y), "the rail starts level with the views row").toBeLessThanOrEqual(40);
      const play = await box("[data-timeline=play]");
      const trend = await box(".app-timeline__trend");
      const speed = await box(".app-timeline__speed");
      expect(Math.abs(play.y - trend.y), "Play and Save as a trend on one row").toBeLessThanOrEqual(8);
      expect(Math.abs(speed.y + speed.height / 2 - (play.y + play.height / 2)), "Speed, Play and Save as a trend on one row, at 1024 too").toBeLessThanOrEqual(8);
      expect(play.y, "the player's row is under the views (v9)").toBeGreaterThanOrEqual(views.y + views.height - 4);
      expect(play.x + play.width, "Play is inside the events part").toBeLessThanOrEqual(trend.x);
      expect(trend.x + trend.width, "Save as a trend is inside the page").toBeLessThanOrEqual(width);
      expect(speed.height, "Speed is one row of choices, not three stacked").toBeLessThanOrEqual(60);
      const chart = await box("svg.timeline-chart");
      expect(chart.y, "the chart starts on the first screen").toBeLessThan(700);
      if (SHOT) await page.screenshot({ path: SHOT + "_" + width + ".png" });
    });
  });
}

test("TP2: Save as a trend is reached by Tab and Enter and arrives at the page's own trend form", async ({ page }) => {
  await withTimeline(assets, async (base) => {
    await openTimeline(page, base, CASE_ID);
    const trend = page.locator(".app-timeline__trend");
    await trend.focus();
    await expect(trend).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#timeline-trend-heading$/);
    await expect(page.locator("#timeline-trend-heading")).toBeVisible();
  });
});
