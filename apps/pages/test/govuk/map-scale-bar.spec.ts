// 081 item 1 (D-301; v9's map `.scale`): the case map's scale bar as the browser draws it, at 1440 and 1024: MapLibre's own scale control at the map's
// bottom left, in the pack's colours (white ground, 1px black edge, 12px text in the ink), reading a round distance ("500 m", "2 km"), and clear of
// the key (the legend), the zoom controls and any attribution. Pictures when SEAT3_PICTURES is set.
//
// Which test fails if it is broken (rule 12):
//  - no scale bar on the map, or one that reads no distance                        -> MP132
//  - the scale bar outside the map's bottom left, or over the key, controls or attribution -> MP132
//  - its colours not the pack's (white ground, black 1px edge, ink text)           -> MP132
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
  test(`MP132: the map's scale bar is at its bottom left, reads a distance, in the pack's colours and clear of the key and controls, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withCaseMap(assets, async (server) => {
      await openMap(page, server.base, TWELVE_PATH);
      await page.waitForSelector(READY, { timeout: 20000 });
      await shoot(page, `map_scale_${width}`);
      const m = await page.evaluate(() => {
        const rect = (el: Element | null): { x: number; y: number; r: number; b: number } | null => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, r: r.right, b: r.bottom };
        };
        const scale = document.querySelector<HTMLElement>("#map .maplibregl-ctrl-scale");
        const style = scale ? getComputedStyle(scale) : null;
        return {
          text: (scale?.textContent ?? "").trim(),
          scale: rect(scale),
          map: rect(document.querySelector("#map")),
          others: Array.from(document.querySelectorAll(".case-map__legend, .case-map__controls, .case-map__canvas-zoom, .maplibregl-ctrl-attrib")).filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => rect(e)),
          look: style ? { background: style.backgroundColor, border: style.borderBottomWidth + " " + style.borderBottomColor, size: style.fontSize, colour: style.color } : null,
        };
      });
      expect(m.scale, "a scale control on the map").not.toBeNull();
      expect(m.text, `the scale reads a round distance: ${m.text}`).toMatch(/^\d+(\.\d+)?\s?(m|km)$/);
      const s = m.scale!;
      const map = m.map!;
      expect(s.x - map.x, "at the map's left").toBeLessThanOrEqual(24);
      expect(map.b - s.b, "at the map's foot").toBeLessThanOrEqual(24);
      for (const o of m.others) {
        const apart = o === null || s.r <= o.x || s.x >= o.r || s.b <= o.y || s.y >= o.b;
        expect(apart, `the scale bar clear of ${JSON.stringify(o)}`).toBe(true);
      }
      expect(m.look).toEqual({ background: "rgb(255, 255, 255)", border: "1px rgb(11, 12, 12)", size: "12px", colour: "rgb(11, 12, 12)" });
    });
  });
}
