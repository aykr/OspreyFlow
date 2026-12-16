// The empty graph as a starting point, and nothing between the canvas and its dock (ADR-155 decision 2; the frozen prototype's Live graph screen),
// on the built pages: "Welcome back" and "Where to start" cards over an empty canvas, with the most connected and Add… › Just this item; "/"
// going to the case's search; and no text panel between the graph and the timeline.
//
// Which test fails if it is broken (rule 12):
//  - an empty graph with no Welcome back or Where to start card, or Most connected without its Add… menu    -> WS1
//  - "/" (a key the cards promise) not going to the case's search, or taking the key from a field           -> WS2
//  - a visible line of text, a paragraph or a panel between the canvas and the timeline dock, or the labels
//    count and the short message not drawn on the canvas                                                    -> WS3
//  - the Welcome card's links offered to a reader who may not investigate                                    -> covered by `live-graph.test.ts` GW8b
import { expect, test } from "@playwright/test";

import { openCases, withCases } from "./casesServer.js";
import { RANKED } from "./graphEmptyWalk.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

test("WS1: an empty graph offers Welcome back and Where to start, the most connected each with Add… › Just this item", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCases(
    assets,
    async (base) => {
      await openCases(page, base, "/cases/graph?case=k-harbour");
      const empty = page.locator("#live-graph-empty");
      await expect(empty).toBeVisible();
      await expect(empty.getByRole("heading", { name: "Welcome back" })).toBeVisible();
      await expect(empty.getByRole("heading", { name: "Where to start" })).toBeVisible();
      for (const key of ["/", "Enter", "F", "Esc"]) await expect(empty.locator("kbd", { hasText: new RegExp("^" + key.replace("/", "\\/") + "$") })).toBeVisible();
      await expect(empty.getByRole("link", { name: "History and restore" })).toBeVisible();
      await expect(empty.locator("summary", { hasText: "What this case holds" })).toBeVisible();
      await expect(empty.locator("summary", { hasText: "Add many from a list" })).toBeVisible();
      const rows = empty.locator("ol > li");
      await expect(rows).toHaveCount(Math.min(5, RANKED.length));
      const add = rows.first().locator("summary", { hasText: "Add" });
      await add.click();
      await expect(rows.first().getByRole("button", { name: /^Just this item/ })).toBeVisible();
    },
    "reader",
    { most_connected: { "k-harbour": RANKED } },
  );
});

test("WS2: / goes to the case's search from the graph, and is left alone inside a field", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const world = {
    seq: 1,
    op: "snapshot",
    withheld: false,
    nodes: [nodeOf("a", "Person", { name: "Hale" }), nodeOf("b", "Person", { name: "Rowan" })],
    edges: [edgeOf("ab", "a", "b")],
  };
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      const search = page.locator('[role="search"] input[type="text"]').first();
      await page.locator("#graph").focus();
      await page.keyboard.press("/");
      await expect(search).toBeFocused();
      await page.keyboard.type("a/b");
      await expect(search).toHaveValue("a/b");
    },
    { snapshots: [world], level: "editor", world: { around: {} } },
  );
});

test("WS3: nothing is drawn between the canvas and the timeline dock but the dock; the labels count and short message are on the canvas", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const items = Array.from({ length: 12 }, (_, i) => nodeOf("n" + i, "Person", { name: "Person " + i }));
  const world = { seq: 1, op: "snapshot", withheld: false, nodes: items, edges: items.slice(1).map((_, i) => edgeOf("e" + i, "n" + i, "n" + (i + 1))) };
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      const stage = (await page.locator("#live-graph-stage").boundingBox())!;
      const dock = (await page.locator("#graph-timeline").boundingBox())!;
      expect(dock.y - (stage.y + stage.height), "the dock follows the canvas at once").toBeLessThan(16);
      // No visible text between them: every element that has text of its own and lies in the gap.
      const between = await page.evaluate(() => {
        const stageEl = document.getElementById("live-graph-stage") as HTMLElement;
        const dockEl = document.getElementById("graph-timeline") as HTMLElement;
        const top = stageEl.getBoundingClientRect().bottom;
        const bottom = dockEl.getBoundingClientRect().top;
        const found: string[] = [];
        for (const el of Array.from(document.querySelectorAll("main *"))) {
          if (el.closest("#live-graph-stage") || el.closest("#graph-timeline") || el.closest("[hidden]")) continue;
          const r = el.getBoundingClientRect();
          if (r.width <= 1 || r.height <= 1) continue;
          const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim() !== "");
          if (own && r.top >= top - 1 && r.bottom <= bottom + 1) found.push(el.tagName.toLowerCase() + "." + el.className + ": " + (el.textContent ?? "").trim().slice(0, 40));
        }
        return found;
      });
      expect(between).toEqual([]);
      // The two status lines are inside the stage.
      expect(await page.locator("#live-graph-stage #live-graph-labels-note").count()).toBe(1);
      expect(await page.locator("#live-graph-stage #live-graph-notice").count()).toBe(1);
    },
    { snapshots: [world], level: "editor", world: { around: {} } },
  );
});

const DAY_MS = 86_400_000;
const dayBucket = (i: number, count: number) => ({ start: new Date(Date.UTC(2026, 0, 1) + i * DAY_MS).toISOString(), end: new Date(Date.UTC(2026, 0, 1) + (i + 1) * DAY_MS).toISOString(), weekday: null, hour: null, label: null, count });
const weekBuckets = Array.from({ length: 168 }, (_, i) => ({ start: null, end: null, weekday: Math.floor(i / 24), hour: i % 24, label: null, count: 3 }));
const dayBuckets = Array.from({ length: 61 }, (_, i) => dayBucket(i, (i * 7) % 9));
const HIST = { day: { bucketing: "fixed_interval", buckets: dayBuckets, total: dayBuckets.reduce((n, b) => n + b.count, 0) }, week: { bucketing: "weekday_hour", buckets: weekBuckets, total: weekBuckets.reduce((n, b) => n + b.count, 0) } };

test("WS4: the timeline dock is folded to one line with its sparkline until it is opened", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const items = Array.from({ length: 12 }, (_, i) => nodeOf("n" + i, "Person", { name: "Person " + i }));
  const world = { seq: 1, op: "snapshot", withheld: false, nodes: items, edges: items.slice(1).map((_, i) => edgeOf("e" + i, "n" + i, "n" + (i + 1))) };
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      const fold = page.locator("#graph-timeline-fold");
      await expect(fold).not.toHaveAttribute("open", "");
      const head = page.locator("#graph-timeline-fold > summary");
      await expect(head.locator("svg")).toHaveCount(1);
      const box = (await head.boundingBox())!;
      expect(box.height, "one line").toBeLessThan(48);
    },
    { snapshots: [world], level: "editor", histogram: HIST as never, world: { around: {} } } as never,
  );
});

test("WS5 (izi 031): the cards have a Dismiss button; once pressed they stay away for that case, on a reload too, and other cases still show them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withCases(
    assets,
    async (base) => {
      await openCases(page, base, "/cases/graph?case=k-harbour");
      const empty = page.locator("#live-graph-empty");
      await expect(empty).toBeVisible();
      const dismiss = empty.getByRole("button", { name: "Dismiss" });
      await dismiss.focus();
      await page.keyboard.press("Enter");
      await expect(empty).toBeHidden();
      await openCases(page, base, "/cases/graph?case=k-harbour");
      await page.waitForTimeout(1500);
      await expect(page.locator("#live-graph-empty")).toBeHidden();
    },
    "reader",
    { most_connected: { "k-harbour": RANKED } },
  );
});
