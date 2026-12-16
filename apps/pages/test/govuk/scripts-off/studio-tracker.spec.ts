// Load data's four-step tracker with scripts switched off (0.7.5 group 1; `CLAUDE.md` rule 13; scenario TK3 and TK5): the same stop, the
// next step's button, reached by Tab alone, and Enter on it opens the action it names with no script: the button is a plain link.
// `../keyboard/studio-tracker.spec.ts` is the same walk with scripts on.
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
test.use({ javaScriptEnabled: false });

test.describe("Load data's tracker with scripts off", () => {
  test("KO1 (TK3, TK5): with no script, Tab reaches Do this step for me and Enter opens the Model page", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => {
      await openStudio(page, base);
      await tabToLink(page, "Do this step for me");
      await page.keyboard.press("Enter");
      await page.waitForURL(`${base}/studio/model?dataset=${DATASET}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Domain model for ${DATASET_NAME}`);
      expect(conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
    });
  });

  test("KO2 (TK3, TK5): with a draft open and no script, Enter opens its impact and Make live", async ({ page }) => {
    await withStudio(assets, async (base, conduit) => {
      conduit.models.set(DATASET, { live: null, draft: { ...DRAFT } });
      await openStudio(page, base);
      await tabToLink(page, "Do this step for me");
      await page.keyboard.press("Enter");
      await page.waitForURL(`${base}/studio/model?dataset=${DATASET}&view=make-live`);
      await expect(page.getByText("Make version 2 live").first()).toBeVisible();
    });
  });
});
