// Motion on the graph and the map, with and without reduced motion (0.7.6 item 6.1; izi 026; WCAG 2.3.3), on the built pages in Chromium.
// CI only: Playwright cannot build the pages on the build server (`@sigma/export-image` is missing from its shared `node_modules`).
// The unit proofs are `test/govuk/reduced-motion.test.ts` (RM1 to RM4) and `test/govuk/graph-motion.test.ts` (GM1 to GM6).
//
// Which case fails if it is broken (rule 12):
//  - the graph's items jumping to a new layout with motion allowed, or easing under reduced motion            -> MW1, MW2
//  - the map's zoom row or MapLibre's own + key easing under reduced motion, or jumping with motion allowed    -> MW3, MW4
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { READY as MAP_READY, openMap, withCaseMap } from "../caseMapServer.js";
import { READY as GRAPH_READY, edgeOf, nodeOf, openLive, withLive } from "../liveGraphServer.js";

let graphAssets: Assets;
let mapAssets: Assets;
test.beforeAll(async () => {
  graphAssets = await buildScratchAssets();
  mapAssets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const SIX = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: ["a", "b", "c", "d", "e", "f"].map((id) => nodeOf(id, "Person", { name: `Item ${id}` })),
  edges: [edgeOf("ab", "a", "b"), edgeOf("bc", "b", "c"), edgeOf("cd", "c", "d"), edgeOf("de", "d", "e")],
};

/** Milliseconds from the Layout choice changing to the canvas saying the new layout (said once the items have landed). */
async function layoutLanding(page: Page): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as { motionT0?: number; motionMs?: number };
    const canvas = document.querySelector("[data-layout-mode]") as HTMLElement;
    document.addEventListener("change", () => (w.motionT0 ??= performance.now()), { capture: true });
    new MutationObserver(() => {
      if (w.motionT0 !== undefined && w.motionMs === undefined) w.motionMs = performance.now() - w.motionT0;
    }).observe(canvas, { attributes: true, attributeFilter: ["data-layout-mode"] });
  });
  const menu = page.getByRole("combobox", { name: "Layout" });
  await menu.selectOption("circular");
  await expect(page.locator('[data-layout-mode="circular"]')).toHaveCount(1);
  return page.evaluate(() => (window as unknown as { motionMs: number }).motionMs);
}

/** The zoom row's percentages seen in the second after a press of `press`: one at once, or several on the way. */
async function percentagesAfter(page: Page, press: () => Promise<void>): Promise<string[]> {
  await page.evaluate(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    const percent = document.querySelector("#case-map-layout [data-zoom-percent], [data-canvas-zoom] [data-zoom-percent]") as HTMLElement;
    new MutationObserver(() => {
      const text = percent.textContent ?? "";
      if (w.seen.at(-1) !== text) w.seen.push(text);
    }).observe(percent, { childList: true, characterData: true, subtree: true });
  });
  await press();
  await page.waitForTimeout(1000);
  return page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  const reduce = reducedMotion === "reduce";

  test(`${reduce ? "MW1" : "MW2"}: the graph's items ${reduce ? "move to a new layout at once" : "ease to a new layout over --dur-graph"} (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await withLive(
      graphAssets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(GRAPH_READY)).toHaveCount(1);
        const ms = await layoutLanding(page);
        if (reduce) expect(ms, "landed at once").toBeLessThan(150);
        else expect(ms, "landed after the 420 ms move").toBeGreaterThanOrEqual(400);
      },
      { snapshots: [SIX], level: "editor" },
    );
  });

  test(`${reduce ? "MW3" : "MW4"}: the map's zoom row and MapLibre's own + key ${reduce ? "zoom at once" : "ease"} (reduced motion: ${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await withCaseMap(mapAssets, async ({ base }) => {
      await openMap(page, base);
      await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator("[data-canvas-zoom] [data-zoom-percent]").first()).toHaveText("100%");
      const row = await percentagesAfter(page, () => page.locator('[data-canvas-zoom] [data-action="zoom-in"]').first().click());
      expect(row.at(-1)).toBe("200%");
      if (reduce) expect(row, "one step, no frames on the way").toEqual(["200%"]);
      else expect(row.length, "frames on the way").toBeGreaterThan(1);
      await page.locator("#map canvas").focus();
      const key = await percentagesAfter(page, () => page.keyboard.press("Equal"));
      expect(key.at(-1)).toBe("400%");
      if (reduce) expect(key).toEqual(["400%"]);
      else expect(key.length).toBeGreaterThan(1);
    });
  });
}
