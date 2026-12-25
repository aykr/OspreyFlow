// R259 (11 December 2026), spec 02 "Provenance is stroke": the live graph draws how a link is known as its stroke, in screen pixels at every
// zoom. Asserted is solid, inferred dashed (8 on, 4 off), unresolved dotted (3 on, 4 off). It is read here from the page as the browser
// paints it (a screenshot, as GO6 reads the ink across the drawing's top), because spec 02 asks for painted pixels, not for a record of
// what the page meant to draw.
//
// Which test fails if it is broken (rule 12):
//  - an inferred or unresolved link drawn solid (the state dropped between the stream and the drawing, or the dash not applied)       -> GS1
//  - an asserted link drawn with gaps; the dash's length or gap changed from 8/4 or 3/4                                                -> GS1
//  - the stroke changing with the zoom (a dash drawn in the graph's units, not the screen's)                                           -> GS2
//  - a dashed link that cannot be picked through its gaps (Sigma's picking buffer reading the layer's alpha)                          -> GS3
//  - a link whose state the stream does not send drawn as anything but solid                                                           -> GS4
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
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";

let assets: Assets;
test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "graph-strokes-"));
  const pack = join(dir, "pack.css");
  writeFileSync(pack, packStylesheet());
  const built = (await buildAssets({ outDir: join(dir, "assets"), extraStylesheets: [pack] })) as { manifest: Assets["manifest"] };
  assets = { dir: join(dir, "assets"), manifest: built.manifest };
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });

type State = "asserted" | "inferred" | "unresolved";
/** A hub with one leaf for each way a link is known; each link is the hub's to one leaf. `none` gives a link a provenance with no state. */
function world(states: Record<string, State | "none">) {
  const leaves = Object.keys(states);
  const nodes = [nodeOf("s-hub", "Person", { family_name: "Hub", given_names: "Hub" }), ...leaves.map((l) => nodeOf(`s-${l}`, "Person", { family_name: `Leaf${l}`, given_names: "Leaf" }))];
  const edges = leaves.map((l, i) => {
    const edge = edgeOf(`s-e${i}`, "s-hub", `s-${l}`);
    const state = states[l] as State | "none";
    const provenance = state === "none" ? { sources: [], first_seen: edge.provenance.first_seen } : { ...edge.provenance, state };
    return { ...edge, type: "KNOWS", provenance };
  });
  return { seq: 1, op: "snapshot", withheld: false, nodes, edges };
}

async function open(page: Page, snapshot: unknown, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async ({ base }) => {
      await openLive(page, base);
      await expect(page.locator(READY)).toHaveCount(1);
      await expect(canvasOf(page)).toHaveAttribute("data-first-layout", "organic");
      await expect.poll(async () => (await canvasOf(page).getAttribute("data-drawn-extent")) ?? "").not.toBe("");
      await page.waitForTimeout(900);
      await body();
    },
    { snapshots: [snapshot], level: "editor" },
  );
}

/** Where each leaf and the hub are drawn, in the page's pixels, by walking the keyboard's choice over the items (each is said by its name).
 * 052: a choice brings the selection bar, and the drawing is fitted again above it (izi 005), so the walk starts once that fit has settled
 * (the chosen item's place read twice, 400ms apart, the same), and the choice is kept: taking it away (Escape) takes the bar away and fits
 * the drawing again, so the places read here would not be where the items are painted when the ink is read. Each test reads its ink
 * with the choice kept. */
async function positions(page: Page): Promise<Record<string, { x: number; y: number }>> {
  const box = (await canvasOf(page).boundingBox()) as { x: number; y: number };
  const found: Record<string, { x: number; y: number }> = {};
  await canvasOf(page).focus();
  // The first focus chooses the first item; later ones find the page remembering where it was, and the walk below reads on from there.
  await expect(canvasOf(page)).toHaveAttribute("data-focused-screen", /^-?\d+,-?\d+$/);
  let before = "";
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(400);
        const now = (await canvasOf(page).getAttribute("data-focused-screen")) ?? "";
        const settled = now === before;
        before = now;
        return settled;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  for (let step = 0; step < 8; step++) {
    await page.waitForTimeout(250);
    const said = (await page.locator("#live-graph-announce").textContent()) ?? "";
    const name = /Leaf([a-z]+)/i.exec(said)?.[1] ?? (/Hub/.test(said) ? "hub" : undefined);
    const [x, y] = ((await canvasOf(page).getAttribute("data-focused-screen")) ?? "0,0").split(",").map(Number) as [number, number];
    if (name !== undefined) found[name] = { x: box.x + x, y: box.y + y };
    await page.keyboard.press("Control+Shift+ArrowRight");
  }
  return found;
}

