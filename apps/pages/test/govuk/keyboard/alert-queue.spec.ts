// The GOV.UK tree's alert queue by keyboard alone, with scripts on (slice RM1a; `CLAUDE.md` rule 13; ADR-152 decision 6 and I4; scenario AQ9).
// The page has no action of its own beyond links (it is read-only: nothing closes, assigns or edits), so the cases that prove it are the tab
// order through the queue and through the list of cases, in the page's own order with the skip link first, and that Enter on a link does what
// it says. The service is the real one for the `govuk` tree; the Conduit answers with the real queue route's and case list's own answers (the
// golden Conduit, slice RM1b), so the rows and the cases are the route's. No `page.mouse`, no `.click()`.
import { FOOTER_TAB_STOPS } from "../../support/footerStops.js";
import { treeStopsWithHide as treeStops } from "../../support/placeTree.js";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { goldenConduit, goldenOf, goldenReaders } from "../../support/goldenConduit.js";
import type { GoldenConduit } from "../../support/goldenConduit.js";
import { startQueueService } from "../alertQueueServer.js";
import { buildScratchAssets, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets, Govuk } from "../helpServer.js";
import { pagerStops } from "../casesServer.js";
import { focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const ROUTES = ["alert-queue-route", "case-list-route", "alert-address-route", "alert-explain-route"];
const WING = "case-wing";
/** The reader's queue of the wing case and their cases, as the routes answered them. */
const rows = goldenOf("alert-queue-route", "wing", "official-analyst", "").body as { alert: { id: string }; summary: string }[];
const cases = goldenOf("case-list-route", "cases", "official-analyst", "").body as { id: string; name: string }[];

/** RM1f: the filter form's stops, in React's order. Batch 4 (0.7.5): the four choices are radios (REQ-006), one stop each group (the
 * browser's own: Tab reaches the group's checked radio), each named by its field's name (`stops` below). */
/** The filters panel is closed until a filter is applied (p65): its summary is the one stop; Enter opens it and the choices follow. */
const PANEL_STOP = "summary: Filter the queue";
/** Hand-off 059 (D-239): the table pattern's resize handle on each column's header, a stop each, in the columns' order. */
const HANDLES = ["Alert", "Kind", "Severity", "State", "When", "Case", "Graph"].map((name) => "span: Resize column " + name);
const FILTER_STOPS = ["input: show", "input: older_than_days", "input: status", "input: kind", "input: severity", "button: Filter"];
/** Batch 4: Rules and alerts' places (the F1 look's finding 2). Batch 9: one tree beside the queue, before it, Open alerts current. */
const PLACE_STOPS = treeStops(WING, "alerts-open", undefined, undefined, true);

/** Tab through the page once: each stop as `tag: words`, a field as `input: <its name>` (the help server's `tabOrder` names every field
 * "input: " and so stops at the second). */
async function stops(page: Page): Promise<string[]> {
  const seen: string[] = [];
  const walkToken = `walk-${Date.now()}-${Math.random()}`;
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return "(page)";
      const tag = el.tagName.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return `input: ${el.getAttribute("name") ?? ""}`;
      return `${tag}: ${(el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim()}`;
    });
    // The element itself, not its name, says the walk has come round: the breadcrumb's place shares the navigation's name.
    const again = await page.evaluate((token) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return true;
      if (el.getAttribute("data-tab-walked") === token) return true;
      el.setAttribute("data-tab-walked", token);
      return false;
    }, walkToken);
    if (name === "(page)" || again) break;
    seen.push(name);
  }
  return seen;
}

async function withService(run: (service: Govuk, conduit: GoldenConduit) => Promise<void>, reader = "official-analyst"): Promise<void> {
  const conduit = await goldenConduit(ROUTES, Object.fromEntries(goldenReaders(ROUTES).map((r, n) => [r, `tok-keyboard-${n}-${r}`])));
  const service = await startQueueService(assets, conduit.url, conduit.tokens[reader] as string);
  try {
    await run(service, conduit);
  } finally {
    await service.stop();
    await conduit.stop();
  }
}

