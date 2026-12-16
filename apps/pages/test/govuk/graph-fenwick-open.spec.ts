// izi 014 (14 December 2026): the graph as it opens on Fenwick Moor's real working set (28 items). The sweep showed one hub, "Vance, Callum",
// with nearly everything hung on it in a knot, labels over one another, and two unlinked items (the search note, a vehicle with no name)
// flung far out so the fit zoomed out and the knot stayed tiny. The earlier fixtures had two hubs and passed; this one has the real shape.
//
// Which test fails if it is broken (rule 12):
//  - labels overlapping at the opening zoom, after the layout has settled                                          -> FO1
//  - an item of the main group without its label at 1440 (every linked item is named)                              -> FO2
//  - unlinked items placed far from the main group, so the fit shrinks it (the drawing under half the canvas)       -> FO3
//  - the same at 1024                                                                                               -> FO1, FO2, FO3 at both widths
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { GAPS_ENTITY_TYPES } from "./graphGapsWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { READY, edgeOf, nodeOf, openLive, withLive } from "./liveGraphServer.js";

const ICONS = ["person", "building", "pin", "calendar", "device", "device", "vehicle"];
const ONTOLOGY = { around: {}, entityTypes: GAPS_ENTITY_TYPES.map((t, i) => ({ ...t, icon: ICONS[i] })) } as never;

/** Fenwick Moor's 28: Callum Vance the hub with his aliases, associates, phones and places around him, two cross-links among them, one
 * alert on him, and two items nothing links to. Names as the home case draws them (family name first). */
export function fenwickReal() {
  const nodes = [
    nodeOf("v", "Person", { family_name: "Vance", given_names: "Callum" }),
    nodeOf("v2", "Person", { family_name: "Vance", given_names: "Cal" }),
    nodeOf("v3", "Person", { family_name: "Vance", given_names: "C." }),
    nodeOf("ell", "Person", { family_name: "Ellery", given_names: "Marcus" }),
    nodeOf("ryan", "Person", { family_name: "Vance", given_names: "Ryan" }),
    nodeOf("lee", "Person", { family_name: "Okafor", given_names: "Lee" }),
    nodeOf("dom", "Person", { family_name: "Fairlop", given_names: "Dominic" }),
    nodeOf("tom", "Person", { family_name: "Thackwray", given_names: "Tom" }),
    nodeOf("sam", "Person", { family_name: "Penhale", given_names: "Sam" }),
    nodeOf("ph1", "Endpoint", { value_normalised: "07700 900101" }),
    nodeOf("ph2", "Endpoint", { value_normalised: "07700 900102" }),
    nodeOf("ph3", "Endpoint", { value_normalised: "07700 900103" }),
    nodeOf("ph4", "Endpoint", { value_normalised: "07700 900104" }),
    nodeOf("dev1", "Device", { name: "Handset 41" }),
    nodeOf("dev2", "Device", { name: "Handset 42" }),
    nodeOf("llg", "Establishment", { name: "Larkhill Lane Group" }),
    nodeOf("lane", "Location", { name: "Larkhill Lane" }),
    nodeOf("wing", "Location", { name: "Wing F" }),
    nodeOf("y3", "Location", { name: "Yard 03" }),
    nodeOf("y4", "Location", { name: "Yard 04" }),
    nodeOf("inc1", "Incident", { name: "Throw-over, Yard 04", when: "2026-03-12T06:52:00Z" }),
    nodeOf("inc2", "Incident", { name: "Handset found, Wing F", when: "2026-03-14T06:00:00Z" }),
    nodeOf("inc3", "Incident", { name: "Visit, Wing F", when: "2026-03-16T10:00:00Z" }),
    nodeOf("veh1", "Vehicle", { name: "Silver van" }),
    nodeOf("veh2", "Vehicle", { name: "Blue estate" }),
    nodeOf("alert", "Incident", { name: "Alert: rapid movement", when: "2026-03-17T08:00:00Z" }),
    nodeOf("note", "Incident", { name: "Search note", when: "2026-03-18T08:00:00Z" }),
    nodeOf("novehicle", "Vehicle", { name: "A Vehicle with no name" }),
  ];
  const links: [string, string][] = [
    ["v", "v2"], ["v", "v3"], ["v", "ell"], ["v", "ryan"], ["v", "lee"], ["v", "dom"], ["v", "tom"], ["v", "sam"],
    ["v", "ph1"], ["v", "ph2"], ["v", "ph3"], ["v", "ph4"], ["v", "dev1"], ["v", "dev2"], ["v", "llg"], ["v", "lane"], ["v", "wing"],
    ["v", "veh1"], ["v", "veh2"], ["v", "alert"], ["v", "inc1"], ["v", "inc2"], ["v", "inc3"], ["wing", "y3"], ["wing", "y4"],
    ["ell", "llg"], ["inc1", "y4"],
  ];
  const edges = links.map(([a, b], i) => ({ ...edgeOf(`fe-${i}`, a, b), type: "KNOWS" }));
  return { seq: 1, op: "snapshot", withheld: false, nodes, edges };
}

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const canvasOf = (page: Page) => page.locator("#graph");

async function opened(page: Page, base: string): Promise<void> {
  await openLive(page, base);
  await expect(page.locator(READY)).toHaveCount(1);
  await expect(canvasOf(page)).toHaveAttribute("data-drawn-extent", /\d/);
  await page.waitForTimeout(900);
}

for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
  test(`FO1 at ${w}: on Fenwick Moor's set no two labels overlap at the opening zoom`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(
      assets,
      async (server) => {
        await opened(page, server.base);
        await expect(canvasOf(page)).toHaveAttribute("data-drawn-items", "28");
        await expect(canvasOf(page)).toHaveAttribute("data-label-overlaps", "0");
      },
      { snapshots: [fenwickReal()], level: "editor", world: ONTOLOGY },
    );
  });

  test(`FO2 at ${w}: every one of the 26 linked items is named at the opening zoom`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(
      assets,
      async (server) => {
        await opened(page, server.base);
        const shown = (await canvasOf(page).getAttribute("data-labels-shown")) ?? "0/0";
        expect(Number(shown.split("/")[0]), `labels shown: ${shown}`).toBeGreaterThanOrEqual(26);
      },
      { snapshots: [fenwickReal()], level: "editor", world: ONTOLOGY },
    );
  });

  test(`FO3 at ${w}: the unlinked items sit with the main group, so the drawing fills the canvas`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await withLive(
      assets,
      async (server) => {
        await opened(page, server.base);
        const raw = (await canvasOf(page).getAttribute("data-drawn-extent")) ?? "";
        const [l, t, r, b] = raw.split(",").map(Number) as [number, number, number, number];
        const box = (await canvasOf(page).boundingBox())!;
        expect(((r - l) * (b - t)) / (box.width * box.height), "the drawing's share of the canvas").toBeGreaterThanOrEqual(w >= 1280 ? 0.5 : 0.45);
      },
      { snapshots: [fenwickReal()], level: "editor", world: ONTOLOGY },
    );
  });
}
