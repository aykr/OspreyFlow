// P2 of the 0.7.5 patterns (the owner's R223): the top bands as the browser draws them, the walks `top-bands.test.ts` leaves to a
// browser. GR1a's keyboard world (`casesServer.ts`), the pack's stylesheet joined in as a deployment draws the page (`plain.css`).
//
// Which test fails if it is broken (rule 12):
//  - at 390, the row's Search box not visible, a plain "Search" link standing in for it, or words and Enter not opening the case's
//    search (v9, adviser 045 item 2: the Search is the row under the navigation's, its box at every width)       -> TBB1
//  - at 390, the search page itself with no box shown, or a link to itself                                     -> TBB2
//  - from 1024, for a reader with every place and Admin, the header more than one row, a Search in it, or the row's box not shown;
//    both with no phase and at beta (the phase's tag beside the service's name)                                -> TBB3
//  - at 1024 and 1440, outside a case, for a holder of ask_model (Your cases, Help), Ask AI not in the row's right group beside Search,
//    not to the help's Ask, or the row not one line (adviser hand-off 053, D-218)                                 -> TBB4b
//  - from 1024 to 1440, on a case page with a long crumb, the row's right group (Search, Ask AI) wrapped under the crumbs or not at
//    the row's right, the crumb going past the case, or its cut last crumb without its whole words in title (adviser 051) -> TBB4
//
// Until UX foundations 3.0.0 (v9) these walked R223's Search in the navigation row: a plain link under 1280, the box from 1280. The
// row's earlier red demonstrations (rule 15) were of that row's wrap at 1024, 1280 and 1440 (171f818fb, b9323decd); with no Search in it,
// the row's tightening stays and is still walked here.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { KEYBOARD_CASES, openCases, withCases } from "./casesServer.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const CASE = "/cases?case=k-harbour";

// v9 (adviser 045 item 2; UX foundations 3.0.0): the frame's Search is the row under the navigation's, its box drawn at every width; R223's
// plain Search link for a navigation row too narrow for the box went with the row.
test("TBB1: at 390, inside a case, the row's Search box is visible (no link stands in for it); words and Enter open the case's search", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await withCases(assets, async (base) => {
    await openCases(page, base, CASE);
    await expect(page.locator("a.app-nav-search-link")).toHaveCount(0);
    const box = page.locator(".app-context-bar form.app-search-ask__search input[name=q]");
    await expect(box).toBeVisible();
    await box.focus();
    await page.keyboard.type("berth");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`^${base}/cases/search\\?case=k-harbour&q=berth$`));
  });
});

test("TBB2: at 390, the search page shows the row's box and has no Search link to itself", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await withCases(assets, async (base) => {
    await openCases(page, base, "/cases/search?case=k-harbour");
    await expect(page.locator(".app-context-bar form.app-search-ask__search")).toBeVisible();
    await expect(page.locator(".app-context-bar form.app-search-ask__search input[name=q]")).toBeVisible();
    await expect(page.locator("a.app-nav-search-link")).toHaveCount(0);
  });
});

/** The tops of the service navigation row's own parts (its items and the account's links), as drawn, in px. */
const rowTops = (page: Page): Promise<number[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll(".govuk-service-navigation__item, .govuk-service-navigation .app-nav-end > *"))
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => Math.round(el.getBoundingClientRect().top)),
  );

for (const [phase, env] of [["no phase", {}], ["beta", { OSPREY_PAGES_PHASE: "beta", OSPREY_PAGES_BANNER_TEXT: "Tell us what you think." }]] as const) {
test(`TBB3: from 1024, for a reader with every place and Admin, the header's service navigation is one row with no Search; the row under it holds the box at every width (${phase})`, async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1100, 1279, 1280, 1359, 1360, 1439, 1440, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [CASE, "/"]) {
        await openCases(page, base, path);
        const names = await page.locator(".govuk-service-navigation__item").allInnerTexts();
        expect(names.map((n) => n.trim()), `${width} ${path}: the places`).toEqual(["Analyse networks", "Load data", "Rules and alerts", "Admin"]);
        await expect(page.getByRole("link", { name: "Your account" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
        const tops = await rowTops(page);
        expect(tops.length, `${width} ${path}`).toBeGreaterThanOrEqual(5);
        expect(Math.max(...tops) - Math.min(...tops), `${width} ${path}: the row's tops ${tops.join(", ")}`).toBeLessThanOrEqual(12);
        const header = await page.locator("header.app-frame-header").evaluate((el) => Math.round(el.getBoundingClientRect().height));
        expect(header, `${width} ${path}: the header's height`).toBeLessThanOrEqual(100);
        if (phase === "beta") await expect(page.locator(".govuk-service-navigation .app-phase-tag"), `${width}`).toHaveText("Beta");
        await expect(page.locator(".govuk-service-navigation form[role=search]"), `${width}`).toHaveCount(0);
        await expect(page.locator("a.app-nav-search-link"), `${width}`).toHaveCount(0);
        // On Home the frame's search is the page's own, under its heading (v9's search-first Home, adviser 045 item 3): the row holds none.
        if (path === "/") {
          await expect(page.locator(".app-context-bar form.app-search-ask__search"), `${width} ${path}`).toHaveCount(0);
          await expect(page.locator("main form[data-frame-search] input[name=q]"), `${width} ${path}`).toBeVisible();
        } else {
          await expect(page.locator(".app-context-bar form.app-search-ask__search"), `${width} ${path}`).toBeVisible();
        }
      }
    }
  }, "everywhere", {}, env);
});
}