async function openQueue(page: Page, base: string, path: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${path}`);
}

test.describe("the alert queue page with scripts", () => {
  test("QK1: Tab reaches the skip link first, then the sign-out, each alert's link (RM1c), the way to all cases and the way back, in the page's order", async ({ page }) => {
    await withService(async (s) => {
      await openQueue(page, s.base, `/alert-queue?case=${WING}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alerts");
      await expect(page.getByRole("row")).toHaveCount(rows.length + 1); // the header row and each alert the route sent
      expect(await stops(page)).toEqual(["a: Skip to main content", "a: Home", "a: Your account", "button: Sign out", "input: q", "button: Search", "a: AI Ask AI about this case", ...PLACE_STOPS, PANEL_STOP, "div: Open, claimed and closing alerts in Wing review", "div: Open, claimed and closing alerts in Wing review", ...HANDLES, ...rows.flatMap((row) => [`a: ${row.summary}`, `a: Show on the graph for ${row.summary}`]), "a: Back to Home", ...FOOTER_TAB_STOPS]);
    });
  });

  test("QK9 (p65, rule 13): Enter on the filters panel's summary opens it, and the choices and Filter are then stops, in order", async ({ page }) => {
    await withService(async (s) => {
      await openQueue(page, s.base, "/alert-queue?case=" + WING);
      await page.getByText("Filter the queue").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("group", { name: "Whose alerts" })).toBeVisible();
      const all = await stops(page);
      expect(all.slice(all.indexOf("input: show"), all.indexOf("button: Filter") + 1)).toEqual(FILTER_STOPS);
    });
  });

  test("QK4: Enter on an alert's link opens its own page (RM1c, rule 13)", async ({ page }) => {
    await withService(async (s) => {
      await openQueue(page, s.base, `/alert-queue?case=${WING}`);
      const first = rows[0] as { alert: { id: string }; summary: string };
      await page.getByRole("link", { name: first.summary, exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${s.base}/alerts?alert=${encodeURIComponent(first.alert.id)}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  });

  test("QK8: Enter on a row's Show on the graph opens that alert's page at the step that says what it would bring, and writes nothing (group 5, rule 13)", async ({ page }) => {
    await withService(async (s, conduit) => {
      await openQueue(page, s.base, "/alert-queue?case=" + WING);
      const first = rows[0] as { alert: { id: string }; summary: string };
      await page.getByRole("link", { name: "Show on the graph for " + first.summary }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(s.base + "/alerts?alert=" + encodeURIComponent(first.alert.id) + "&show=graph#what-matched");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
    });
  });

  test("QK2: with no case, Tab reaches a link to each case, and Enter on one opens its queue", async ({ page }) => {
    await withService(async (s) => {
      await openQueue(page, s.base, "/alert-queue");
      // The menu with no case chosen (user guide 2.23): Alert rules' and Reports' leaves too, under "Choose a case first" (adviser 034).
      const ruleLeaves = ["One kind of item", "Several items", "Hotlists", "Screening lists", "All alert rules"].map((t) => `a: ${t}`);
      const reportLeaves = ["Figures", "Trends", "Published", "Data feeds"].map((t) => `a: ${t}`);
      expect(await tabOrder(page)).toEqual(["a: Skip to main content", "a: Home", "a: Your account", "button: Sign out", "input: ", "button: Search", "button: Hide the menu", ...ruleLeaves, "a: Closed alerts", ...reportLeaves, ...cases.map((c) => `a: ${c.name}`), "a: Back to Home", ...FOOTER_TAB_STOPS]);
      await page.getByRole("link", { name: "Wing review" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/alert-queue\\?case=${WING}$`));
      await expect(page.getByRole("table")).toBeVisible();
      // R109: the way back to the list is the tree's plain Change case.
      await page.getByRole("link", { name: "Change case" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("/alert-queue$"));
    });
  });

  test("QK2b: with no case, Enter on Closed alerts, then on a case, opens that case's closed alerts with Closed alerts current (hold review M1, rule 13)", async ({ page }) => {
    // The goldens answer a closed queue for the filters' reader and case (`goldens/alert-queue-route/filters.filter-official.json`).
    await withService(async (s) => {
      await openQueue(page, s.base, "/alert-queue");
      await page.getByRole("link", { name: "Closed alerts", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("/alert-queue\\?status=closed$"));
      await expect(page.locator("nav.app-side-nav [aria-current='page']")).toHaveText("Closed alerts");
      await page.getByRole("link", { name: "Filter review" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp("/alert-queue\\?case=case-filters&status=closed$"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alerts");
      await expect(page.locator("nav.app-side-nav [aria-current='page']")).toHaveText("Closed alerts");
    }, "filter-official");
  });

  test("QK3: the skip link takes focus to the main landmark, and the next Tab is the first stop inside it (batch 9: the tree's first leaf)", async ({ page }) => {
    await withService(async (s) => {
      await openQueue(page, s.base, `/alert-queue?case=${WING}`);
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
      await page.keyboard.press("Tab");
      // 0.7.5: the menu's Hide is the first stop, then (R109) the tree's plain Change case, before the first leaf.
      await expect(page.getByRole("button", { name: "Hide the menu" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Change case" })).toBeFocused();
    });
  });
});

test.describe("the alert queue's filters by keyboard (RM1f)", () => {
  const filtered = goldenOf("alert-queue-route", "filters", "filter-official", "show=mine").body as { summary: string }[];

  test("QK5: Whose alerts chosen by keyboard alone, and Enter on Filter reads the queue for it", async ({ page }) => {
    await withService(async (s, conduit) => {
      await openQueue(page, s.base, "/alert-queue?case=case-filters");
      await page.getByText("Filter the queue").focus();
      await page.keyboard.press("Enter");
      // Batch 4: a radio group; the arrow key moves to, and chooses, the next choice, as a browser's radios do.
      await page.getByRole("group", { name: "Whose alerts" }).getByRole("radio", { checked: true }).focus();
      await page.keyboard.press("ArrowDown");
      await page.getByRole("button", { name: "Filter" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]show=mine(&|$)/);
      await expect(page.getByRole("link", { name: (filtered[0] as { summary: string }).summary, exact: true })).toBeVisible();
      await expect(page.getByRole("group", { name: "Whose alerts" }).getByRole("radio", { name: "Mine" })).toBeChecked();
      expect(conduit.misses.map((m) => `${m.method} ${m.url}`)).toEqual([]);
    }, "filter-official");
  });

  test("QK6: a day count out of range typed and Enter: the error summary, and the queue is not read", async ({ page }) => {
    await withService(async (s, conduit) => {
      await openQueue(page, s.base, "/alert-queue?case=case-filters");
      const before = conduit.calls.length;
      await page.getByText("Filter the queue").focus();
      await page.keyboard.press("Enter");
      await page.getByLabel("Older than, in days").focus();
      await page.keyboard.type("4000");
      await page.keyboard.press("Enter");
      // Batch 4 (REQ-008): the message in the error summary, as a link to the field, and at the field itself.
      await expect(page.getByRole("link", { name: "Older than, in days, is a whole number from 1 to 3,650" })).toBeVisible();
      await expect(page.locator("#filter-older_than_days-error")).toContainText("Older than, in days, is a whole number from 1 to 3,650");
      expect(conduit.calls.slice(before).filter((c) => /alert-queue/.test(c.url))).toEqual([]);
    }, "filter-official");
  });
});

test.describe("the alert queue's filters with scripts switched off (RM1f)", () => {
  test.use({ javaScriptEnabled: false });
  const closed = goldenOf("alert-queue-route", "filters", "filter-official", "status=closed").body as { summary: string }[];

  test("QK7: Show which alerts set to Closed by the plain GET form, and the route's closed rows drawn", async ({ page }) => {
    await withService(async (s, conduit) => {
      await openQueue(page, s.base, "/alert-queue?case=case-filters");
      await page.getByText("Filter the queue").focus();
      await page.keyboard.press("Enter");
      await page.getByRole("group", { name: "Show which alerts" }).getByRole("radio", { name: "Closed" }).check();
      await page.getByRole("button", { name: "Filter" }).press("Enter");
      await expect(page).toHaveURL(/[?&]status=closed(&|$)/);
      await expect(page.getByRole("link", { name: (closed[0] as { summary: string }).summary, exact: true })).toBeVisible();
      expect(conduit.misses).toEqual([]);
    }, "filter-official");
  });
});

/** D-202: the 150 alerts of the `many` world, two pages of the route's own. */
const MANY = "case-many";

async function pagerWalk(page: Page, base: string): Promise<void> {
  await openQueue(page, base, `/alert-queue?case=${MANY}`);
  await expect(page.locator("[data-list-showing]")).toHaveText("Showing 1 to 100 of 150");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await pagerStops(page)).toEqual(["a: Page 1 (current)", "a: Page 2", "a: Next page"]);
  await focusThenEnter(page, page.getByRole("link", { name: "Next page" }));
  await expect(page).toHaveURL(`${base}/alert-queue?case=${MANY}&page=2`);
  await expect(page.locator("[data-list-showing]")).toHaveText("Showing 101 to 150 of 150");
  await expect(page.getByRole("row")).toHaveCount(51);
  expect(await pagerStops(page)).toEqual(["a: Previous page", "a: Page 1", "a: Page 2 (current)"]);
  await focusThenEnter(page, page.getByRole("link", { name: "Previous page" }));
  await expect(page).toHaveURL(`${base}/alert-queue?case=${MANY}`);
  await focusThenEnter(page, page.getByRole("link", { name: "Page 2", exact: true }));
  await expect(page).toHaveURL(`${base}/alert-queue?case=${MANY}&page=2`);
}

test.describe("the queue's pages by keyboard (D-202, hand-off 042; rule 13)", () => {
  test("QK-P1: the pagination's stops follow the table in GOV.UK's order, and Enter on Next, Previous and a number each opens that page", async ({ page }) => {
    await withService(async (s, conduit) => {
      await pagerWalk(page, s.base);
      expect(conduit.misses).toEqual([]);
    });
  });
});

test.describe("the queue's pages with scripts switched off (D-202)", () => {
  test.use({ javaScriptEnabled: false });
  test("QO-P1: the same walk with no script: the pagination is plain links", async ({ page }) => {
    await withService(async (s, conduit) => {
      await pagerWalk(page, s.base);
      expect(conduit.misses).toEqual([]);
    });
  });
});