interface Runs {
  /** Lengths of the ink runs along the line, in pixels. */
  ink: number[];
  /** Lengths of the gaps between them. */
  gap: number[];
  /** The line as 1 where ink and 0 where none, one character a pixel along it (for a failure message). */
  text: string;
}

/** Half the room a link's name takes along it, with a margin: "Knows" at Sigma's 14px is about 40px long. */
const LINK_NAME_PX = 28;

/** The ink along the straight line from one drawn item to another, as the page is painted: a screenshot, never the canvas's own bitmap.
 * Sampled a pixel at a time along the middle of the line (clear of the items and their names at its ends); at each place the darkest of
 * the three pixels across it counts, so the line's own slant does not break it. Ink is a pixel darker than the stage's pale ground and grid.
 * The link's own name ("Knows") is written along its middle when the link is long enough to hold it (Sigma's link labels), so the stretch
 * LINK_NAME_PX either side of the midpoint is left out and the two stretches either side of it are read, when `aroundName` is set (GS1:
 * the last UX round's canvas is 590px tall at 1440 x 900, not 510px, and GS1's links are long enough for their names, which it had been
 * counting as ink). Otherwise the line is read from 30% to 70%, as before: GS2's zoomed-out links are too short to carry a name, and too
 * short to leave enough whole dashes either side of one. */
async function runsAlong(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, aroundName = false, png?: Buffer): Promise<Runs> {
  png ??= await page.screenshot();
  return page.evaluate(
    async ([b64, a, b, nameHalf, around]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(img, 0, 0);
      const p = a as { x: number; y: number };
      const q = b as { x: number; y: number };
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      const ux = (q.x - p.x) / length;
      const uy = (q.y - p.y) / length;
      const luminance = (x: number, y: number): number => {
        const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        return (d[0] as number) + (d[1] as number) + (d[2] as number);
      };
      const ink: number[] = [];
      const gap: number[] = [];
      let text = "";
      // Each stretch's first and last runs are cut by its ends, so they are not counted.
      const read = (from: number, to: number): void => {
        let run = 0;
        let inInk: boolean | null = null;
        for (let s = from; s <= to; s++) {
          const x = p.x + ux * s;
          const y = p.y + uy * s;
          const darkest = Math.min(luminance(x, y), luminance(x - uy, y + ux), luminance(x + uy, y - ux));
          const isInk = darkest < 560;
          text += isInk ? "1" : "0";
          if (isInk === inInk) run++;
          else {
            if (inInk !== null && run > 0) (inInk ? ink : gap).push(run);
            inInk = isInk;
            run = 1;
          }
        }
      };
      if (around) {
        const middle = Math.round(length / 2);
        read(Math.round(length * 0.3), middle - nameHalf);
        read(middle + nameHalf, Math.round(length * 0.78));
      } else read(Math.round(length * 0.3), Math.round(length * 0.7));
      return { ink, gap, text };
    },
    [png.toString("base64"), from, to, LINK_NAME_PX, aroundName] as const,
  );
}

const median = (values: number[]): number => [...values].sort((x, y) => x - y)[Math.floor(values.length / 2)] ?? 0;

/** What a stroke looks like painted: how many complete dashes were counted, and the middle length of a dash and of a gap. */
function describe(runs: Runs): string {
  return `${runs.ink.length} dashes, middle ${median(runs.ink)} px on and ${median(runs.gap)} px off: ${runs.text}`;
}

const SNAPSHOT = world({ a: "asserted", i: "inferred", u: "unresolved" });

