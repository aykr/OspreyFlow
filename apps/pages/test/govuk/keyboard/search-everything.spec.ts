// Search results' Everything you can open by keyboard alone, with scripts on (W15, hand-off 024; `CLAUDE.md` rule 13; scenario SP25):
// Home's search box sends the words by Enter; a kind unticked in Show by Space; Probable matches chosen by an arrow; Filter by Enter;
// the In this case tab and a result's name followed by Enter. No `page.mouse`, no `.click()`. The service is started for the `govuk`
// tree against a fixture Conduit that refuses what `POST /v1/search` refuses.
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

test.describe("Search results' Everything you can open with scripts", () => {
  test("SP25: Home's box by Enter, a kind unticked by Space, Probable matches by an arrow, Filter by Enter, and the links by Enter", async ({ page }) => {
    await withEverything(assets, async (base, conduit) => {
      await openEverything(page, base, "/");
      await page.getByRole("textbox", { name: "Search everything you can open" }).focus();
      await page.keyboard.type("berth");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/search?scope=everything&q=berth`);
      await expect(page.getByText("Results for “berth”", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Berthold, Sam" })).toBeVisible();
      await expect(page.getByText("2 records, probably the same person", { exact: true })).toBeVisible();
      // Nothing of the case the person may not open.
      await expect(page.getByText(/Hidden|Berth closed inquiry|Closed ledger/)).toHaveCount(0);
      expect(everythingSearches(conduit)).toEqual([{ query: "berth", page: 1, page_size: 20, strictness: "balanced" }]);

      // Show: Phones unticked by Space; nothing applies itself (no script on this form): Filter sends it.
      await page.getByRole("checkbox", { name: "Phones" }).focus();
      await page.keyboard.press("Space");
      await expect(page.getByRole("checkbox", { name: "Phones" })).not.toBeChecked();
      // Probable matches: one stop, the chosen radio; an arrow moves the choice to Group at Strict.
      await page.getByRole("radio", { name: "Group at Balanced" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: "Group at Strict" })).toBeChecked();
      expect(everythingSearches(conduit)).toHaveLength(1);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Filter", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]strictness=strict(&|$)/);
      await expect(page).toHaveURL(/[?&]type=Person(&|$)/);
      await expect(page).toHaveURL(/[?&]type=cases(&|$)/);
      expect(everythingSearches(conduit)[1]).toEqual({ query: "berth", page: 1, page_size: 20, strictness: "strict", groups: ["Person"] });
      await expect(page.getByRole("radio", { name: "Group at Strict" })).toBeChecked();
      await expect(page.getByRole("checkbox", { name: "Phones" })).not.toBeChecked();

      // A result's name is a link, followed by Enter to the person's page in their first case.
      await focusThenEnter(page, page.getByRole("link", { name: "Berthold, Sam", exact: true }));
      await expect(page).toHaveURL(`${base}/cases/person?case=k-quay&node=nd-sam-1`);
    });
  });

  test("SP25: from a case's search, In this case is a link back, followed by Enter", async ({ page }) => {
    await withEverything(assets, async (base) => {
      await openEverything(page, base, "/cases/search?scope=everything&q=berth&case=k-quay");
      const tabs = page.getByRole("navigation", { name: "Where to search" });
      await expect(tabs.getByText("Everything you can open", { exact: true })).toHaveAttribute("aria-current", "page");
      await focusThenEnter(page, tabs.getByRole("link", { name: "In this case" }));
      await expect(page).toHaveURL(`${base}/cases/search?case=k-quay&q=berth`);
    });
  });

  test("SP25: on this page the bar at the top searches everything again: new words and Enter; a refusal's summary link reaches the bar by Enter", async ({ page }) => {
    // Hand-off 032 (answers 7 and 12): v9's sentence says to search again with the bar at the top; on this page that bar is the everything search.
    await withEverything(assets, async (base, conduit) => {
      await openEverything(page, base, "/cases/search?scope=everything&q=berth&case=k-quay");
      const bar = page.locator(".app-context-bar").getByRole("textbox", { name: "Search everything you can open" });
      await expect(bar).toHaveValue("berth");
      await bar.focus();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Berthold");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${base}/cases/search?scope=everything&case=k-quay&q=Berthold`);
      expect(everythingSearches(conduit).at(-1)).toEqual({ query: "Berthold", page: 1, page_size: 20, strictness: "balanced" });
      // Words the route refuses (none at all): the summary's link takes the focus to the bar, by Enter.
      await openEverything(page, base, "/cases/search?scope=everything&q=");
      await focusThenEnter(page, page.getByRole("main").getByRole("link", { name: "Enter the words to search for" }));
      await expect(page.locator(".app-context-bar").getByRole("textbox", { name: "Search everything you can open" })).toBeFocused();
    });
  });
});