// Adviser hand-off 051 (the frozen v9 prototype's one context row): on a case page with a long breadcrumb the row's right group (Search, its
// button and Ask AI) stays on the row's first line, at its right, from 1024 to 1440; the breadcrumb gives way instead, its last crumb (the
// case: the crumb stops there, item 3) cut with an ellipsis, its whole name in `title`. A synthetic case name long enough to be cut at 1440.
const LONG = "Fenwick Moor throw-overs at the northern perimeter fence during the autumn and winter night shifts";
const LONG_CASES = KEYBOARD_CASES.map((c) => (c.id === "k-harbour" ? { ...c, name: LONG } : c));

/** The row's parts as drawn: the left group (the crumbs and About this case), the right group, the row, and the crumb line. */
const rowParts = (page: Page) =>
  page.evaluate(() => {
    const box = (sel: string) => {
      const r = (document.querySelector(sel) as HTMLElement).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, middle: (r.top + r.bottom) / 2 };
    };
    const where = document.querySelector(".app-context-bar__where") as HTMLElement;
    const last = where.querySelector(".app-context-bar__last");
    return {
      row: box(".app-context-bar__inner"),
      start: box(".app-context-bar__start"),
      end: box(".app-context-bar__end"),
      cut: where.scrollWidth > where.clientWidth,
      line: (where.textContent ?? "").replace(/\s+/g, " ").trim(),
      last: last?.textContent ?? null,
      title: last?.getAttribute("title") ?? null,
    };
  });

test("TBB4: at 1024 and 1440, on case pages with a long crumb (Case history, the case's search, About this case), the row's right group is on line one at the row's right; the crumb stops at the case and is cut, its name whole in title", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/cases/history?case=k-harbour", "/cases/search?case=k-harbour", CASE]) {
        await openCases(page, base, path);
        // Ask AI (a link, or the button a script makes of it) is drawn in the right group.
        await expect(page.locator(".app-context-bar__end").locator("a, button", { hasText: "Ask AI about this case" }), `${width} ${path}`).toBeVisible();
        const p = await rowParts(page);
        const at = `${width} ${path}`;
        // One line: the right group's middle is the left group's, and it starts above the left group's foot.
        expect(Math.abs(p.end.middle - p.start.middle), `${at}: the right group's middle ${p.end.middle} against the left's ${p.start.middle}`).toBeLessThanOrEqual(2);
        expect(p.end.top, `${at}: the right group below the crumbs`).toBeLessThan(p.start.bottom);
        // At the row's right, and right of the left group.
        expect(Math.abs(p.row.right - p.end.right), `${at}: the right group's right edge ${p.end.right} against the row's ${p.row.right}`).toBeLessThanOrEqual(1);
        expect(p.end.left, `${at}: the groups overlap`).toBeGreaterThanOrEqual(p.start.right);
        // The crumb stops at the case (item 3), which is cut with an ellipsis, its whole name in title (item 2).
        expect(p.line, at).toBe(`Where you are: Analyse networks › ${LONG}`);
        expect([p.last, p.title], at).toEqual([LONG, LONG]);
        expect(p.cut, `${at}: the long crumb is not cut`).toBe(true);
      }
    }
  }, "reader", { cases: LONG_CASES });
});

test("TBB4b: at 1024 and 1440, outside a case, Ask AI is in the row's right group after Search, to the help's Ask, and the row is one line (hand-off 053)", async ({ page }) => {
  await withCases(assets, async (base) => {
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/cases", "/help"]) {
        await openCases(page, base, path);
        const at = `${width} ${path}`;
        const end = page.locator(".app-context-bar__end");
        const ask = end.locator("a", { hasText: "Ask AI" });
        await expect(ask, at).toBeVisible();
        await expect(ask, at).toHaveAttribute("href", "/help/ask");
        await expect(end.locator("a", { hasText: "Ask AI about this case" }), at).toHaveCount(0);
        // After Search, on the same line as it.
        const search = await end.locator("form.app-search-ask__search").boundingBox();
        const asked = await ask.boundingBox();
        expect(asked !== null && search !== null && asked.x >= search.x + search.width, `${at}: Ask AI is not after Search`).toBe(true);
        expect(asked !== null && search !== null && Math.abs(asked.y + asked.height / 2 - (search.y + search.height / 2)) <= 2, `${at}: Ask AI is not on Search's line`).toBe(true);
        const p = await rowParts(page);
        expect(Math.abs(p.end.middle - p.start.middle), `${at}: the right group's middle ${p.end.middle} against the left's ${p.start.middle}`).toBeLessThanOrEqual(2);
        expect(Math.abs(p.row.right - p.end.right), `${at}: the right group's right edge`).toBeLessThanOrEqual(1);
        expect(p.end.left, `${at}: the groups overlap`).toBeGreaterThanOrEqual(p.start.right);
      }
    }
  }, "everywhere");
});