// 052 (the owner, from the tracker: the live graph on the review copy drew its items and no link between them). Sigma leaves the links out
// of every frame it draws while the camera animates, and the page animates its own fits: a full-page picture resizes the page, the page
// fits its drawing again (G4 GRAPH d), and the picture was taken in that fit, so it showed no link. The same was true of any picture taken
// while the selection bar came or went or the zoom buttons zoomed, and of a slow machine for as long as it drew those frames. Nothing is
// chosen, as on the tracker's pictures.
/** The canvas's pixels as "1" where ink and "0" where not, row by row, from a picture of the page; the legend's box is left out ("0"). */
async function inkIn(page: Page, png: Buffer): Promise<string> {
  const box = (await canvasOf(page).boundingBox()) as { x: number; y: number; width: number; height: number };
  const legend = (await page.locator("#live-graph-legend").boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return page.evaluate(
    async ([b64, b, l]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(img, 0, 0);
      const r = b as { x: number; y: number; width: number; height: number };
      const k = l as { x: number; y: number; width: number; height: number };
      const x0 = Math.round(r.x);
      const y0 = Math.round(r.y);
      const w = Math.round(r.width);
      const d = g.getImageData(x0, y0, w, Math.round(r.height)).data;
      let out = "";
      for (let i = 0; i < d.length; i += 4) {
        const x = x0 + ((i / 4) % w);
        const y = y0 + Math.floor(i / 4 / w);
        const inLegend = x >= k.x - 2 && x <= k.x + k.width + 2 && y >= k.y - 2 && y <= k.y + k.height + 2;
        out += !inLegend && (d[i] as number) + (d[i + 1] as number) + (d[i + 2] as number) < 560 ? "1" : "0";
      }
      return out;
    },
    [png.toString("base64"), box, legend] as const,
  );
}

/** How many of the ink pixels are thin: fewer than 30 of the 81 around them (9 by 9) are ink. A link or a letter is thin; an item's
 * disc, inside and along its edge, is not. */
function thinInk(ink: string, width: number): number {
  const height = Math.floor(ink.length / width);
  const sum = new Int32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += ink[y * width + x] === "1" ? 1 : 0;
      sum[(y + 1) * (width + 1) + x + 1] = (sum[y * (width + 1) + x + 1] as number) + row;
    }
  }
  const around = (x: number, y: number): number => {
    const x0 = Math.max(0, x - 4);
    const y0 = Math.max(0, y - 4);
    const x1 = Math.min(width, x + 5);
    const y1 = Math.min(height, y + 5);
    const at = (xx: number, yy: number): number => sum[yy * (width + 1) + xx] as number;
    return at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0);
  };
  let thin = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (ink[y * width + x] === "1" && around(x, y) < 30) thin++;
  return thin;
}

test("GS0 at 1440: the links are painted in the middle of a zoom the page animates, as at rest", async ({ page }) => {
  // The page's clock is held, so the picture is taken 60ms into the zoom's 150ms (the motion rule's `graphCamera`), on any machine.
  await page.clock.install({ time: new Date("2026-12-19T10:00:00Z") });
  await open(page, world({ a: "asserted", b: "asserted", c: "asserted", d: "asserted", e: "asserted" }), async () => {
    const box = (await canvasOf(page).boundingBox()) as { width: number };
    const width = Math.round(box.width);
    const atRest = thinInk(await inkIn(page, await page.screenshot()), width);
    await page.clock.pauseAt(new Date("2026-12-19T10:10:00Z"));
    await page.locator('button[data-action="zoom-in"]').focus();
    await page.keyboard.press("Enter");
    await page.clock.runFor(60);
    const moving = thinInk(await inkIn(page, await page.screenshot()), width);
    await page.clock.resume();
    // The links are most of the canvas's thin ink at rest (the items' names and the zoom bar's are the rest), and the zoom only
    // lengthens them: without its links, the picture in the zoom kept under half of it (1,095 of 2,595 pixels, measured).
    expect(atRest, "thin ink on the canvas at rest").toBeGreaterThan(1500);
    expect(moving, `thin ink in the middle of the zoom, against ${atRest} pixels at rest`).toBeGreaterThan(atRest * 0.75);
  });
});

