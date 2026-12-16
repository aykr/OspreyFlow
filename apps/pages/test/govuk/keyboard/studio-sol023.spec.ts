// Hand-off 023 (the open minors on sol's pages), as a browser draws them, with the pack's stylesheet and the fake Conduit (rule 14: no dev stack).
//   S23-1  p44 Domain model: the status chips and the action buttons are the prototype's small size, not the full GOV.UK button
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { MODEL_PERSON, openModel, seedModel } from "../studioModelWalk.js";
import { withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test("S23-1 (" + width + "): the Domain model's chips and buttons are the prototype's small size", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        const discard = page.getByRole("button", { name: "Discard draft" });
        await expect(discard).toBeVisible();
        const box = await discard.boundingBox();
        const font = await discard.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
        expect(font, "the button's text is the prototype's 14 to 16px, not GOV.UK's 19px").toBeLessThanOrEqual(16);
        expect(box?.height ?? 99, "the button is a bar button high").toBeLessThanOrEqual(40);
        for (const name of ["See the impact", "Make live"]) {
          const b = await page.getByRole("button", { name }).boundingBox();
          expect(b?.height ?? 99, name + " is as high as Discard draft").toBeLessThanOrEqual(40);
        }
        const tag = page.locator(".studio-model-tags .govuk-tag").first();
        expect(await tag.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), "a chip's text is the prototype's small size").toBeLessThanOrEqual(14);
      },
      MODEL_PERSON,
    );
  });
}
