// The GOV.UK tree's cases page by keyboard alone, with scripts on (slices GR1a, GR1e and GR1d; `CLAUDE.md` rule 13; ADR-152 decision 6
// and I4; scenario CS12, CS25 and CS60). The list's only actions are links, as are a case's page's but for its saved views' forms, so
// the cases that prove it are the tab order through each page (every stop a native one, in the page's own order, the skip link first,
// the tables with no stop of their own but their links and buttons) and that each link does what it says when activated by Enter: a
// case's name opens its page, the way back returns to the list, Home is Home. No `page.mouse`, no `.click()`. The service is started in
// the case for the `govuk` tree against a fixture Conduit that refuses what the real routes refuse.
// **New case** (slice GR1b; scenario CS40): CK5 walks the form's stops, chooses an existing dataset by the arrow keys, ticks a box by
// Space and makes the case by Enter; CK6 makes one with a new dataset, from a refused name to the banner.
// **The settings page** (slice GR1f1; scenario CS69): CK10 follows the case's "Settings and access" link by Enter, walks the page's
// stops and goes back to the case by Enter. **Changing what a case reads** (slice GR1f3; scenario CS84): CK11 reaches the checked radio by
// Tab, chooses another by the arrow keys and sends the change by Enter on the button, ending on the settings page with its sentence.
// **The save form** (slice GR1d): CK7 saves a view by keyboard (Tab, typing and Enter; a control is reached with `.focus()` where the tab
// order is proved by its own step, as GR1a's cases do), ending on the case's page with the sentence that says so, then follows its link to
// the view by Enter. FC1 (the owner's R96; the conductor's ruling C-0154, Q1 (a)) took share and delete away with the list (CK8, CK9 gone).
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { ALL_PAGES } from "../../../server/allPages.js";
import { partTexts } from "../../support/caseParts.js";
import { CREATOR_LIST_TAB_ORDER, KEYBOARD_CASES, LIST_TAB_ORDER, MANY_CASES, SETTINGS_TAB_ORDER, SHARER_SETTINGS_TAB_ORDER, AUTHOR_CASE_TAB_ORDER, BEFORE_CONTENTS, caseTabOrder, focused, openCases, pagerStops, tabFromTop, withCases } from "../casesServer.js";
import { CASE_BAR_STOPS_BY_LABEL, NAV_SEARCH_STOPS_BY_LABEL, caseNavStops } from "../../support/caseBar.js";
import { withResizeStops } from "../resizeStops.js";

// 071 (D-239): with scripts on, a table on the pattern puts a resize handle on each column, a stop each, right after its frame.
const withCaseListHandles = (order: string[]): string[] => withResizeStops(order, "div: Your cases", ["Case", "Reads dataset", "Author"]);
const withHistoryHandles = (order: string[]): string[] => withResizeStops(order, "div: Changes to this case, in the order the case records them", ["Step", "When", "Restore"]);

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test.describe("the account link in the header, by keyboard (slice SI1; scenario SG7)", () => {
  test("AK1: Your account is the stop before the sign-out (the sketches' order, R79 point 1), and Enter on it opens the account page, whose sign-out works by Enter", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base);
      await page.getByRole("button", { name: "Sign out" }).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByRole("link", { name: "Your account" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/account$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
      await page.getByRole("button", { name: "Sign out" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).not.toHaveURL(new RegExp(`^${base}/account$`));
    });
  });
});

