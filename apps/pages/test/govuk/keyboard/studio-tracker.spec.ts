// Load data's four-step tracker by keyboard, with scripts on (0.7.5 group 1; `CLAUDE.md` rule 13; scenario TK3 and TK5): the tracker's one
// stop is the next step's button, *Do this step for me*, reached by Tab alone; Enter follows it to the action it names, filled in with the
// page's own defaults, for the person to confirm (it writes nothing). With no draft it opens the Model page; with a draft open, its impact
// and Make live. The service is started for OSPREY_PAGES_TREE: "govuk" by `../studioServer.ts`. `../scripts-off/studio-tracker.spec.ts` is
// the same walk with scripts off.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { DATASET, DATASET_NAME } from "../../support/studioWorld.js";
import { openStudio, withStudio } from "../studioServer.js";
import { DRAFT, tabToLink } from "../studioTrackerWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("Load data's tracker by keyboard", () => {
  test("KT1 (TK3, TK5): Tab reaches Do this step for me, and Enter opens the Model page for a dataset with no draft", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => {
      await openStudio(page, base);
      await expect(page.getByRole("heading", { name: "Where this dataset stands" })).toBeVisible();
      await expect(page.locator(".studio-tracker__guide")).toContainText("Step 1.");
      await tabToLink(page, "Do this step for me");
      await page.keyboard.press("Enter");
      await page.waitForURL(`${base}/studio/model?dataset=${DATASET}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Domain model for ${DATASET_NAME}`);
      // Following it wrote nothing.
      expect(conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
    });
  });

  test("KT2 (TK3, TK5): with a draft open, Enter on Do this step for me opens its impact and Make live, to confirm", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => {
      conduit.models.set(DATASET, { live: null, draft: { ...DRAFT } });
      await openStudio(page, base);
      await expect(page.locator(".studio-tracker__guide .app-hint")).toContainText("impact and Make live");
      await tabToLink(page, "Do this step for me");
      await page.keyboard.press("Enter");
      await page.waitForURL(`${base}/studio/model?dataset=${DATASET}&view=make-live`);
      await expect(page.getByText("Make version 2 live").first()).toBeVisible();
      expect(conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
    });
  });
});
