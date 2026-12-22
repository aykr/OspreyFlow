// Adviser hand-off 101 (D-294, the owner's notes on p26 Live graph and p29 Case map): the timeline strip the two pages share, the Analyse
// panel's colours, Analyse open on "How are these connected?", and the side column kept open at 1024, against the frozen v9 prototype
// (`graph.html`, `map.html`). The numbers are v9's, measured (`.oftl`, `.oftl-ctl`, `.oftl-spd`, `.oftl-hint`, `.oftl-status`; `.side`,
// `.side .head`, `#anl`). Synthetic worlds: `liveGraphServer.ts`, `caseMapServer.ts`.
//
// Which test fails if it is broken (rule 12):
//  - the graph's Speed not v9's drop-down (a row of buttons; another label; other choices; 1× not chosen)                   -> GW177
//  - the graph's strip not v9's sizes: its controls under 16px, the hint not 15px secondary grey, the status not 15px, the
//    row's rule not v9's grey, the fold's mark not in line with "Timeline"                                                   -> GW178
//  - the map's Speed not v9's drop-down                                                                                      -> MP125
//  - the map's strip not v9's sizes, or its count and dates pushed under "Timeline" at 1024                                  -> MP126
//  - D-296 (07:14, v9 page by page): the graph's strip not arriving folded to one line, its opener not a real button with
//    aria-expanded false (by keyboard), or the person's kept choice not winning                                               -> GW179
//  - D-296: with scripts off, the graph's strip not one line, or not opened by its summary                                    -> GW180
//  - D-296 (07:14): the map's strip not arriving open (the chart, the span and the zoom strip), its opener not a real button
//    with aria-expanded true, or the person's kept choice not winning                                                         -> MP127
//  - D-296: with scripts off, the map's strip not arriving open with its chart                                                -> MP128
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY as GRAPH_READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";
import { READY as MAP_READY, TWELVE_PATH, openMap, withCaseMap } from "./caseMapServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error("no box");
  return b;
};
const style = (l: Locator, prop: string): Promise<string> => l.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

// Ten items, so From and To are selects, as v9 draws them; each link first seen in March, so Play and Speed are drawn.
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
const LINKS: [string, string][] = [["s-wing", "s-prison"], ["s-yard3", "s-prison"], ["s-yard4", "s-wing"], ["s-incident", "s-yard4"], ["s-okafor", "s-wing"], ["s-vance", "s-wing"], ["s-fairlop", "s-incident"], ["s-handset", "s-wing"], ["s-vance", "s-phone"]];
const SNAPSHOT = { seq: 1, op: "snapshot", withheld: false, nodes: ITEMS.map(([id, type, p]) => nodeOf(id, type, p)), edges: LINKS.map(([s, t], i) => edgeOf(`s-e${i}`, s, t)) };
const DAY = 86_400_000;
const START = Date.UTC(2026, 2, 1);
const SEEN = [Object.fromEntries(LINKS.map((_, i) => [`s-e${i}`, new Date(START + (i * 3 + 2) * DAY + 9 * 3_600_000).toISOString()]))];
const days = Array.from({ length: 61 }, (_, i) => ({ start: new Date(START + i * DAY).toISOString(), end: new Date(START + (i + 1) * DAY).toISOString(), weekday: null, hour: null, label: null, count: 1 + ((i * 7) % 9) }));
const HISTOGRAM = { day: { bucketing: "fixed_interval", buckets: days, total: days.reduce((n, b) => n + b.count, 0) }, week: { bucketing: "weekday_hour", buckets: [], total: 0 } };
const GRAPH = "/cases/graph?case=k-harbour";
const SPAN = "&from=2026-03-08&to=2026-03-21";

async function graph(page: Page, width: number, path: string, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withLive(assets, async ({ base }) => {
    await openLive(page, base, path);
    await expect(page.locator(GRAPH_READY)).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { snapshots: [SNAPSHOT], level: "editor", rights: ["investigate"], histogram: HISTOGRAM, world: { around: {}, firstSeen: SEEN }, analyse: { members: { nodes: SNAPSHOT.nodes, edges: SNAPSHOT.edges }, paths: {} } });
}

async function map(page: Page, width: number, path: string, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, path);
    await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { eventsByDay: Array.from({ length: 30 }, (_, i) => [new Date(START + i * DAY).toISOString().slice(0, 10), 1 + ((i * 7) % 9)] as [string, number]) });
}

async function openDock(page: Page, dock: string): Promise<void> {
  const fold = page.locator(`${dock}-fold`);
  if ((await fold.getAttribute("open")) === null) await fold.locator("> summary").click();
  await expect(fold).toHaveAttribute("open", "");
}

