// Adviser hand-off 073 (the owner, 06:21): p26 Live graph and p29 Case map as the browser draws them, against the frozen v9 prototype
// (`graph.html`, `map.html`). What the server draws is `graph-map-073.test.ts`'s. Synthetic worlds: `liveGraphServer.ts`, `caseMapServer.ts`.
//
// Which test fails if it is broken (rule 12):
//  - the side column's head not v9's dark band (ink, the title in white, Narrow and Hide light grey on it), or no 5px ink rule at its left  -> T73A1
//  - Analyse folded in a new browser (v9 draws it open: its tabs, From, To, Up to N steps, the green Find the connection)               -> T73A2
//  - Analyse drawn for a reader without its rights (D-225: hidden): `analyse.test.ts` (the graph page itself needs `investigate`, which
//    gives Analyse a tab, so a browser cannot reach that state)
//  - the graph's or the map's timeline open as the page arrives (073: v9's one-line strip, closed by default)                         -> T73S1
//  - the map's key anywhere but the map's top left, or the zoom control over it                                                         -> T73M1
//  - "The map shows N places" still said under the map once it is drawn (073: it is the line above the map)                         -> T73M2
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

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

const SNAPSHOT = {
  seq: 1,
  op: "snapshot",
  withheld: false,
  nodes: [nodeOf("s-vance", "Person", { family_name: "Vance", given_names: "Ryan" }), nodeOf("s-wing", "Location", { name: "Wing F" }), nodeOf("s-phone", "Phone", { number: "07700 900418" })],
  edges: [edgeOf("s-e0", "s-vance", "s-wing"), edgeOf("s-e1", "s-vance", "s-phone")],
};
const DAY = 86_400_000;
const START = Date.UTC(2026, 2, 1);
const days = Array.from({ length: 30 }, (_, i) => ({ start: new Date(START + i * DAY).toISOString(), end: new Date(START + (i + 1) * DAY).toISOString(), weekday: null, hour: null, label: null, count: 1 + (i % 4) }));
const HISTOGRAM = { day: { bucketing: "fixed_interval", buckets: days, total: days.reduce((n, b) => n + b.count, 0) }, week: { bucketing: "weekday_hour", buckets: [], total: 0 } };

async function graph(page: Page, rights: string[], body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(assets, async ({ base }) => {
    await openLive(page, base, "/cases/graph?case=k-harbour");
    await expect(page.locator(GRAPH_READY)).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { snapshots: [SNAPSHOT], level: "editor", rights, histogram: HISTOGRAM, analyse: { members: { nodes: SNAPSHOT.nodes, edges: SNAPSHOT.edges }, paths: {} } });
}

test("T73A1: the side column's head is v9's dark band: ink behind, the title in white, Narrow and Hide light grey; a 5px ink rule at its left", async ({ page }) => {
  await graph(page, ["investigate"], async () => {
    const side = page.locator('[data-panel-frame="side"]');
    const bar = side.locator(".side-column-bar");
    await expect(bar).toBeVisible();
    const look = await page.evaluate(() => {
      const s = document.querySelector('[data-panel-frame="side"]') as HTMLElement;
      const head = s.querySelector(".panel-frames__controls") as HTMLElement;
      const title = s.querySelector(".side-column-bar__title") as HTMLElement;
      const narrow = s.querySelector('[data-action="toggle-narrow"]') as HTMLElement;
      const hide = s.querySelector('[data-action="hide-side-panel"]') as HTMLElement;
      const st = getComputedStyle(s);
      return {
        head: getComputedStyle(head).backgroundColor,
        title: `${getComputedStyle(title).color} ${title.textContent?.trim()}`,
        narrow: `${getComputedStyle(narrow).backgroundColor} ${getComputedStyle(narrow).color}`,
        hide: `${getComputedStyle(hide).backgroundColor} ${getComputedStyle(hide).color}`,
        rule: `${st.borderLeftWidth} ${st.borderLeftStyle} ${st.borderLeftColor}`,
      };
    });
    expect(look).toEqual({
      head: "rgb(11, 12, 12)",
      title: "rgb(255, 255, 255) Analyse panel",
      narrow: "rgb(243, 242, 241) rgb(11, 12, 12)",
      hide: "rgb(243, 242, 241) rgb(11, 12, 12)",
      rule: "5px solid rgb(11, 12, 12)",
    });
  });
});

test("T73A2: in a new browser Analyse is open: its tabs, From, To, Up to N steps and the green Find the connection", async ({ page }) => {
  await graph(page, ["investigate"], async () => {
    const body = page.locator("#panel-connections-body");
    await expect(body).toBeVisible();
    await expect(body.locator(".analyse-panel__tabs li")).toHaveText(["How are these connected?", "Query", "Metrics"]);
    await expect(body.getByRole("button", { name: "Find the connection" })).toBeVisible();
    await expect(body.getByText("Up to", { exact: false }).first()).toBeVisible();
    // A fold the reader makes is theirs: kept for the next page in this browser.
    await page.locator('[data-panel-slot="connections"] [data-action="toggle-fold"]').click();
    await expect(body).toBeHidden();
    await page.reload();
    await expect(page.locator(GRAPH_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator("#panel-connections-body")).toBeHidden();
  });
});

test("T73S1: the graph's timeline is one line as the page arrives; Enter on it opens the full controls", async ({ page }) => {
  await graph(page, ["investigate"], async () => {
    const fold = page.locator("#graph-timeline-fold");
    await expect(fold).not.toHaveAttribute("open", "");
    await expect(page.locator("#graph-timeline [data-dock-shown]")).toHaveText("Shown: the whole case.");
    await fold.locator(":scope > summary").focus();
    await page.keyboard.press("Enter");
    await expect(fold).toHaveAttribute("open", "");
    await expect(page.locator("#graph-timeline-more > summary")).toBeVisible();
  });
});

async function map(page: Page, width: number, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, TWELVE_PATH);
    await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { eventsByDay: [["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1]] });
}

for (const width of [1024, 1440]) {
  test(`T73M1 at ${width}: the key is at the map's top left, the zoom control clear of it`, async ({ page }) => {
    await map(page, width, async () => {
      const m = (await page.locator("#map").boundingBox())!;
      const key = (await page.locator(".case-map__legend").boundingBox())!;
      const zoom = (await page.locator(".case-map__canvas-zoom").boundingBox())!;
      expect(key.x - m.x, "left").toBeLessThanOrEqual(16);
      expect(key.y - m.y, "top").toBeLessThanOrEqual(16);
      const overlaps = zoom.x < key.x + key.width && key.x < zoom.x + zoom.width && zoom.y < key.y + key.height && key.y < zoom.y + zoom.height;
      expect(overlaps).toBe(false);
    });
  });
}

test("T73M2: drawn, the map says its places in the line above it, not under it; its timeline open, as v9's map (D-296, 07:14)", async ({ page }) => {
  await map(page, 1440, async () => {
    await expect(page.locator("#case-map-summary")).toHaveText(/^12 places · 0 links · \d+ events$/);
    // Said for a screen reader still (the map drawn), unseen; the keyboard help is the Keys tab's.
    await expect(page.locator("#case-map-status")).toHaveClass(/(^| )visually-hidden( |$)/);
    await expect(page.locator("#case-map-keys")).toHaveClass(/(^| )visually-hidden( |$)/);
    await expect(page.locator("#case-map-strip-fold")).toHaveAttribute("open", "");
  });
});
