// Search results' Everything you can open with scripts switched off (W15, hand-off 024; ADR-152 decision 6 and invariant I4; scenario
// SP25): Home's box, Show, Probable matches and Filter are plain GET forms, and the tabs and the results plain links, so the search and
// each choice complete with no script. `../keyboard/search-everything.spec.ts` is the keyboard's walk with scripts on.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { everythingSearches, openEverything, withEverything } from "../everythingServer.js";
import { focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("Search results' Everything you can open with scripts switched off", () => {
  test("SP25: Home's box sends the words; a tick, a grouping and Filter search again; the tab and a case are links", async ({ page }) => {
    await withEverything(assets, async (base, conduit) => {
      await openEverything(page, base, "/");
      await page.getByRole("textbox", { name: "Search everything you can open" }).focus();
      await page.keyboard.type("berth");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/search?scope=everything&q=berth`);
      await expect(page.getByRole("heading", { level: 2, name: "Berthold, Sam" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Berth gate watch" })).toBeVisible();
      await expect(page.getByText("You are the Viewer · reads Gate camera log", { exact: true })).toBeVisible();
      await expect(page.getByText(/Hidden|Berth closed inquiry|Closed ledger/)).toHaveCount(0);

      // Don't group, by the keyboard, sent by Filter: the two records come back apart.
      await page.getByRole("radio", { name: "Group at Balanced" }).focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: "Don't group" })).toBeChecked();
      expect(everythingSearches(conduit)).toHaveLength(1);
      await focusThenEnter(page, page.getByRole("button", { name: "Filter", exact: true }));
      await expect(page).toHaveURL(/[?&]strictness=none(&|$)/);
      await expect(page.getByRole("heading", { level: 2, name: "S Berthold" })).toBeVisible();
      await expect(page.getByText("2 records, probably the same person", { exact: true })).toHaveCount(0);
      // Filter sends every box ticked, so the kinds go to the route by name: the same search.
      expect(everythingSearches(conduit)[1]).toEqual({ query: "berth", page: 1, page_size: 20, strictness: "none", groups: ["Person", "Phone"] });

      // Cases alone: the records are not drawn.
      for (const kind of ["People", "Phones"]) {
        await page.getByRole("checkbox", { name: kind }).focus();
        await page.keyboard.press("Space");
      }
      await focusThenEnter(page, page.getByRole("button", { name: "Filter", exact: true }));
      await expect(page).toHaveURL(/[?&]type=cases(&|$)/);
      await expect(page.locator("[data-everything-result] h2")).toHaveText(["Quay berths", "Berth gate watch"]);

      // A case's name is a link to its graph.
      await focusThenEnter(page, page.getByRole("link", { name: "Berth gate watch" }));
      await expect(page).toHaveURL(`${base}/cases/graph?case=k-gate`);
    });
  });

  test("SP25: from a case's search, In this case is a plain link back", async ({ page }) => {
    await withEverything(assets, async (base) => {
      await openEverything(page, base, "/cases/search?scope=everything&q=berth&case=k-quay");
      await focusThenEnter(page, page.getByRole("navigation", { name: "Where to search" }).getByRole("link", { name: "In this case" }));
      await expect(page).toHaveURL(`${base}/cases/search?case=k-quay&q=berth`);
    });
  });

  test("SP25: the bar at the top searches everything again, a plain GET form", async ({ page }) => {
    await withEverything(assets, async (base, conduit) => {
      await openEverything(page, base, "/cases/search?scope=everything&q=berth");
      const bar = page.locator(".app-context-bar").getByRole("textbox", { name: "Search everything you can open" });
      await bar.focus();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Berth");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/search?scope=everything&q=Berth`);
      await expect(page.getByRole("heading", { level: 2, name: "Berthold, Sam" })).toBeVisible();
      expect(everythingSearches(conduit).at(-1)).toEqual({ query: "Berth", page: 1, page_size: 20, strictness: "balanced" });
    });
  });
});