test("GS1 at 1440: an asserted link is painted solid, an inferred one dashed 8 pixels on and 4 off, an unresolved one dotted 3 on and 4 off", async ({ page }) => {
  await open(page, SNAPSHOT, async () => {
    const at = await positions(page);
    const hub = at["hub"] as { x: number; y: number };
    for (const leaf of ["a", "i", "u"]) expect(at[leaf], `leaf ${leaf} found`).toBeDefined();
    const asserted = await runsAlong(page, hub, at["a"] as { x: number; y: number }, true);
    const inferred = await runsAlong(page, hub, at["i"] as { x: number; y: number }, true);
    const unresolved = await runsAlong(page, hub, at["u"] as { x: number; y: number }, true);

    // Asserted: one unbroken run of ink, no gap.
    expect(asserted.gap, `asserted: ${describe(asserted)}`).toEqual([]);
    expect(asserted.text, "asserted: ink all the way along").toMatch(/^1+$/);

    // Inferred: several whole dashes, about 8 on and 4 off. The tolerance is the antialiasing's pixel at each end of a dash.
    expect(inferred.ink.length, `inferred: ${describe(inferred)}`).toBeGreaterThanOrEqual(3);
    expect(median(inferred.ink), `inferred: ${describe(inferred)}`).toBeGreaterThanOrEqual(7);
    expect(median(inferred.ink), `inferred: ${describe(inferred)}`).toBeLessThanOrEqual(10);
    expect(median(inferred.gap), `inferred: ${describe(inferred)}`).toBeGreaterThanOrEqual(3);
    expect(median(inferred.gap), `inferred: ${describe(inferred)}`).toBeLessThanOrEqual(5);

    // Unresolved: dots, about 3 on and 4 off.
    expect(unresolved.ink.length, `unresolved: ${describe(unresolved)}`).toBeGreaterThanOrEqual(3);
    expect(median(unresolved.ink), `unresolved: ${describe(unresolved)}`).toBeGreaterThanOrEqual(2);
    expect(median(unresolved.ink), `unresolved: ${describe(unresolved)}`).toBeLessThanOrEqual(5);
    expect(median(unresolved.gap), `unresolved: ${describe(unresolved)}`).toBeGreaterThanOrEqual(3);
    expect(median(unresolved.gap), `unresolved: ${describe(unresolved)}`).toBeLessThanOrEqual(6);
  });
});

test("GS4 at 1440: a link whose state the stream does not send is painted solid, as an asserted one", async ({ page }) => {
  await open(page, world({ a: "none", i: "inferred" }), async () => {
    const at = await positions(page);
    // UX08 (43f8b530f): a link's name is drawn along its middle on a backing that cuts the line, so the stretch it covers is left out, as in GS1.
    const none = await runsAlong(page, at["hub"] as { x: number; y: number }, at["a"] as { x: number; y: number }, true);
    expect(none.gap, `no state: ${describe(none)}`).toEqual([]);
    expect(none.text).toMatch(/^1+$/);
  });
});

test("GS2 at 1440: the dash and the gap stay 8 and 4 screen pixels after the graph is zoomed in and out", async ({ page }) => {
  await open(page, SNAPSHOT, async () => {
    let measured = 0;
    for (const zoom of ["zoom-in", "zoom-in", "zoom-out", "zoom-out", "zoom-out"]) {
      await page.locator(`button[data-action="${zoom}"]`).click();
      await page.waitForTimeout(700);
      const at = await positions(page);
      const hub = at["hub"] as { x: number; y: number };
      // UX08 (43f8b530f): a link's name is drawn along its middle on a backing that cuts the line, so the stretch it covers is left out and the two
      // either side are read (as GS1 does). Each is a fifth of the line less the name's 28px, so a link needs about 300 pixels to leave enough whole dashes (at this window the zoomed-in link is 329; the shorter ones, 220 and below, are no longer read).
      const inferred = await runsAlong(page, hub, at["i"] as { x: number; y: number }, true);
      if (Math.hypot((at["i"] as { x: number }).x - hub.x, (at["i"] as { y: number }).y - hub.y) < 300) continue;
      measured += 1;
      expect(median(inferred.ink), `after ${zoom}: ${describe(inferred)}`).toBeGreaterThanOrEqual(7);
      expect(median(inferred.ink), `after ${zoom}: ${describe(inferred)}`).toBeLessThanOrEqual(10);
      expect(median(inferred.gap), `after ${zoom}: ${describe(inferred)}`).toBeGreaterThanOrEqual(3);
      expect(median(inferred.gap), `after ${zoom}: ${describe(inferred)}`).toBeLessThanOrEqual(5);
    }
    expect(measured, "the dash was measured at some zoom").toBeGreaterThan(0);
  });
});
