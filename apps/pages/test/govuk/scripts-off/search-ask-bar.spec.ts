// The row under the navigation with scripts switched off (UX foundations 1.6.0, `searchAskBar`; UX-27; the library's pattern 2 rule): the row
// is simply in the page, where the frame draws it, and scrolls away with it; Hide, which needs a script, is not offered; the marking strip
// and the navigation stay pinned as before (`frame-pin.spec.ts`). The same page with scripts on is `../keyboard/search-ask-bar.spec.ts`.
//   SO1  the row in its place under the navigation, not pinned, no Hide; scrolled, it goes with the page and the marking stays at the top
import { expect, test } from "@playwright/test";

import { openHelpRoles, startGovuk, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { buildPackAssets } from "../framePin.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test("SO1: the row is in the page under the navigation, not pinned and with no Hide; it scrolls away, the marking stays", async ({ page }) => {
  const s = await startGovuk(assets);
  try {
    // 071: Help's reference, the long page (068, D-272: its own page at /help/roles), so the page scrolls past the row.
    await openHelpRoles(page, s.base);
    const row = page.locator(".app-context-bar[data-search-ask-row]");
    await expect(row).toBeVisible();
    await expect(row).toContainText("Where you are");
    await expect(row).not.toHaveAttribute("data-search-ask-pin", /.*/);
    expect(await row.evaluate((el) => getComputedStyle(el).position)).toBe("static");
    await expect(page.locator("button[data-search-ask-hide]")).toBeHidden();
    await expect(page.getByRole("button", { name: /Hide/ })).toHaveCount(0);
    const nav = await page.locator(".govuk-service-navigation").boundingBox();
    const before = await row.boundingBox();
    expect(Math.abs((before?.y ?? 0) - ((nav?.y ?? 0) + (nav?.height ?? 0)))).toBeLessThanOrEqual(2);
    await page.locator("footer").scrollIntoViewIfNeeded();
    const after = await row.boundingBox();
    expect((after?.y ?? 0) + (after?.height ?? 0), "the row went with the page").toBeLessThan(0);
    const strip = await page.locator("[role='region'][aria-label='Protective marking']").boundingBox();
    expect(Math.round(strip?.y ?? -1)).toBe(0);
  } finally {
    await s.stop();
  }
});
