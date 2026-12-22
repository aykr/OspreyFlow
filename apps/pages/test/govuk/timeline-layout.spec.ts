// The timeline page's layout (the owner's visual sweep of 9 December 2026, F06; an owner-approved exception to the layout freeze for
// landing R's run 3), measured in the browser at 1440 and 390 wide against the 5 December prototype's frame (`proto_graph_1440.png`
// and the same screen rendered at 390: a working page the window's width with GOV.UK's gutters, its views a row of tabs):
//  - the page is the window's width, not GOV.UK's 960px column, and its table with it; the chart is wider than its old
//    750px column but stops where its axis words stay legible (60rem: they grow with it)                                    -> TLL1
//  - no heading butts the text above it: each h2 has at least 20px above it (the sweep: "Times are in UTC." / "Play week
//    by week"; the "Show one week at a time" link touching "Events over time")                                              -> TLL2
//  - "Over time / By day and hour / List" is a row of tabs, the current one marked, not a bulleted list                   -> TLL3
//  - at 390 nothing scrolls sideways, and the tabs wrap within the window                                                    -> TLL4
//  - the two ways back ("Back to the case", "Back to Home") drawn over each other in the grid's last row (layout tracker, 19 December
//    2026, the review copy at 1024 and 1440)                                                                                    -> TLL5
// Heading sizes are B6's (F05) and are not measured here. Synthetic throughout (rule 9).
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { buildAssetsWithPack } from "./studioFrameLayoutWalk.js";
import { CASE_ID, openTimeline, withTimeline } from "./timelineServer.js";

