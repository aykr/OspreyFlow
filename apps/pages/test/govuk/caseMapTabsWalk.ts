// The case map's seven side-column tabs by keyboard (0.7.5 group 3; `CLAUDE.md` rule 13), shared by the scripts-on and scripts-off specs:
// Tab reaches a tab, Enter opens its pane, and the tab is then the current one. With scripts on the pane changes without a reload (a marker
// set on the page survives); with scripts off each tab is a page of its own, and the marker is gone.
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TWELVE_PATH, openMap } from "./caseMapServer.js";

/** Presses Tab until `selector` has the focus, at most `limit` times; fails if it never does (the tab is not reachable). */
async function tabTo(page: Page, selector: string, limit = 80): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
  }
  throw new Error(`Tab never reached ${selector}`);
}

const open = async (page: Page): Promise<string[]> => page.$$eval("#case-map-panel [data-pane]:not([hidden])", (els) => els.map((e) => e.getAttribute("data-pane") ?? ""));

export async function walkTabs(page: Page, base: string, sameDocument: boolean): Promise<void> {
  await openMap(page, base, TWELVE_PATH);
  await page.evaluate(() => {
    (window as unknown as { __marker: string }).__marker = "same page";
  });
  const names = await page.$$eval("#case-map-tabs li", (els) => els.map((e) => (e.textContent ?? "").trim()));
  expect(names).toEqual(["Throw-overs", "Places", "Trail", "Hotspots", "Boundary", "Layers", "Keys"]);
  expect(await open(page)).toEqual(["throwovers"]);
  for (const key of ["trail", "boundary", "hotspots", "places"]) {
    await tabTo(page, `#case-map-tabs a[data-tab="${key}"]`);
    await page.keyboard.press("Enter");
    await expect(page.locator(`#case-map-tabs strong[data-tab="${key}"][aria-current="page"]`)).toHaveCount(1);
    expect(await open(page)).toEqual([key]);
    expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe(sameDocument ? "same page" : undefined);
    expect(page.url()).toContain(`tab=${key}`);
    // Back to the first stop of the page, so the next Tab starts from the top, as a person's next look would.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.evaluate(() => {
      (window as unknown as { __marker: string }).__marker = "same page";
    });
  }
}
