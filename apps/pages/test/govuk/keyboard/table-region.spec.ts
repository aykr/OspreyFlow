// The shared table contained at 320 CSS px (uxf 025; izi 026's reflow check: p11, p18, p33, p35, p38, p39 and p42 scrolled sideways, and the site plan's points
// table overran by 13px). Each of those tables is in `listTableFrame` (`.app-list-table`), which already says `overflow-x: auto; max-width: 100%`, yet the page
// scrolls: a frame that is a child of a grid or flex item cannot be narrower than that item's content, and the item takes its width from the table. jsdom has
// no layout, so this is measured in a browser: pages built in memory with the pack's real markup (`listTable(p)` and `listTableFrame()`) and GOV.UK Frontend's
// stylesheet, then the theme's, inside the containers case pages use (a plain block, a grid column, a flex item, the case body). No server, no stack. I cannot
// run a browser: the runner runs it, red on a stylesheet whose frame lacks the containment and green on the fix.
//
//  - at 320 the page's `scrollWidth` is the window's width, in every container                                  -> TR1
//  - the frame itself scrolls: its `scrollWidth` is greater than its `clientWidth`, and the table keeps its natural width inside it  -> TR2
//  - at 1440 a table that fits is not given a scrollbar or squeezed                                              -> TR3
//  - uxf 027: the same for the atom `table` component (`ui/table.njk`, drawn directly by Home and Help: p02 overflowed by 10px, p08 by 45px)  -> TR4 (and TR1/TR2's loop)
//  - uxf 030: every frame that scrolls is a focusable region with a name, at 320 and 1024  -> TR5; p74's raw values do not widen the page at 320  -> P74
//  - uxf 027: the case menu's open list stays inside the window at 320 (p22 Submitted data was 72px wider than the window; the list reached 372px)  -> CM1
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import nunjucks from "nunjucks";

import { packTemplateFolders } from "../../../server/pack.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(HERE, "..", "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });

const NINE = ["Name", "Kind", "Marking", "Added by", "Added on", "Where it stands", "Source", "Confidence", "Notes"];
const head = NINE.map((text) => ({ text }));
const rows = [0, 1, 2].map((r) => NINE.map((h) => ({ text: h + " " + String(r) + " with some words to make it long" })));
const TABLE = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: { caption: "Items", head, rows } });
const ATOM = env.renderString('{% from "ui/table.njk" import table %}{{ table(p) }}', { p: { caption: "Items", head, rows } });
// izi 042: the planted table has a minimum width, so it scrolls at 1024 as it does at 320 (its cells wrapped to fit there and TR5 found no frame to test).
const FRAMED = env.renderString('{% from "ui/listTable.njk" import listTableFrame %}{% call listTableFrame() %}<table class="govuk-table" style="min-width:1500px"><thead><tr>' + NINE.map((h) => "<th>" + h + " column heading</th>").join("") + "</tr></thead><tbody><tr>" + NINE.map((h) => "<td>" + h + " one long cell of words</td>").join("") + "</tr></tbody></table>{% endcall %}", {});

/** The containers a case page's table sits in: each one is a way a frame is kept wide by what it holds. */
const CONTAINERS: [string, (inner: string) => string][] = [
  ["a plain block", (inner) => "<div>" + inner + "</div>"],
  ["a grid column", (inner) => '<div class="govuk-grid-row"><div class="govuk-grid-column-full">' + inner + "</div></div>"],
  ["a flex item", (inner) => '<div style="display:flex"><div style="flex:1 1 auto">' + inner + "</div></div>"],
  ["a grid item", (inner) => '<div style="display:grid;grid-template-columns:1fr"><div>' + inner + "</div></div>"],
  ["the case body", (inner) => '<div class="govuk-width-container app-case-body"><div class="govuk-grid-row"><div class="govuk-grid-column-three-quarters">' + inner + "</div></div></div>"],
];

async function open(page: Page, width: number, inner: string): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent('<!doctype html><html class="govuk-template"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main">' + inner + "</main></div></body></html>");
}

const measure = (page: Page) => page.evaluate(() => {
  const frame = document.querySelector(".app-list-table, .app-table-region") as HTMLElement;
  const table = frame.querySelector("table") as HTMLElement;
  return { page: document.documentElement.scrollWidth, window: window.innerWidth, frameScroll: frame.scrollWidth, frameClient: frame.clientWidth, tableWidth: table.getBoundingClientRect().width, overflowX: getComputedStyle(frame).overflowX };
});

for (const [name, wrap] of CONTAINERS) {
  for (const [what, html] of [["listTable", TABLE], ["listTableFrame", FRAMED], ["the table component", ATOM]] as const) {
    test("TR1/TR2 at 320, " + what + " in " + name + ": the page does not scroll sideways, the frame does", async ({ page }) => {
      await open(page, 320, wrap(html));
      const m = await measure(page);
      expect(m.page, "the page is the window's width").toBeLessThanOrEqual(m.window);
      expect(m.overflowX).toBe("auto");
      expect(m.frameScroll, "the frame scrolls its own table").toBeGreaterThan(m.frameClient);
      expect(m.tableWidth, "the table keeps its natural width inside the frame").toBeGreaterThan(m.frameClient);
    });
  }
}

