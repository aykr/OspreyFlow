// FE1 (the owner's R96): the protective marking strip and the service navigation row stay at the top of the window as the page scrolls,
// and what the keyboard reaches is never hidden under them. The pin is the stylesheet's alone (`position: sticky`), never a script. Since
// v9 (adviser 045 item 2) the Search is the row under the navigation's: with a script that row is pinned too (`modules/search-ask-bar.ts`),
// with scripts off it scrolls with the page, its Search with it (`keyboard/frame-pin.spec.ts`, `scripts-off/frame-pin.spec.ts`).
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildAssets } from "../../scripts/assets.mjs";
// @ts-expect-error a plain .mjs build script
import { packStylesheet } from "../../../../packages/themes/govuk/pack.mjs";
import type { Assets } from "./helpServer.js";
import { focusThenEnter } from "./focusThenEnter.js";

/** The page's assets with the pack's stylesheet, as the built service serves them (`apps/pages/scripts/build.mjs`): the pin is in it. */
export async function buildPackAssets(): Promise<Assets> {
  const dir = mkdtempSync(join(tmpdir(), "frame-pin-"));
  const pack = join(dir, "pack.css");
  writeFileSync(pack, packStylesheet());
  const built = (await buildAssets({ outDir: join(dir, "assets"), extraStylesheets: [pack] })) as { manifest: Assets["manifest"] };
  return { dir: join(dir, "assets"), manifest: built.manifest };
}

const box = async (l: Locator): Promise<{ top: number; bottom: number }> => {
  const b = await l.boundingBox();
  if (b === null) throw new Error("not drawn");
  return { top: b.y, bottom: b.y + b.height };
};

/** The strip at the window's top, the navigation row right under it, and `reached` below them both. With a script the row under the
 * navigation is pinned too (`modules/search-ask-bar.ts`), its Search in view, and `reached` is below it; with scripts off the row, and its
 * Search, scroll with the page (v9, adviser 045 item 2: the Search is the row's, no longer the pinned navigation row's). */
export async function expectPinned(page: Page, reached: Locator, scripts: boolean): Promise<void> {
  expect(await page.evaluate(() => window.scrollY), "the page has scrolled").toBeGreaterThan(100);
  const strip = await box(page.locator("[role='region'][aria-label='Protective marking']"));
  const nav = await box(page.locator(".govuk-service-navigation"));
  expect(Math.round(strip.top), "the strip at the window's top").toBe(0);
  expect(nav.top, "the navigation row under the strip").toBeGreaterThanOrEqual(strip.bottom - 1);
  expect(nav.top, "the navigation row in view").toBeLessThan(strip.bottom + 60);
  expect(await page.locator(".govuk-service-navigation form[role='search']").count(), "no Search in the navigation row (v9)").toBe(0);
  const search = await box(page.locator(".app-context-bar form[role='search'] button"));
  let foot = nav.bottom;
  if (scripts) {
    const row = await box(page.locator(".app-context-bar"));
    expect(row.top, "the row under the navigation pinned at its foot").toBeGreaterThanOrEqual(nav.bottom - 1);
    expect(row.top, "the row under the navigation pinned at its foot").toBeLessThanOrEqual(nav.bottom + 1);
    expect(search.top, "Search in view, in the pinned row").toBeGreaterThanOrEqual(row.top);
    expect(search.bottom, "Search in the pinned row").toBeLessThanOrEqual(row.bottom + 1);
    foot = row.bottom;
  } else {
    expect(search.bottom, "with scripts off the row's Search scrolls away with the page").toBeLessThan(nav.bottom);
  }
  const at = await box(reached);
  expect(at.top, "what the keyboard reached is not under the pinned rows").toBeGreaterThanOrEqual(foot - 1);
}

/** The walk: a section's link by Enter (the page jumps), then the way back by Tab; each time the rows are pinned and the stop in view. */
export async function walkPinned(page: Page, scripts: boolean): Promise<void> {
  await focusThenEnter(page, page.getByRole("link", { name: "Teams, leads and Authors" }));
  await expect(page).toHaveURL(/#help-teams$/);
  await expectPinned(page, page.locator("#help-teams"), scripts);
  await page.getByRole("link", { name: "Read the user guide (PDF)" }).focus();
  await page.keyboard.press("Tab");
  // The reference page ends with two ways back (068): to Help, then to Home; the first is the stop after the guide.
  const back = page.getByRole("link", { name: "Back to Help" });
  await expect(back).toBeFocused();
  await expectPinned(page, back, scripts);
  // The row's Search from there: with a script it is pinned, in view without scrolling to the top; with scripts off focusing it scrolls
  // the page back to it, near the top (it is not pinned).
  const scrolled = await page.evaluate(() => window.scrollY);
  await page.locator(".app-context-bar input[name='q']").focus();
  const now = await page.evaluate(() => window.scrollY);
  if (scripts) expect(now, "focusing the pinned Search does not scroll the page back").toBe(scrolled);
  else expect(now, "with scripts off, focusing Search scrolls the page back to it").toBeLessThan(scrolled);
  const search = await box(page.locator(".app-context-bar input[name='q']"));
  expect(search.top, "Search in view once focused").toBeGreaterThanOrEqual(0);
}
