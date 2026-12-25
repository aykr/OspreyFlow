// Adjustable columns on three pages (0.7.7 COL; D-239; `CLAUDE.md` rule 13): the one walk the keyboard spec runs on each page and the
// one check its scripts-off twin makes, so the three pages are held to the same words. The module is `modules/list-table-columns.ts`'s;
// nothing here draws a handle.
import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** One page's table: the column whose handle is walked, the frame's `data-keep` name and the page's own address. */
export interface ColumnsPage {
  readonly column: string;
  readonly keep: string;
  readonly table: Locator;
}

async function tabTo(page: Page, target: Locator, limit = 120): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const widthOf = async (l: Locator): Promise<number> => Math.round(((await l.boundingBox()) as { width: number }).width);

/** A handle reached by Tab, ArrowRight twice widens by 40px, the width is kept on reload, Reset (by Enter) restores it and forgets the key. */
export async function widensKeepsAndResets(page: Page, on: ColumnsPage): Promise<void> {
  const header = on.table.getByRole("columnheader", { name: on.column, exact: true });
  const before = await widthOf(header);
  const handle = on.table.getByRole("separator", { name: `Resize column ${on.column}` });
  await expect(handle, "the table's frame draws a handle on this column").toBeVisible();
  await tabTo(page, handle);
  const reset = page.getByRole("button", { name: "Reset column widths" });
  await expect(reset).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  // The first change holds the column at the width it had, or at the minimum where it was drawn narrower; the drawn header is the width said
  // within the cell's own border (the library's sample: within 1px; on a real table 2px).
  const min = Number(await handle.getAttribute("aria-valuemin"));
  const said = Number(await handle.getAttribute("aria-valuenow"));
  expect(Math.abs(said - (Math.max(before, min) + 40))).toBeLessThanOrEqual(1);
  const drawn = await widthOf(header);
  expect(Math.abs(drawn - said)).toBeLessThanOrEqual(3);
  expect(drawn).toBeGreaterThan(before);
  expect(await page.evaluate((k) => window.localStorage.getItem(`ospreyflow.columns.${k}`), on.keep)).not.toBeNull();
  await page.reload();
  expect(await widthOf(on.table.getByRole("columnheader", { name: on.column, exact: true }))).toBe(drawn);
  // After a reload the focus is at the top of the page: put it on the table's last handle, then Tab on to Reset (the next stop).
  await on.table.getByRole("separator").last().focus();
  await tabTo(page, reset);
  await page.keyboard.press("Enter");
  expect(await widthOf(on.table.getByRole("columnheader", { name: on.column, exact: true }))).toBe(before);
  await expect(on.table.getByRole("separator").first()).toBeFocused(); // Reset puts the focus on the first handle
  await expect(reset).toBeHidden();
  expect(await page.evaluate((k) => window.localStorage.getItem(`ospreyflow.columns.${k}`), on.keep)).toBeNull();
}

/** Scripts off: the table is drawn at its own widths, with no handle, no Reset and nothing written to a header or the table. */
export async function isAsToday(page: Page, on: ColumnsPage): Promise<void> {
  await expect(on.table.getByRole("columnheader", { name: on.column, exact: true })).toBeVisible();
  await expect(page.getByRole("separator")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reset column widths" })).toHaveCount(0);
  expect(await on.table.locator("thead th[style]").count()).toBe(0);
  expect(await on.table.evaluate((t) => t.getAttribute("style"))).toBeNull();
}