/** v9's `.oftl-spd`: "Speed" beside a drop-down of 0.5× to 8×, 1× chosen; no row of buttons. */
async function speedIsV9s(page: Page, group: string): Promise<void> {
  const speed = page.locator(group).getByLabel("Speed", { exact: true });
  await expect(speed).toBeVisible();
  expect(await speed.evaluate((el) => el.tagName)).toBe("SELECT");
  expect(await speed.locator("option").allTextContents()).toEqual(["0.5×", "1×", "2×", "4×", "8×"]);
  await expect(speed).toHaveValue("1");
  await expect(page.locator(group).locator('input[type="radio"]')).toHaveCount(0);
  const label = await box(page.locator(group).locator("label", { hasText: /^\s*Speed\s*$/ }));
  const s = await box(speed);
  expect(Math.abs(label.y + label.height / 2 - (s.y + s.height / 2)), "the word beside its drop-down").toBeLessThanOrEqual(4);
  expect(label.x + label.width, "the word before it").toBeLessThanOrEqual(s.x);
  // v9's 64 by 29, a 2px ink edge, 16px.
  expect(s.height).toBeLessThanOrEqual(33);
  expect(s.width).toBeLessThanOrEqual(80);
  expect(await style(speed, "border-bottom")).toBe("2px solid rgb(11, 12, 12)");
  expect(await style(speed, "font-size")).toBe("16px");
}

/** v9's `.oftl` numbers: controls 16px and at most 33px high, the hint 15px secondary grey, the status 15px, the row's rule #b1b4b6, the mark in line. */
async function stripIsV9s(page: Page, dock: string, controls: string[]): Promise<void> {
  const section = await box(page.locator(dock));
  for (const c of controls) {
    const l = page.locator(dock).locator(c).first();
    await expect(l, c).toBeVisible();
    expect(await style(l, "font-size"), `${c}: v9's 16px`).toBe("16px");
    expect((await box(l)).height, `${c}: v9's 31px`).toBeLessThanOrEqual(33);
  }
  const hint = page.locator(dock).locator(".timeline-dock__hint:visible").first();
  expect(await style(hint, "font-size"), "the hint at v9's 15px").toBe("15px");
  expect(await style(hint, "color"), "the hint v9's secondary grey").toBe("rgb(80, 90, 95)");
  const status = page.locator(dock).locator(".timeline-dock__status");
  expect(await style(status, "font-size"), "the status at v9's 15px").toBe("15px");
  expect(await style(page.locator(dock).locator(".timeline-dock__bar"), "border-bottom"), "the row's rule v9's grey").toBe("1px solid rgb(177, 180, 182)");
  const title = await box(page.locator(dock).locator(".timeline-dock__title"));
  expect(title.x - section.x, "the mark in line before Timeline, as v9's '▾ Timeline' (Timeline at 30px)").toBeLessThanOrEqual(34);
}

for (const width of [1024, 1440]) {
  test(`GW177: at ${width}, the graph's Speed is v9's drop-down, "Speed" beside 0.5× to 8×, 1× chosen (D-294)`, async ({ page }) => {
    await graph(page, width, GRAPH + SPAN, async () => {
      await openDock(page, "#graph-timeline");
      await expect(page.locator("#live-graph-playback")).toBeVisible();
      await speedIsV9s(page, "#live-graph-playback");
    });
  });

  test(`GW178: at ${width}, the graph's strip is drawn to v9's numbers`, async ({ page }) => {
    await graph(page, width, GRAPH + SPAN, async () => {
      await openDock(page, "#graph-timeline");
      await expect(page.locator("#live-graph-playback")).toBeVisible();
      await stripIsV9s(page, "#graph-timeline", ['button[data-action="play"]', 'button[data-action="select-lit"]', ".timeline-dock__more-summary"]);
    });
  });

  test(`MP125: at ${width}, the map's Speed is v9's drop-down, the graph's own (D-294)`, async ({ page }) => {
    await map(page, width, `${TWELVE_PATH}${SPAN}`, async () => {
      await openDock(page, "#case-map-strip");
      await expect(page.locator("#case-map-play")).toBeVisible();
      await speedIsV9s(page, "#case-map-play");
    });
  });

  test(`MP126: at ${width}, the map's strip is drawn to v9's numbers, its count and dates on the head line`, async ({ page }) => {
    await map(page, width, `${TWELVE_PATH}${SPAN}`, async () => {
      await openDock(page, "#case-map-strip");
      await expect(page.locator("#case-map-play")).toBeVisible();
      await stripIsV9s(page, "#case-map-strip", ['button[data-action="map-play"]', 'button[data-action="map-select"]', ".timeline-dock__more-summary"]);
      const title = await box(page.locator("#case-map-strip .timeline-dock__title"));
      const meta = await box(page.locator("#case-map-strip [data-strip-says]"));
      expect(Math.abs(meta.y + meta.height / 2 - (title.y + title.height / 2)), "v9: the count and dates beside Timeline, at 1024 too").toBeLessThanOrEqual(4);
    });
  });
}

