// Admin › Ask safeguards with scripts switched off (0.7.6 item 4.1; ADR-152 decision 6; `CLAUDE.md` rule 13): the same walks as the keyboard
// spec (`../askSafeguardsWalk.ts`), in a browser with no script, so every form posts and draws its answer; each Enter by `focusThenEnter`.
// No `page.mouse`, no `.click()`.
import { test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { WATCH_ASK } from "../adminAskSafeguardsWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { noAuditLink, open, walkAuditLink, walkClose, walkTabs, walkWatch, walkWords, withAskSafeguards } from "../askSafeguardsWalk.js";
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

test.describe("Admin › Ask safeguards with scripts off", () => {
  test("SK1: each of the six tabs by its link and Enter, said as the current one", async ({ page }) => {
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await walkTabs(page, press);
    });
  });

  test("SK2: an open alert closed by keyboard: its link, the reason typed, Close the alert by Enter, the banner once", async ({ page }) => {
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await walkClose(page, press);
    });
  });

  test("SK3: a watch turned on by the arrow keys, its threshold typed, saved by Enter", async ({ page }) => {
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await walkWatch(page, press);
    });
  });

  test("SK4: a word added by Enter in its field, then removed by its button and the question's red button", async ({ page }) => {
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await walkWords(page, press);
    });
  });

  test("SK5: the link to the audit of the watch's own work is followed by Enter for a holder of read_audit, and is not there without it", async ({ page }) => {
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await walkAuditLink(page, press);
    }, [WATCH_ASK, "read_audit"]);
    await withAskSafeguards(assets, async (base) => {
      await open(page, base);
      await noAuditLink(page);
    });
  });
});
