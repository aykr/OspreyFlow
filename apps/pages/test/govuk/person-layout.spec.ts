// The person page's count line at 1440 wide, with the deployment's stylesheets (W2; hand-off 020 item 3): "3 records, probably the same
// person" is one line beside its grouping (GOV.UK Frontend caps a tag at 160px, which broke it over three), and the headings after it and
// after the records' line stand clear, with the pack's own spacing.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import { PERSON_PATH, openAt, withPerson } from "./personServer.js";

test("PL1 (020): the count is one line, beside its grouping, with the pack's space before What the records say and In your cases", async ({ page, context }) => {
  test.setTimeout(180_000);
  await viaProxy(context);
  await page.setViewportSize({ width: 1440, height: 900 });
  const assets = await buildPackedAssets();
  await withPerson(assets, async (base) => {
    await openAt(page, base, PERSON_PATH);
    const tag = page.locator("[data-person-count] .govuk-tag");
    await expect(tag).toHaveText("3 records, probably the same person");
    const lines = await tag.evaluate((el) => el.getClientRects().length);
    const box = await tag.boundingBox();
    const lineHeight = await tag.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(lines, "the tag is one box").toBe(1);
    expect(box?.height ?? 0, "one line high").toBeLessThan(lineHeight * 1.6 + 10);
    // Beside its grouping: the paragraph is one line too.
    const count = page.locator("[data-person-count]");
    const countBox = await count.boundingBox();
    expect(countBox?.height ?? 0, "the count's line").toBeLessThan(lineHeight * 1.6 + 10);
    // The pack's space (at least 20px, GOV.UK's spacing 6 is 30px on a wide screen) before each heading.
    const gap = async (above: string, heading: string): Promise<number> => {
      const a = await page.locator(above).boundingBox();
      const h = await page.locator("main [data-person-page] h2", { hasText: heading }).boundingBox();
      return (h?.y ?? 0) - ((a?.y ?? 0) + (a?.height ?? 0));
    };
    expect(await gap("[data-person-count]", "What the records say"), "before What the records say").toBeGreaterThanOrEqual(20);
    // C.1 (058): In your cases and Linked to are the drawing's right-hand column, beside the records, each section clear of the one above.
    const side = await page.locator("[data-person-cases]").boundingBox();
    const records = await page.locator("[data-person-records]").boundingBox();
    expect((side?.x ?? 0) + 1, "In your cases beside the records, not under them").toBeGreaterThanOrEqual((records?.x ?? 0) + (records?.width ?? 0));
    expect(await gap("[data-person-cases]", "Linked to"), "before Linked to").toBeGreaterThanOrEqual(20);
  });
});