/** D-296 (v9's `.oftl-tw`): the strip's opener is a real button "Timeline" with aria-expanded and aria-controls, the fold's one tab stop. */
async function openerOf(page: Page, dock: string): Promise<Locator> {
  const opener = page.locator(dock).getByRole("button", { name: "Timeline", exact: true });
  await expect(opener).toHaveCount(1);
  expect(await opener.evaluate((el) => el.tagName)).toBe("BUTTON");
  expect(await page.locator(`${dock}-fold > summary`).getAttribute("tabindex"), "the summary leaves the tab order").toBe("-1");
  return opener;
}

/** Enter on the opener turns the strip over, and says so. */
async function enterTurns(page: Page, opener: Locator, body: Locator, open: boolean): Promise<void> {
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(opener).toHaveAttribute("aria-expanded", String(open));
  if (open) await expect(body).toBeVisible();
  else await expect(body).toBeHidden();
  await expect(opener).toBeFocused();
}

for (const width of [1024, 1440]) {
  test(`GW179: at ${width}, the graph's strip arrives folded to v9's one line, opened on request by a real button with aria-expanded; a kept choice wins (D-296)`, async ({ page }) => {
    await graph(page, width, GRAPH + SPAN, async () => {
      const opener = await openerOf(page, "#graph-timeline");
      await expect(opener, "v9's graph, screen 9: folded").toHaveAttribute("aria-expanded", "false");
      const body = page.locator(`#${await opener.getAttribute("aria-controls")}`);
      await expect(body).toBeHidden();
      await expect(page.locator("#graph-timeline-strip")).toBeHidden();
      expect((await box(page.locator("#graph-timeline .timeline-dock__head"))).height, "one line").toBeLessThanOrEqual(48);
      await enterTurns(page, opener, body, true);
      await expect(page.locator("#graph-timeline-strip")).toBeVisible();
      // The person's own choice, kept for the tab, wins over the page's first state on the next visit.
      await page.reload();
      await expect(page.locator(GRAPH_READY)).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator("#graph-timeline").getByRole("button", { name: "Timeline", exact: true })).toHaveAttribute("aria-expanded", "true");
      await enterTurns(page, page.locator("#graph-timeline").getByRole("button", { name: "Timeline", exact: true }), body, false);
    });
  });

  test(`MP127: at ${width}, the map's strip arrives open, as v9's map, its chart, span and zoom strip shown, opened and folded by the same real button; a kept choice wins (D-296)`, async ({ page }) => {
    await map(page, width, `${TWELVE_PATH}${SPAN}`, async () => {
      const opener = await openerOf(page, "#case-map-strip");
      await expect(opener, "v9's map, screen 10: open").toHaveAttribute("aria-expanded", "true");
      const body = page.locator(`#${await opener.getAttribute("aria-controls")}`);
      await expect(body).toBeVisible();
      for (const part of ["#case-map-strip-bars", "#case-map-strip-zoom"]) await expect(page.locator(part), part).toBeVisible();
      await expect(page.locator("#case-map-strip [data-strip-shown] b")).toHaveText("8 March 2026 to 21 March 2026");
      await enterTurns(page, opener, body, false);
      // Folded by the person, it stays folded on the next visit: their own choice wins over v9's first state.
      await page.reload();
      await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
      const again = page.locator("#case-map-strip").getByRole("button", { name: "Timeline", exact: true });
      await expect(again).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("#case-map-strip-bars")).toBeHidden();
      await enterTurns(page, again, body, true);
    });
  });
}

test.describe("scripts off (D-296)", () => {
  test.use({ javaScriptEnabled: false });

  test("GW180: scripts off, the graph's strip arrives as one line and its summary opens it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withLive(assets, async ({ base }) => {
      await openLive(page, base, GRAPH + SPAN);
      const fold = page.locator("#graph-timeline-fold");
      await expect(fold).not.toHaveAttribute("open", "");
      await expect(page.locator("#graph-timeline-strip")).toBeHidden();
      await fold.locator("> summary").click();
      await expect(page.locator("#graph-timeline-strip")).toBeVisible();
    }, { snapshots: [SNAPSHOT], level: "editor", rights: ["investigate"], histogram: HISTOGRAM });
  });

  test("MP128: scripts off, the map's strip arrives open, its chart and zoom strip drawn, and its summary folds it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await withCaseMap(assets, async ({ base }) => {
      await openMap(page, base, `${TWELVE_PATH}${SPAN}`);
      const fold = page.locator("#case-map-strip-fold");
      await expect(fold).toHaveAttribute("open", "");
      await expect(page.locator("#case-map-strip-bars")).toBeVisible();
      await expect(page.locator("#case-map-strip-zoom")).toBeVisible();
      await fold.locator("> summary").click();
      await expect(page.locator("#case-map-strip-bars")).toBeHidden();
    }, { eventsByDay: Array.from({ length: 30 }, (_, i) => [new Date(START + i * DAY).toISOString().slice(0, 10), 1 + ((i * 7) % 9)] as [string, number]) });
  });
});
