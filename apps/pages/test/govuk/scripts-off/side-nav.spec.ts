// The side menu with scripts off (0.7.5, the owner's ruling: open by default, and open with no button when scripts are off; `CLAUDE.md`
// rule 13; `modules/side-nav.ts`). Hiding is an enhancement: with no script the server's page is whole, the menu drawn, and there is
// nothing to press that does nothing. `../keyboard/side-nav.spec.ts` is the same menu with scripts on.
//   SO1  Load data's menu is drawn open, every leaf of the open step reachable, and no Hide or Show control is on the page
//   SO2  a setting a browser kept does not hide it: with no script nothing reads the setting
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openStudio, withStudio } from "../studioServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the side menu with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("SO1: the menu is drawn open with every leaf of the open step, and there is no Hide or Show", async ({ page }) => {
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await expect(page.locator("[data-side-nav-menu]")).toBeVisible();
      await expect(page.getByRole("link", { name: "Proposals and versions" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Hide the menu|Show the menu/ })).toHaveCount(0);
      await expect(page.locator("[data-side-nav]")).not.toHaveAttribute("data-side-nav-state", /.+/);
    });
  });

  test("SO2: nothing the browser kept hides the menu", async ({ page, context }) => {
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem("ospreyflow.side-nav", "hidden");
      } catch {
        // none
      }
    });
    await withStudio(assets, async (base) => {
      await openStudio(page, base);
      await expect(page.locator("[data-side-nav-menu]")).toBeVisible();
    });
  });
});
