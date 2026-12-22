// 082 (D-302; the owner on p26, v9's `graph.html` "How are these connected?"): From and To as two compact drop-downs and Up to a small select
// with "steps" after it, then Find the connection, as the browser draws them at 1440 and 1024 with the pack's stylesheet: all four parts in the
// panel's first screen (no scrolling a long list of radios), in the order From, To, Up to, Find the connection, each select named by its label.
// Pictures when SEAT3_PICTURES is set.
//
// Which test fails if it is broken (rule 12):
//  - From or To drawn as radios or a list taller than a drop-down, or Up to as radios                          -> KR9
//  - Find the connection below the panel's first screen (the parts not all in view at once)                      -> KR9
//  - a select without its label, or the parts out of order                                                        -> KR9
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { ANALYSE_SNAPSHOT, ANALYSE_WORLD } from "./analyseWorld.js";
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

async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env["SEAT3_PICTURES"];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}_${process.env["SEAT3_STAGE"] ?? "now"}.png`), fullPage: true });
}

for (const width of [1440, 1024]) {
  test(`KR9: From, To and Up to are drop-downs, in order, each with its label, and Find the connection is in the panel's first screen, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, LIVE_PATH);
        await page.waitForTimeout(1200);
        await shoot(page, `analyse_fromto_${width}`);
        const m = await page.evaluate(() => {
          const form = document.querySelector<HTMLElement>("#analyse-connected");
          const side = document.querySelector<HTMLElement>("[data-panel-frame='side']");
          const sideBox = side?.getBoundingClientRect();
          const parts = Array.from(form?.querySelectorAll<HTMLElement>("select, button[type='submit'], button:not([type])") ?? []).map((el) => {
            const r = el.getBoundingClientRect();
            const label = el.id ? (document.querySelector(`label[for="${el.id}"]`)?.textContent ?? "").trim() : "";
            return { tag: el.tagName.toLowerCase(), name: el.getAttribute("name") ?? "", label: label || (el.textContent ?? "").trim(), top: r.top, bottom: r.bottom };
          });
          return { parts, radios: form?.querySelectorAll("input[type='radio']").length ?? -1, viewport: window.innerHeight, sideBottom: sideBox?.bottom ?? 0 };
        });
        expect(m.radios, "no radios in the connections form").toBe(0);
        expect(m.parts.map((p) => `${p.tag}:${p.name}:${p.label}`)).toEqual(["select:source:From", "select:target:To", "select:steps:Up to", "button::Find the connection"]);
        const tops = m.parts.map((p) => p.top);
        expect(tops, "From, To, Up to, Find the connection in reading order").toEqual([...tops].sort((a, b) => a - b));
        for (const p of m.parts) expect(p.bottom, `${p.label} within the first screen (${m.viewport}px): ${JSON.stringify(m.parts)}`).toBeLessThanOrEqual(m.viewport);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  });
}
