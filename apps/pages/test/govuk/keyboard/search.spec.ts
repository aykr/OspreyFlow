// The GOV.UK tree's case search page by keyboard alone, with scripts on (slice GG3a; `CLAUDE.md` rule 13; ADR-152 decision 6 and I4;
// scenario SP13). The page's actions are a form and links, so the cases that prove it are the tab order through the page (every stop a
// native one, in the page's own order) and each action done: words typed and searched by Enter and by the button, a dataset ticked by
// Space, a type unticked by Space, Where from chosen by an arrow (each applying itself, v9: hand-off 052), More filters opened by Enter,
// the dates sent by Filter, each page of results followed, the error summary's link followed to its field, and the ways back.
// No `page.mouse`, no `.click()`. The service is started in the case for the `govuk` tree against a fixture Conduit that refuses what
// the real route refuses.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { withResizeStops } from "../resizeStops.js";
import { FIRST_TAB_ORDER, RESULTS_TAB_ORDER, fieldTabOrder, openSearch, searches, withSearch } from "../searchServer.js";

let assets: Assets;
let packed: Assets | undefined;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the case search page with scripts", () => {
  test("SP13: Tab reaches the skip link, the sign-out, each field, Search, the pages' links and the ways back, in the page's order", async ({ page }) => {
    await withSearch(assets, async (base) => {
      await openSearch(page, base);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search results");
      expect(await fieldTabOrder(page)).toEqual(FIRST_TAB_ORDER);
      await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
      await expect(page.getByRole("table", { name: "Results for ‘berth’" }).getByRole("row")).toHaveCount(21);
      // hand-off 061 (D-239): the results table is on the frame, so each column has a handle, right after the table's own stop (scripts-off keeps the list as it is).
      expect(await fieldTabOrder(page)).toEqual(withResizeStops(RESULTS_TAB_ORDER, "div: Organisation: Results for ‘berth’", ["Choose", "Name", "Why it matched", "Source", "Marking", "On the graph", "Action"]));
    });
  });

  test("SP13: the search is run by Enter, each page followed by the library's pagination, and each filter applied by keyboard: a dataset ticked by Space, a type unticked, Where from chosen by an arrow, the dates by Filter", async ({ page }) => {
    await withSearch(assets, async (base, conduit) => {
      await openSearch(page, base);
      await page.getByRole("textbox", { name: "Search this case" }).focus();
      await page.keyboard.type("berth");
      await page.keyboard.press("Enter");
      await expect(page.getByText("23 results", { exact: true })).toBeVisible();
      await expect(page.getByText("Showing 1 to 20 of 23", { exact: true })).toBeVisible();
      expect(searches(conduit)).toEqual(["POST /v1/investigations/k-harbour/search"]);
      const pages = page.getByRole("navigation", { name: "Pages of results" });
      await pages.getByRole("link", { name: "Next page" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Showing 21 to 23 of 23", { exact: true })).toBeVisible();
      await expect(page.getByRole("table").getByRole("row")).toHaveCount(5); // two tables (Organisation, Person), each with its header row
      await pages.getByRole("link", { name: "Previous page" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Showing 1 to 20 of 23", { exact: true })).toBeVisible();
      // More filters is a native fold, opened by Enter on its summary; a dataset ticked by Space applies itself (v9, hand-off 052), and
      // the focus comes back to the box it was on.
      await page.locator("summary", { hasText: "More filters" }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("checkbox", { name: "Gate camera log (11)" }).focus();
      await page.keyboard.press("Space");
      await expect(page).toHaveURL(/[?&]dataset=ds-gate(&|$)/);
      await expect(page.getByText("11 results", { exact: true })).toBeVisible();
      await expect(page.getByRole("checkbox", { name: "Gate camera log (11)" })).toBeChecked();
      await expect(page.getByRole("checkbox", { name: "Gate camera log (11)" })).toBeFocused();
      expect(searches(conduit)).toHaveLength(4);
      // A type unticked by Space applies itself too; the line then counts what the ticked types hold.
      await page.getByRole("checkbox", { name: /^Organisations \(/ }).focus();
      await page.keyboard.press("Space");
      await expect(page).toHaveURL(/[?&]type=Person(&|$)/);
      await expect(page.getByRole("checkbox", { name: /^Organisations \(/ })).not.toBeChecked();
      await expect(page.getByRole("checkbox", { name: /^Organisations \(/ })).toBeFocused();
      // Where from is one stop, a drop-down: the arrow key chooses and Enter applies it (WCAG 3.2.2: no reload on each arrow).
      await page.getByRole("combobox", { name: "Where from" }).focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]where=dataset(&|$)/);
      await expect(page.getByRole("combobox", { name: "Where from" })).toHaveValue("dataset");
      await expect(page.getByRole("combobox", { name: "Where from" })).toBeFocused();
      // The dates are typed, not chosen: nothing applies itself while they are typed; Filter, shown while More filters is open, sends them.
      const filter = page.getByRole("button", { name: "Filter", exact: true });
      const before = searches(conduit).length;
      await page.getByRole("textbox", { name: "Day" }).first().focus();
      await page.keyboard.type("1");
      await page.keyboard.press("Tab");
      await page.keyboard.type("4");
      await page.keyboard.press("Tab");
      await page.keyboard.type("2026");
      expect(searches(conduit)).toHaveLength(before);
      await expect(filter).toBeVisible();
      expect(((await page.locator("[data-search-apply]").boundingBox())?.width ?? 0) > 20).toBe(true);
      await filter.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]from-year=2026(&|$)/);
      await expect(page).toHaveURL(/[?&]where=dataset(&|$)/);
    });
  });

  test("SF3 (WCAG 3.2.2): the arrows move Where from without a reload; leaving it applies the choice once, Enter applies it, a pointer's choice applies at once; the page says so beforehand", async ({ page }) => {
    await withSearch(assets, async (base, conduit) => {
      await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
      // Advised beforehand, at the top of the filters, and only where the script runs.
      const side = page.locator(".search-layout__side");
      await expect(side.getByText("The results update as you choose.", { exact: true })).toBeVisible();
      const where = page.getByRole("combobox", { name: "Where from" });
      const asked = searches(conduit).length;
      const url = page.url();
      await where.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(where).toHaveValue("added");
      await page.waitForTimeout(500);
      expect(page.url()).toBe(url);
      expect(searches(conduit)).toHaveLength(asked);
      // Tab away: applied once, with the value the arrows reached.
      await page.keyboard.press("Tab");
      await expect(page).toHaveURL(/[?&]where=added(&|$)/);
      expect(searches(conduit)).toHaveLength(asked + 1);
      await expect(page.getByRole("combobox", { name: "Where from" })).toHaveValue("added");
      // Back to where it was and away again: nothing differs from what was applied, so nothing is sent.
      const applied = page.url();
      await page.getByRole("combobox", { name: "Where from" }).focus();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Tab");
      await page.waitForTimeout(500);
      expect(page.url()).toBe(applied);
      expect(searches(conduit)).toHaveLength(asked + 1);
      // Enter applies a choice made by the arrows.
      await page.getByRole("combobox", { name: "Where from" }).focus();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]where=dataset(&|$)/);
      expect(searches(conduit)).toHaveLength(asked + 2);
      // A choice made with no key (a pointer's, which closes the list) applies at once.
      await page.getByRole("combobox", { name: "Where from" }).selectOption("everything");
      await expect(page).toHaveURL(/[?&]where=everything(&|$)/);
      expect(searches(conduit)).toHaveLength(asked + 3);
    });
  });

  test("SF1: with scripts on, Filter is out of sight until it has the focus (More filters closed), and shown when Tab reaches it", async ({ page }) => {
    // The pack's stylesheet is what hides it (`plain.css`), so this walk is served the packed assets, as a deployment is.
    await withSearch(packed ?? (packed = await buildPackedAssets()), async (base) => {
      await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
      await expect(page.locator("form.search-filters")).toHaveClass(/search-filters--auto/);
      const filter = page.getByRole("button", { name: "Filter", exact: true });
      // The button keeps its own box; what is out of sight is its holder, clipped to a pixel.
      const holder = page.locator("[data-search-apply]");
      expect((await holder.boundingBox())?.width ?? 0).toBeLessThanOrEqual(1);
      await page.locator("summary", { hasText: "More filters" }).focus();
      await page.keyboard.press("Tab");
      await expect(filter).toBeFocused();
      expect(((await holder.boundingBox())?.width ?? 0) > 20).toBe(true);
    });
  });

  test("SP13: a refused search says so, its summary's link goes to the field by Enter, and the ways back are links", async ({ page }) => {
    await withSearch(assets, async (base) => {
      await openSearch(page, base);
      await page.getByRole("textbox", { name: "Search this case" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert")).toContainText("There is a problem");
      await page.getByRole("link", { name: "Enter the words to search for" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("textbox", { name: "Search this case" })).toBeFocused();
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      await page.getByRole("link", { name: "Back to Home" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/$`));
      await openSearch(page, base);
      await expect(page.getByRole("link", { name: "Back to this case" })).toHaveAttribute("href", "/cases/graph?case=k-harbour"); // the R54 fixes' review, N3
    });
  });
});

// The governing prototype (6 December 2026): the words are the navigation's Search's, which holds them on the results; the page says where
// to search again; the filters beside the results keep the words. By keyboard alone.
test("SR-K1: the navigation's Search holds the words; Enter there searches anew; a filter ticked by Space keeps the words", async ({ page }) => {
  await withSearch(assets, async (base, conduit) => {
    await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
    const box = page.getByRole("textbox", { name: "Search this case" });
    await expect(box).toHaveValue("berth");
    await expect(page.getByText("For “berth”. To search again, use the search bar at the top of the page.")).toBeVisible();
    await expect(page.getByRole("main").getByRole("textbox", { name: /search|words/i })).toHaveCount(0);
    await page.locator("summary", { hasText: "More filters" }).focus();
    await page.keyboard.press("Enter");
    // A tick applies itself (v9, hand-off 052), keeping the words.
    await page.getByRole("checkbox", { name: "Quay ledger (12)" }).focus();
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/[?&]q=berth(&|$)/);
    await expect(page).toHaveURL(/[?&]dataset=ds-quay(&|$)/);
    await expect(page.getByRole("textbox", { name: "Search this case" })).toHaveValue("berth");
    await page.getByRole("textbox", { name: "Search this case" }).focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("operator");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${base}/cases/search?case=k-harbour&q=operator`);
    await expect(page.getByText("For “operator”. To search again, use the search bar at the top of the page.")).toBeVisible();
    expect(searches(conduit)).toHaveLength(3);
  });
});

// GG2f1b (scenario GW136): an Editor's Add to the case's graph is a stop after its hit's row, and Enter adds the hit; the person stays on
// the same search (REQ-069, 0.7.5), told what was added, and its link opens the case's live graph by Enter. A Viewer's results have no such
// stop (SP13 above).
test("GS1: an Editor's Add to the case's graph is reached by Tab after its row; Enter adds the hit, the search says so, and its link opens the live graph", async ({ page }) => {
  const added: string[] = [];
  await withSearch(
    assets,
    async (base) => {
      await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
      const buttons = page.getByRole("button", { name: /^Add .* to the case's graph$/ });
      await expect(buttons.first()).toBeVisible();
      const first = buttons.first();
      const name = (await first.getAttribute("aria-label")) ?? "";
      // From the filters' Filter (the page's own form, beside the results), past How are these connected? and the first row's Choose.
      await page.getByRole("button", { name: "Filter" }).focus();
      for (let i = 0; i < 14 && !(await first.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/search\\?case=k-harbour&q=berth$`));
      await expect(page.getByRole("alert")).toContainText("has been added to the case's graph.");
      await page.getByRole("link", { name: "Open the case's graph" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/graph\\?case=k-harbour$`));
      expect(added).toHaveLength(1);
      expect(name).toMatch(/^Add .+ to the case's graph$/);
    },
    "editor",
    added,
  );
});

// FE5 (R97; the final prototype's search screen): How are these connected? Each result's Choose box is a stop before its row's own, ticked
// by Space; the button is a stop after Search, pressed by Enter. One chosen is refused in words, linked to the first box, the choice kept;
// two land on the case's graph with both in the address, and no search is asked on the way.
test("CK1: results chosen by Space and How are these connected? by Enter: one is refused, linked and kept; two open the case's graph with both", async ({ page }) => {
  await withSearch(assets, async (base, conduit) => {
    await openSearch(page, base, "/cases/search?case=k-harbour&q=berth");
    const first = page.getByRole("checkbox", { name: "Choose Berth operator 1", exact: true });
    const connect = page.getByRole("button", { name: "How are these connected?" });
    await expect(page.getByText("Choose 2 to 25 results.")).toBeVisible();
    await page.getByRole("button", { name: "Filter", exact: true }).focus();
    // The results' table is a scroll region and a stop (hand-off 091), then the first Choose box; How are these connected? stands above the
    // filters now (the prototype's order), so it is reached by its own focus.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("group", { name: "Organisation: Results for ‘berth’" })).toBeFocused();
    // hand-off 061 (D-239): then the table's seven column handles (Choose, the five columns, Action), then the first Choose box.
    for (let i = 0; i < 7; i += 1) {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("group", { name: "Organisation: Results for ‘berth’" }).getByRole("separator").nth(i)).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(first).toBeFocused();
    await page.keyboard.press("Space");
    await expect(first).toBeChecked();
    await connect.focus();
    await expect(connect).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Choose between 2 and 25 results");
    await expect(page.getByRole("checkbox", { name: "Choose Berth operator 1", exact: true })).toBeChecked();
    expect(searches(conduit)).toHaveLength(2);
    await page.getByRole("link", { name: "Choose between 2 and 25 results" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("checkbox", { name: "Choose Berth operator 1", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox", { name: "Choose Berth operator 2", exact: true })).toBeFocused();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: "How are these connected?" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${base}/cases/graph?case=k-harbour&analyse=connected&choose=nd-k-1&choose=nd-k-2#analyse`);
    expect(searches(conduit)).toHaveLength(2);
  });
});