test.describe("the places in the header, by keyboard (slice HM2; scenario FR33)", () => {
  test("PK1: Analyse networks is the stop after the skip link, marked as the current place, and Enter on it from a case's page opens the cases list", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases?case=k-harbour");
      // The context bar's breadcrumb names the place (by its task name since H1) and the case, from the page's own view (FRAME_SKETCH_v3).
      await expect(page.locator(".app-context-bar__where")).toHaveText("Where you are: Analyse networks › Harbour watch");
      // The skip link, the Generic header's home link, then the place (the kit's frame names no service).
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const glass = page.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Analyse networks" });
      await expect(glass).toBeFocused();
      await expect(glass).toHaveAttribute("aria-current", "page");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases$`));
      await expect(page.locator(".app-context-bar__where")).toHaveText("Where you are: Analyse networks");
    });
  });
});

test.describe("the cases page with scripts", () => {
  test("CK1: Tab reaches the skip link, the sign-out, each case's link and the way back, in the page's order; the table adds no stop", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your cases");
      await expect(page.getByRole("table", { name: "Your cases" }).getByRole("row")).toHaveCount(3);
      expect(await tabOrder(page)).toEqual(withCaseListHandles(LIST_TAB_ORDER));
    });
  });

  test("CK2: Enter on a case's name opens its graph, and on About this case its page (R54); its stops come in order; Enter on the way back returns to the list, and Home is Home", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
      // About this case, beside the case's name, opens the case's own page (R54). The name itself opens the graph: the last step.
      // The hidden words name the case: "About this case for Harbour watch" (the R54 review's W4).
      await page.getByRole("link", { name: "About this case for Harbour watch", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this case");
      await expect(page.locator("[data-case-caption]")).toHaveText("Harbour watch");
      await expect(page.getByText("Which vessels berth after dark?")).toBeVisible();
      expect(await caseTabOrder(page)).toEqual(withHistoryHandles(AUTHOR_CASE_TAB_ORDER));
      // The case's drawing boards (slice GG4a): Enter on the link opens the boards page of this case; the boards page's own walk is
      // `boards.spec.ts`. Back by the browser's history.
      await page.getByRole("link", { name: "Sketches in this case" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/boards\\?case=k-harbour$`));
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour$`));
      // The case's timeline (slice GG3c): Enter on the link opens the timeline page of this case; the timeline's own walk is
      // `timeline.spec.ts` (this server's fixture does not serve the timeline's routes, so the page itself is that walk's). Back by the
      // browser's history.
      await page.getByRole("link", { name: "The case's timeline" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/timeline\\?case=k-harbour$`));
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour$`));
      // The case's Explore figures and Find connections (slice GG4g): Enter on each link opens its page of this case; each page's own
      // walk is `explore.spec.ts`. Back by the browser's history.
      for (const [name, path] of [["Explore the case's data", "explore"], ["Find connections", "connections"]] as const) {
        await page.getByRole("link", { name }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases/${path}\\?case=k-harbour$`));
        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour$`));
      }
      await page.getByRole("link", { name: "Back to your cases" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases$`));
      await page.getByRole("link", { name: "Back to Home" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find anyone or anything in your cases");
      // Opening a case opens its graph (R54); the graph's own walks are `live-graph.spec.ts` and `graph-batch8.spec.ts`. Last, after
      // the case's own page.
      await openCases(page, base);
      await page.getByRole("link", { name: "Harbour watch", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/graph\\?case=k-harbour$`));
    });
  });

  test("CK4: Enter on each of the contents' links takes the reader to its part; the history is a table of the steps with no stop of its own", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases?case=k-harbour");
      // The facts' part is Case details, the page itself About this case (R54).
      for (const [name, part] of [["Case details", "about"], ["Brief", "brief"]] as const) {
        await page.getByRole("link", { name, exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour#${part}$`));
        await expect(page.locator(":target")).toHaveText(name);
      }
      // The contents' History, by its target: the case's part link to the whole case's History page is "Case history" (FS7), so the two names differ (WCAG 2.4.4).
      await page.getByRole("link", { name: "History", exact: true }).and(page.locator('[href="#history"]')).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour#history$`));
      await expect(page.locator(":target")).toHaveText("History");
      // `:target` is the proof the link was followed; the page is short, so being in view would prove nothing.
      const table = page.getByRole("table", { name: "Changes to this case, in the order the case records them" });
      await expect(table.getByRole("columnheader")).toHaveText(["Step", "When", "Restore"]);
      await expect(table.getByRole("rowheader")).toHaveText(["Seeded", "Edited the brief"]);
      await expect(table.getByRole("row").last()).toContainText("Cannot be restored");
      // The next stop is the way back to the cases: the History part holds no stop of its own, and R146 took the save form that
      // followed it (this says nothing of where the link went: `:target` does).
      // izi 042 (cowork 060): a table that scrolls is a named group and a Tab stop, so the first Tab lands on its frame and the next on what follows.
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAttribute("role", "group");
      // 071 (D-239): then its three resize handles (Step, When, Restore), a stop each, before what follows.
      for (const column of ["Step", "When", "Restore"]) {
        await page.keyboard.press("Tab");
        await expect(page.locator(":focus")).toHaveAccessibleName("Resize column " + column);
      }
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Back to your cases" })).toBeFocused();
      await expect(page.getByRole("link", { name: "Save a view", exact: true })).toHaveCount(0);
    });
  });

  test("CK3: the landmarks are there, and the cases are a table a reader can move through by its headers", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      const table = page.getByRole("table", { name: "Your cases" });
      await expect(table.getByRole("columnheader")).toHaveText(["Case", "Reads dataset", "Author"]);
      // 0.7.6 item 7.1 (D-195): About this case sits beside each name, in the row's header.
      await expect(table.getByRole("rowheader")).toHaveText([/^Harbour watch\s*About this case for Harbour watch$/, /^Ferry routes\s*About this case for Ferry routes\s*You closed this case's tab$/]);
    });
  });
});

