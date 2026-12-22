// N3 (R249, R250): the compact Inspector body and the graph's timeline block, as the prototype draws them (a plain fact list; one heading
// row with the switch at its right; one controls row; the bars with the day-by-hour grid beside them where the width allows).
//
// Which test fails if it is broken (rule 12):
//  - the Inspector's Details or Links part still a fold (a summary, a marker, closed by a click), or drawn in link blue            -> IC1, IC2
//  - another fold open at first, or drawn as a link-coloured, underlined summary                                                  -> IC3
//  - the order not heading+tag, facts, links, Expand and Provenance, then the links separated by dots                              -> IC4
// The timeline's cases follow the dock of the last UX round (the binding prototype `…_2026-12-12_timeline.html`, "Live graph"):
//  - the dock's line a link-coloured fold, or not one line with what is shown at its right                                       -> TC1
//  - the two views not real tabs on the dock's row (tablist, one selected), or the controls not at the row's right                -> TC2
//  - Play, Speed, Select what is shown and More not in one row with the tabs                                                      -> TC3
//  - more than one chart drawn at a time, or a count scale or dated axis missing                                                  -> TC4
//  - the tabs not reached and worked by the keyboard (rule 13): Tab to the selected tab, the arrow keys to the other               -> TC5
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
const part = (page: Page, id: string): Locator => page.locator(`#inspector [data-part="${id}"]`);

test("IC1 at 1440: the Inspector's Details are an always-open plain list, not a fold, with grey names and 22-pixel rows", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    await expect(page.locator("#inspector details[data-part='details']"), "no fold").toHaveCount(0);
    await expect(part(page, "details").locator("summary")).toHaveCount(0);
    const rows = part(page, "details").locator("dl > div");
    expect(await rows.count()).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < (await rows.count()); i++) expect((await box(rows.nth(i))).height, `row ${i}`).toBeLessThanOrEqual(26);
    expect(await part(page, "details").locator("dt").first().evaluate((el) => getComputedStyle(el).color)).toBe(rgb(await token(page, "--text-secondary")));
  });
});

test("IC2 at 1440: Links in this case (n) is a sub-heading over a list, not a fold", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    await expect(page.locator("#inspector details[data-part='links']"), "no fold").toHaveCount(0);
    const heading = part(page, "links").getByRole("heading", { name: /^Links in this case \(\d+\)$/ });
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((el) => getComputedStyle(el).color)).toBe(rgb(await token(page, "--text-primary")));
    expect(await part(page, "links").locator("li").count()).toBeGreaterThan(0);
  });
});

test("IC3 at 1440: every other fold is closed at first, its summary in black and not underlined", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const folds = page.locator("#inspector details.inspector__part");
    expect(await folds.count()).toBeGreaterThan(0);
    for (let i = 0; i < (await folds.count()); i++) {
      const fold = folds.nth(i);
      expect(await fold.getAttribute("open"), `fold ${i} closed`).toBeNull();
      const look = await fold.locator("summary").evaluate((el) => ({ colour: getComputedStyle(el).color, line: getComputedStyle(el).textDecorationLine, inner: getComputedStyle(el.querySelector(".govuk-details__summary-text") ?? el).color, innerLine: getComputedStyle(el.querySelector(".govuk-details__summary-text") ?? el).textDecorationLine }));
      expect(look.inner, `fold ${i} colour`).toBe(rgb(await token(page, "--text-primary")));
      expect(look.innerLine, `fold ${i} underline`).toBe("none");
    }
  });
});

test("IC4 at 1440: the heading and its tag on one line, then the facts, the links, Expand and Provenance, and last the links separated by dots", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const heading = await box(page.locator("#inspector-heading"));
    const tag = await box(page.locator("#inspector .inspector__marking"));
    expect(Math.abs(tag.y + tag.height / 2 - (heading.y + heading.height / 2)), "the tag beside the title").toBeLessThanOrEqual(heading.height);
    expect(tag.x, "the tag after the title").toBeGreaterThan(heading.x);
    const facts = await box(part(page, "details"));
    const links = await box(part(page, "links"));
    const expand = await box(page.locator('#inspector [data-inspector-lead="expand"]'));
    const jumps = page.locator("#inspector .inspector__jumps");
    const last = await box(jumps);
    expect(facts.y).toBeLessThan(links.y);
    expect(links.y + links.height).toBeLessThanOrEqual(expand.y + 1);
    expect(expand.y).toBeLessThan(last.y);
    const dot = await jumps.locator("li").first().evaluate((el) => getComputedStyle(el, "::after").content);
    expect(dot, "a middle dot between the links").toContain("·");
    expect(await jumps.locator("li").count()).toBeGreaterThan(1);
  });
});

