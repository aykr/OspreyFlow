// UX09b (hand-off 047; v9's Live graph, screen 9): the legend folded into a "Key" button at the canvas's top right as the page opens,
// opening in place with the legend's lists, the canvas's drawing fitted to the whole canvas while it is folded. The keyboard's walk of
// the Key (Enter opens and folds it) is `keyboard/live-graph.spec.ts`'s LK10 (rule 13). With scripts off the live graph is not drawn at
// all (`scripts-off/live-graph.spec.ts`), so there is no Key to fold.
//
// Which test fails if it is broken (rule 12):
//  - the legend open as the page opens, its button not named Key, not at the canvas's top right, or not v9's look -> KY1
//  - the Key not opening in place to the legend's lists, or not folding again, or its state not said       -> KY2
//  - the drawing still fitted clear of a legend that is folded                                             -> KY3
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildAssets } from "../../scripts/assets.mjs";
// @ts-expect-error a plain .mjs build script
import { packStylesheet } from "../../../../packages/themes/govuk/pack.mjs";
import { viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "graph-key-"));
  const pack = join(dir, "pack.css");
  writeFileSync(pack, packStylesheet());
  const built = (await buildAssets({ outDir: join(dir, "assets"), extraStylesheets: [pack] })) as { manifest: Assets["manifest"] };
  assets = { dir: join(dir, "assets"), manifest: built.manifest };
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });
const keyOf = (page: Page): Locator => page.locator("#live-graph-legend").getByRole("button", { name: "Key", exact: true });

async function opened(page: Page, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async ({ base }) => {
    await openLive(page, base);
    await expect(page.locator(READY)).toHaveCount(1);
    await expect.poll(async () => (await canvasOf(page).getAttribute("data-drawn-extent")) ?? "").not.toBe("");
    await page.waitForTimeout(600);
    await body();
  });
}

test("KY1 at 1440: the legend is a folded Key button at the canvas's top right as the page opens", async ({ page }) => {
  await opened(page, async () => {
    const key = keyOf(page);
    await expect(key).toBeVisible();
    await expect(key).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#live-graph-legend-types")).toBeHidden();
    await expect(page.locator("#live-graph-legend-items")).toBeHidden();
    await expect(page.getByRole("button", { name: "Move the legend" })).toBeHidden();
    // At the canvas's top right, as v9 draws it: its right edge and top within 40 pixels of the stage's own.
    const stage = (await page.locator("#live-graph-stage").boundingBox())!;
    const box = (await key.boundingBox())!;
    expect(stage.x + stage.width - (box.x + box.width), "right edge").toBeLessThanOrEqual(40);
    expect(stage.x + stage.width - (box.x + box.width), "right edge").toBeGreaterThanOrEqual(0);
    expect(box.y - stage.y, "top").toBeLessThanOrEqual(40);
    expect(box.y - stage.y, "top").toBeGreaterThanOrEqual(0);
    // Folded, it is a button, not a panel: no wider than its words need.
    const legend = (await page.locator("#live-graph-legend").boundingBox())!;
    expect(legend.width, "the folded Key's width").toBeLessThan(160);
    // v9's .gkey: a white box with a 2px ink border, Key a link-blue underlined word at 16px.
    const look = await page.evaluate(() => {
      const box = getComputedStyle(document.getElementById("live-graph-legend") as HTMLElement);
      const word = getComputedStyle(document.querySelector("#live-graph-legend .live-graph__key-button") as HTMLElement);
      return { border: `${box.borderTopWidth} ${box.borderTopStyle} ${box.borderTopColor}`, colour: word.color, line: word.textDecorationLine, size: word.fontSize };
    });
    expect(look).toEqual({ border: "2px solid rgb(11, 12, 12)", colour: "rgb(29, 112, 184)", line: "underline", size: "16px" });
  });
});

test("KY2 at 1440: the Key opens in place to the legend's lists, said by its state, and folds again", async ({ page }) => {
  await opened(page, async () => {
    const key = keyOf(page);
    await key.click();
    await expect(key).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#live-graph-legend-types")).toBeVisible();
    await expect(page.locator("#live-graph-legend-items")).toBeVisible();
    await expect(page.locator("#live-graph-legend").getByText("Legend", { exact: true })).toBeVisible();
    await expect(page.locator('#live-graph-legend-types input[type="checkbox"]').first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Move the legend" })).toBeVisible();
    // Still at the top right, wider now.
    const stage = (await page.locator("#live-graph-stage").boundingBox())!;
    const legend = (await page.locator("#live-graph-legend").boundingBox())!;
    expect(stage.x + stage.width - (legend.x + legend.width)).toBeLessThanOrEqual(40);
    await key.click();
    await expect(key).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#live-graph-legend-types")).toBeHidden();
  });
});

test("KY3 at 1440: folded, the drawing is fitted to the whole canvas; opened, clear of the legend", async ({ page }) => {
  await opened(page, async () => {
    const stage = (await page.locator("#live-graph-stage").boundingBox())!;
    const extentOf = async (): Promise<number> => {
      const [, , right] = ((await canvasOf(page).getAttribute("data-drawn-extent")) ?? "0,0,0,0").split(",").map(Number) as [number, number, number, number];
      return right;
    };
    const folded = await extentOf();
    await keyOf(page).click();
    await expect.poll(extentOf, { timeout: 5000 }).toBeLessThan(folded - 20);
    const legend = (await page.locator("#live-graph-legend").boundingBox())!;
    // Opened, the drawing ends clear of the legend's left edge.
    expect(await extentOf()).toBeLessThanOrEqual(legend.x - stage.x + 4);
  });
});
