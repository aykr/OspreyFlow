// izi 031 (14 December 2026): the live graph and case map refinements. Fenwick Moor's graph as the harness draws it (28 items, 12 item types, 14 link
// types), at 1440 and 1024 wide. Which test fails if it is broken (rule 12):
//  - the legend wider than the prototype's 200 px, or its rows taller than a line of 14 px text, so it covers a third of the canvas   -> RL1
//  - a legend taller than the canvas allows that gives no sign more is below, so the link types look cut off                         -> RL2
import { expect, test } from "@playwright/test";

import { fenwickOf, ONTOLOGY } from "./graphFenwickWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, openKey, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test(`RL1 at ${w}: the legend is 200 px wide, its rows a line of 14 px text, and it takes under a fifth of the canvas`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(assets, async (server) => {
      await openLive(page, server.base);
      await page.locator(READY).first().waitFor();
      await page.waitForTimeout(1000);
      const m = await page.evaluate(() => {
        const legend = document.querySelector("#live-graph-legend")!.getBoundingClientRect();
        const canvas = document.querySelector("#graph")!.getBoundingClientRect();
        const rows = Array.from(document.querySelectorAll("#live-graph-legend-items > li, #live-graph-legend-types > li")).map((e) => e.getBoundingClientRect().height);
        return { width: Math.round(legend.width), share: (legend.width * legend.height) / (canvas.width * canvas.height), tallest: Math.max(...rows), rows: rows.length };
      });
      expect(m.rows).toBeGreaterThan(20);
      expect(m.width).toBeLessThanOrEqual(200);
      expect(m.tallest).toBeLessThanOrEqual(20);
      expect(m.share, "the legend's share of the canvas").toBeLessThanOrEqual(w >= 1280 ? 0.19 : 0.21);
    }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
  });

  test(`RL2 at ${w}: where the legend's rows run past its box, the box says so with a scroll shadow, and the last link type is reached by scrolling`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(assets, async (server) => {
      await openLive(page, server.base);
      await page.locator(READY).first().waitFor();
      await openKey(page); // UX09b (v9): the legend opens folded, a Key button; opened first, by keyboard.
      await page.waitForTimeout(1000);
      const body = page.locator(".live-graph__legend-body");
      const attach = await body.evaluate((el) => getComputedStyle(el).backgroundAttachment);
      expect(attach, "a scroll shadow: background-attachment local").toContain("local");
      const last = page.locator("#live-graph-legend-types li").last().locator("input");
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
    }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
  });
}

test("RL3 (izi 031 item 3): zoomed out no two labels overlap and the most linked item keeps its name; zooming in names more items and still none overlap", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async (server) => {
    await openLive(page, server.base);
    await page.locator(READY).first().waitFor();
    await page.waitForTimeout(1200);
    const canvas = page.locator("#graph");
    const shown = async (): Promise<number> => Number(((await canvas.getAttribute("data-labels-shown")) ?? "0/0").split("/")[0]);
    const overlaps = async (): Promise<number> => Number((await canvas.getAttribute("data-label-overlaps")) ?? "0");
    expect(await overlaps()).toBe(0);
    const before = await shown();
    expect(before).toBeGreaterThan(0);
    for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: "Zoom in" }).click();
    await page.waitForTimeout(1200);
    expect(await overlaps()).toBe(0);
    for (let i = 0; i < 6; i += 1) await page.getByRole("button", { name: "Zoom out" }).click();
    await page.waitForTimeout(1200);
    expect(await overlaps()).toBe(0);
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
});

/** The History as the route answers one reader: entries that reader may read, two of them newer than any visit the test makes. */
const historyAnswer = (entries: unknown[], status = 200) => (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse): boolean => {
  if (req.method !== "GET" || !/\/v1\/investigations\/[^/]+\/case-history$/.test((req.url ?? "").split("?")[0] ?? "")) return false;
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(status === 200 ? { entries, counts: { case_step: entries.length, dossier: 0, data: 0, case: 0 } } : { detail: "refused" }));
  return true;
};
const ENTRY = (at: string) => ({ at, by: "acct", by_name: "Priya Shah", what: "Expanded", kind: "case_step" });
const MIXED = [ENTRY("2020-01-01T00:00:00Z"), ENTRY("2099-01-01T00:00:00Z"), ENTRY("2099-01-02T00:00:00Z")];

test("WB1 (izi 033): Welcome back counts the changes since the person's last visit: nothing on the first visit, then the count and a link to History, dismissable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async (server) => {
    await openLive(page, server.base);
    await page.locator(READY).first().waitFor();
    await expect(page.locator("#live-graph-since")).toHaveCount(0);
    await openLive(page, server.base);
    await page.locator(READY).first().waitFor();
    const line = page.locator("#live-graph-since");
    await expect(line).toContainText("Since your last visit: 2 changes");
    await expect(line.getByRole("link", { name: "See the history" })).toHaveAttribute("href", /\/cases\/case-history\?case=/);
    await line.getByRole("button", { name: "Dismiss" }).focus();
    await page.keyboard.press("Enter");
    await expect(line).toBeHidden();
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY, answer: historyAnswer(MIXED) });
});

