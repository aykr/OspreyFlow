// Admin › Ask safeguards by keyboard alone, with scripts on (0.7.6 item 4.1; `CLAUDE.md` rule 13): the six tabs, an alert closed, a watch
// changed, a word added and removed, by Tab, the arrow keys, typing and Enter alone (`../askSafeguardsWalk.ts`). No `page.mouse`, no
// `.click()`.
import { test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { WATCH_ASK } from "../adminAskSafeguardsWorld.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { noAuditLink, open, walkAuditLink, walkClose, walkTabs, walkWatch, walkWords, withAskSafeguards } from "../askSafeguardsWalk.js";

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

test.describe("Admin › Ask safeguards with scripts", () => {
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
