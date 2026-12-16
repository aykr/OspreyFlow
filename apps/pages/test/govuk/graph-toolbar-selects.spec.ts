// izi 007, p26 minor 4 (13 December 2026): the toolbar's closed lists say what they chose in full ("Strictness: Balanced", not "Strictness: Balan").
// Which test fails if it is broken (rule 12): a closed list narrower than its chosen words -> TB1 (at 1440 and 1024).
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const width of [1440, 1024]) {
  test(`TB1 at ${width}: Layout and Strictness show their chosen words whole`, async ({ page }) => {
    await withLive(assets, async (server) => {
      await page.setViewportSize({ width, height: 900 });
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      const cut = await page.evaluate(() => {
        const out: string[] = [];
        for (const select of Array.from(document.querySelectorAll<HTMLSelectElement>(".live-graph__toolbar select"))) {
          const text = select.selectedOptions[0]?.textContent ?? "";
          const style = getComputedStyle(select);
          const probe = document.createElement("span");
          probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:" + style.font;
          probe.textContent = text;
          document.body.appendChild(probe);
          const need = probe.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 24;
          probe.remove();
          if (select.getBoundingClientRect().width < need) out.push(text + " needs " + Math.round(need) + " has " + Math.round(select.getBoundingClientRect().width));
        }
        return out;
      });
      expect(cut, "closed lists too narrow for their words").toEqual([]);
    });
  });
}
