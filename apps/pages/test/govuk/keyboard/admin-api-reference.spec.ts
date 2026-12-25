// Admin › API register by keyboard alone, with scripts on (0.7.6 item API-1; `CLAUDE.md` rule 13): a group and a route opened, the filter
// typed and sent, the download followed, by Tab, typing and Enter alone (`../apiReferenceWalk.ts`). No `page.mouse`, no `.click()`.
import { test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { open, walkDownload, walkFilter, walkOpen, walkSquare, walkViews, withApiReference } from "../apiReferenceWalk.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const press = async (page: Page, target: Locator): Promise<void> => {
  await target.focus();
  await page.keyboard.press("Enter");
};

test.describe("Admin › API register with scripts", () => {
  test("AK1: a group folded and opened by Enter on their summaries", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkOpen(page, press);
    });
  });

  test("AK4: a map square followed by Enter to the route's page and back", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkSquare(page, press);
    });
  });

  test("AK5: the views are links followed by Enter", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkViews(page, press);
    });
  });

  test("AK2: the filter typed and sent by Enter", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkFilter(page);
    });
  });

  test("AK3: the download link followed by Enter", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkDownload(page, press);
    });
  });
});