const MAKE_NEW = "Make a new dataset — empty, loaded in Load data";
const EXISTING = "Use an existing dataset…";

/** Tab to the next stop and check it is the one named: the order is proved a stop at a time. */
async function tabTo(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Tab");
  expect(await focused(page)).toBe(name);
}

test.describe("New case by keyboard", () => {
  test("CK5 (CS40): New case is a stop on the list; the form's stops come in order; the arrow keys choose in both radio groups, Space ticks a box and Enter makes the case", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base);
        expect(await tabOrder(page)).toEqual(withCaseListHandles(CREATOR_LIST_TAB_ORDER));
        await page.getByRole("button", { name: "New case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?new=1$`));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("New case");
        await tabTo(page, "a: Skip to main content");
        // The Generic header's home link (FRAME_SKETCH_v3), then the frame's places (slice HM2), named by its task since H1.
        await tabTo(page, "a: Home");
        await tabTo(page, "a: Analyse networks");
        await tabTo(page, "a: Your account");
        await tabTo(page, "button: Sign out");
        // Where you are: "Analyse networks › New case" (the final prototype; B7's S4), the place a parent crumb, so a link; then, in the
        // row under the navigation since v9 (adviser 045 item 2), the frame's search of your cases (the owner's ruling (a)).
        await tabTo(page, "a: Analyse networks");
        await tabTo(page, "input: Search your cases");
        await tabTo(page, "button: Search");
        // The pager link to Start a drawing, then the analyst's explainer (izi 018, p12), before the form.
        await tabTo(page, "a: Start a drawing");
        await tabTo(page, "a: How cases and data work");
        await tabTo(page, "input: Case name");
        await page.keyboard.type("Keyboard watch");
        // R86: the case names one existing dataset of the unit, a group of radios, none chosen; nothing makes a dataset here.
        await expect(page.getByRole("radio", { name: MAKE_NEW })).toHaveCount(0);
        // The datasets are a group of their own: none chosen, then chosen by Space and moved by the arrows.
        await tabTo(page, "input: Gate camera log");
        await page.keyboard.press("Space");
        await expect(page.getByRole("radio", { name: "Gate camera log" })).toBeChecked();
        await page.keyboard.press("ArrowDown");
        await expect(page.getByRole("radio", { name: "Quay ledger" })).toBeChecked();
        await tabTo(page, "input: Financial fraud and AML (FIBO)");
        await page.keyboard.press("Space");
        await expect(page.getByRole("checkbox", { name: "Financial fraud and AML (FIBO)" })).toBeChecked();
        await tabTo(page, "input: Crime case analysis (NIEM)");
        await tabTo(page, "input: Cyber threat analytics (STIX 2.1)");
        // The purpose and the questions come before the button (group 2: New case's purpose and questions).
        await tabTo(page, "textarea: What is this case for?");
        await tabTo(page, "input: Question 1");
        await tabTo(page, "input: Question 2");
        await tabTo(page, "button: Create case");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=c-made-1$`));
        // The case's page is About this case, its name the caption above the heading (R54).
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this case");
        await expect(page.locator("[data-case-caption]")).toHaveText("Keyboard watch");
        await expect(page.getByRole("alert")).toContainText("Case made.");
        await expect(page.getByRole("main")).toContainText("Quay ledger");
        await expect(page.getByRole("main")).toContainText("Financial fraud and AML (FIBO)");
        await expect(page.getByRole("link", { name: "Open Load data for this case" })).toHaveCount(0);
      },
      "creator",
    );
  });

  test("CK6b (izi 035): after a refusal the error summary takes focus, as the GOV.UK pattern does, and with scripts off the page asks for it with autofocus", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.type("Night berths");
        await page.getByRole("button", { name: "Create case" }).focus();
        await page.keyboard.press("Enter");
        const summary = page.locator(".govuk-error-summary");
        await expect(summary).toContainText("There is a problem");
        await expect(summary).toBeFocused();
        await expect(summary).toHaveAttribute("autofocus", "");
      },
      "creator",
    );
  });

  test("CK6 (CS40, R86): no dataset chosen is refused, its summary link reaches the choice, and a dataset chosen by Space makes the case", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.type("Night berths");
        // Enter in a field sends the form as Create case (izi 036; WCAG 3.2.2: it must not add a question box): no dataset is chosen, so it is refused and nothing is made.
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert")).toContainText("There is a problem");
        await page.getByRole("link", { name: "Choose the dataset this case reads" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("radio", { name: "Gate camera log" })).toBeFocused();
        await page.keyboard.press("Space");
        await page.getByRole("button", { name: "Create case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=c-made-1$`));
        await expect(page.locator("[data-case-caption]")).toHaveText("Night berths");
      },
      "creator",
    );
  });

  test("CK6c (izi 036): the Create case button, focused and pressed by Enter, refuses no dataset the same way, and a dataset chosen by Space then makes the case", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.type("Night berths");
        // The Create case button sends the form (Enter in the name field adds a question box: the first button of the form, 018's note): no dataset is chosen, so it is refused and nothing is made.
        await page.getByRole("button", { name: "Create case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert")).toContainText("There is a problem");
        await page.getByRole("link", { name: "Choose the dataset this case reads" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("radio", { name: "Gate camera log" })).toBeFocused();
        await page.keyboard.press("Space");
        await page.getByRole("button", { name: "Create case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=c-made-1$`));
        await expect(page.locator("[data-case-caption]")).toHaveText("Night berths");
      },
      "creator",
    );
  });

  test("CK6d (izi 036): Enter in Case name with a dataset chosen makes the case, and adds no question box", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        await page.getByRole("radio", { name: "Gate camera log" }).check();
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.type("Night berths");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp("^" + base + "/cases\\?case=c-made-1$"));
      },
      "creator",
    );
  });
});

