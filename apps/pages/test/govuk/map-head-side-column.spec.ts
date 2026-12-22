// 077 items 13 and 14 (D-296; the owner on p29, "needs general tidy up"): the Case map's head and side column as the browser draws them, at
// 1440 and 1024, in the case-map spec's world (the pack's stylesheet joined in). Pictures when SEAT3_PICTURES is set.
//
// Which test fails if it is broken (rule 12):
//  - the title not "Case map · <name>", or no room between the tab row's rule and the title                         -> MP129
//  - the side column's last content not reachable by scrolling it, or nothing showing that it scrolls               -> MP130
//  - a control focused by the keyboard left out of the column's view                                                -> MP130
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env["SEAT3_PICTURES"];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}_${process.env["SEAT3_STAGE"] ?? "now"}.png`), fullPage: true });
}

for (const width of [1440, 1024]) {
  test(`MP129: the map's head is "Case map · <name>" with room under the tab row, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withCaseMap(assets, async (server) => {
      await openMap(page, server.base, TWELVE_PATH);
      await page.waitForSelector(READY, { timeout: 20000 });
      const head = await page.evaluate(() => {
        const h1 = document.querySelector("main h1.case-map__title, main h1") as HTMLElement | null;
        const tabs = document.querySelector(".app-case-tabs") as HTMLElement | null;
        return { text: h1?.textContent?.trim() ?? "", gap: h1 && tabs ? h1.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom : -1 };
      });
      expect(head.text).toMatch(/^Case map · \S/);
      expect(head.gap, `the gap between the tab row and the title: ${head.gap}`).toBeGreaterThanOrEqual(20);
      await shoot(page, `map_head_${width}`);
    });
  });

  test(`MP130: the side column is readable to its end, shows that it scrolls, and scrolls a focused control into view, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withCaseMap(assets, async (server) => {
      await openMap(page, server.base, TWELVE_PATH);
      await page.waitForSelector(READY, { timeout: 20000 });
      const column = page.locator("#sidecol");
      const facts = await column.evaluate((el) => {
        const style = getComputedStyle(el);
        return { overflows: el.scrollHeight > el.clientHeight + 1, overflowY: style.overflowY, shows: style.backgroundImage.includes("gradient") };
      });
      expect(facts.overflowY).toBe("auto");
      expect(facts.shows, "a scrolling column has a visible cue (its edge shadows)").toBe(true);
      // readable to its end: scrolled to the bottom, the last thing in the column is wholly inside it
      const end = await column.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        const box = el.getBoundingClientRect();
        const last = Array.from(el.querySelectorAll("*")).filter((n) => (n as HTMLElement).offsetHeight > 0).pop() as HTMLElement;
        const r = last.getBoundingClientRect();
        return { bottom: r.bottom, columnBottom: box.bottom };
      });
      expect(end.bottom, "the column's last content ends within the column once scrolled to the end").toBeLessThanOrEqual(end.columnBottom + 1);
      // keyboard: the last focusable control, focused, is brought into the column's view
      await column.evaluate((el) => {
        el.scrollTop = 0;
      });
      const inView = await column.evaluate((el) => {
        const focusable = Array.from(el.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]")).filter((n) => n.offsetParent !== null);
        const last = focusable[focusable.length - 1]!;
        last.focus();
        const box = el.getBoundingClientRect();
        const r = last.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, columnTop: box.top, columnBottom: box.bottom };
      });
      expect(inView.top).toBeGreaterThanOrEqual(inView.columnTop - 1);
      expect(inView.bottom).toBeLessThanOrEqual(inView.columnBottom + 1);
      await shoot(page, `map_side_${width}`);
    });
  });
}
