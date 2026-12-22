// The other canvases in the shared frame (0.7.6 item 5.25; ADR-155 decisions 5 and 6, and its proposed Amendment 2): the walks
// `keyboard/canvas-frame-525.spec.ts` makes on each canvas 5.25 brought in, by keyboard (rule 13: every control reached by Tab and pressed by
// Enter, the canvas's keys pressed on it) and by the mouse's own wheel; and `scripts-off/canvas-frame-525.spec.ts`'s check that nothing of
// the frame is offered without a script. CI only: Playwright cannot run on the build server (the pages build needs `@sigma/export-image`).
//
// Which test fails if it is broken (rule 12):
//  - the frame's row missing, or a button without its spoken name                                    -> rowWalk
//  - + and − or F and 0 not working on the focused canvas; Alt and an arrow not moving the view       -> keyWalk
//  - a plain wheel zooming or holding the page, or no hint; Ctrl and the wheel not zooming (UX-12a)  -> wheelWalk
//  - full screen losing the marking, refitting (the percentage or the middle changed), or Esc leaving before it clears what the canvas
//    holds                                                                                          -> fullScreenWalk
//  - the row, full screen or the keys' words offered with scripts off                                -> scriptsOffWalk
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { tabTo } from "./canvasZoomWalk.js";

export interface FramedCanvas {
  /** The canvas's own zoom row (`[data-canvas-zoom]`). */
  group: Locator;
  /** What takes the focus and the keys. */
  canvas: Locator;
  /** What takes the window in full screen. */
  region: Locator;
  /** Where the view is: the canvas's camera or the map's middle, as the module says it on the page. */
  where: () => Promise<string | null>;
}

export const percentOf = async (c: { group: Locator }): Promise<number> => Number(((await c.group.locator("[data-zoom-percent]").textContent()) ?? "0").replace("%", ""));
const button = (c: FramedCanvas, name: string): Locator => c.group.getByRole("button", { name, exact: true });
const pageY = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

/** The frame's row: −, the percentage, +, fit and full screen, each by its spoken name, the percentage at 100 as the canvas opens. */
export async function rowWalk(page: Page, c: FramedCanvas, fit = "Fit to view"): Promise<void> {
  for (const name of ["Zoom out", "Zoom in", fit, "Full screen"]) await expect(button(c, name)).toBeVisible();
  await expect(c.group.locator("[data-zoom-percent]")).toHaveAttribute("aria-live", "polite");
  await expect.poll(() => percentOf(c)).toBe(100);
  // The row's + by Tab and Enter zooms; fit by Tab and Enter brings 100% back.
  await tabTo(page, button(c, "Zoom in"));
  await page.keyboard.press("Enter");
  await expect.poll(() => percentOf(c)).toBeGreaterThan(100);
  await tabTo(page, button(c, fit));
  await page.keyboard.press("Enter");
  await expect.poll(() => percentOf(c)).toBe(100);
}

/** On the focused canvas: + zooms, 0 and F fit, Alt and an arrow move the view and keep the focus; the keys are in its description. */
export async function keyWalk(page: Page, c: FramedCanvas): Promise<void> {
  await tabTo(page, c.canvas);
  const said = await c.canvas.evaluate((el) => (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
  expect(said).toMatch(/plus and minus zoom; F or 0 fits/);
  await page.keyboard.press("+");
  await expect.poll(() => percentOf(c)).toBeGreaterThan(100);
  await page.keyboard.press("0");
  await expect.poll(() => percentOf(c)).toBe(100);
  await page.keyboard.press("+");
  await expect.poll(() => percentOf(c)).toBeGreaterThan(100);
  await page.keyboard.press("f");
  await expect.poll(() => percentOf(c)).toBe(100);
  await page.waitForTimeout(400);
  const before = await c.where();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(() => c.where(), "Alt and an arrow move the view").not.toBe(before);
  await expect(c.canvas).toBeFocused();
}

/** UX-12a (D-190): a plain wheel over the canvas scrolls the page, shows v9's hint and does not zoom; Ctrl and the wheel (a pinch) zoom and
 * the page holds still. */
export async function wheelWalk(page: Page, c: FramedCanvas): Promise<void> {
  const aim = async (): Promise<void> => {
    await c.canvas.scrollIntoViewIfNeeded();
    const box = (await c.canvas.boundingBox())!;
    const view = page.viewportSize()!;
    await page.mouse.move(box.x + box.width / 2, Math.min(box.y + Math.min(box.height / 2, 120), view.height - 20));
  };
  await aim();
  const y0 = await pageY(page);
  const p0 = await percentOf(c);
  const w0 = await c.where();
  await page.mouse.wheel(0, 100);
  const hint = page.locator(".app-canvas-wheel-hint[data-shown]");
  await expect(hint, "the hint says how to zoom").toHaveText("To zoom, pinch, or hold Ctrl (\u2318 on a Mac) and scroll.");
  await expect.poll(() => pageY(page), "a plain wheel scrolls the page").toBeGreaterThan(y0);
  expect(await percentOf(c), "and does not zoom").toBe(p0);
  expect(await c.where(), "nor move the view").toBe(w0);
  await page.waitForTimeout(300);
  await aim();
  const y1 = await pageY(page);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(() => percentOf(c), "Ctrl and the wheel zoom").toBeGreaterThan(p0);
  expect(await pageY(page), "the page holds still").toBe(y1);
}

/** Full screen by keyboard: the marking stays, the header and footer go, the zoom and the middle are kept; `held` (optional) makes the
 * canvas hold something Esc must clear first (a selection, a drawing), and `holds` says whether it still does. */
export async function fullScreenWalk(page: Page, c: FramedCanvas, hold?: { held: () => Promise<void>; holds: () => Promise<boolean> }): Promise<void> {
  await tabTo(page, button(c, "Zoom in"));
  await page.keyboard.press("Enter");
  await expect.poll(() => percentOf(c)).toBeGreaterThan(100);
  await page.waitForTimeout(600);
  const p = await percentOf(c);
  const w = await c.where();
  if (hold) await hold.held();
  await tabTo(page, button(c, "Full screen"));
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
  await expect(page.locator(".app-marking-pin"), "the marking stays").toBeVisible();
  for (const gone of [".app-frame-header", ".govuk-footer"]) await expect(page.locator(gone)).toBeHidden();
  await expect(c.region).toBeVisible();
  await expect(page.getByRole("button", { name: "Exit full screen (Esc)", exact: true })).toBeVisible();
  await expect(button(c, "Exit full screen")).toBeVisible();
  await page.waitForTimeout(600);
  expect(await percentOf(c), "the zoom in full screen").toBe(p);
  expect(await c.where(), "the middle in full screen").toBe(w);
  if (hold) {
    expect(await hold.holds()).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => hold.holds(), "the first Esc clears what the canvas holds").toBe(false);
    await expect(page.locator("html"), "and stays in full screen").toHaveAttribute("data-canvas-full", "");
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  await expect(page.locator(".govuk-footer")).toBeVisible();
  await page.waitForTimeout(600);
  expect(await percentOf(c), "the zoom after full screen").toBe(p);
}

/** With scripts off: no row, no full screen, no keys' words; the page's own way to the task stays (`stays`, visible). */
export async function scriptsOffWalk(page: Page, stays: Locator): Promise<void> {
  await expect(stays).toBeVisible();
  await expect(page.getByRole("group", { name: "Zoom", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Full screen" })).toHaveCount(0);
  await expect(page.locator('[id^="canvas-keys-"]')).toHaveCount(0);
  await expect(page.locator("[data-canvas-scroll], [data-canvas-grow]")).toHaveCount(0);
}