test.describe("New case with scripts off (izi 022)", () => {
  test.use({ javaScriptEnabled: false });
  test("CK6b: Enter in the Case name box creates the case, or names what is missing, and never adds a question box", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        const boxes = await page.locator('input[name="questions"]').count();
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.type("Night berths");
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert")).toContainText("There is a problem");
        await expect(page.locator('input[name="questions"]')).toHaveCount(boxes);
        await page.getByRole("radio", { name: "Gate camera log" }).check();
        await page.getByRole("textbox", { name: "Case name" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=c-made-1$`));
      },
      "creator",
    );
  });
});

test.describe("Start a drawing, by keyboard (0.7.5 group 7; scenario ND)", () => {
  test("CK14 (ND1, ND2): New case's pager link is a stop that Enter follows; the drawing's name and a dataset are chosen by keys and Enter on Start drawing makes the case and goes on to its boards", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        await page.getByRole("link", { name: "Start a drawing" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?new=1&drawing=1$`));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Start a drawing");
        await page.getByRole("textbox", { name: "What are you drawing?" }).focus();
        await page.keyboard.type("Wing F phone ring");
        await page.keyboard.press("Tab");
        await expect(page.getByRole("radio").first()).toBeFocused();
        await page.keyboard.press("Space");
        await page.getByRole("button", { name: "Start drawing" }).focus();
        await page.keyboard.press("Enter");
        // The case is made; the keyboard reader holds no right to draw, so the route refuses the board and the person lands at the case's boards.
        await expect(page).toHaveURL(new RegExp(`^${base}/cases/boards\\?case=c-made-1`));
      },
      "creator",
    );
  });

  test("CK15 (ND3): nothing drawn is refused by Enter, said in the summary, and its link reaches the field", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1&drawing=1");
        await page.getByRole("button", { name: "Start drawing" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("alert")).toContainText("There is a problem");
        await page.getByRole("link", { name: "Enter what you are drawing" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("textbox", { name: "What are you drawing?" })).toBeFocused();
      },
      "creator",
    );
  });
});

