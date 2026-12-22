// UX09e (v9's Live graph, screen 9): "Find on the graph", a green button at the canvas's top left, opens a small search form in its
// place (a name, number or place on this graph, Find, Close); a match is chosen on the graph (the canvas names it, the Inspector reads
// it) and said; Close or Escape folds the form back to the button, the focus on it. The keyboard's walk is `keyboard/live-graph.spec.ts`'s
// LK16 (rule 13); what is found and said is `live-graph-find.test.ts`'s. With scripts off the live graph is not drawn, so there is nothing
// to find on.
//
// Which test fails if it is broken (rule 12):
//  - the button not at the canvas's top left, not named as v9 names it, not green, or the form open as the page opens      -> FN1
//  - the form not opening in its place with the focus in its box, or a match not chosen on the graph and said            -> FN2
//  - Close or Escape not folding the form to the button with the focus on it, or what was typed and said kept            -> FN3
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildAssets } from "../../scripts/assets.mjs";
// @ts-expect-error a plain .mjs build script
import { packStylesheet } from "../../../../packages/themes/govuk/pack.mjs";
import { viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "graph-find-"));
  mkdirSync(dir, { recursive: true });
  const pack = join(dir, "pack.css");
  writeFileSync(pack, packStylesheet());
  const built = (await buildAssets({ outDir: join(dir, "assets"), extraStylesheets: [pack] })) as { manifest: Assets["manifest"] };
  assets = { dir: join(dir, "assets"), manifest: built.manifest };
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const WORLD = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [
    nodeOf("p1", "Person", { name: "Ryan Vance" }),
    nodeOf("p2", "Person", { name: "R Vance" }),
    nodeOf("l1", "Location", { name: "Wing F" }),
  ],
  edges: [edgeOf("e1", "p1", "l1"), edgeOf("e2", "p2", "l1")],
};

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });
const openOf = (page: Page): Locator => page.getByRole("button", { name: "Find on the graph", exact: true });
const boxOf = (page: Page): Locator => page.getByRole("searchbox", { name: "Find an item on this graph" });
const saidOf = (page: Page): Locator => page.locator("#live-graph-find-said");

async function opened(page: Page, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async ({ base }) => {
      await openLive(page, base);
      await expect(page.locator(READY)).toHaveCount(1);
      await body();
    },
    { snapshots: [WORLD] },
  );
}

test("FN1 at 1440: Find on the graph is a green button at the canvas's top left, its form folded as the page opens", async ({ page }) => {
  await opened(page, async () => {
    const open = openOf(page);
    await expect(open).toBeVisible();
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#live-graph-find")).toBeHidden();
    const stage = (await page.locator("#live-graph-stage").boundingBox())!;
    const box = (await open.boundingBox())!;
    expect(box.x - stage.x, "left").toBeGreaterThanOrEqual(0);
    expect(box.x - stage.x, "left").toBeLessThanOrEqual(40);
    expect(box.y - stage.y, "top").toBeGreaterThanOrEqual(0);
    expect(box.y - stage.y, "top").toBeLessThanOrEqual(40);
    // v9's .gfopen: GOV.UK green, white words, 14px.
    const look = await open.evaluate((el) => {
      const s = getComputedStyle(el);
      return { background: s.backgroundColor, colour: s.color, size: s.fontSize };
    });
    expect(look).toEqual({ background: "rgb(0, 112, 60)", colour: "rgb(255, 255, 255)", size: "14px" });
  });
});

test("FN2 at 1440: the form opens in its place, the focus in its box; a name finds its item, chosen on the graph and said", async ({ page }) => {
  await opened(page, async () => {
    await openOf(page).click();
    await expect(page.locator("#live-graph-find")).toBeVisible();
    await expect(openOf(page)).toBeHidden();
    await expect(boxOf(page)).toBeFocused();
    await expect(boxOf(page)).toHaveAttribute("placeholder", "Find a name, number or place on this graph");
    await boxOf(page).fill("wing");
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await expect(saidOf(page)).toHaveText("Found in this case: Wing F.");
    await expect(canvasOf(page)).toHaveAttribute("data-selected-name", "Wing F");
    await boxOf(page).fill("vance");
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await expect(saidOf(page)).toHaveText("2 items in this case match. Showing Ryan Vance.");
    await expect(canvasOf(page)).toHaveAttribute("data-selected-name", "Ryan Vance");
    await boxOf(page).fill("Thackwray");
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await expect(saidOf(page)).toHaveText("Nothing on the graph matches “Thackwray”. To look further, use Search this case at the top.");
  });
});

test("FN3 at 1440: Close, or Escape in the box, folds the form back to its button, the focus on it, nothing kept", async ({ page }) => {
  await opened(page, async () => {
    await openOf(page).click();
    await boxOf(page).fill("wing");
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator("#live-graph-find")).toBeHidden();
    await expect(openOf(page)).toBeFocused();
    await expect(openOf(page)).toHaveAttribute("aria-expanded", "false");
    await openOf(page).click();
    await expect(boxOf(page)).toHaveValue("");
    await expect(saidOf(page)).toHaveText("");
    await page.keyboard.press("Escape");
    await expect(page.locator("#live-graph-find")).toBeHidden();
    await expect(openOf(page)).toBeFocused();
  });
});
