// The GOV.UK Home with scripts switched off (slice HM1, its cards since ruling R18; ADR-152 decision 6 and invariant I4; scenario HO9):
// the same page, and its cards' links still open their places by Enter, because the page needs no script; so does R18's "Continue:",
// which names the case the reader last opened. Since the frozen v9 prototype (adviser 045 item 3) Home's search is the page's own, a GET
// form: HO3-off sends it with no script.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { openCases, withCases } from "../casesServer.js";
import { focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the GOV.UK Home with scripts switched off", () => {
  test("HO1-off: Analyse networks' card opens the cases list by Enter, with no script", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/");
      const card = page.getByRole("main").getByRole("heading", { level: 2, name: "Analyse networks" }).getByRole("link");
      await focusThenEnter(page, card);
      await expect(page).toHaveURL(new RegExp(`^${base}/cases$`));
    });
  });

  test("HO2-off: after a case is opened, Continue: names it on the card and opens it by Enter, with no script", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/");
      const recent = page.locator('main [data-part="recent"] a').first();
      const name = (await recent.textContent())?.trim() ?? "";
      expect(name).not.toBe("");
      await focusThenEnter(page, recent);
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/graph\\?case=`)); // Opening a case opens its graph (R54).
      const opened = page.url();
      // Home again in the same session (not signed in afresh): the session keeps the last case.
      await page.goto(base + "/");
      const card = page.getByRole("main").getByRole("region", { name: "Analyse networks" });
      const resume = card.getByRole("link", { name, exact: true });
      await expect(card.locator('[data-part="line"]').filter({ hasText: "Continue:" })).toHaveText(`Continue: ${name}`);
      await focusThenEnter(page, resume);
      await expect(page).toHaveURL(opened);
    });
  });

  test("HO3-off: Home's search, typed and sent by Enter, opens the everything search, with no script", async ({ page }) => {
    // W15 (hand-off 024): Home's box opens Search results' Everything you can open (`POST /v1/search`), no longer the case list's search
    // of names, whose row box kept the words; the page's own line says them. What it draws is `search-everything.test.ts`'s.
    await withCases(assets, async (base) => {
      await openCases(page, base, "/");
      const box = page.getByRole("main").getByRole("search").getByRole("textbox", { name: "Search everything you can open" });
      await box.focus();
      await page.keyboard.type("Harbour");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/search\\?scope=everything&q=Harbour$`));
      await expect(page.getByRole("main").getByText("For “Harbour”. To search again, use the search bar at the top of the page.", { exact: true })).toBeVisible();
    });
  });
});