test("TR3 at 1440: a table that fits is neither squeezed nor given a scrollbar", async ({ page }) => {
  await open(page, 1440, '<div class="govuk-grid-row"><div class="govuk-grid-column-full">' + env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: { caption: "Items", head: head.slice(0, 3), rows: [[{ text: "A" }, { text: "B" }, { text: "C" }]] } }) + "</div></div>");
  const m = await measure(page);
  expect(m.frameScroll).toBeLessThanOrEqual(m.frameClient);
  expect(m.page).toBeLessThanOrEqual(m.window);
});

// uxf 027, part 2: the case menu's list (`.app-case-menu__list`), opened, at 320. The page with the menu closed is the baseline: the open list must add nothing to it.
const MENU = env.renderString('{% from "ui/caseHeaderTabs.njk" import caseHeaderTabs %}{{ caseHeaderTabs(p) }}', {
  p: { name: "Fenwick Moor throw-overs", tabs: { views: [{ text: "Graph", href: "/g" }, { text: "Map", href: "/m" }, { text: "Timeline", href: "/t" }, { text: "Board", href: "/b" }, { text: "Submitted data", current: true }], links: [{ text: "Reports", href: "/r" }, { text: "Dossiers", href: "/d" }], more: ["Where to start", "History and restore", "Assessment", "Documents", "Site plans", "Add items from a list", "Case settings"].map((text) => ({ text, href: "/x" })) } },
});

for (const width of [320, 360, 390]) {
  test("CM1 at " + String(width) + ": the case menu's open list stays inside the window and does not widen the page", async ({ page }) => {
    await open(page, width, MENU);
    const closed = await page.evaluate(() => document.documentElement.scrollWidth);
    await page.click(".app-case-menu > summary");
    const m = await page.evaluate(() => {
      const list = (document.querySelector(".app-case-menu__list") as HTMLElement).getBoundingClientRect();
      return { page: document.documentElement.scrollWidth, window: window.innerWidth, right: list.right, left: list.left };
    });
    expect(closed, "the page, menu closed, is the window's width").toBeLessThanOrEqual(m.window);
    expect(m.page, "opening the menu adds no sideways scroll").toBeLessThanOrEqual(Math.max(closed, m.window));
    expect(m.right, "the list ends inside the window").toBeLessThanOrEqual(m.window + 0.5);
    expect(m.left, "the list starts inside the window").toBeGreaterThanOrEqual(-0.5);
  });
}

// uxf 030: a frame that scrolls must be reachable by keyboard and named, or its hidden columns are out of a keyboard user's reach (runner 77/79: p55, Data sources
// at 1024, every Admin table at 320). Every frame whose scrollWidth exceeds its clientWidth is focusable (tabindex 0, region) and has an accessible name.
for (const width of [320, 1024]) {
  for (const [what, html] of [["listTable", TABLE], ["listTableFrame", FRAMED], ["the table component", ATOM]] as const) {
    test("TR5 at " + String(width) + ": a " + what + " that scrolls is a named, focusable group", async ({ page }) => {
      await open(page, width, '<div class="govuk-grid-row"><div class="govuk-grid-column-two-thirds">' + html + "</div></div>");
      const frames = await page.evaluate(() =>
        [...document.querySelectorAll(".app-list-table, .app-table-region")]
          .filter((f) => f.scrollWidth > f.clientWidth)
          .map((f) => ({ role: f.getAttribute("role"), tab: f.getAttribute("tabindex"), name: (f.getAttribute("aria-label") ?? "") + (f.getAttribute("aria-labelledby") ?? "") })),
      );
      expect(frames.length, "the nine-column table scrolls here").toBeGreaterThan(0);
      for (const f of frames) {
        expect(f.role, "a group, not a landmark (axe's unique-landmark rule)").toBe("group");
        expect(f.tab).toBe("0");
        expect(f.name.length, "an accessible name").toBeGreaterThan(0);
      }
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.className ?? ""), "Tab reaches the frame").toMatch(/app-list-table|app-table-region/);
    });
  }
}

// uxf 030, p74 Admin > Maps scrolled the page sideways at 320 (500px) though its tables no longer do. The page's raw values are its build commands (`ospreyflow map build
// <region> --unit <unit>`, in <code>, REQ-009), a region's name may be one long word: the page must not be wider than the window. I cannot measure the real page; this
// models its raw list (the runner finds the element on the live page with the widest right edge).
test("P74 at 320: a raw build command with a long region name does not widen the page", async ({ page }) => {
  const region = "north-sea-coast-and-estuaries-detailed-basemap-region-extract-2026";
  await open(page, 320, "<main><ul data-raw><li><code>ospreyflow map build " + region + " --unit <unit></code></li></ul><pre>" + "x".repeat(120) + "</pre></main>");
  const m = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, window: window.innerWidth }));
  expect(m.page).toBeLessThanOrEqual(m.window);
});

// uxf 031, p74: the cause the runner found (adv12): two `span.visually-hidden` inside a frame are `position: absolute` and escape it, because the frame has no `position`, so
// `overflow-x: auto` does not clip them. A hidden span sits at the cell's own place: here, far to the right of a narrow window.
for (const [what, html] of [["listTable", TABLE], ["the table component", ATOM]] as const) {
  test("P74b at 320: a visually-hidden span positioned far right inside " + what + " does not widen the page", async ({ page }) => {
    await open(page, 320, html.replace("</table>", '<span class="visually-hidden" style="left: 480px; top: 0">Hidden words</span></table>'));
    const m = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, window: window.innerWidth }));
    expect(m.page).toBeLessThanOrEqual(m.window);
  });
}
