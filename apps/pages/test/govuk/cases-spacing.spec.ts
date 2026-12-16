/**
 * izi 018 (p21, p16): the case pages' forms and intros are not run together. Which test fails if it is broken (rule 12):
 *  - a label on Find paths touching the field above it (under 10px between them)     -> CS1
 *  - the Ownership page's label touching the intro paragraph above it                -> CS2
 */
import { expect, test, type Page } from "@playwright/test";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import { withPatterns, CASE_ID } from "./patternsServer.js";
import { withOwnership, CASE_ID as OWN } from "./ownershipServer.js";

const gap = async (page: Page, above: string, below: string): Promise<number> =>
  page.evaluate(([a, b]) => {
    const up = (document.querySelector(a as string) as HTMLElement).getBoundingClientRect();
    const down = (document.querySelector(b as string) as HTMLElement).getBoundingClientRect();
    return down.top - up.bottom;
  }, [above, below]);

for (const width of [1440, 1024]) {
  test(`CS1 at ${width}: on Find paths, each label stands clear of the field above it`, async ({ page, context }) => {
    await viaProxy(context);
    const assets = await buildPackedAssets();
    await page.setViewportSize({ width, height: 900 });
    await withPatterns(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/cases/paths?case=${CASE_ID}`);
      expect(await gap(page, "#paths-from", "label[for=paths-to]")).toBeGreaterThanOrEqual(10);
      expect(await gap(page, "#paths-to", "label[for=paths-links]")).toBeGreaterThanOrEqual(10);
    });
  });
  test(`CS2 at ${width}: on Ownership, the label stands clear of the intro above it`, async ({ page, context }) => {
    await viaProxy(context);
    const assets = await buildPackedAssets();
    await page.setViewportSize({ width, height: 900 });
    await withOwnership(assets, async (base) => {
      await page.goto(`${base}/session/sign-in`);
      await page.goto(`${base}/cases/ownership?case=${OWN}`);
      expect(await gap(page, "main .app-case-body > p", "main .app-case-body label")).toBeGreaterThanOrEqual(10);
    });
  });
}
