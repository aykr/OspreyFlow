// The Runs list measured in a browser at 1440 and at 1024 (sol2 011; trial 92 found the Result badge wrapping a syllable to a line and cut at the
// frame's edge, and the Run column drawn as the pipeline's whole description). The stylesheet is the deployment's (the pages' own with the GOV.UK
// pack, `buildAssetsWithPack`), because a layout measured without the pack measures an unstyled page. Which test fails if it is broken: a Result
// badge on more than one line or clipped, a table wider than the frame that holds it, or a Run link as long as the pipeline's description.
import { expect, test } from "@playwright/test";

import { DATASET } from "../../support/studioWorld.js";
import { buildAssetsWithPack } from "../studioFrameLayoutWalk.js";
import { seedRunsDrafts, runsPerson } from "../studioRunsWalk.js";
import { openStudio, withStudio } from "../studioServer.js";
import { viaProxy } from "../helpServer.js";

const LONG = "Subscriber movements between towns, loaded each morning from the exchange's overnight file";
const at = (day: number, hour: number): string => new Date(Date.UTC(2026, 10, day, hour, 0, 0)).toISOString();
const run = (run_id: string, day: number, over: Record<string, unknown>) => ({
  run_id, trigger: "schedule", started_at: at(day, 6), outcome: "succeeded", run_as: "analyst-1", withheld: false, rows_read: 120, nodes_created: 40, nodes_referenced: 12, edges_created: 9, rows_rejected: 0, rows_held: 0, ...over,
});

test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("RF1 (sol2 011): at 1440 and 1024 each Result badge is one whole line, the table sits inside its frame, and a run's link is short, not the pipeline's description", async ({ page }) => {
  const pack = await buildAssetsWithPack();
  const person = runsPerson();
  person.pipelines = [{ recipe_id: "r2", version: 2, status: "published", label: LONG, dataset_id: DATASET, schedule_cron: null, schedule_watch: null }];
  person.runs = { r2: [run("w3", 18, { rows_held: 2 }), run("w2", 17, { outcome: "failed", failure: "the file was not there" }), run("w1", 16, {})] };
  await withStudio(
    pack,
    async (base, conduit) => {
      seedRunsDrafts(conduit);
      for (const width of [1440, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        await openStudio(page, base, `/studio/runs?dataset=${DATASET}`);
        const tags = page.locator(".studio-runs-list .govuk-tag");
        expect(await tags.count(), `${width}: the three runs' badges`).toBe(3);
        for (let i = 0; i < 3; i += 1) {
          const box = await tags.nth(i).evaluate((el) => {
            const style = getComputedStyle(el);
            return { oneLine: el.getBoundingClientRect().height < parseFloat(style.lineHeight) * 1.9 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom), whole: el.scrollWidth <= el.clientWidth + 1 };
          });
          expect(box, `${width}: badge ${i} is one line and not cut`).toEqual({ oneLine: true, whole: true });
        }
        const fit = await page.locator(".studio-runs-list").evaluate((table) => {
          const frame = (table.closest(".app-list-table") ?? table.parentElement) as HTMLElement;
          return { table: Math.round(table.getBoundingClientRect().width), frame: Math.round(frame.clientWidth), scrolls: frame.scrollWidth > frame.clientWidth + 1 };
        });
        expect(fit.scrolls, `${width}: the table (${fit.table}px) fits its frame (${fit.frame}px) with nothing to scroll`).toBe(false);
        const links = await page.locator(".studio-runs-list tbody th a").evaluateAll((as) => as.map((a) => (a.firstChild?.textContent ?? "").trim()));
        expect(links.length).toBe(3);
        for (const text of links) expect(text.length, `${width}: the run's link "${text}" is short`).toBeLessThan(30);
      }
    },
    person,
  );
});
