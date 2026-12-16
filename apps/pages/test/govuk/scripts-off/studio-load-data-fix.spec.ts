// Hand-off 002 with scripts off: the diagram is the picture the server drew, whole, with no zoom control offered (it is drawn hidden for
// the module to show), and the menu is open with no Hide and no Show (`side-nav.ts` makes both). The keyboard half is
// `../keyboard/studio-load-data-fix.spec.ts`.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withStudio } from "../studioServer.js";
import { MODEL_PERSON, PATH, openModel, seedModel } from "../studioModelWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("LDS1: with scripts off the diagram has no zoom control, the menu is open and the draft's four controls share a line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withStudio(
    assets,
    async (base, conduit) => {
      seedModel(conduit);
      await openModel(page, base);
      await expect(page.locator("#model-diagram [data-canvas-zoom]")).toBeHidden();
      await expect(page.getByRole("button", { name: /^(Zoom|Fit|Full)/ })).toHaveCount(0);
      await expect(page.locator("#model-diagram-svg")).toBeVisible();
      await expect(page.getByRole("button", { name: /^(Hide|Show) the menu/ })).toHaveCount(0);
      await expect(page.locator("[data-side-nav-menu]")).toBeVisible();
      const tops = await Promise.all(
        [page.getByRole("button", { name: "See the impact" }), page.getByRole("button", { name: "Make live" }), page.getByRole("button", { name: "Discard draft" }), page.locator(".studio-model-actions summary")].map(
          async (l) => {
            const b = await l.boundingBox();
            return b === null ? Number.NaN : Math.round(b.y + b.height / 2);
          },
        ),
      );
      expect(Math.max(...tops) - Math.min(...tops), "centres " + tops.join(", ")).toBeLessThanOrEqual(2);
      expect(PATH).toContain("/studio/model");
    },
    MODEL_PERSON,
  );
});