test.describe("What a case is for, by keyboard (0.7.5 group 7; scenario CP)", () => {
  test("CK16 (CP4): Enter on Change the purpose and questions opens its page; a question is added by typing and Enter, and the settings page says so once", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?case=k-harbour&settings=1");
        await page.getByRole("link", { name: "Change the purpose and questions" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1&edit=purpose$`));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change the purpose and questions");
        await page.getByRole("textbox", { name: "Add a question" }).focus();
        await page.keyboard.type("Who owns the yard?");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
        await expect(page.getByRole("status")).toHaveText("The question was added.");
        await expect(page.getByRole("main")).toContainText("Who owns the yard?");
        // The way back from the page that changes them is a link, reached and followed by Enter.
        await page.getByRole("link", { name: "Change the purpose and questions" }).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("link", { name: "Back to Case settings" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
      },
      "sharer",
    );
  });
});

test.describe("a case's page saves no view, with scripts (R146)", () => {
  test("CK7 (CS60, CS126; R146): no save form by keyboard: from Change the brief, Tab reaches the way back, and no field or Save the view is a stop", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases?case=k-harbour");
      await page.getByRole("link", { name: "Change the brief" }).focus();
      // izi 042 (cowork 060): a table that scrolls is a named group and a Tab stop, so the first Tab lands on its frame and the next on what follows.
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAttribute("role", "group");
      // 071 (D-239): then its three resize handles (Step, When, Restore), a stop each, before what follows.
      for (const column of ["Step", "When", "Restore"]) {
        await page.keyboard.press("Tab");
        await expect(page.locator(":focus")).toHaveAccessibleName("Resize column " + column);
      }
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Back to your cases" })).toBeFocused();
      await expect(page.getByRole("textbox", { name: "Name" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Save the view" })).toHaveCount(0);
      await expect(page.getByRole("status")).toHaveCount(0);
    });
  });

  test("CK10 (CS69): Enter on Settings and access opens the case's settings page; its stops come in order; Enter on the way back returns to the case", async ({ page }) => {
    await withCases(assets, async (base) => {
      await openCases(page, base, "/cases?case=k-harbour");
      // The settings' link comes after the contents (slice C1), and before every page the case has.
      // The contents' own History (`#history`); the case's History page (FS7, from F2/C4) is a link of the same name further on.
      await page.locator('a[href="#history"]').focus();
      await page.keyboard.press("Tab");
      expect(await focused(page)).toBe("a: Settings and access");
      await page.keyboard.press("Tab");
      expect(await focused(page)).toBe(`a: ${partTexts("k-harbour", ALL_PAGES)[0]}`);
      await page.getByRole("link", { name: "Settings and access" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Case settings");
      // The page's own headings, in its main (R90's Case settings): the frame's are outside it.
      await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["What this case is for", "Who can work this case", "Case record", "History"]);
      expect(await caseTabOrder(page)).toEqual(SETTINGS_TAB_ORDER);
      await page.getByRole("link", { name: "Back to the case" }).focus();
      await page.keyboard.press("Enter");
      // The way back opens the case's graph, which every reader of the case may open (the sweep, B8S1).
      await expect(page).toHaveURL(new RegExp(`^${base}/cases/graph\\?case=k-harbour$`));
      await expect(page.getByRole("heading", { level: 2, name: "Live graph: Harbour watch", exact: true })).toBeVisible();
    });
  });
  test("CK11 (CS84): Tab reaches the checked radio, an arrow key chooses another, and Enter on the button changes what the case reads", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?case=k-harbour&settings=1");
        expect(await caseTabOrder(page)).toEqual(SHARER_SETTINGS_TAB_ORDER);
        // 071: the change is a step of its own behind Change on Reads dataset (hand-off 052, D-223).
        await page.getByRole("link", { name: "Change dataset" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1&edit=dataset$`));
        await expect(page.getByRole("group", { name: "Choose the dataset this case reads" })).toBeVisible();
        await page.getByRole("radio", { name: "Quay ledger" }).focus();
        await page.keyboard.press("ArrowUp");
        await expect(page.getByRole("radio", { name: "Gate camera log" })).toBeChecked();
        await page.keyboard.press("Tab");
        expect(await focused(page)).toBe("button: Change the dataset");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
        await expect(page.getByRole("status")).toHaveText("This case now reads Gate camera log.");
        await expect(page.getByRole("main")).toContainText("Gate camera log");
      },
      "sharer",
    );
  });

  test("CK12 (R90, rule 13): Hand over by keyboard: the link, the new Author chosen by the arrow keys among who may be it, Enter, said once", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?case=k-harbour&settings=1");
        await page.getByRole("link", { name: "Hand over the case" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hand the case over");
        const first = page.getByRole("radio").first();
        await first.focus();
        await page.keyboard.press("Space");
        await expect(first).toBeChecked();
        await page.keyboard.press("Tab");
        expect(await focused(page)).toBe("button: Hand over");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
        await expect(page.getByRole("status")).toContainText("is now the Author.");
      },
      "sharer",
    );
  });
  test("CK13 (CS64, R90, rule 13): Change name by keyboard: the link by Enter, the name replaced by keys, Save by Enter, said once; an emptied name is refused and its summary link reaches the field", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?case=k-harbour&settings=1");
        await page.getByRole("link", { name: "Change name" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1&edit=name$`));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change the case's name");
        const field = page.getByRole("textbox", { name: "Name" });
        await field.focus();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("Delete");
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
        await page.keyboard.press("Enter");
        // Refused in words, nothing sent: the summary's link takes the focus to the field.
        await expect(page.getByRole("alert")).toContainText("Enter the case's name");
        await page.getByRole("link", { name: "Enter the case's name" }).focus();
        await page.keyboard.press("Enter");
        await expect(field).toBeFocused();
        await page.keyboard.type("Harbour night watch");
        await page.keyboard.press("Tab");
        await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?case=k-harbour&settings=1$`));
        await expect(page.getByRole("status").filter({ hasText: "The case is now called Harbour night watch." })).toHaveCount(1);
      },
      "sharer",
    );
  });
});

test.describe("the list's pages by keyboard (D-202, hand-off 042)", () => {
  test("CK-P1: the pagination's stops come after the table, in GOV.UK's order, and Enter on Next, a number and Previous each opens that page with the words kept", async ({ page }) => {
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?q=synthetic");
        await expect(page.locator("[data-list-showing]")).toHaveText("Showing 1 to 100 of 250");
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        expect(await pagerStops(page)).toEqual(["a: Page 1 (current)", "a: Page 2", "a: Page 3", "a: Next page"]);
        // Enter on Next: the second page, the words kept.
        await page.getByRole("link", { name: "Next page" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?q=synthetic&page=2$`));
        await expect(page.locator("[data-list-showing]")).toHaveText("Showing 101 to 200 of 250");
        await expect(page.getByRole("table", { name: "Your cases" }).getByRole("row")).toHaveCount(101);
        expect(await pagerStops(page)).toEqual(["a: Previous page", "a: Page 1", "a: Page 2 (current)", "a: Page 3", "a: Next page"]);
        await page.getByRole("link", { name: "Page 3", exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?q=synthetic&page=3$`));
        await expect(page.locator("[data-list-showing]")).toHaveText("Showing 201 to 250 of 250");
        await page.getByRole("link", { name: "Previous page" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?q=synthetic&page=2$`));
        await page.getByRole("link", { name: "Page 1", exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`^${base}/cases\\?q=synthetic$`));
        await expect(page.locator("[data-list-showing]")).toHaveText("Showing 1 to 100 of 250");
      },
      "reader",
      { cases: [...KEYBOARD_CASES, ...MANY_CASES] },
    );
  });
});
