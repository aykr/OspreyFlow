// The case map's date strip in a browser (0.7.5 item 8, F04c; `CLAUDE.md` rule 13; the binding prototype
// `OspreyFlow_prototype_2026-12-10_mapsidecolumn.html`'s `.dstrip`): under the map and its side column, the case's events by day, the dates
// chosen marked, the From and To boxes. The dates are the graph's own (`from`, `to`), so choosing them is a GET back to the map. No `page.mouse`:
// the drag is the pointer's events sent to the bars; the boxes and the button are proved by keyboard.
//
// Which test fails if it is broken (rule 12):
//  - the strip over the Trail's player, the camera's buttons, Show, or the side column, with the column open, narrow or hidden      -> SB1
//  - the strip beside the map, not under it, or past the window's width                                                             -> SB1
//  - From, To and "Show these dates" not reached by Tab, or Enter on the button not choosing the dates and marking their bars       -> SB2
//  - a drag across the bars not choosing those days; a press on one bar not choosing that day                                       -> SB3
//  - the strip not stacked under the map at 390 and no wider than the window                                                         -> SB4
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { READY, TWELVE_PATH, openMap, withCaseMap } from "../caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.describe.configure({ mode: "serial" });

const KEY = "ospreyflow.map-side-column";
const DRAWN = '#map[data-layers-state="ready"]';
const EVENTS: [string, number][] = [
  ["2026-03-08", 3],
  ["2026-03-10", 5],
  ["2026-03-12", 1],
  ["2026-03-15", 4],
];

async function drawn(page: Page, base: string, path = TWELVE_PATH): Promise<void> {
  await openMap(page, base, path);
  await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(DRAWN)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator("#case-map-strip rect[data-day]").first()).toBeAttached();
}
async function openStrip(page: Page): Promise<void> {
  if (!(await page.locator("#case-map-strip-fold").evaluate((el) => (el as HTMLDetailsElement).open))) await page.locator("#case-map-strip-fold > summary").click();
}
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const box = async (page: Page, selector: string): Promise<Box> => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`${selector} has no box`);
  return b;
};
const apart = (a: Box, b: Box): boolean => a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;

