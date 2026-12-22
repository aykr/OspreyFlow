// The library's `loadingOutline` in a real browser, scripts on (UX foundations 1.2.0; 0.7.6 F10, owner D-048): the sample page of
// `loadingOutlinePage.ts`, with the real stylesheets and the module bundled. With scripts off it is `scripts-off/loading-outline.spec.ts`.
//   LB1  while loading: the outline is shown with its words, takes room, adds no tab stop, and its region says aria-busy="true"
//   LB2  nothing in it moves, with reduced motion asked for and without: no animation, no transition, on it or anything in it
//   LB3  when the content comes: the outline is gone from the page, aria-busy is cleared, and the content shows in its place
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { SAMPLE, openSample } from "./loadingOutlinePage.js";

const OUTLINE = `#${String(SAMPLE["id"])}`;
const REGION = `#${String(SAMPLE["for"])}`;

/** Every animation and transition on the outline and in it, as the browser computes them; empty when nothing moves. */
const moving = (page: Page): Promise<string[]> =>
  page.locator(OUTLINE).evaluate((root) =>
    [root, ...Array.from(root.querySelectorAll("*"))].flatMap((el) => {
      const s = getComputedStyle(el);
      const out: string[] = [];
      if (s.animationName !== "none") out.push(`${el.className}: animation ${s.animationName}`);
      if (s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)) out.push(`${el.className}: transition ${s.transitionProperty} ${s.transitionDuration}`);
      return out;
    }),
  );

test.describe("the loading outline, scripts on", () => {
  test("LB1: while loading the outline shows its words, takes the region's room, adds no tab stop, and the region is busy", async ({ page }) => {
    await openSample(page, true);
    const outline = page.locator(OUTLINE);
    await expect(outline).toBeVisible();
    await expect(outline).toContainText(String(SAMPLE["words"]));
    await expect(page.locator(REGION)).toHaveAttribute("aria-busy", "true");
    const box = await outline.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(100);
    // Tab goes from Before to the table's region of the page and After, never into the outline.
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("after");
    // The page's own table is still there with scripts on.
    await expect(page.locator("#plain-view")).toBeVisible();
  });

  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`LB2: nothing in the outline moves (reduced motion: ${reducedMotion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await openSample(page, true);
      await expect(page.locator(OUTLINE)).toBeVisible();
      expect(await moving(page)).toEqual([]);
    });
  }

  test("LB3: when the content comes the outline goes, aria-busy is cleared, and the content shows", async ({ page }) => {
    await openSample(page, true);
    await expect(page.locator(OUTLINE)).toBeVisible();
    await page.evaluate(() => (window as unknown as { sampleArrive: () => void }).sampleArrive());
    await expect(page.locator(OUTLINE)).toHaveCount(0);
    await expect(page.locator(`${REGION} [data-loading-outline]`)).toHaveCount(0);
    expect(await page.locator(REGION).getAttribute("aria-busy")).toBeNull();
    await expect(page.locator("[aria-busy]")).toHaveCount(0);
    await expect(page.getByText("The picture has come")).toBeVisible();
  });
});
