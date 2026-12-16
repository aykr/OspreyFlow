// Hand-off 027 item 5: p55 Promotions at 320. The revert command in a committed promotion's row is uxf's command part (`ui/command.njk`), a
// box that wraps its long line and takes the keyboard, so the page does not scroll sideways (it was 612px wide). Pack's own stylesheet, fake Conduit.
import { expect, test } from "@playwright/test";

import { ALL_RIGHTS, CASE_ID, caseRow } from "../../support/studioWorld.js";
import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { promotion, seedPromotions } from "../promotionsConduit.js";
import { PATH } from "../studioPromotionsWalk.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const COMMAND = "python -m scripts.revert_promotion promotion-done-3 --reverted-by <your username> --stop-api --confirm-the-first-load-after-it";

test("S27-1: at 320 the revert command wraps in its own box, the box is a keyboard stop, and the page does not scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      for (const person of conduit.people.values()) {
        seedPromotions(person, {
          author: true,
          promotions: [promotion({ id: "p-3", load_id: "promotion-done-3", status: "committed", reviewed_by: "robin-1", reviewed_by_name: "Robin Reviewer", may_review: false, revert_command: COMMAND })],
        });
      }
      await openStudio(page, base, PATH);
      const box = page.locator(".app-command__text");
      await expect(box, "the command is in the command part's box").toHaveCount(1);
      await expect(box).toContainText("revert_promotion");
      expect(await box.getAttribute("tabindex"), "the box takes the keyboard").toBe("0");
      const wide = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(wide.scroll, "the page is no wider than the window").toBeLessThanOrEqual(wide.client);
      const inside = await box.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
      expect(inside, "the long line wraps inside the box, never clips").toBe(true);
    },
    { cases: [caseRow({ domains: [] })], proposals: [], rights: [...ALL_RIGHTS, "review_promotions", "investigate", "revert_loads"] },
  );
  void CASE_ID;
});

// Hand-off 030 item 5: at 1440 the promotions table fits its column; the long columns wrap rather than scroll the frame sideways.
test("S30-5: at 1440 the promotions table is no wider than its frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      for (const person of conduit.people.values()) {
        seedPromotions(person, {
          author: true,
          promotions: [
            promotion({ id: "p-3", load_id: "promotion-done-3", status: "committed", reviewed_by: "robin-1", reviewed_by_name: "Robin Reviewer", may_review: false, revert_command: COMMAND }),
            promotion({ id: "p-4", load_id: "promotion-no-4", status: "rejected", reviewed_by_name: "Robin Reviewer", reason: "The source note is too thin to support a vehicle sighting at the east wall camera", may_review: false, trigger: "layer_merge" }),
            promotion({ id: "p-1" }),
          ],
        });
      }
      await openStudio(page, base, PATH);
      const frame = page.locator(".app-list-table").first();
      const fits = await frame.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
      expect(fits.scroll, "the table needs no sideways scroll at 1440").toBeLessThanOrEqual(fits.client);
    },
    { cases: [caseRow({ domains: [] })], proposals: [], rights: [...ALL_RIGHTS, "review_promotions", "investigate", "revert_loads"] },
  );
});
