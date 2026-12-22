// The dataset map to draft v9.1 with scripts switched off (hand-off 080 item 7; the owner's D-263; `CLAUDE.md` rule 13): the groups are
// open details that still fold by keyboard, the stages plain headings, no control that needs a script is shown, and the run order table and
// "The map in tables" carry every pipeline. The group-by toggles are links, so they work with no script.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { V91_PERSON, middleKeys, openV91 } from "../studioDatasetMapV91Walk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the dataset map to draft v9.1, scripts off", () => {
  test("V91-S1: groups open and folding by keyboard, stages as plain headings, no fold button shown, the tables carrying every pipeline", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        // Prototype v9.2 (hand-off 097): each group a box drawn open, its fold a link; the stages' folds links; no button that needs a script.
        const folds = page.locator("a.dataset-map-group__fold");
        expect(await folds.count()).toBeGreaterThanOrEqual(5);
        expect(await page.locator('a.dataset-map-group__fold[aria-expanded="false"]').count()).toBe(0);
        for (const name of ["Fold every group", "Fold every stage"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
        await expect(page.getByRole("button", { name: /^Stage \d/ })).toHaveCount(0);
        await expect(page.locator("tr.dataset-map-run__stage")).toHaveText([/^Stage 1\s+— runs first — 2 pipelines, all deployed$/, /^Stage 2\s+— after stage 1 — 1 pipeline, all deployed$/, /^Stage 3\s+— after stage 2 — 1 pipeline, 1 draft$/]);
        expect(await middleKeys(page)).toEqual(["pipeline:r-cams", "pipeline:r-plan", "pipeline:r-people", "pipeline:r-reads"]);
        await expect(page.locator("tr.dataset-map-run__row td:nth-child(2) > a")).toHaveText(["Cameras", "Establishment plan", "Prisoners (NOMIS)", "Number-plate reads"]);
        // A group folds with no script: its fold link, Enter.
        await focusThenEnter(page, page.locator("a.dataset-map-group__fold", { hasText: "Files (CSV)" }));
        await expect(page.locator("a.dataset-map-group__fold", { hasText: "Files (CSV)" })).toHaveAttribute("aria-expanded", "false");
        // The map in tables: every pipeline, with scripts off.
        await page.locator("#dataset-map-tables > summary").click();
        await expect(page.getByRole("table", { name: "What each pipeline reads and writes" }).getByRole("rowheader")).toHaveText(["Cameras", "Establishment plan", "Number-plate reads", "Prisoners (NOMIS)"]);
        // Group sources by None is a link: the sources drawn with no group.
        await focusThenEnter(page, page.getByRole("link", { name: "None" }).first());
        await expect(page).toHaveURL(/sources=none/);
        await expect(page.locator('[data-col="sources"] .dataset-map-group')).toHaveCount(0);
        await expect(page.locator('[data-col="sources"] [data-key^="source:"]')).toHaveCount(4);
      },
      V91_PERSON,
    );
  });
});
