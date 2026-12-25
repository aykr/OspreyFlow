// The live graph's quality on the Prison Intelligence case's size (the owner's sweep of 13 December 2026, 269 items), on the built pages:
// each item drawn at a size to see with its type's shape and icon, its labels thinned clear of one another, and the work that follows a
// frame not done in the frame. Synthetic items (rule 9).
//
// Which test fails if it is broken (rule 12):
//  - a graph of 269 items drawn as dots a fraction of a pixel across, with no shape or icon          -> GQ1
//  - a type's default icon not drawn where the reader has chosen none                                  -> GQ1
//  - labels piled on one another, at rest or after a zoom                                              -> GQ2
//  - the labels thinned and the extent measured in every frame of a drag, not once it rests            -> GQ3
//  - with an item chosen and Communities pressed, the selection bar over the drawing, the legend under the bar,
//    two panels of the side column overlapping, or a list that scrolls with nothing to show it            -> GQ4
//  - a drag stalling for the best part of half a second (link labels built on the first movement), the session's first choice made
//    before it and the graph at rest                                                                    -> GQ5
//  - the session's first choice (the first press) freezing the page, past 2 seconds on a software renderer -> GQ5c
//  - 269 items' discs drawn over one another at the fit (D-299, hand-off 103: the smallest was 67 pixels across)    -> GQ6
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { GAPS_ENTITY_TYPES } from "./graphGapsWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive, pressTool } from "./liveGraphServer.js";

const TYPES = ["Person", "Endpoint", "Device", "Vehicle", "Location", "Establishment", "Incident", "Visit", "Account", "Group", "Search", "Document"];
const ICONS = ["person", "building", "pin", "calendar", "device", "device", "vehicle"];

/** A case of `count` items of twelve types, linked in a tree with a cross-link for every other item: the shape of a real case's links. */
export function caseOf(count: number) {
  const nodes = Array.from({ length: count }, (_, i) => nodeOf(`p${i}`, TYPES[i % TYPES.length] as string, { name: `Item number ${i} of the case` }));
  const edges = [] as unknown[];
  for (let i = 1; i < count; i += 1) edges.push(edgeOf(`e${i}`, `p${Math.floor(i / 3)}`, `p${i}`));
  for (let i = 0; i < Math.floor(count / 2); i += 1) edges.push(edgeOf(`x${i}`, `p${(i * 7) % count}`, `p${(i * 13 + 5) % count}`));
  return { seq: 1, op: "snapshot", withheld: false, nodes, edges };
}
const ONTOLOGY = { around: {}, entityTypes: GAPS_ENTITY_TYPES.map((t, i) => ({ ...t, icon: ICONS[i] })) } as never;

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const canvasOf = (page: Page) => page.locator("#graph");
const number = async (page: Page, name: string): Promise<number> => Number((await canvasOf(page).getAttribute(name)) ?? "NaN");

