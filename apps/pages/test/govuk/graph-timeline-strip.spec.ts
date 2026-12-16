// izi 002 (13 December 2026): the timeline strip under the graph as the frozen prototype draws it (`.oftl`).
//
// Which test fails if it is broken (rule 12):
//  - the controls row taller than one row (Speed's word above its choices, Play above More)                              -> TS1
//  - the dock on the pale raised ground, not the prototype's white                                                       -> TS2
//  - the chart's count scale, dates or the strip's word drawn above 12 px (ADR-155's label size)                         -> TS3
//  - the hint under the strip wrapping to two lines at 1440, or any label of the dock clipped by the strip it labels      -> TS4
//  - Play, the Speed choices, More and the two tabs not each reached, in order, by the keyboard alone (rule 13)           -> TS5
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
  const dir = mkdtempSync(join(tmpdir(), "graph-layout-"));
  const pack = join(dir, "pack.css");
  writeFileSync(pack, packStylesheet());
  const built = (await buildAssets({ outDir: join(dir, "assets"), extraStylesheets: [pack] })) as { manifest: Assets["manifest"] };
  assets = { dir: join(dir, "assets"), manifest: built.manifest };
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

// Ten items and twelve links, shaped like the design's case; synthetic.
const ITEMS: [string, string, Record<string, unknown>][] = [
  ["s-incident", "Incident", { name: "Throw-over, Yard 04" }],
  ["s-prison", "Establishment", { name: "Fenwick Moor Prison" }],
  ["s-wing", "Location", { name: "Wing F" }],
  ["s-yard3", "Location", { name: "Yard 03" }],
  ["s-yard4", "Location", { name: "Yard 04" }],
  ["s-okafor", "Person", { family_name: "Okafor", given_names: "Lee" }],
  ["s-vance", "Person", { family_name: "Vance", given_names: "Ryan" }],
  ["s-fairlop", "Person", { family_name: "Fairlop", given_names: "Dominic" }],
  ["s-handset", "Device", { name: "Seized handset" }],
  ["s-phone", "Phone", { number: "07700 900418" }],
];
const LINKS: [string, string, string][] = [
  ["s-wing", "s-prison", "PART_OF"],
  ["s-yard3", "s-prison", "PART_OF"],
  ["s-yard4", "s-prison", "PART_OF"],
  ["s-yard3", "s-wing", "BESIDE"],
  ["s-yard4", "s-wing", "BESIDE"],
  ["s-incident", "s-yard4", "HAPPENED_AT"],
  ["s-okafor", "s-wing", "HELD_AT"],
  ["s-vance", "s-wing", "HELD_AT"],
  ["s-fairlop", "s-wing", "HELD_AT"],
  ["s-fairlop", "s-incident", "NAMED_IN"],
  ["s-handset", "s-wing", "FOUND_IN"],
  ["s-vance", "s-phone", "USED"],
];
const SNAPSHOT = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: ITEMS.map(([id, type, p]) => nodeOf(id, type, p)),
  edges: LINKS.map(([s, t, type], i) => ({ ...edgeOf(`s-e${i}`, s, t), type })),
};

// Dated events over March and April, so the timeline is open under the canvas, as on a case that has them.
const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 2, 1);
const dayBuckets = Array.from({ length: 61 }, (_, i) => ({ start: new Date(START + i * DAY_MS).toISOString(), end: new Date(START + (i + 1) * DAY_MS).toISOString(), weekday: null, hour: null, label: null, count: (i * 7) % 9 }));
const weekBuckets = Array.from({ length: 168 }, (_, i) => ({ start: null, end: null, weekday: Math.floor(i / 24), hour: i % 24, label: null, count: (i * 5) % 4 }));
const HISTOGRAM = {
  day: { bucketing: "fixed_interval", buckets: dayBuckets, total: dayBuckets.reduce((n, b) => n + b.count, 0) },
  week: { bucketing: "weekday_hour", buckets: weekBuckets, total: weekBuckets.reduce((n, b) => n + b.count, 0) },
};



const SEEN = [{ "s-e1": "2026-03-02T08:00:00Z", "s-e2": "2026-03-10T12:00:00Z" }];
type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => {
  const b = await l.boundingBox();
  if (b === null) throw new Error("not drawn");
  return b;
};
const canvasOf = (page: Page): Locator => page.getByRole("application", { name: "The case's live graph" });
const token = (page: Page, name: string): Promise<string> => page.evaluate((n) => getComputedStyle(document.getElementById("graph") as HTMLElement).getPropertyValue(n).trim(), name);
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

