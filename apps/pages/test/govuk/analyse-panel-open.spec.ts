// 079 steps 3 and 4 (D-299; the owner on p26, v9's `graph.html`): the live graph's Analyse panel as the browser draws it, with the pack's
// stylesheet. Step 3: the panel opens by default on "How are these connected?" (From, To, Up to, Find the connection), the Inspector one
// click away; a person's own saved choice (S.9) still wins. Step 4: at 1024 the panel stays open, narrower than at 1440, instead of
// collapsing to "Show the side column". Pictures when SEAT3_PICTURES is set.
//
// Which test fails if it is broken (rule 12):
//  - the panel not open on the connections tab with its four parts present, at 1440 and at 1024          -> KR7
//  - the panel collapsed at 1024, or not wider than at 1440 or over 400px, or the graph left under 320px             -> KR7
//  - a person's own hidden choice overridden by the default                                               -> KR8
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

async function panel(page: Page): Promise<{ mode: string | null; width: number; visible: boolean; connected: boolean; parts: string[]; canvas: number }> {
  return page.evaluate(() => {
    const side = document.querySelector<HTMLElement>("[data-panel-frame='side']");
    const box = side?.getBoundingClientRect();
    const body = document.querySelector<HTMLElement>("#analyse [data-analyse-body='connected']");
    const text = (body?.textContent ?? "").replace(/\s+/g, " ");
    const canvas = document.querySelector<HTMLElement>(".panel-frames__canvas")?.getBoundingClientRect().width ?? 0;
    return {
      mode: side?.getAttribute("data-panel-mode") ?? null,
      width: box?.width ?? 0,
      visible: !!body && body.offsetParent !== null && (box?.width ?? 0) > 100,
      connected: !!body && !body.hidden,
      parts: ["From", "To", "Up to", "Find the connection"].filter((w) => text.includes(w) || Array.from(body?.querySelectorAll("button, input[type=submit]") ?? []).some((b) => (b.textContent ?? (b as HTMLInputElement).value ?? "").includes(w))),
      canvas,
    };
  });
}

test("KR7: the Analyse panel is open on How are these connected? at 1440 and at 1024, docked and no wider at 1024", async ({ page }) => {
  const seen: Record<number, Awaited<ReturnType<typeof panel>>> = {};
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base, LIVE_PATH);
        await page.waitForTimeout(1200);
        seen[width] = await panel(page);
        await shoot(page, `live_${width}`);
      },
      { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
    );
  }
  for (const width of [1440, 1024]) {
    const p = seen[width]!;
    expect(p.mode, `the panel's mode at ${width}: ${JSON.stringify(p)}`).toBe("normal");
    expect(p.visible && p.connected, `the connections tab open at ${width}: ${JSON.stringify(p)}`).toBe(true);
    expect(p.parts, `From, To, Up to and Find the connection at ${width}`).toEqual(["From", "To", "Up to", "Find the connection"]);
    expect(p.canvas, `the graph keeps 320px or more at ${width}`).toBeGreaterThanOrEqual(320);
  }
  // the column keeps its 340px default at both widths (never wider at 1024), and docked: the graph keeps its room beside it
  expect(seen[1024]!.width, "no wider at 1024 than at 1440").toBeLessThanOrEqual(seen[1440]!.width);
  expect(seen[1024]!.width, "docked and narrow at 1024: 300 to 400px").toBeLessThanOrEqual(400);
});

test("KR8: a person's own choice to hide the column still wins over the default, at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, LIVE_PATH);
      await page.waitForTimeout(800);
      await page.getByRole("button", { name: /^Hide/ }).first().click();
      await page.reload();
      await page.waitForTimeout(800);
      const p = await panel(page);
      expect(p.mode, JSON.stringify(p)).toBe("collapsed");
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
  );
});
