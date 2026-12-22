// The Pipeline editor's folds to prototype v9.2 by keyboard alone (hand-off 097 point 3; D-288; `CLAUDE.md` rule 13), which
// `keyboard/pipeline-box-fold.spec.ts` makes with scripts on and `scripts-off/pipeline-box-fold.spec.ts` with scripts off: Tab reaches
// "Fold every box" in the bar, Enter folds every box and the focus is on it again, now "Unfold every box", and Enter opens them; Tab goes on
// to a box's own fold button in its title (a real button, aria-expanded), Enter folds that box and the focus is on it again; nothing in a
// folded box, nor in a closed details, is ever a tab stop; the same button opens the box again.
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DATASET, PIPELINE_ID } from "../support/pipelineEditorConduit.js";

const EDIT_PATH = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;

/** What has the focus: a fold of the drawing (its box's key), the bar's Fold every box, or something else; and whether it is in folded content. */
async function focused(page: Page): Promise<{ fold: string | null; all: string | null; hidden: string | null }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (el === null || el === document.body) return { fold: null, all: null, hidden: null };
    const fold = el.classList.contains("pipeline-canvas__fold") ? (el.getAttribute("value") ?? "").replace(/^toggle:/, "") : null;
    const all = el.getAttribute("value") === "foldall" ? (el.textContent ?? "").trim() : null;
    // Folded content: inside a closed details (not its summary), or a part of a folded box of the drawing.
    const closed = el.closest("details:not([open])");
    const inClosed = closed !== null && el.closest("summary") === null ? "a closed details" : null;
    const box = el.closest(".pipeline-canvas__box[data-collapsed='true']");
    const key = el.getAttribute("data-box");
    const dotOfFolded = key !== null && document.querySelector(`.pipeline-canvas__box[data-key='${key}'][data-collapsed='true']`) !== null && el.classList.contains("pipeline-canvas__dot");
    const inBox = box !== null && box !== el ? "a folded box" : dotOfFolded ? "a folded box's dot" : null;
    return { fold, all, hidden: inClosed ?? inBox };
  });
}

/** Tab until `until` says stop; every stop on the way is checked not to be folded content. */
async function tabUntil(page: Page, until: (f: Awaited<ReturnType<typeof focused>>) => boolean, most: number): Promise<Awaited<ReturnType<typeof focused>>> {
  for (let i = 0; i < most; i += 1) {
    await page.keyboard.press("Tab");
    const f = await focused(page);
    expect(f.hidden, "folded content is never a tab stop").toBeNull();
    if (until(f)) return f;
  }
  throw new Error("not reached by Tab");
}

const foldable = (page: Page) => page.locator("a.pipeline-canvas__box:not([data-key^='end:'])");

async function everyBox(page: Page, collapsed: "true" | "false"): Promise<void> {
  const n = await foldable(page).count();
  expect(n).toBeGreaterThan(5);
  for (let i = 0; i < n; i += 1) await expect(foldable(page).nth(i)).toHaveAttribute("data-collapsed", collapsed);
}

export async function boxFoldWalk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  await everyBox(page, "false");
  // The bar's Fold every box, by Tab and Enter.
  await tabUntil(page, (f) => f.all === "Fold every box", 120);
  await page.keyboard.press("Enter");
  const unfoldAll = page.getByRole("button", { name: "Unfold every box", exact: true });
  await expect(unfoldAll).toBeFocused();
  await everyBox(page, "true");
  // Every box folded: Tab across the whole page meets no folded content, and meets each box's fold, each saying it is folded.
  const met = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    await page.keyboard.press("Tab");
    const f = await focused(page);
    expect(f.hidden, "folded content is never a tab stop").toBeNull();
    if (f.fold !== null) {
      met.add(f.fold);
      await expect(page.locator(":focus")).toHaveAttribute("aria-expanded", "false");
    }
    if (f.fold === null && f.all === null && (await page.evaluate(() => document.activeElement === document.body))) break;
  }
  expect(met.size, "each folded box's fold is a tab stop").toBe(await foldable(page).count());
  await unfoldAll.focus();
  await page.keyboard.press("Enter");
  const foldAll = page.getByRole("button", { name: "Fold every box", exact: true });
  await expect(foldAll).toBeFocused();
  await everyBox(page, "false");
  // On to the first box's own fold, in its title: a button with aria-expanded; Enter folds that box alone.
  const f = await tabUntil(page, (x) => x.fold !== null, 120);
  const key = f.fold ?? "";
  const fold = page.locator(`button.pipeline-canvas__fold[value='toggle:${key}']`);
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(fold).toHaveAccessibleName(/^Fold this box/);
  await page.keyboard.press("Enter");
  await expect(fold).toBeFocused();
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(fold).toHaveAccessibleName(/^Unfold this box/);
  await expect(page.locator(`a.pipeline-canvas__box[data-key='${key}']`)).toHaveAttribute("data-collapsed", "true");
  expect(await page.locator("a.pipeline-canvas__box[data-collapsed='true']").count(), "that box alone").toBe(1);
  // Its one line is drawn, in its box, under its title.
  await expect(page.locator(`a.pipeline-canvas__box[data-key='${key}'] .pipeline-canvas__summary`)).toHaveCount(1);
  // The same button opens it again.
  await page.keyboard.press("Enter");
  await expect(fold).toBeFocused();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(`a.pipeline-canvas__box[data-key='${key}']`)).toHaveAttribute("data-collapsed", "false");
}

/** At 1440, v9.2's layout: each fold button sits in its box's title row, at the right; a folded box's line is under its title, inside the box. */
export async function boxFoldLayout(page: Page, base: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${EDIT_PATH}`);
  await page.getByRole("button", { name: "Fold every box", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfold every box", exact: true })).toBeVisible();
  const n = await foldable(page).count();
  for (let i = 0; i < n; i += 1) {
    const box = foldable(page).nth(i);
    const key = (await box.getAttribute("data-key")) ?? "";
    const rect = await box.locator("rect").boundingBox();
    const button = await page.locator(`button.pipeline-canvas__fold[value='toggle:${key}']`).boundingBox();
    const line = await box.locator(".pipeline-canvas__summary").boundingBox();
    const rule = await box.locator(".pipeline-canvas__rule").boundingBox();
    if (rect === null || button === null || line === null || rule === null) throw new Error(`${key}: not drawn`);
    expect(button.x + button.width, key).toBeLessThanOrEqual(rect.x + rect.width + 0.5);
    expect(button.x, key).toBeGreaterThan(rect.x + rect.width / 2);
    expect(button.y, key).toBeGreaterThanOrEqual(rect.y - 0.5);
    expect(button.y + button.height, key).toBeLessThanOrEqual(rule.y + 0.5);
    expect(line.y, key).toBeGreaterThanOrEqual(rule.y - 0.5);
    expect(line.y + line.height, key).toBeLessThanOrEqual(rect.y + rect.height + 0.5);
  }
  // The joins are still drawn, each to a box's edge.
  expect(await page.locator("path.pipeline-canvas__line").count()).toBeGreaterThan(5);
}