for (const width of [1280, 1440]) {
  test.describe(`at ${width}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
    });

    test(`GQ1: 269 items are each drawn at a size to see, with the type's icon and its shape (${width})`, async ({ page }) => {
      await withLive(
        assets,
        async (server) => {
          await openLive(page, server.base);
          await expect(page.locator(READY)).toHaveCount(1);
          await expect(canvasOf(page)).toHaveAttribute("data-drawn-items", "269");
          // The smallest item is wide enough on the screen to show a shape and an icon: it was 0.3 pixels across.
          await expect.poll(() => number(page, "data-smallest-item")).toBeGreaterThanOrEqual(8);
          // Every item of a type the ontology gives an icon is drawn with it: 7 of the 12 types have one, 269 items in all.
          const withIcon = Array.from({ length: 269 }, (_, i) => TYPES[i % TYPES.length] as string).filter((t) => GAPS_ENTITY_TYPES.some((e) => e.name === t)).length;
          await expect(canvasOf(page)).toHaveAttribute("data-icon-items", String(withIcon));
          await expect(canvasOf(page)).toHaveAttribute("data-item-looks", /Person:indigo:square.*Vehicle:jade:triangle/);
        },
        { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
      );
    });

    test(`GQ6: no two of 269 items' discs are drawn over one another at the fit, and the smallest is still 8 pixels across (${width})`, async ({ page }) => {
      await withLive(
        assets,
        async (server) => {
          await openLive(page, server.base);
          await expect(page.locator(READY)).toHaveCount(1);
          await expect(canvasOf(page)).toHaveAttribute("data-drawn-items", "269");
          await expect(canvasOf(page)).toHaveAttribute("data-fit-disc-overlaps", "0");
          await expect.poll(() => number(page, "data-smallest-item")).toBeGreaterThanOrEqual(8);
        },
        { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
      );
    });

    test(`GQ2: no two labels are drawn over one another at 269 items, at rest or after zooming in (${width})`, async ({ page }) => {
      await withLive(
        assets,
        async (server) => {
          await openLive(page, server.base);
          await expect(page.locator(READY)).toHaveCount(1);
          await expect(canvasOf(page)).toHaveAttribute("data-labels-shown", /^\d+\/269$/);
          await expect(canvasOf(page)).toHaveAttribute("data-label-overlaps", "0");
          for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: "Zoom in" }).click();
          // The labels are worked out again once the zoom rests.
          await expect.poll(() => number(page, "data-post-runs")).toBeGreaterThan(1);
          await expect(canvasOf(page)).toHaveAttribute("data-label-overlaps", "0");
          const shown = (await canvasOf(page).getAttribute("data-labels-shown")) ?? "";
          expect(Number(shown.split("/")[0])).toBeGreaterThan(0);
        },
        { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
      );
    });

    test(`GQ3: a drag does not thin the labels or measure the drawing in every frame: it is done a few times a second at most, and once it rests (${width})`, async ({ page }) => {
      await withLive(
        assets,
        async (server) => {
          await openLive(page, server.base);
          await expect(page.locator(READY)).toHaveCount(1);
          await expect.poll(() => number(page, "data-post-runs")).toBeGreaterThan(0);
          await page.waitForTimeout(700);
          const before = await number(page, "data-post-runs");
          const box = (await canvasOf(page).boundingBox())!;
          // Sixty pointer moves across the canvas, a frame apart: the camera pans (no item is under the first press, at the canvas's top left).
          await page.mouse.move(box.x + 30, box.y + 30);
          await page.mouse.down();
          for (let i = 0; i < 60; i += 1) {
            await page.mouse.move(box.x + 30 + i * 3, box.y + 30 + i * 2);
            await page.waitForTimeout(20);
          }
          await page.mouse.up();
          const during = (await number(page, "data-post-runs")) - before;
          // Every 400ms of movement, and once more for the frame the thinning itself asks for: ten or so, where one in every frame is seventy.
          expect(during, "post-frame work runs during sixty frames of movement").toBeLessThanOrEqual(24);
          // And it has run once the movement rests.
          await expect.poll(() => number(page, "data-post-runs")).toBeGreaterThan(before + during - 1);
        },
        { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
      );
    });
  });
}

