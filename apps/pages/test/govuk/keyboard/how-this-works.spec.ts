// How this works (`/how-this-works`; FE7, R91) by keyboard alone, with scripts on (hand-off 061, D-239; `CLAUDE.md` rule 13). Every table of the
// page is on the table frame, so each is a stop and each of its columns has a resize handle that Tab reaches, right after it. With scripts off
// the page has the table stops and no handles.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, startGovuk, tabOrder, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("HW1: each table of How this works is a stop followed by one resize handle a column; the glossary's two columns come last", async ({ page }) => {
  const s = await startGovuk(assets);
  try {
    await page.goto(s.base + "/session/sign-in");
    await page.goto(s.base + "/how-this-works");
    await expect(page.locator(".app-list-table[data-column-widths]").first()).toBeVisible();
    const frames = await page.locator(".app-list-table[data-column-widths]").evaluateAll((els) => els.map((el) => ({ name: el.getAttribute("aria-label"), columns: el.querySelectorAll("thead th").length })));
    expect(frames.length).toBeGreaterThan(1);
    const stops = await tabOrder(page);
    const expected = frames.flatMap((f) => ["div: " + f.name, ...Array.from({ length: f.columns }, () => "span: Resize column ")]);
    const tableStops = stops.filter((x) => x.startsWith("div: ") || x.startsWith("span: Resize column ")).map((x) => (x.startsWith("span: ") ? "span: Resize column " : x));
    expect(tableStops.filter((x) => expected.includes(x))).toEqual(expected);
    expect(frames[frames.length - 1]).toEqual({ name: "Table", columns: 2 });
  } finally {
    await s.stop();
  }
});
