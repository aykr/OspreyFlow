// The dataset map to prototype v9.2 with scripts switched off (hand-off 097; the owner's D-288; `CLAUDE.md` rule 13): every fold and switch
// still works, as a link or a form (the page's own pattern): a group's fold and "Fold every group", a stage's fold, the Show switch, Find a
// pipeline (Enter in its field), Jump to and a Needs you link. No control that needs a script is shown.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { V91_PERSON, openV91 } from "../studioDatasetMapV91Walk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the dataset map to prototype v9.2, scripts off", () => {
  test("V92-S1: a group's fold and Fold every group, as links", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        await expect(page.locator("button.dataset-map-group__fold, button[data-fold-groups]:visible")).toHaveCount(0);
        const files = page.locator("a.dataset-map-group__fold", { hasText: "Files (CSV)" });
        await expect(files).toHaveAttribute("aria-expanded", "true");
        await focusThenEnter(page, files);
        await expect(page).toHaveURL(/shut=sources-files/);
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeHidden();
        await expect(page.locator("a.dataset-map-group__fold", { hasText: "Files (CSV)" })).toHaveAttribute("aria-expanded", "false");
        await focusThenEnter(page, page.getByRole("link", { name: "Fold every group" }));
        await expect(page).toHaveURL(/shut=all/);
        expect(await page.locator(".dataset-map-group__boxes:visible").count()).toBe(0);
        await focusThenEnter(page, page.getByRole("link", { name: "Open every group" }));
        await expect(page.locator('[data-key="source:pid_establishment_plan.csv"]')).toBeVisible();
      },
      V91_PERSON,
    );
  });

  test("V92-S2: the run order: a stage's fold, Show, Find, Jump to and a Needs you link, with no script", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        await openV91(page, base, conduit);
        const shown = () => page.locator("tr.dataset-map-run__row:visible td:nth-child(2) a").allTextContents();
        expect(await shown()).toEqual(["Number-plate reads"]);
        await focusThenEnter(page, page.locator("a[data-fold-stage]", { hasText: /^Stage 1 / }));
        await expect(page).toHaveURL(/#dataset-map-stage-1$/);
        expect(await shown()).toEqual(["Cameras", "Establishment plan", "Number-plate reads"]);
        await focusThenEnter(page, page.getByRole("link", { name: "Deployed 3" }));
        await expect(page).toHaveURL(/show=deployed#dataset-map-run/);
        expect(await shown()).toEqual(["Cameras", "Establishment plan", "Prisoners (NOMIS)"]);
        await focusThenEnter(page, page.getByRole("link", { name: "All 4" }));
        await expect(page).not.toHaveURL(/show=/);
        await page.getByLabel("Find a pipeline").focus();
        await page.keyboard.type("camera");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/find=camera/);
        expect(await shown()).toEqual(["Cameras"]);
        await focusThenEnter(page, page.locator(".dataset-map-run__jump").getByRole("link", { name: "Stage 3" }));
        await expect(page).toHaveURL(/#dataset-map-stage-3$/);
        await focusThenEnter(page, page.locator(".dataset-map-needs").getByRole("link", { name: "4 Number-plate reads" }));
        await expect(page).toHaveURL(/chosen=pipeline:r-reads#dataset-map-row-r-reads$/);
        await expect(page.locator("#dataset-map-row-r-reads")).toBeVisible();
        await expect(page.locator('[data-key="pipeline:r-reads"]')).toHaveClass(/dataset-map-drawing__box--chosen/);
      },
      V91_PERSON,
    );
  });
});
