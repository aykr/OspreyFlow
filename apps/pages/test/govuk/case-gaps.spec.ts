/**
 * izi 063 item 3: a paragraph directly before a form, a fieldset or a button group is not left touching it (the 049 rule covered a heading, a
 * table and another paragraph). Which test fails if it is broken (rule 12):
 *  - New case's intro touching the form after it, at 1440 and 1024    -> CG1
 *  - Assessment's intro touching the Record fieldset                    -> CG2
 */
import { expect, test, type Page } from "@playwright/test";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openCases, withCases } from "./casesServer.js";
import { openAssessment, withAssessment } from "./assessmentServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** Every paragraph in main whose next sibling is a form, fieldset or button group, with the gap between them. */
const gaps = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [];
    for (const p of Array.from(document.querySelectorAll("main p"))) {
      const next = p.nextElementSibling;
      if (!next || !next.matches("form, fieldset, .govuk-button-group, .govuk-button")) continue;
      const gap = Math.round(next.getBoundingClientRect().top - p.getBoundingClientRect().bottom);
      if (gap < 15) found.push(`${(p.textContent || "").trim().slice(0, 30)} -> ${next.tagName} gap ${gap}`);
    }
    return found;
  });

for (const width of [1440, 1024]) {
  test(`CG1 at ${width}: New case's intro is not left touching the form after it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withCases(
      assets,
      async (base) => {
        await openCases(page, base, "/cases?new=1");
        expect(await page.locator("main form, main fieldset").count()).toBeGreaterThan(0);
        expect(await gaps(page)).toEqual([]);
      },
      "creator",
    );
  });
  test(`CG2 at ${width}: Assessment's intro is not left touching the Record fieldset`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withAssessment(assets, async (base) => {
      await openAssessment(page, base);
      expect(await page.locator("main fieldset").count()).toBeGreaterThan(0);
      expect(await gaps(page)).toEqual([]);
    });
  });
}
