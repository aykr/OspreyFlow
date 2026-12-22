// Admin › API reference with scripts switched off (0.7.6 item API-1; ADR-152 decision 6; `CLAUDE.md` rule 13): the same walks as the
// keyboard spec (`../apiReferenceWalk.ts`), in a browser with no script, so the folds are the browser's own and the filter is a plain GET;
// each Enter by `focusThenEnter`. No `page.mouse`, no `.click()`.
import { test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { open, walkDownload, walkFilter, walkOpen, withApiReference } from "../apiReferenceWalk.js";
import { focusThenEnter } from "../focusThenEnter.js";

test.use({ javaScriptEnabled: false });

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const press = (page: Page, target: Locator): Promise<void> => focusThenEnter(page, target);

test.describe("Admin › API reference with scripts off", () => {
  test("AK1: a group and a route opened by Enter on their summaries", async ({ page }) => {
    await withApiReference(assets, async (base) => {
      await open(page, base);
      await walkOpen(page, press);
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
