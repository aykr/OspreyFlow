// Adviser hand-off 090 (the owner's tracker review, 18:36), fixes 3 and 4: p26 Live graph and p29 Case map as the browser draws them,
// against the frozen v9 prototype (`graph.html`, `map.html`). What the server draws is `graph-map-090.test.ts`'s. Synthetic worlds:
// `liveGraphServer.ts`, `caseMapServer.ts`.
//
// Which test fails if it is broken (rule 12):
//  - the Analyse panel's body not white (v9's `.side`), drawn on the pale panel blue                                                  -> T90A1
//  - Analyse's tabs not v9's `.oftabs`: the chosen one bold over a 4px rule (ink, the frame's C2), no grey tab   -> T90A2
//  - the hint not v9's `.note` (pale yellow, a 6px yellow rule at its left, its words secondary grey)                                  -> T90A3
//  - From and To not v9's bold labels over full-width selects                                                                        -> T90A4
//  - the timeline's Shown line not on the dock's head line at its right when the dock is open (v9's `.oftl-shown`), graph and map       -> T90T1, T90T2
//  - the map's line above it not v9's `.head` band over the map and the side column (a 2px ink rule under it, no gap above the map)    -> T90M1
//  - the side column not level with the map, a gap between them, or no 2px ink rule between them (v9's `.main`)                        -> T90M2
//  - a gap between the map and its timeline (v9: the timeline's rule is the map's foot)                                                -> T90M3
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

// Ten items, so From and To are selects (REQ-006: radios below seven), as v9 draws them.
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
const days = Array.from({ length: 61 }, (_, i) => ({ start: new Date(START + i * DAY).toISOString(), end: new Date(START + (i + 1) * DAY).toISOString(), weekday: null, hour: null, label: null, count: 1 + ((i * 7) % 9) }));
const HISTOGRAM = { day: { bucketing: "fixed_interval", buckets: days, total: days.reduce((n, b) => n + b.count, 0) }, week: { bucketing: "weekday_hour", buckets: [], total: 0 } };

async function graph(page: Page, width: number, path: string, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withLive(assets, async ({ base }) => {
    await openLive(page, base, path);
    await expect(page.locator(GRAPH_READY)).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { snapshots: [SNAPSHOT], level: "editor", rights: ["investigate"], histogram: HISTOGRAM, analyse: { members: { nodes: SNAPSHOT.nodes, edges: SNAPSHOT.edges }, paths: {} } });
}
const GRAPH = "/cases/graph?case=k-harbour";

test("T90A1: the Analyse panel's body is white, as v9's side column, under its dark head", async ({ page }) => {
  await graph(page, 1440, GRAPH, async () => {
    await expect(page.locator("#analyse")).toBeVisible();
    // The colour behind the panel: the first box up from it that paints one.
    const ground = await page.locator("#analyse").evaluate((el) => {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c;
      }
      return "none";
    });
    expect(ground).toBe("rgb(255, 255, 255)");
    const side = await page.locator('[data-panel-frame="side"]').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(["rgb(255, 255, 255)", "rgba(0, 0, 0, 0)"]).toContain(side);
  });
});

test("T90A2: Analyse's tabs are v9's: no grey tabs; the chosen one ink and bold over a 4px rule (ink: the frame's C2), the others link-blue words", async ({ page }) => {
  await graph(page, 1440, GRAPH, async () => {
    const tabs = page.locator("#analyse .analyse-panel__tabs > li");
    await expect(tabs).toHaveCount(3);
    const look = await tabs.evaluateAll((lis) => lis.map((li) => {
      const s = getComputedStyle(li);
      const word = li.querySelector("a, strong, button") as HTMLElement;
      const w = getComputedStyle(word);
      const chosen = li.querySelector('[aria-selected="true"], [aria-current]') !== null;
      return { chosen, ground: s.backgroundColor, rule: `${s.borderBottomWidth} ${s.borderBottomStyle} ${s.borderBottomColor}`, colour: w.color, weight: w.fontWeight };
    }));
    for (const t of look) {
      expect(t.ground, "no grey tab").toBe("rgba(0, 0, 0, 0)");
      if (t.chosen) {
        // v9 draws this rule link blue; the frame's C2 refuses a link-blue rule past 200px ("How are these connected?" is wider), so it is ink.
        expect(t.rule).toBe("4px solid rgb(11, 12, 12)");
        expect(t.colour).toBe("rgb(11, 12, 12)");
        expect(t.weight).toBe("700");
      } else {
        expect(t.colour).toBe("rgb(29, 112, 184)");
      }
    }
    expect(look.filter((t) => t.chosen).length).toBe(1);
  });
});

test("T90A3: the hint is v9's note: pale yellow, a 6px yellow rule at its left, its words secondary grey", async ({ page }) => {
  await graph(page, 1440, GRAPH, async () => {
    const hint = page.locator("#analyse [data-analyse-hint]");
    await expect(hint).toHaveText("Or Shift-click 2 to 25 items on the graph.");
    const s = await hint.evaluate((el) => { const c = getComputedStyle(el); return `${c.backgroundColor} ${c.borderLeftWidth} ${c.borderLeftStyle} ${c.borderLeftColor} ${c.color}`; });
    expect(s).toBe("rgb(255, 247, 191) 6px solid rgb(255, 221, 0) rgb(80, 90, 95)");
  });
});

