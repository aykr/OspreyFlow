// izi 007, p27 (13 December 2026): Add many to the graph, drawn as the case's other form pages are, not as loose text. Which test fails if
// it is broken (rule 12): the Identifiers label drawn as plain text, the hint unstyled, the checkbox a bare browser one, or the first
// screen ending before the Count them button -> AM1 (at 1440 and 1024); the keyboard reaching the box, the tick and the button in order -> AM2.
import { expect, test } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { LIVE_PATH, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
const ADD = LIVE_PATH.replace("/cases/graph?", "/cases/graph/add?");
const SHOT = process.env.IZI007_SHOT;
/** RR1-F4: the form is drawn only to an Editor holding investigate (a Viewer is offered none), so the walk is an Editor's. */
const EDITOR = { level: "editor" as const };

for (const width of [1440, 1024]) {
  test(`AM1 at ${width}: the label is a heading-sized label, the hint is hint grey, the tick is a drawn box, and Count them is on the first screen`, async ({ page }) => {
    await withLive(assets, async (server) => {
      await page.setViewportSize({ width, height: 900 });
      await openLive(page, server.base, ADD);
      const label = page.locator('label[for="add-identifiers"]');
      expect(Number.parseFloat(await label.evaluate((e) => getComputedStyle(e).fontSize)), "the label's size").toBeGreaterThanOrEqual(24);
      expect(Number.parseInt(await label.evaluate((e) => getComputedStyle(e).fontWeight), 10), "the label's weight").toBeGreaterThanOrEqual(700);
      expect(await page.locator("#add-identifiers-hint").evaluate((e) => getComputedStyle(e).color), "the hint's colour").not.toBe("rgb(11, 12, 12)");
      const tick = page.locator("#add-with-links");
      expect((await tick.boundingBox())?.width ?? 0, "the tick box's size").toBeGreaterThanOrEqual(20);
      const count = page.getByRole("button", { name: "Count them" });
      const at = (await count.boundingBox()) as { y: number; height: number };
      expect(at.y + at.height, "Count them's foot is inside the window").toBeLessThanOrEqual(900);
      if (SHOT) await page.screenshot({ path: SHOT + "_" + width + ".png" });
    }, EDITOR);
  });
}

test("AM2: Tab reaches the box, the tick and Count them in that order, and Space ticks", async ({ page }) => {
  await withLive(assets, async (server) => {
    await openLive(page, server.base, ADD);
    await page.locator("#add-identifiers").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#add-with-links")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("#add-with-links")).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Count them" })).toBeFocused();
  }, EDITOR);
});
