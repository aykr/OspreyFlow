// One canvas behaviour on every canvas (0.7.6 UX01; the owner's UX-1; UX-12a, D-190: a plain wheel scrolls the page, Ctrl and the wheel zoom; ADR-155 decision 6): the walks
// `keyboard/canvas-behaviour.spec.ts` makes on each canvas drawn in a box that scrolls (the dataset map, the pipeline canvas, the Domain model's
// diagram, the board, the report canvas). The graph's and the map's walks are in the spec itself (their engines have their own camera).
// The keys are pressed and the controls reached by Tab and Enter (rule 13); the wheel and the drag are the mouse's own events.
//
// Which test fails if it is broken (rule 12):
//  - a plain wheel over the canvas zooming it, holding the page, or showing no hint                  -> wheelWalk
//  - Ctrl and the wheel not zooming, or letting the page scroll                                      -> wheelWalk
//  - a drag on an empty part not moving the view                                                    -> dragWalk
//  - the keys not moving, zooming or fitting the view; Alt and an arrow moving a chosen box instead  -> keyWalk
//  - full screen changing the percentage (the 83% to 100% jump) or losing the middle                -> fullScreenKeeps
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { tabTo } from "./canvasZoomWalk.js";

/** The shared steps (`modules/canvas-camera.ts`), for the expected percentages. */
const STEPS = [25, 50, 75, 100, 125, 150, 200, 300, 400];
export const stepUp = (p: number): number => STEPS.find((s) => s > p + 0.5) ?? 400;
export const stepDown = (p: number): number => [...STEPS].reverse().find((s) => s < p - 0.5) ?? 25;

export interface ScrollCanvas {
  /** The canvas's zoom row. */
  group: Locator;
  /** The box that scrolls the drawing. */
  scroller: Locator;
}

export const percentOf = async (c: { group: Locator }): Promise<number> => Number(((await c.group.locator("[data-zoom-percent]").textContent()) ?? "0").replace("%", ""));
const pageY = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);
const scrollLeft = (c: ScrollCanvas): Promise<number> => c.scroller.evaluate((el) => el.scrollLeft);

/** The canvas's box in view, with room for the page to scroll further down (so a wheel that leaked would show). */
async function inView(page: Page, c: ScrollCanvas): Promise<{ x: number; y: number }> {
  await c.scroller.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -40));
  const room = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY);
  expect(room, "the page can scroll further, so a leaked wheel would move it").toBeGreaterThan(40);
  const box = (await c.scroller.boundingBox())!;
  const view = page.viewportSize()!;
  return { x: box.x + box.width / 2, y: Math.min(box.y + box.height / 2, box.y + 120, view.height - 20) };
}

/** Zooms by Tab and Enter on the row's buttons until the percentage is at least `least`. */
export async function zoomTo(page: Page, c: ScrollCanvas, least: number): Promise<void> {
  const zoomIn = c.group.getByRole("button", { name: "Zoom in", exact: true });
  for (let i = 0; i < 8 && (await percentOf(c)) < least; i += 1) {
    await tabTo(page, zoomIn);
    await page.keyboard.press("Enter");
  }
  expect(await percentOf(c)).toBeGreaterThanOrEqual(least);
}

/** Ctrl (Cmd on a Mac) held for one wheel: a Ctrl wheel is what the browser sends for a pinch too. */
export async function ctrlWheel(page: Page, deltaY: number): Promise<void> {
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, deltaY);
  await page.keyboard.up("Control");
}

/** v9's hint on a plain wheel over the canvas: shown, in a polite status, in its words. */
export async function expectHint(page: Page): Promise<void> {
  const hint = page.locator(".app-canvas-wheel-hint[data-shown]");
  await expect(hint, "the hint says how to zoom").toHaveText("To zoom, pinch, or hold Ctrl (\u2318 on a Mac) and scroll.");
  await expect(hint).toHaveAttribute("role", "status");
}

/** UX-12a (D-190): a plain wheel does not zoom, shows the hint, and (the drawing's own box scrolled to its end) scrolls the page; a sideways
 * plain wheel does not zoom; Ctrl and the wheel zoom about the pointer and the page holds still. */
export async function wheelWalk(page: Page, c: ScrollCanvas): Promise<void> {
  await zoomTo(page, c, 150);
  let at = await inView(page, c);
  await page.mouse.move(at.x, at.y);
  const before = await percentOf(c);
  await page.mouse.wheel(0, 100);
  await expectHint(page);
  expect(await percentOf(c), "a plain wheel does not zoom").toBe(before);
  // The box scrolls its own drawing first, as any box does; at its end the wheel is the page's (the canvas never traps it).
  await c.scroller.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    el.scrollLeft = el.scrollWidth;
  });
  const y0 = await pageY(page);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => pageY(page), "at the box's end the page scrolls").toBeGreaterThan(y0);
  expect(await percentOf(c)).toBe(before);
  await page.mouse.wheel(60, 0);
  expect(await percentOf(c), "a sideways plain wheel does not zoom either").toBe(before);
  // Ctrl and the wheel zoom, and the page holds.
  at = await inView(page, c);
  await page.mouse.move(at.x, at.y);
  const y1 = await pageY(page);
  await ctrlWheel(page, 100);
  await expect.poll(() => percentOf(c), "Ctrl and the wheel zoom out").toBeLessThan(before);
  expect(await pageY(page), "the page did not scroll").toBe(y1);
  const out = await percentOf(c);
  await page.waitForTimeout(300);
  await ctrlWheel(page, -100);
  await expect.poll(() => percentOf(c), "and back in").toBeGreaterThan(out);
  expect(await pageY(page)).toBe(y1);
}

