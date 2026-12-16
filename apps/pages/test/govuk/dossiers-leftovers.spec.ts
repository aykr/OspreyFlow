// izi 032 item 1 (p35 Dossiers): a gap under the intro, the dossiers list on the first screen, and the tag the size of the text beside it.
// Which test fails if it is broken (rule 12): the purpose heading straight under the intro -> DL1; the list below the fold -> DL2; a tag larger than its row's link -> DL3.
import { expect, test } from "@playwright/test";

import { openDossiers, withDossiers } from "./dossiersServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

// izi 040: the text measure is 640px now, so the intro wraps to more lines at 1024; the screen is the runner's 900px high at both widths.
for (const [w, h] of [[1440, 900], [1024, 900]] as const) {
  test(`DL1-3 at ${w}: a gap under the intro, the Dossiers list on the first screen, the tag the size of the link beside it`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withDossiers(assets, async (base) => {
      await openDossiers(page, base);
      const m = await page.evaluate(() => {
        const intro = document.querySelector("main h1 + p")!.getBoundingClientRect();
        const purpose = document.querySelector("#purpose-heading")!.getBoundingClientRect();
        const heading = document.querySelector("#dossiers-heading")!.getBoundingClientRect();
        const link = document.querySelector("#dossiers-table tbody a")!;
        const tag = document.querySelector("#dossiers-table .govuk-tag")!;
        return { gap: purpose.top - intro.bottom, listTop: heading.top, linkPx: parseFloat(getComputedStyle(link).fontSize), tagPx: parseFloat(getComputedStyle(tag).fontSize) };
      });
      expect.soft(m.gap, "DL1: the gap under the intro").toBeGreaterThanOrEqual(24);
      expect.soft(m.listTop, "DL2: the Dossiers heading starts on the first screen").toBeLessThan(h);
      expect.soft(m.tagPx, "DL3: the tag is the link's size").toBeLessThanOrEqual(m.linkPx);
    });
  });
}