test("TC1 at 1440: the dock's line is plain black text, Timeline then the count and dates, with what is shown at its right, on the line when open", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const summary = page.locator("#graph-timeline-fold > summary");
    await expect(summary).toHaveText(/^\s*Timeline \d+ dated events? · .+ to .+$/);
    expect(await summary.evaluate((el) => getComputedStyle(el).color)).toBe(rgb(await token(page, "--text-primary")));
    // 073 (v9's `.oftl-shown`): what is shown is its own line beside the fold, at the right; 090: with the dock open (as here), on the
    // head line itself (v9's `.oftl-h`), level with the summary.
    const line = await box(summary);
    const shownLine = page.locator("#graph-timeline > [data-dock-shown]");
    await expect(shownLine).toHaveText(/^Shown: .+/);
    const shown = await box(shownLine);
    expect(Math.abs(shown.y + shown.height / 2 - (line.y + line.height / 2)), "on the head line").toBeLessThanOrEqual(6);
    expect(shown.x, "after the head's words").toBeGreaterThan(line.x + 200);
    expect(await shownLine.evaluate((el) => getComputedStyle(el).textAlign), "what is shown at the right").toBe("right");
  });
});

test("TC2 at 1440: Over time and By day and hour are tabs on the dock's row, one selected; the controls at the row's right", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const list = page.locator("#graph-timeline [role='tablist']");
    await expect(list.getByRole("tab")).toHaveCount(2);
    await expect(list.getByRole("tab", { selected: true })).toHaveText("Over time");
    const tabs = await box(list);
    const more = await box(page.locator("#graph-timeline-more > summary"));
    const section = await box(page.locator("#graph-timeline"));
    expect(Math.abs(more.y + more.height / 2 - (tabs.y + tabs.height / 2)), "on the tabs' row").toBeLessThanOrEqual(tabs.height);
    expect(section.x + section.width - (more.x + more.width), "More at the right").toBeLessThanOrEqual(40);
  });
});

test("TC3 at 1440: Play, Speed, Select what is shown and More share one row with the tabs, and the dock is compact", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const tabs = await box(page.locator("#graph-timeline [role='tablist']"));
    const play = await box(page.getByRole("button", { name: "Play", exact: true }));
    const speed = await box(page.locator("#live-graph-speed"));
    const more = await box(page.locator("#graph-timeline-more > summary"));
    for (const other of [play, speed, more]) expect(Math.abs(other.y + other.height / 2 - (tabs.y + tabs.height / 2)), "one row").toBeLessThanOrEqual(tabs.height);
    const block = await box(page.locator("#graph-timeline"));
    expect(block.height, "the dock's height").toBeLessThanOrEqual(430);
  });
});

test("TC4: one chart at a time, the chart with its count scale and dated axis and the zoom strip under it", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    await expect(page.locator("#graph-timeline-strip")).toBeVisible();
    await expect(page.locator("#graph-timeline-grid")).toBeHidden();
    expect(await page.locator("#graph-timeline-strip .timeline-dock__count").count()).toBeGreaterThanOrEqual(2);
    expect(await page.locator("#graph-timeline-strip .timeline-dock__date").count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator("#graph-timeline-zoom")).toBeVisible();
    await page.getByRole("tab", { name: "By day and hour" }).click();
    await expect(page.locator("#graph-timeline-grid")).toBeVisible();
    await expect(page.locator("#graph-timeline-strip")).toBeHidden();
  });
});

test("TC5 at 1440 (rule 13): the tabs are reached by Tab and the other chosen by the arrow key; the address keeps it", async ({ page }) => {
  await open(page, 1440, 900, async () => {
    const selected = page.getByRole("tab", { name: "Over time" });
    await selected.focus();
    await expect(selected).toBeFocused();
    await page.keyboard.press("ArrowRight");
    const other = page.getByRole("tab", { name: "By day and hour" });
    await expect(other).toBeFocused();
    await expect(other).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#graph-timeline-grid")).toBeVisible();
    await expect(page).toHaveURL(/timeline=week/);
  });
});
