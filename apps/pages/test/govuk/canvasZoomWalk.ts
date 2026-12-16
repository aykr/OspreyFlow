// The shared zoom and full-screen control on the drawing board and the report canvas (ADR-155 decision 6; 13 December 2026): the walks
// `keyboard/canvas-zoom-pages.spec.ts` makes with scripts on, and `scripts-off/canvas-zoom-pages.spec.ts` (which uses `offWalk`) without.
// Keys alone: a control is reached by Tab and worked by Enter, and Esc is the key; nothing is clicked (`CLAUDE.md` rule 13).
//
// Which test fails if it is broken (rule 12):
//  - a button of the control missing its spoken name, or the percentage not following + and fit  -> CZ1 (board), CZ3 (report)
//  - full screen hiding the marking, keeping the header, offering a side column the page has not,
//    or Esc not leaving, or the focus leaving the canvas                                          -> CZ2 (board), CZ4 (report)
//  - Esc leaving full screen with a link started on the board (it must clear the selection first) -> CZ5
//  - the control offered without scripts                                                          -> CZ6
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { REPORT_CANVAS_PAGE } from "./dossiersServer.js";

export const REPORT_PATH = `${REPORT_CANVAS_PAGE}&report=r-calls`;

/** Tab, from wherever the focus is, until the target holds it. */
export async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Tab never reached the target");
}

const group = (page: Page): Locator => page.getByRole("group", { name: "Zoom", exact: true });
const button = (page: Page, name: string): Locator => group(page).getByRole("button", { name, exact: true });
const percent = (page: Page): Locator => group(page).locator("[data-zoom-percent]");

async function press(page: Page, name: string): Promise<void> {
  await tabTo(page, button(page, name));
  await page.keyboard.press("Enter");
}

/** CZ1 and CZ3: each button has its spoken name; + steps the percentage up, fit returns it to 100%, − steps down. */
export async function zoomWalk(page: Page, applied: () => Promise<string | null>, expected: { up: string; down: string }): Promise<void> {
  for (const name of ["Zoom out", "Zoom in", "Fit to view", "Full screen"]) await expect(button(page, name)).toBeVisible();
  await expect(percent(page)).toHaveText("100%");
  await press(page, "Zoom in");
  await expect(percent(page)).toHaveText("125%");
  expect(await applied()).toBe(expected.up);
  await press(page, "Fit to view");
  await expect(percent(page)).toHaveText("100%");
  await press(page, "Zoom out");
  await expect(percent(page)).toHaveText("75%");
  expect(await applied()).toBe(expected.down);
}

/** CZ2 and CZ4: full screen by keyboard keeps the marking, drops the header and footer, offers no side column, and Esc leaves. */
export async function fullScreenWalk(page: Page, region: Locator): Promise<void> {
  await expect(page.locator(".app-marking-pin")).toBeVisible();
  await press(page, "Full screen");
  await expect(page.locator("html")).toHaveAttribute("data-canvas-full", "");
  await expect(page.locator(".app-marking-pin")).toBeVisible();
  for (const hidden of [".app-frame-header", ".govuk-footer"]) await expect(page.locator(hidden)).toBeHidden();
  await expect(region).toBeVisible();
  await expect(page.getByRole("button", { name: "Show side column" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Exit full screen (Esc)", exact: true })).toBeVisible();
  await expect(button(page, "Exit full screen")).toBeVisible();
  await expect(region).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveAttribute("data-canvas-full", "");
  await expect(button(page, "Full screen")).toBeVisible();
  await expect(region).toBeFocused();
  await expect(page.locator(".govuk-footer")).toBeVisible();
}

/** CZ6, with scripts off: the page is whole at 100% and no part of the control is offered. */
export async function offWalk(page: Page, region: Locator): Promise<void> {
  await expect(region).toBeVisible();
  await expect(group(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Full screen" })).toHaveCount(0);
}