test("T90A4: From and To are v9's bold ink labels over selects the panel's full width", async ({ page }) => {
  await graph(page, 1440, GRAPH, async () => {
    const form = page.locator("#analyse-connected");
    const body = await box(page.locator("#analyse-body-connected"));
    for (const name of ["From", "To"]) {
      const label = form.locator("label", { hasText: new RegExp(`^\\s*${name}\\s*$`) });
      expect(await label.evaluate((el) => `${getComputedStyle(el).fontWeight} ${getComputedStyle(el).color}`)).toBe("700 rgb(11, 12, 12)");
      const select = page.locator(`#${await label.getAttribute("for")}`);
      const b = await box(select);
      expect(body.width - b.width, `${name}: the panel's width`).toBeLessThanOrEqual(2);
    }
    // 082 (D-302): Up to is a small select now, not radios (there is no chosen-step label any more). The look the radios' check guarded,
    // words that can be read (found drawn ink on ink when the bold rule reached them), holds for it: its label, the select's own words.
    const upTo = page.locator("#analyse-steps");
    await expect(upTo).toBeVisible();
    const label = form.locator('label[for="analyse-steps"]');
    const look = async (el: Locator) => el.evaluate((e) => ({ color: getComputedStyle(e).color, ground: getComputedStyle(e).backgroundColor }));
    for (const part of [label, upTo]) {
      const { color, ground } = await look(part);
      expect(color, "words not drawn in their own ground").not.toBe(ground);
      expect(color, "the words are ink, or white on ink").toMatch(/^rgb\((11, 12, 12|255, 255, 255)\)$/);
    }
  });
});

// The Shown line on the head line, at its right: v9's `.oftl-h` with `.oftl-shown { margin-left: auto }`, the dock open.
async function onHeadLine(page: Page, dock: string): Promise<void> {
  const summary = await box(page.locator(`${dock}-fold > summary`));
  const shown = await box(page.locator(`${dock} > [data-dock-shown]`));
  const section = await box(page.locator(dock));
  expect(Math.abs(shown.y + shown.height / 2 - (summary.y + summary.height / 2)), "on the head line").toBeLessThanOrEqual(6);
  expect(section.x + section.width - (shown.x + shown.width), "at its right").toBeLessThanOrEqual(24);
  expect(shown.x, "after the head's words").toBeGreaterThan(summary.x + 200);
}

for (const width of [1024, 1440]) {
  test(`T90T1 at ${width}: the graph's timeline open, Shown and its one Clear sit on the head line at its right`, async ({ page }) => {
    await graph(page, width, `${GRAPH}&from=2026-03-08&to=2026-03-21&timeline=time`, async () => {
      await expect(page.locator("#graph-timeline-fold")).toHaveAttribute("open", "");
      await onHeadLine(page, "#graph-timeline");
      await expect(page.locator("#graph-timeline").getByRole("link", { name: "Clear", exact: true })).toHaveCount(1);
    });
  });
}

async function map(page: Page, width: number, path: string, body: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCaseMap(assets, async ({ base }) => {
    await openMap(page, base, path);
    await expect(page.locator(MAP_READY)).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('#map[data-layers-state="ready"]')).toHaveCount(1, { timeout: 30_000 });
    await body();
  }, { eventsByDay: [["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1]] });
}

for (const width of [1024, 1440]) {
  test(`T90T2 at ${width}: the map's timeline open, Shown and Clear sit on the head line at its right`, async ({ page }) => {
    await map(page, width, `${TWELVE_PATH}&from=2026-03-09&to=2026-03-10`, async () => {
      // D-296 (07:14, v9's map): open as the page arrives.
      await expect(page.locator("#case-map-strip-fold")).toHaveAttribute("open", "");
      await onHeadLine(page, "#case-map-strip");
    });
  });

  test(`T90M1 at ${width}: the line above the map is v9's band over the map and the side column, a 2px ink rule under it, the map straight under`, async ({ page }) => {
    await map(page, width, TWELVE_PATH, async () => {
      const line = await box(page.locator("#case-map-summary"));
      const layout = await box(page.locator("#case-map-layout"));
      const m = await box(page.locator("#map"));
      const side = await box(page.locator("#sidecol"));
      expect(layout.width - line.width, "the layout's width").toBeLessThanOrEqual(2);
      expect(line.x + line.width, "over the side column too").toBeGreaterThanOrEqual(side.x + side.width - 2);
      const rule = await page.locator("#case-map-summary").evaluate((el) => { const c = getComputedStyle(el); return `${c.borderBottomWidth} ${c.borderBottomStyle} ${c.borderBottomColor}`; });
      expect(rule).toBe("2px solid rgb(11, 12, 12)");
      expect(Math.abs(m.y - (line.y + line.height)), "the map straight under it").toBeLessThanOrEqual(2);
    });
  });

  test(`T90M2 at ${width}: the side column is level with the map, against it, a 2px ink rule between`, async ({ page }) => {
    await map(page, width, TWELVE_PATH, async () => {
      const m = await box(page.locator("#map"));
      const side = await box(page.locator("#sidecol"));
      expect(Math.abs(side.y - m.y), "level").toBeLessThanOrEqual(2);
      expect(side.x - (m.x + m.width), "no gap").toBeLessThanOrEqual(2);
      expect(side.x - (m.x + m.width), "no overlap").toBeGreaterThanOrEqual(-2);
      const rule = await page.locator("#sidecol").evaluate((el) => { const c = getComputedStyle(el); return `${c.borderLeftWidth} ${c.borderLeftStyle} ${c.borderLeftColor}`; });
      expect(rule).toBe("2px solid rgb(11, 12, 12)");
    });
  });

  test(`T90M3 at ${width}: the timeline starts at the map's foot, with no gap`, async ({ page }) => {
    await map(page, width, TWELVE_PATH, async () => {
      const m = await box(page.locator("#map"));
      const strip = await box(page.locator("#case-map-strip"));
      expect(Math.abs(strip.y - (m.y + m.height)), "no gap").toBeLessThanOrEqual(2);
    });
  });
}