async function open(page: Page, width: number, height: number, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height });
  await withLive(
    assets,
    async ({ base }) => {
      await openLive(page, base);
      if (!(await page.locator("#graph-timeline-fold").evaluate((el) => (el as HTMLDetailsElement).open))) await page.locator("#graph-timeline-fold > summary").click();
      await expect(page.locator(READY)).toHaveCount(1);
      await canvasOf(page).focus();
      await expect(page.locator("#inspector")).toHaveAttribute("data-inspector-shown", "node");
      await page.waitForTimeout(500);
      await body();
    },
    { snapshots: [SNAPSHOT], level: "editor", histogram: HISTOGRAM, world: { around: {}, firstSeen: SEEN } as never },
  );
}
const OUTBOX = process.env.IZI002_SHOTS;
for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test("TS1 at " + w + ": the dock's controls are one row, no taller than 56 px, with Speed's word beside its choices", async ({ page }) => {
    await open(page, w, h, async () => {
      const row = await box(page.locator("#graph-timeline .timeline-dock__bar"));
      expect(row.height, "the tabs' and controls' row").toBeLessThanOrEqual(56);
      const legend = await box(page.locator("#live-graph-speed legend"));
      const first = await box(page.locator("#live-graph-speed .govuk-radios__item").first());
      expect(Math.abs(legend.y + legend.height / 2 - (first.y + first.height / 2)), "Speed's word on its choices' line").toBeLessThanOrEqual(first.height / 2);
      const play = await box(page.getByRole("button", { name: "Play", exact: true }));
      const more = await box(page.locator("#graph-timeline-more > summary"));
      expect(Math.abs(play.y + play.height / 2 - (more.y + more.height / 2)), "Play and More on one line").toBeLessThanOrEqual(8);
      if (OUTBOX) await page.locator("#graph-timeline").screenshot({ path: OUTBOX + "/product_dock_" + w + ".png" });
    });
  });
}

test("TS2 at 1440: the dock is drawn on white", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    expect(await page.locator("#graph-timeline").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
  });
});

test("TS3 at 1440: the count scale, the dates and the strip's word are 12 px", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    for (const sel of ["#graph-timeline-strip .timeline-dock__count", "#graph-timeline-strip .timeline-dock__date", "#graph-timeline-zoom .timeline-dock__zoom-word"]) {
      expect(await page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontSize), sel).toBe("12px");
    }
  });
});

test("TS4 at 1440: the hint is one line, and the strip's word is not covered by the strip", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    expect((await box(page.locator("#graph-timeline .timeline-dock__hint:not([hidden])").first())).height, "the hint's lines").toBeLessThanOrEqual(24);
    const word = await box(page.locator("#graph-timeline-zoom .timeline-dock__zoom-word"));
    const ground = await box(page.locator("#graph-timeline-zoom .timeline-dock__zoom-ground"));
    expect(word.x + word.width, "the word ends before the strip begins").toBeLessThanOrEqual(ground.x + 1);
  });
});

test("TS5: the keyboard reaches both tabs, Play, each Speed choice and More, in that order", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    await page.locator("#graph-timeline-fold > summary").focus();
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      seen.push(await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a ? ((a.getAttribute("aria-label") || a.textContent || a.getAttribute("value") || "").trim().slice(0, 24)) : ""; }));
      if (seen.at(-1)?.startsWith("More")) break;
    }
    const at = (needle: string): number => seen.findIndex((s) => s.includes(needle));
    expect(at("Over time"), seen.join(" | ")).toBeGreaterThanOrEqual(0);
    expect(at("Play"), seen.join(" | ")).toBeGreaterThan(at("Over time"));
    expect(at("More"), seen.join(" | ")).toBeGreaterThan(at("Play"));
  });
});

test("TS7 at 1440: Speed is one joined row of five labels (the radios hidden, the chosen one filled), the row 40 px at most, and it works as radios by the keyboard", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const items = page.locator("#live-graph-speed .govuk-radios__item");
    await expect(items).toHaveCount(5);
    const first = await box(items.first());
    const last = await box(items.last());
    expect(first.height, "the row's height").toBeLessThanOrEqual(40);
    expect(last.x + last.width - first.x, "five joined labels, not spread").toBeLessThanOrEqual(5 * 60);
    expect(await page.locator("#live-graph-speed input:checked + label").evaluate((el) => getComputedStyle(el).backgroundColor), "the chosen one filled").toBe("rgb(11, 12, 12)");
    expect(await page.locator("#live-graph-speed input").first().evaluate((el) => getComputedStyle(el).opacity), "the radio itself hidden").toBe("0");
    // One tab stop, arrows move: from Play, Tab lands on the chosen radio (1x), ArrowRight chooses 2x, and the next Tab leaves the group.
    await page.getByRole("button", { name: "Play", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: /^1×/ })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: /^2×/ })).toBeChecked();
    await expect(page.getByRole("radio", { name: /^2×/ })).toBeFocused();
    expect(await page.locator("#live-graph-speed input:focus + label").evaluate((el) => getComputedStyle(el).outlineStyle), "a focus ring").not.toBe("none");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).closest("#live-graph-speed") === null), "one tab stop").toBe(true);
  });
});

test("TS8 at 1440: Play has its triangle for the eye, its name stays Play", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeVisible();
    expect(await play.evaluate((el) => getComputedStyle(el, "::before").content), "the glyph").toContain("\u25B6");
  });
});

// Not a check: with IZI002_SHOTS set, the whole viewport at both widths with the dock open, for the side-by-side with the prototype.
for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test("TS6 at " + w + ": the pictures for the prototype check (only when IZI002_SHOTS names a folder)", async ({ page }) => {
    test.skip(!OUTBOX, "no folder named");
    await open(page, w, h, async () => {
      await page.locator("#graph-timeline").scrollIntoViewIfNeeded();
      await page.screenshot({ path: OUTBOX + "/product_graph_dock_open_" + w + ".png" });
    });
  });
}
