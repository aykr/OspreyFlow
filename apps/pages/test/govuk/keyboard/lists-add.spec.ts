// Reference lists by keyboard, with scripts on (izi 061, p96; `CLAUDE.md` rule 13): the one button, Add a reference list, is reached and
// opened by Enter, the form on its own page is filled by keyboard, and Cancel is the way back. The same walk with scripts off is
// `../scripts-off/lists-add.spec.ts`. The button is a link (no script), so the walk is the same either way.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openStudio, withStudio } from "../studioServer.js";
import { MAKE_LIVE_PERSON, seedLists } from "../studioMakeLiveWalk.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { DATASET } from "../../support/studioWorld.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("Reference lists: Add a reference list by keyboard", () => {
  test("RL2 (izi 061): Enter on Add a reference list opens the form on its own page; a list typed and added; Cancel is the way back", async ({ page }) => {
    await withStudio(
      assets,
      async (base, conduit) => {
        seedLists(conduit);
        await openStudio(page, base, `/studio/model?dataset=${DATASET}&view=lists`);
        await expect(page.locator("#add-list")).toHaveCount(0);
        await focusThenEnter(page, page.getByRole("button", { name: "Add a reference list" }));
        await page.waitForURL(/view=lists&add=1/);
        await expect(page.locator("table")).toHaveCount(0);
        await page.getByLabel("Name", { exact: true }).focus();
        await page.keyboard.type("Depots");
        await page.getByLabel("Key column (the column that identifies a row)").focus();
        await page.keyboard.type("depot_code");
        await focusThenEnter(page, page.getByRole("button", { name: "Add a list" }));
        await expect(page.getByText("Depots was added. Give it rows from one of the dataset's own files.")).toBeVisible();
        await focusThenEnter(page, page.getByRole("button", { name: "Add a reference list" }));
        await page.waitForURL(/add=1/);
        await focusThenEnter(page, page.getByRole("link", { name: "Cancel" }));
        await page.waitForURL(/view=lists$/);
        await expect(page.getByRole("button", { name: "Add a reference list" })).toBeVisible();
      },
      MAKE_LIVE_PERSON,
    );
  });
});
