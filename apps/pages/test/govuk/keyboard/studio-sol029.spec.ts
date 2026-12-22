// Hand-off 029 (p44 Domain model on the merged head): the title is one line, and Discard draft is the warning-secondary action at Make live's height.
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
  test("S29-1 (" + width + "): the title is one line, and Discard draft is not the solid red main action, at Make live's height", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withStudio(
      assets,
      async (base, conduit) => {
        seedModel(conduit);
        await openModel(page, base);
        const h1 = page.getByRole("heading", { level: 1 });
        const lines = await h1.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));
        expect(lines, "the title is one line").toBe(1);
        const discard = page.getByRole("button", { name: "Discard draft" });
        const live = page.getByRole("button", { name: "Make live" });
        const dh = (await discard.boundingBox())?.height ?? 0;
        const lh = (await live.boundingBox())?.height ?? 1;
        expect(Math.abs(dh - lh), "Discard draft is Make live's height").toBeLessThanOrEqual(1);
        const bg = await discard.evaluate((e) => getComputedStyle(e).backgroundColor);
        expect(bg, "not the solid red warning button").not.toBe("rgb(212, 53, 28)");
      },
      MODEL_PERSON,
    );
  });
}

test("S29-2: the version the draft is built on is a visible row, not behind the closed types fold", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      await expect(page.locator(".studio-model-built-on", { hasText: "Built on:" }).first(), "Built on is on the page's face (v9's row of tick boxes, or the sentence for anyone else)").toBeVisible();
    },
    MODEL_PERSON,
  );
});