/** A drag on an empty part of the drawing moves the view. `items` is what the canvas keeps for itself (a press there is not a pan). As the
 * shared camera's own rule (`canvas-camera.ts`, a drag on an empty part), only what acts inside the scroll box keeps a press: a region
 * around the box that takes the focus (the report's `#report-region`, tabindex -1) does not (092, CBD5). */
export async function dragWalk(page: Page, c: ScrollCanvas, items = ""): Promise<void> {
  await zoomTo(page, c, 200);
  await inView(page, c);
  const empty = await c.scroller.evaluate((el, own) => {
    const acts = "a, button, input, select, textarea, summary, label, [contenteditable], [role='button'], [tabindex]" + (own ? ", " + own : "");
    const r = el.getBoundingClientRect();
    for (let y = r.top + 30; y < Math.min(r.bottom, window.innerHeight) - 10; y += 17) {
      for (let x = r.left + 30; x < r.right - 140; x += 23) {
        const hit = document.elementFromPoint(x, y);
        const act = hit?.closest(acts);
        // An actionable that is the scroller's own ancestor (the region, focusable for full screen's return: tabindex -1) is not one the press lands on.
        if (hit && el.contains(hit) && (!act || act === el || !el.contains(act))) return { x, y };
      }
    }
    return null;
  }, items);
  expect(empty, "an empty part of the drawing to press on").not.toBeNull();
  const left = await scrollLeft(c);
  await page.mouse.move(empty!.x, empty!.y);
  await page.mouse.down();
  await page.mouse.move(empty!.x - 60, empty!.y, { steps: 4 });
  await page.mouse.move(empty!.x - 120, empty!.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => scrollLeft(c), "dragged left: the view moves right").toBeGreaterThan(left);
}

/** On the focused canvas: the keys move the view (Alt and an arrow where `alt`), + and − zoom a step, 0 and F fit. `focus` is reached by
 * Tab. With `alt`, the focused element keeps the focus (a box's own arrows never ran). */
export async function keyWalk(page: Page, c: ScrollCanvas, focus: Locator, arrows: "pan" | "alt"): Promise<void> {
  await zoomTo(page, c, 200);
  await c.scroller.evaluate((el) => {
    el.scrollLeft = 0;
  });
  await tabTo(page, focus);
  const left = await scrollLeft(c);
  await page.keyboard.press(arrows === "alt" ? "Alt+ArrowRight" : "ArrowRight");
  await expect.poll(() => scrollLeft(c), "the key moves the view").toBeGreaterThan(left);
  await expect(focus, "the focus stays where it was").toBeFocused();
  const url = page.url();
  const p = await percentOf(c);
  await page.keyboard.press("-");
  await expect.poll(() => percentOf(c)).toBe(stepDown(p));
  await page.keyboard.press("+");
  await expect.poll(() => percentOf(c)).toBe(stepUp(stepDown(p)));
  await page.keyboard.press("0");
  const fitted = await percentOf(c);
  expect(fitted).toBeLessThanOrEqual(100);
  await page.keyboard.press("+");
  await page.keyboard.press("f");
  await expect.poll(() => percentOf(c)).toBe(fitted);
  expect(page.url(), "Alt and an arrow never went back a page").toBe(url);
}

const middleOf = (c: ScrollCanvas): Promise<number> => c.scroller.evaluate((el) => (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth);

/** Full screen in and out keeps the percentage and the drawing's middle (UX-1: no jump, no shift, no reset). `middle` false for a canvas
 * whose text reflows to its width (the report), where only the percentage is held. */
export async function fullScreenKeeps(page: Page, c: ScrollCanvas, middle = true): Promise<void> {
  await zoomTo(page, c, 300);
  await c.scroller.evaluate((el) => {
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  });
  const p = await percentOf(c);
  const m = await middleOf(c);
  await tabTo(page, c.group.getByRole("button", { name: "Full screen", exact: true }));
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
  await page.waitForTimeout(200);
  expect(await percentOf(c), "the percentage in full screen").toBe(p);
  if (middle) expect(Math.abs((await middleOf(c)) - m), "the middle in full screen").toBeLessThan(0.03);
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  await page.waitForTimeout(200);
  expect(await percentOf(c), "the percentage after full screen").toBe(p);
  if (middle) expect(Math.abs((await middleOf(c)) - m), "the middle after full screen").toBeLessThan(0.03);
}