for (const [width, height] of [[1280, 720], [1280, 900], [1440, 800], [1440, 900]] as const) {
  test(`GQ4: with an item chosen and Communities pressed nothing overlaps: the drawing clear of the selection bar, the legend above it, the side column's panels apart, a scrolling list showing it scrolls (${width} by ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await withLive(
      assets,
      async (server) => {
        await openLive(page, server.base);
        await expect(page.locator(READY)).toHaveCount(1);
        await expect(canvasOf(page)).toHaveAttribute("data-labels-shown", /^\d+\/269$/);
        await canvasOf(page).focus();
        await pressTool(page, "communities"); // 083 step 5 (v9's toolbar): the display group is in Tools.
        await expect(page.getByText(/\d+ groups found/).first()).toBeVisible();
        const bar = page.locator(".live-graph__selection");
        await expect(bar).toBeVisible();
        // The drawing is measured once it rests.
        await expect.poll(() => number(page, "data-post-runs")).toBeGreaterThan(0);
        await page.waitForTimeout(600);
        const m = await page.evaluate(() => {
          const rect = (el: Element | null) => (el === null ? null : { left: el.getBoundingClientRect().left, top: el.getBoundingClientRect().top, right: el.getBoundingClientRect().right, bottom: el.getBoundingClientRect().bottom });
          const canvas = document.getElementById("graph")!;
          const c = canvas.getBoundingClientRect();
          const extent = (canvas.getAttribute("data-drawn-extent") ?? "").split(",").map(Number);
          const slots = Array.from(document.querySelectorAll("[data-panel-slot]")).map((e) => rect(e));
          const legendBody = document.querySelector<HTMLElement>(".live-graph__legend-body");
          return {
            extentBottom: c.top + (extent[3] ?? 0),
            bar: rect(document.querySelector(".live-graph__selection")),
            legend: rect(document.getElementById("live-graph-legend")),
            slots,
            legendScrolls: legendBody !== null && legendBody.scrollHeight > legendBody.clientHeight,
            legendOverflow: legendBody === null ? "" : getComputedStyle(legendBody).overflowY,
            legendBar: legendBody === null ? "" : getComputedStyle(legendBody, "::-webkit-scrollbar").width,
          };
        });
        const barBox = m.bar!;
        // The drawing, its labels included, ends above the bar.
        expect(m.extentBottom, "the drawing's foot is above the selection bar's top").toBeLessThanOrEqual(barBox.top);
        // The legend ends above the bar too (the bar lies at the canvas's foot, across the width the legend does not take).
        expect(m.legend!.bottom, "the legend's foot is above the selection bar's top").toBeLessThanOrEqual(barBox.top + 1);
        // No two panels of the side column overlap.
        for (let i = 0; i + 1 < m.slots.length; i += 1) expect(m.slots[i]!.bottom, `panel ${i + 1} ends where panel ${i + 2} begins`).toBeLessThanOrEqual(m.slots[i + 1]!.top + 1);
        // The legend's list scrolls when it is cut short, and shows its scroll bar (the system's disappears at rest).
        if (m.legendScrolls) {
          expect(m.legendOverflow).toBe("auto");
          expect(m.legendBar).toBe("10px");
        }
      },
      { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
    );
  });
}

/** The page's own word that the graph is at rest: the work after a frame (`data-post-runs`) runs only once the frames have stopped (and
 * at most every 400 ms while they go on), so the graph rests once that work has run since `since` and then runs no more for a second. */
async function untilAtRest(page: Page, since: number): Promise<void> {
  const runs = (): Promise<number> => canvasOf(page).evaluate((c) => Number(c.getAttribute("data-post-runs") ?? "0"));
  await expect.poll(runs, { timeout: 30000, message: "the work after a frame runs" }).toBeGreaterThan(since);
  for (let tries = 0; tries < 30; tries += 1) {
    const before = await runs();
    await page.waitForTimeout(1000);
    if ((await runs()) === before) return;
  }
  throw new Error("the graph never came to rest");
}

/** Every gap between two frames, from now (`__frames`), and the longest of them so far. */
async function recordFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const frames: number[] = [];
    let last = performance.now();
    const tick = (t: number): void => {
      frames.push(t - last);
      last = t;
      (window as unknown as { __frames: number[] }).__frames = frames;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const resetFrames = (page: Page): Promise<number> => page.evaluate(() => ((window as unknown as { __frames: number[] }).__frames.length = 0));
const longestFrame = (page: Page): Promise<number> => page.evaluate(() => Math.max(...(window as unknown as { __frames: number[] }).__frames));
const postRuns = (page: Page): Promise<number> => canvasOf(page).evaluate((c) => Number(c.getAttribute("data-post-runs") ?? "0"));

// The owner's ruling of 24 December 2026 (seat 1's 069): GQ5 measured the session's first drag, whose press was also the session's first
// choice, so it measured the first choice's drawing on a software renderer (SwiftShader, as on CI's runners), not a drag. The first
// choice is now made before it, by the keyboard, and the graph left to rest; GQ5c measures the first choice on its own.
test("GQ5: a drag, the session's first choice made before it and the graph at rest, has no frame longer than a third of a second (Sigma's link labels, which this graph has none of, were built on the first movement: 467 ms)", async ({ page }) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      await expect(canvasOf(page)).toHaveAttribute("data-labels-shown", /^\d+\/269$/);
      await untilAtRest(page, 0);
      // The session's first choice, by the keyboard: the canvas's first focus chooses its first item.
      const before = await postRuns(page);
      await canvasOf(page).focus();
      await expect(canvasOf(page)).not.toHaveAttribute("data-selected-name", "");
      await untilAtRest(page, before);
      await recordFrames(page);
      const box = (await canvasOf(page).boundingBox())!;
      // The pointer is brought onto the canvas and over the items first (the first hover is its own, smaller cost, and is not the drag's);
      // then a drag of an item's neighbourhood of the canvas, the first drag of the session.
      const hovered = await postRuns(page);
      for (let i = 0; i < 30; i += 1) await page.mouse.move(box.x + 120 + i * 10, box.y + 250 + (i % 5) * 30);
      await untilAtRest(page, hovered - 1);
      await resetFrames(page);
      await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 0; i < 40; i += 1) await page.mouse.move(box.x + box.width / 2 - 100 + i * 4, box.y + box.height / 2 + i * 2);
      await page.mouse.up();
      const worst = await longestFrame(page);
      test.info().annotations.push({ type: "longest frame (ms)", description: worst.toFixed(1) });
      expect(worst, "the longest frame of the drag, in ms").toBeLessThan(320);
    },
    { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
  );
});

// GQ5c's limit is 2,000 ms (the owner's word, 24 December 2026, the adviser's 073): on a software renderer the first choice costs half a
// second to a second and more as the machine is loaded, so the test catches a freeze and nothing finer; it prints what it measured on
// every run, so a drift can be seen, and the owner tries the first selection by hand on a Mac with a graphics card before the tag.
test("GQ5c: the session's first choice, from the press until the graph rests, has no frame longer than 2 seconds on a software renderer (SwiftShader, as on CI's runners): it catches a freeze, nothing finer; the owner tries the first selection by hand on a Mac before the tag", async ({ page }) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base);
      await expect(page.locator(READY)).toHaveCount(1);
      await expect(canvasOf(page)).toHaveAttribute("data-labels-shown", /^\d+\/269$/);
      await untilAtRest(page, 0);
      await recordFrames(page);
      const box = (await canvasOf(page).boundingBox())!;
      // The first press of the session, where GQ5's drag used to begin: it focuses the canvas, and the focus makes the first choice.
      const before = await postRuns(page);
      await resetFrames(page);
      await page.mouse.click(box.x + box.width / 2 - 100, box.y + box.height / 2);
      await expect(canvasOf(page)).not.toHaveAttribute("data-selected-name", "");
      await untilAtRest(page, before);
      const worst = await longestFrame(page);
      test.info().annotations.push({ type: "longest frame (ms)", description: worst.toFixed(1) });
      // Said on every run, pass or fail, so a drift is seen before it is a red.
      console.log("GQ5c: the first choice's longest frame was " + worst.toFixed(1) + " ms (limit 2000)");
      expect(worst, "the longest frame from the first press to the graph at rest, in ms").toBeLessThan(2000);
    },
    { snapshots: [caseOf(269)], level: "editor", world: ONTOLOGY },
  );
});