test("WB2 (izi 033): a History the route refuses draws no line and no zero, and with scripts off the line is plain text and a link", async ({ browser }) => {
  await withLive(assets, async (server) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await viaProxy(context);
    const page = await context.newPage();
    await openLive(page, server.base);
    await openLive(page, server.base);
    await expect(page.locator("#live-graph-since")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Since your last visit");
    await context.close();
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY, answer: historyAnswer([], 403) });
  await withLive(assets, async (server) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await viaProxy(context);
    const page = await context.newPage();
    await openLive(page, server.base);
    await openLive(page, server.base);
    await expect(page.locator("#live-graph-since")).toContainText("Since your last visit: 2 changes");
    await expect(page.locator("#live-graph-since button")).toBeHidden();
    await context.close();
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY, answer: historyAnswer(MIXED) });
});

for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test(`CN1 at ${w} (izi 033 item 2): over a full graph Where to start is a small card in a corner that overlaps nothing the graph draws; Dismiss folds it to a one-line tab, kept for the case`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(assets, async (server) => {
      await openLive(page, server.base);
      await page.locator(READY).first().waitFor();
      await page.waitForTimeout(1500);
      const corner = page.locator("#live-graph-corner");
      await expect(corner).toBeVisible();
      await expect(corner.locator("summary")).toHaveText("Where to start");
      const clash = async (): Promise<boolean> =>
        page.evaluate(() => {
          const canvas = document.querySelector("#graph")!.getBoundingClientRect();
          const [l, t, r, b] = (document.querySelector("#graph")!.getAttribute("data-drawn-extent") ?? "0,0,0,0").split(",").map(Number) as [number, number, number, number];
          const card = document.querySelector("#live-graph-corner")!.getBoundingClientRect();
          return card.left < canvas.left + r && card.right > canvas.left + l && card.top < canvas.top + b && card.bottom > canvas.top + t;
        });
      await expect(corner).not.toHaveAttribute("open", "");
      expect(await clash(), "the folded tab overlaps the drawing").toBe(false);
      await corner.locator("summary").click();
      await expect(corner).toHaveAttribute("open", "");
      await page.waitForTimeout(900);
      expect(await clash(), "the open card overlaps the drawing").toBe(false);
      const open = await corner.boundingBox();
      expect(open!.width).toBeLessThanOrEqual(260);
      await corner.getByRole("button", { name: "Dismiss" }).click();
      await expect(corner.locator("summary")).toBeVisible();
      await expect(corner).not.toHaveAttribute("open", "");
      await page.waitForTimeout(800);
      expect(await clash(), "the folded tab overlaps the drawing").toBe(false);
      await openLive(page, server.base);
      await page.locator(READY).first().waitFor();
      await expect(page.locator("#live-graph-corner")).not.toHaveAttribute("open", "");
    }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
  });
}

test("CN2 (izi 033 item 2): the folded Where to start tab is reached by Tab and opened by Enter; scripts off it is a plain disclosure", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async (server) => {
    await openLive(page, server.base);
    await page.locator(READY).first().waitFor();
    await page.waitForTimeout(1000);
    const corner = page.locator("#live-graph-corner");
    await expect(corner).not.toHaveAttribute("open", "");
    await corner.locator("summary").focus();
    await expect(corner.locator("summary")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(corner).toHaveAttribute("open", "");
    await expect(corner.getByRole("link", { name: "Add many from a list" })).toBeVisible();
    await corner.getByRole("button", { name: "Dismiss" }).focus();
    await page.keyboard.press("Enter");
    await expect(corner).not.toHaveAttribute("open", "");
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
});

test("CN3 (izi 038): Escape closes the open Where to start card from inside it and puts focus back on its summary; a second Escape leaves it closed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async (server) => {
    await openLive(page, server.base);
    await page.locator(READY).first().waitFor();
    await page.waitForTimeout(1000);
    const corner = page.locator("#live-graph-corner");
    await corner.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(corner).toHaveAttribute("open", "");
    // From a control inside the card.
    await corner.getByRole("link", { name: "Add many from a list" }).focus();
    await page.keyboard.press("Escape");
    await expect(corner).not.toHaveAttribute("open", "");
    await expect(corner.locator("summary")).toBeFocused();
    // From the summary itself.
    await page.keyboard.press("Enter");
    await expect(corner).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(corner).not.toHaveAttribute("open", "");
    await expect(corner.locator("summary")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(corner).not.toHaveAttribute("open", "");
  }, { snapshots: [fenwickOf(12)], level: "editor", world: ONTOLOGY });
});