let assets: Assets;
test.beforeAll(async () => {
  // The pack's own stylesheet, so the frame's widths and the tabs' look are the deployment's.
  assets = await buildAssetsWithPack();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const tabs = (page: Page) => page.getByRole("navigation", { name: "Show the timeline" });

/** Each h2 in main, with the space between its top and the bottom of whatever is drawn above it in the flow. */
async function spaceAbove(page: Page): Promise<{ heading: string; above: number }[]> {
  return page.locator("main h2").evaluateAll((all) =>
    all
      // A heading said to a screen reader alone (izi 007) has no place on the page to be cramped against.
      .filter((h) => (h as HTMLElement).offsetParent !== null && !h.classList.contains("govuk-visually-hidden") && !h.classList.contains("app-visually-hidden"))
      .map((h) => {
        // The first heading of the filter rail starts the rail: nothing above it but the page's top (izi 007).
        const rail = h.closest("[data-timeline-rail]");
        if (rail && h.closest("form, section") === rail.firstElementChild) return { heading: (h.textContent ?? "").trim(), above: Number.POSITIVE_INFINITY };
        // The nearest drawn element before the heading: its previous sibling, or its parent's, up to main.
        let at: Element | null = h;
        let before: Element | null = null;
        while (at && at.tagName !== "MAIN" && before === null) {
          let sib = at.previousElementSibling;
          while (sib && (sib as HTMLElement).offsetParent === null) sib = sib.previousElementSibling;
          before = sib;
          at = at.parentElement;
        }
        const top = h.getBoundingClientRect().top;
        return { heading: (h.textContent ?? "").trim(), above: before ? top - before.getBoundingClientRect().bottom : Number.POSITIVE_INFINITY };
      }),
  );
}

test.describe("the timeline page's layout", () => {
  test("TLL1: at 1440 the page and its table are the window's width with its gutters; the chart (UX10d: v9's panel) is wider than 750px and fills the events part", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withTimeline(assets, async (base) => {
      await openTimeline(page, base, CASE_ID);
      const main = await page.locator("main").boundingBox();
      const chart = await page.locator("svg.timeline-lanes").boundingBox();
      await page.locator("details.app-timeline__counts").evaluate((el) => el.setAttribute("open", ""));
      const table = await page.getByRole("table", { name: "Events in each period" }).boundingBox();
      expect(main?.width ?? 0).toBeGreaterThanOrEqual(1440 - 2 * 30 - 1);
      // The last UX round (item 6): main holds the case's band, the window's width; the page's column, with the gutters, follows it.
      const column = await page.locator("main > .app-case-body").boundingBox();
      // 0.7.5 group 2: the filter rail takes the left of the column and the events the rest of it: the table fills that main part, which
      // sits beside the rail (not under it) and the two together fill the column.
      const rail = await page.locator("[data-timeline-rail]").boundingBox();
      const mainPart = await page.locator(".app-timeline__main").boundingBox();
      expect(table?.width ?? 0).toBeGreaterThanOrEqual((mainPart?.width ?? 0) - 1);
      expect((rail?.x ?? 0) + (rail?.width ?? 0)).toBeLessThanOrEqual((mainPart?.x ?? 0));
      // izi 007 (the prototype's Timeline): the rail starts at the top of the page's column, level with the player or the views, and the events
      // follow the views.
      const views = await page.locator(".app-timeline__views").boundingBox();
      expect((rail?.y ?? 0), "the rail starts level with the views or above them").toBeLessThanOrEqual((views?.y ?? 0) + 4);
      expect((mainPart?.y ?? 0), "the events follow the views").toBeGreaterThan(views?.y ?? 0);
      expect((mainPart?.x ?? 0) + (mainPart?.width ?? 0)).toBeGreaterThanOrEqual((column?.x ?? 0) + (column?.width ?? 0) - 2);
      expect(chart?.width ?? 0).toBeGreaterThan(770);
      // UX10d (hand-off 027; v9): the lanes are one panel the width of the events part, not held to 60rem; its words are in the chart's own units.
      expect(chart?.width ?? 0).toBeLessThanOrEqual((mainPart?.width ?? 0) + 1);
    });
  });

  for (const width of [1440, 390]) {
    test(`TLL2: at ${width} every heading has room above it, at least 20px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await withTimeline(assets, async (base) => {
        await openTimeline(page, base, CASE_ID);
        const cramped = (await spaceAbove(page)).filter((h) => h.above < 20);
        expect(cramped).toEqual([]);
      });
    });
  }

  for (const width of [1024, 1440]) {
    test(`TLL5: at ${width} the two ways back are on lines of their own, one under the other`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await withTimeline(assets, async (base) => {
        await openTimeline(page, base, CASE_ID);
        const toCase = await page.getByRole("link", { name: "Back to the case", exact: true }).boundingBox();
        const home = await page.getByRole("link", { name: "Back to Home", exact: true }).boundingBox();
        expect(toCase, "Back to the case is drawn").not.toBeNull();
        expect(home, "Back to Home is drawn").not.toBeNull();
        expect(home?.y ?? 0, "Back to Home starts below Back to the case").toBeGreaterThanOrEqual((toCase?.y ?? 0) + (toCase?.height ?? 0));
      });
    });
  }

  for (const width of [1024, 1440]) {
    test(`TLL6 (030): at ${width} the lane chart is drawn one unit to a pixel (its words 15px as v9's, no scaling down), its marks 16px squares, and its rows 44px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await withTimeline(assets, async (base) => {
        await openTimeline(page, base, CASE_ID);
        const svg = page.locator("svg.timeline-lanes");
        await expect(page.locator("[data-timeline-canvas][data-canvas-scroll]")).toHaveCount(1);
        const drawn = await svg.evaluate((el) => ({ box: (el as SVGSVGElement).getBoundingClientRect().width, view: (el as SVGSVGElement).viewBox.baseVal.width }));
        expect(Math.abs(drawn.box - drawn.view), `box ${drawn.box} against drawing ${drawn.view}`).toBeLessThanOrEqual(1);
        const name = await page.locator("text.timeline-lanes__kind").first().evaluate((el) => ({ size: getComputedStyle(el).fontSize, scale: (el as SVGTextElement).getBoundingClientRect().height / (el as SVGTextElement).getBBox().height }));
        expect(name.size).toBe("15px");
        expect(Math.abs(name.scale - 1), "the words are not scaled").toBeLessThan(0.03);
        const marks = await page.locator("rect.timeline-lanes__mark").evaluateAll((all) => all.map((m) => { const b = m.getBoundingClientRect(); return [Math.round(b.width) + 2 * parseFloat(getComputedStyle(m).strokeWidth) / 2, Math.round(b.height) + 2 * parseFloat(getComputedStyle(m).strokeWidth) / 2]; }));
        expect(marks.length).toBeGreaterThan(0);
        // The box is the 14 square; its 2px border is half outside it, so each is 16 across, as v9's `.ev`.
        for (const m of marks) expect(m).toEqual([16, 16]);
        const lines = await page.locator("line.timeline-lanes__rule").evaluateAll((all) => all.map((l) => Math.round(l.getBoundingClientRect().top)));
        const top = Math.round(await svg.evaluate((el) => el.getBoundingClientRect().top));
        expect(lines.map((y) => y - top).filter((y) => y > 0 && y < 400).slice(0, 1), "the first divider is 44px down").toEqual([44]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1), "nothing scrolls the page sideways").toBe(false);
      });
    });
  }

  test("TLL3: the three views are a row of tabs, the current one marked and not a link, with no bullets", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withTimeline(assets, async (base) => {
      await openTimeline(page, base, CASE_ID);
      const items = tabs(page).getByRole("listitem");
      await expect(items).toHaveText(["Over time", "By day and hour", "List"]);
      const tops = await items.evaluateAll((all) => all.map((li) => Math.round(li.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(1);
      expect(await items.first().evaluate((li) => getComputedStyle(li).listStyleType)).toBe("none");
      await expect(tabs(page).locator('[aria-current="page"]')).toHaveText("Over time");
      // A tab: a box with a border on its sides, the current one white on the rule.
      expect(await items.first().evaluate((li) => getComputedStyle(li).borderLeftStyle)).not.toBe("none");
    });
  });

  test("TLL4: at 390 nothing scrolls sideways and the tabs stay within the window", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withTimeline(assets, async (base) => {
      await openTimeline(page, base, CASE_ID);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
      const right = await tabs(page).getByRole("listitem").evaluateAll((all) => Math.max(...all.map((li) => li.getBoundingClientRect().right)));
      expect(right).toBeLessThanOrEqual(390);
    });
  });
});
