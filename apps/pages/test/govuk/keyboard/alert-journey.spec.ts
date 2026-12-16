// Group 5 (0.7.5), the journey from an alert to the timeline, by keyboard alone with scripts on (`CLAUDE.md` rule 13): the alert opened, Show
// on the graph followed and its button pressed by Enter, then "Show the alert on the timeline" reached by Tab and pressed by Enter, landing on
// the timeline with the alert's events marked "From the alert"; over the kit's recorded Conduit (`alertJourneyWorld.ts`). No `page.mouse`,
// no `.click()`.
import { expect, test } from "@playwright/test";

import { recordedConduit } from "../../kit/page.js";
import { startQueueService } from "../alertQueueServer.js";
import { ALERT, composite } from "../alertJourneyWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the journey from an alert to the timeline with scripts (group 5)", () => {
  test("JK1: from the graph the alert opened, Tab reaches Show the alert on the timeline and Enter lights the alert's events there", async ({ page }) => {
    const token = "tok-alert-journey-keyboard";
    const conduit = await recordedConduit(composite(), token);
    const service = await startQueueService(assets, conduit.url, token);
    try {
      await page.goto(`${service.base}/session/sign-in`);
      await page.goto(`${service.base}${ALERT}`);
      await page.getByRole("link", { name: "Show on the graph" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Show on the graph" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/cases\/graph\?case=case-b9&from=2026-11-28&to=2026-11-30$/);
      await expect(page.getByText("From alert Several items", { exact: false })).toBeVisible();
      const hand = page.getByRole("button", { name: "Show the alert on the timeline" });
      let reached = false;
      for (let n = 0; n < 200 && !reached; n++) {
        await page.keyboard.press("Tab");
        reached = await hand.evaluate((el) => el === document.activeElement);
      }
      expect(reached).toBe(true);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/cases\/timeline\?case=case-b9&view=list&from=2026-11-28&to=2026-11-30$/);
      await expect(page.getByText("From the alert", { exact: true })).toHaveCount(2);
    } finally {
      await service.stop();
      await conduit.close();
    }
  });
});