test("SB1: under the map, over nothing: the strip is clear of the Trail's player, the camera's buttons, Show and the side column, with the column open, narrow and hidden", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      for (const state of ["open", "narrow", "hidden"]) {
        await openMap(page, base, TWELVE_PATH);
        await page.evaluate(([k, v]) => window.localStorage.setItem(k as string, v as string), [KEY, state]);
        await drawn(page, base);
        const strip = await box(page, "#case-map-strip");
        const map = await box(page, "#map");
        expect(strip.y, `${state}: under the map`).toBeGreaterThanOrEqual(map.y + map.height - 1);
        const layout = await box(page, "#case-map-layout");
        expect(strip.y, `${state}: under the layout`).toBeGreaterThanOrEqual(layout.y + layout.height - 1);
        expect(strip.x, `${state}: inside the window`).toBeGreaterThanOrEqual(-1);
        expect(strip.x + strip.width, `${state}: inside the window`).toBeLessThanOrEqual(1440 + 1);
        const named = ["#case-map-trail-slider", ".case-map__player", ".case-map__controls", "#sc-show", "#sidecol"];
        for (const selector of named) {
          for (const one of await page.locator(selector).all()) {
            const b = await one.boundingBox();
            if (b && (await one.isVisible())) expect(apart(strip, b), `${state}: the strip is clear of ${selector}`).toBe(true);
          }
        }
        for (const control of await page.locator(".case-map__controls button").all()) {
          const c = await control.boundingBox();
          if (c) expect(apart(strip, c), `${state}: the camera's buttons are clear of the strip`).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${state}: no sideways scroll`).toBe(true);
      }
    },
    { eventsByDay: EVENTS },
  );
});

test("SB2: by keyboard: Tab reaches More and Choose dates, then From, To and Show these dates; Enter on the button chooses the dates, marks their bars and keeps the strip under the map", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: all dates");
      await expect(page.locator("#case-map-strip rect[data-on]")).toHaveCount(0);
      // D-296 (07:14, v9's map): open as the page arrives; its opener, a real button, says so, and Enter folds and opens it again.
      const opener = page.locator("#case-map-strip").getByRole("button", { name: "Timeline", exact: true });
      await tabTo(page, opener);
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-strip-fold")).not.toHaveAttribute("open", "");
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-strip-fold")).toHaveAttribute("open", "");
      // The dock's More (the last UX round, item 2): Enter opens it; Choose dates by Enter opens its panel with the focus in From.
      await tabTo(page, page.locator("#case-map-strip-more > summary"));
      await page.keyboard.press("Enter");
      await tabTo(page, page.getByRole("link", { name: "Choose dates" }));
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-strip-from")).toBeFocused();
      await page.keyboard.type("2026-03-09");
      await page.keyboard.press("Tab");
      await expect(page.locator("#case-map-strip-to")).toBeFocused();
      await page.keyboard.type("2026-03-12");
      await tabTo(page, page.getByRole("button", { name: "Show these dates" }));
      await Promise.all([page.waitForURL(/from=2026-03-09&to=2026-03-12|to=2026-03-12&from=2026-03-09/), page.keyboard.press("Enter")]);
      await expect(page.locator(READY)).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 9 March 2026 to 12 March 2026");
      expect(await page.locator("#case-map-strip rect[data-on]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day")))).toEqual(["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-12"]);
      await expect(page.locator("#case-map-strip-from")).toHaveValue("2026-03-09");
      await expect(page.locator("#case-map-strip-to")).toHaveValue("2026-03-12");
      const strip = await box(page, "#case-map-strip");
      const map = await box(page, "#map");
      expect(strip.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
      // Clear is a link back to the map with no dates.
      await tabTo(page, page.getByRole("link", { name: "Clear" }));
      await Promise.all([page.waitForURL((u) => !u.search.includes("from=")), page.keyboard.press("Enter")]);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: all dates");
    },
    { eventsByDay: EVENTS },
  );
});

/** A drag from the bar at `fromAt` to the one at `toAt`, as the pointer's own events on the bars (no `page.mouse`). */
async function drag(page: Page, fromAt: number, toAt: number): Promise<void> {
  await page.locator("#case-map-strip-bars").evaluate(
    (svg, [a, b]) => {
      const box = svg.getBoundingClientRect();
      // The dock's chart (the last UX round): each bar's own middle, the count scale at its left.
      const bars = Array.from(svg.querySelectorAll("rect[data-day]"));
      const x = (i: number): number => {
        const r = (bars[i] as Element).getBoundingClientRect();
        return r.left + r.width / 2;
      };
      const fire = (type: string, at: number): void =>
        void svg.dispatchEvent(new PointerEvent(type, { clientX: x(at as number), clientY: box.top + 5, button: 0, bubbles: true, pointerId: 1 }));
      fire("pointerdown", a as number);
      fire("pointermove", b as number);
      fire("pointerup", b as number);
    },
    [fromAt, toAt],
  );
}

test("SB3: a drag across the bars chooses those days; a press on one bar chooses that day", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      await openStrip(page); // 073: one line as the page arrives; its summary opens it.
      await expect(page.locator("#case-map-strip [data-strip-note]")).toContainText("Drag across the chart to choose a span");
      // The bars are 8 March to 15 March: eight days, indices 0 to 7. From the 9th (1) to the 11th (3).
      await Promise.all([page.waitForURL(/from=2026-03-09/), drag(page, 1, 3)]);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 9 March 2026 to 11 March 2026");
      expect(await page.locator("#case-map-strip rect[data-on]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day")))).toEqual(["2026-03-09", "2026-03-10", "2026-03-11"]);
      // Backwards, from the 15th to the 14th; a press on one bar is that day.
      await Promise.all([page.waitForURL(/from=2026-03-14/), drag(page, 7, 6)]);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 14 March 2026 to 15 March 2026");
      await Promise.all([page.waitForURL(/from=2026-03-10&to=2026-03-10/), drag(page, 2, 2)]);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 10 March 2026 to 10 March 2026");
    },
    { eventsByDay: EVENTS },
  );
});

test("SB4: at 390 the strip is stacked under the map, no wider than the window, its boxes and button each reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      const strip = await box(page, "#case-map-strip");
      const map = await box(page, "#map");
      expect(strip.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
      expect(strip.x).toBeGreaterThanOrEqual(-1);
      expect(strip.x + strip.width).toBeLessThanOrEqual(391);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      // D-296 (07:14, v9's map): open as the page arrives.
      await expect(page.locator("#case-map-strip-fold")).toHaveAttribute("open", "");
      await page.locator("#case-map-strip-more > summary").click();
      await page.getByRole("link", { name: "Choose dates" }).click();
      for (const selector of ["#case-map-strip-from", "#case-map-strip-to", "#case-map-strip-form button"]) {
        const b = await box(page, selector);
        expect(b.x + b.width, selector).toBeLessThanOrEqual(391);
        expect(b.x, selector).toBeGreaterThanOrEqual(-1);
      }
    },
    { eventsByDay: EVENTS },
  );
});

// The owner's ruling of 12 December 2026 and 0.7.6 item 6.2 (rule 13; the v8 prototype's Play): Play, Speed and Select what is shown on the
// map's dock, by keyboard. Play by Tab and Enter reads its steps once for the whole span (`answer=steps`, never one a step: rule 10) and
// steps the dates a day at a time, lighting the places with events in each; Enter on the same button pauses; Select what is shown by Tab
// and Enter selects the places lit now. Speed's drop-down (v9's; D-294, hand-off 101) by the arrow keys sets the speed. A refused read plays nothing and says so in its own
// words, the map as it was (rule 2); under reduced motion the places change at once at each step (ADR-155).
//  - Play or Pause not reached or not working by keyboard; a read a step; the steps not a day at a time                             -> SB5
//  - Speed not reached by Tab, or the arrow keys not choosing a speed Play uses                                                      -> SB6
//  - the ceiling's refusal swallowed (Play silently cut) or the map changed by a refused read                                       -> SB7
//  - reduced motion ignored: the places fading at a step                                                                            -> SB8
const PLACE_EVENTS = { "k-depot-00": ["2026-03-08"], "k-depot-02": ["2026-03-10", "2026-03-12"], "k-depot-05": ["2026-03-15"] };

test("SB5: Play and Select what is shown by keyboard: Play reads its steps once and steps the dates, Enter pauses, Select selects the lit places", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      // D-296 (07:14, v9's map): open as the page arrives.
      await expect(page.locator("#case-map-strip-fold")).toHaveAttribute("open", "");
      const play = page.locator('#case-map-strip button[data-action="map-play"]');
      await expect(play).toBeVisible();
      const reads: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("answer=")) reads.push(r.url());
      });
      await page.locator("#case-map-speed").selectOption("8"); // 8×, so the case's eight days play quickly; SB6 proves Speed by keyboard
      await tabTo(page, play);
      await page.keyboard.press("Enter");
      await expect(play).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#map")).toHaveAttribute("data-lit-places", /^\d+$/, { timeout: 15_000 });
      // A day at a time from the case's first week: the dock says each step.
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 9 March 2026 to 15 March 2026", { timeout: 15_000 });
      // Play reached the last day by itself, from one read.
      await expect(play).toHaveAttribute("aria-pressed", "false", { timeout: 15_000 });
      expect(reads).toHaveLength(1);
      const asked = new URL(reads[0] as string).searchParams;
      expect([asked.get("answer"), asked.get("from"), asked.get("to"), asked.get("step")]).toEqual(["steps", "2026-03-08", "2026-03-15", "1"]);
      // Depot A (8th) and depot F (15th) are outside 9 to 15 March only for A: C and F lit, so two.
      await expect(page.locator("#map")).toHaveAttribute("data-lit-places", "2");
      await expect(page.locator("#case-map-strip [data-strip-dimmed]")).toHaveText("10 dimmed by the timeline");
      // Play again starts from the beginning, and Enter pauses it.
      await page.locator("#case-map-speed").selectOption("1"); // 1×
      await play.focus();
      await page.keyboard.press("Enter");
      await expect(play).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Enter");
      await expect(play).toHaveAttribute("aria-pressed", "false", { timeout: 15_000 });
      await expect(page).toHaveURL(/from=2026-03-\d\d&to=2026-03-\d\d|to=2026-03-\d\d&from=2026-03-\d\d/);
      const select = page.locator('#case-map-strip button[data-action="map-select"]');
      await tabTo(page, select);
      await page.keyboard.press("Enter");
      const lit = await page.locator("#map").getAttribute("data-lit-places");
      await expect(page.locator("#map")).toHaveAttribute("data-selected-places", lit ?? "");
      await expect(page.locator("#case-map-place")).toContainText(/selected on the map|none is selected/);
    },
    // Three depots with events in the case's days, so the steps light some places and dim the rest.
    { eventsByDay: EVENTS, placeEvents: PLACE_EVENTS },
  );
});

test("SB6: Speed by keyboard: Tab reaches its drop-down (D-294, hand-off 101), the arrow keys choose another, and Play uses it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      await openStrip(page); // 073: one line as the page arrives; its summary opens it.
      const group = page.locator("#case-map-play");
      const speed = page.locator("#case-map-speed");
      await expect(group).toHaveAttribute("data-speed", "1");
      await tabTo(page, speed);
      await expect(speed).toHaveValue("1");
      await page.keyboard.press("ArrowDown");
      await expect(speed).toHaveValue("2");
      await expect(group).toHaveAttribute("data-speed", "2");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(speed).toHaveValue("8");
      await expect(group).toHaveAttribute("data-speed", "8");
      await page.keyboard.press("ArrowUp");
      await expect(group).toHaveAttribute("data-speed", "4");
      // Play, reached by Tab after Speed, plays at the speed chosen to the case's last day.
      await tabTo(page, page.locator('#case-map-strip button[data-action="map-play"]'));
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 9 March 2026 to 15 March 2026", { timeout: 15_000 });
      await expect(page.locator('#case-map-strip button[data-action="map-play"]')).toHaveAttribute("aria-pressed", "false", { timeout: 15_000 });
    },
    { eventsByDay: EVENTS, placeEvents: PLACE_EVENTS },
  );
});

test("SB7: a refused read plays nothing: Play says it cannot, in the read's own words, and the map is as it was", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const detail = "The dates chosen would be 400 steps; at most 366 are read at once. Choose a longer step, or fewer dates.";
  await withCaseMap(
    assets,
    async ({ base }) => {
      await drawn(page, base);
      await openStrip(page); // 073: one line as the page arrives; its summary opens it.
      const play = page.locator('#case-map-strip button[data-action="map-play"]');
      await tabTo(page, play);
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-place")).toHaveText(`Play cannot play these dates. ${detail}`, { timeout: 15_000 });
      await expect(play).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("#map")).not.toHaveAttribute("data-lit-places", /.*/);
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: all dates");
      await expect(page).not.toHaveURL(/from=/);
    },
    {
      eventsByDay: EVENTS,
      placeEvents: PLACE_EVENTS,
      answers: { "POST /v1/analytics/time-steps": { status: 409, body: { error: "limit_exceeded", cap_kind: "steps", cap: 366, would_be: 400, options: ["choose_a_longer_step", "choose_a_shorter_span"], detail } } },
    },
  );
});

test("SB8: under reduced motion Play's steps change the places at once, with no fade; without it, the map's own fade", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCaseMap(
    assets,
    async ({ base }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await drawn(page, base);
      await openStrip(page); // 073: one line as the page arrives; its summary opens it.
      await expect(page.locator("#map")).toHaveAttribute("data-marks-fade", "0");
      await page.locator("#case-map-speed").selectOption("8"); // 8× (D-294: the drop-down)
      await tabTo(page, page.locator('#case-map-strip button[data-action="map-play"]'));
      await page.keyboard.press("Enter");
      await expect(page.locator("#case-map-strip [data-strip-shown]")).toHaveText("Shown: 9 March 2026 to 15 March 2026", { timeout: 15_000 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await drawn(page, base);
      await openStrip(page); // 073: one line as the page arrives; its summary opens it.
      await expect(page.locator("#map")).toHaveAttribute("data-marks-fade", "300");
    },
    { eventsByDay: EVENTS, placeEvents: PLACE_EVENTS },
  );
});
