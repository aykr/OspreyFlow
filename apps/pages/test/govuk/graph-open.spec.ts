// izi 005 (13 December 2026): the graph page readable on open, as the frozen prototype's graph screen. A case of Fenwick Moor's size (28 items;
// the home case's 24) opens with its drawing filling the canvas, centred, its labels small and clear of one another, the grid off until the
// reader turns it on (and remembered), and nothing between the canvas and the timeline but what the prototype shows.
//
// Which test fails if it is broken (rule 12):
//  - the drawing in a clump at one side with the rest of the canvas empty (its bounding box under half the canvas, or off centre)     -> GO10, GO11
//  - two labels drawn over one another at the opening zoom                                                                           -> GO12
//  - labels bigger than the prototype's 12 px                                                                                         -> GO13
//  - the grid on at first, or the reader's choice about it not remembered                                                             -> GO14, GO15
//  - the sections under the canvas drawn when the prototype's graph screen shows none (a screen reader still has them)                -> GO16
import { mkdirSync } from "node:fs";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { fenwickOf, ONTOLOGY } from "./graphFenwickWorld.js";
import { READY, openLive, withLive, moreTool, pressTool } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const canvasOf = (page: Page) => page.locator("#graph");
const SHOTS = process.env.IZI005_SHOTS;
type Extent = { l: number; t: number; r: number; b: number };
async function extentOf(page: Page): Promise<Extent> {
  const raw = (await canvasOf(page).getAttribute("data-drawn-extent")) ?? "";
  const [l, t, r, b] = raw.split(",").map(Number) as [number, number, number, number];
  return { l, t, r, b };
}
async function opened(page: Page, base: string): Promise<void> {
  await openLive(page, base);
  await expect(page.locator(READY)).toHaveCount(1);
  await expect(canvasOf(page)).toHaveAttribute("data-drawn-extent", /\d/);
  await page.waitForTimeout(800);
}

for (const [items, extra] of [[28, 12], [24, 8]] as const) {
  for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
    test(`GO10/11 at ${w}, ${items} items: the drawing fills at least half the canvas and sits in the middle of it`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await withLive(
        assets,
        async (server) => {
          await opened(page, server.base);
          await expect(canvasOf(page)).toHaveAttribute("data-drawn-items", String(items));
          if (SHOTS) {
            mkdirSync(SHOTS, { recursive: true });
            await page.screenshot({ path: `${SHOTS}/product_graph_${items}_${w}.png` });
          }
          const e = await extentOf(page);
          const box = (await canvasOf(page).boundingBox())!;
          const area = ((e.r - e.l) * (e.b - e.t)) / (box.width * box.height);
          // The legend takes a quarter of a 1024-wide canvas, so the drawing's half is 0.45 of the whole canvas there (0.5 from 1280).
          expect(area, "the drawing's share of the canvas").toBeGreaterThanOrEqual(w >= 1280 ? 0.5 : 0.45);
          const cx = (e.l + e.r) / 2 / box.width;
          const cy = (e.t + e.b) / 2 / box.height;
          expect(Math.abs(cx - 0.5), "centred across").toBeLessThanOrEqual(0.15);
          expect(Math.abs(cy - 0.5), "centred down").toBeLessThanOrEqual(0.15);
        },
        { snapshots: [fenwickOf(extra)], level: "editor", world: ONTOLOGY },
      );
    });

    test(`GO12/13 at ${w}, ${items} items: no two labels overlap at the opening zoom, and each label is 12 px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await withLive(
        assets,
        async (server) => {
          await opened(page, server.base);
          await expect(canvasOf(page)).toHaveAttribute("data-label-overlaps", "0");
          await expect(canvasOf(page)).toHaveAttribute("data-labels-shown", /^[1-9]\d*\/\d+$/);
          expect(await canvasOf(page).getAttribute("data-label-px"), "labels at the prototype's size").toBe("12");
        },
        { snapshots: [fenwickOf(extra)], level: "editor", world: ONTOLOGY },
      );
    });
  }
}

test("GO14/15: the grid is off at first, a reader who turns it on finds it on next time, and off again once turned off", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await opened(page, server.base);
      // 083 step 5 (v9's toolbar): the display group is in Tools.
      const grid = moreTool(page, "grid");
      await expect(grid).toHaveAttribute("aria-pressed", "false");
      await pressTool(page, "grid");
      await expect(grid).toHaveAttribute("aria-pressed", "true");
      await opened(page, server.base);
      await expect(moreTool(page, "grid")).toHaveAttribute("aria-pressed", "true");
      await pressTool(page, "grid");
      await opened(page, server.base);
      await expect(moreTool(page, "grid")).toHaveAttribute("aria-pressed", "false");
    },
    { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY },
  );
});

test("GO16 at 1440: between the canvas and the timeline there is only what the prototype draws; the Matrix view and Match strictness are not drawn below it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await opened(page, server.base);
      const timeline = (await page.locator("#graph-timeline").boundingBox())!;
      for (const name of ["Matrix view", "Match strictness"]) {
        const heading = page.getByRole("heading", { name, exact: true });
        // A screen reader still has them (present in the page); the eye has none of them below the dock.
        if ((await heading.count()) > 0) {
          const box = await heading.first().boundingBox();
          const drawn = box !== null && box.width > 1 && box.height > 1 && box.y >= timeline.y + timeline.height - 1;
          expect(drawn, `${name} drawn under the timeline`).toBe(false);
        }
      }
    },
    { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY },
  );
});

// 0.7.7 item 0.11 (p26; the owner's notes left from 0.7.6): the side column's panel headings (Inspector, Analyse) are 17px, as the prototype's
// `.panel h2` draws them (the frame had them at 16px), at 1440 and at 1024.
//  - a side panel's heading not 17px bold -> GO17
for (const width of [1440, 1024]) {
  test(`GO17 at ${width}: the side column's panel headings are 17px, as the prototype's`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withLive(assets, async (server) => {
      await opened(page, server.base);
      const seen = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".panel-frames__side .panel-frames__header .panel-frames__title")).map((h) => ({ text: h.textContent, size: getComputedStyle(h).fontSize, weight: getComputedStyle(h).fontWeight })),
      );
      expect(seen.length).toBeGreaterThanOrEqual(2);
      for (const h of seen) {
        expect(h.size, h.text ?? "").toBe("17px");
        expect(Number(h.weight), h.text ?? "").toBeGreaterThanOrEqual(600);
      }
    });
  });
}
