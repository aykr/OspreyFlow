// Reports › the report canvas, a block cited in a dossier by keyboard alone, with scripts on and off (0.7.5 group 6; `CLAUDE.md` rule 13):
// a kind of item shown as a count is saved as a result and cited in the dossier chosen by arrows, on the side chosen by arrows, and the
// dossier's page opens. Against the seed's "Wing F visits" with kinds of item added (`../reportsSeed.ts`).
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { withReportCanvas } from "../dossiersServer.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { CASE } from "../dossiersConduit.js";
import { reportsSeed } from "../reportsSeed.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WING = `/reports/canvas?case=${CASE}&report=r-wing&edit=1`;

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 220; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

function world() {
  const w = reportsSeed();
  w.reports.find((r) => r.id === "r-wing")!.versions[0]!.blocks.push({
    id: "b-people", source: "item", kind: "Person", view: "count", property: null, date_from: null, date_to: null, x: 0, y: 5, w: 6, h: 3,
  });
  return w;
}

for (const scripts of [true, false]) {
  test.describe(scripts ? "with scripts" : "with scripts off", () => {
    test.use({ javaScriptEnabled: scripts });
    test(`RCC1: Person: a count cited against a dossier, chosen by arrows (${scripts ? "on" : "off"})`, async ({ page }) => {
      await withReportCanvas(assets, async (base) => {
        await page.goto(`${base}/session/sign-in`);
        await page.goto(`${base}${WING}`);
        if (scripts) {
          const summary = page.locator("details.report-actions > summary", { hasText: "Change Person: a count" });
          await tabTo(page, summary);
          await page.keyboard.press("Enter");
        }
        const picks = page.locator('section[data-block="b-people"] input[name="dossier"]');
        await tabTo(page, picks.first());
        await page.keyboard.press("ArrowDown");
        await expect(picks.nth(1)).toBeChecked();
        await tabTo(page, page.locator('section[data-block="b-people"] input[name="side"]:checked'));
        await page.keyboard.press("ArrowDown");
        await expect(page.locator('section[data-block="b-people"] input[name="side"][value="against"]')).toBeChecked();
        await tabTo(page, page.getByRole("button", { name: "Cite Person: a count in a dossier" }));
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/cases\/dossiers\?case=.*dossier=d-callum/);
      }, "alex", world());
    });
  });
}
