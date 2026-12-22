/**
 * The case map laid out as the prototype's `map` screen (PV-MAP item 5; the owner's look at 17:08 on 6 December 2026,
 * `NOTE_PREVIEW_GRAPH_MAP_TIMELINE_2026-12-06_1715.md` item 5): the case's heading and its tabs only, no second heading for the map; the
 * map large on the left with a side panel on the right holding the layers, the key, the trail and drawing a boundary; the tables folded
 * below it. The browser's measure of the two columns at 1280 and 1440 px, and the walks by keyboard and with scripts off, are
 * `case-map-layout.spec.ts`'s.
 *
 * Which test fails if it is broken (rule 12):
 *  - a second heading for the map under the case's own (its title as an h1, h2 or h3)                       -> PL1
 *  - the map and the panel not side by side in one layout; the layers, key, trail or boundary outside the
 *    panel, or in another order; the layers and key offered with scripts off (they only work with a script) -> PL2
 *  - a table above the map, or drawn unfolded; a fold that does not say what it holds                      -> PL3
 *  - a fold closed over what the reader has just chosen in it (a place, a hotspot cell, a place searched)  -> PL4
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { CASE_MAP_WORDS } from "../../server/views/caseMapWords.js";
import { GRAPH_MAP_WORDS } from "../../server/views/batch7GraphMapWords.js";
import { MAP_HEAT_WORDS } from "../../server/views/batch6MapWords.js";
import { PLACES_WORDS } from "../../server/views/mapPlacesWords.js";
import { switchReads } from "../support/analyticsSeam.js";
import { closeAll, openPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { follow } from "../kit/scriptsOff.js";
import { CASE_NAME, GRAPH_MAP, graphMapWorld } from "../batch7/support/graphMapWorld.js";
import { MAP, closeTrail, openTrail } from "../batch7/support/trailWorld.js";

afterEach(async () => {
  switchReads({});
  await closeTrail();
  await closeAll();
});

const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const after = (a: Element, b: Element): boolean => (a.compareDocumentPosition(b) & 4) !== 0;

/** The fold (the pack's details) holding the section headed `id`, or null. */
const foldOf = (d: Document, id: string): HTMLDetailsElement | null => d.getElementById(id)?.closest("details") ?? null;

describe("the case map laid out as the prototype's map screen (PV-MAP item 5)", () => {
  it("PL1: the case's heading and tabs only: no second heading for the map (the case's own map: C-0154, Q3)", async () => {
    const page = await openPage("/cases/map?case=c-quay&graph=now", { recording: "batch8-case-map" });
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    const main = d.querySelector("main") as Element;
    expect(main.querySelectorAll("h1")).toHaveLength(1);
    // The map's own title is "<case>: the graph now, on a map" (`GRAPH_MAP_WORDS.title`, C-0154 Q3); no heading under the case's says it.
    const mapTitle = GRAPH_MAP_WORDS.title("Quay lights");
    for (const h of Array.from(main.querySelectorAll("h1, h2, h3"))) expect(words(h), words(h)).not.toBe(mapTitle);

    const graph = await openPage(GRAPH_MAP, { recording: graphMapWorld() });
    expect(graph.status).toBe(200);
    const g = doc(graph.html).querySelector("main") as Element;
    for (const h of Array.from(g.querySelectorAll("h2, h3"))) expect(words(h)).not.toBe(GRAPH_MAP_WORDS.title(CASE_NAME));
  }, 30_000);

  it("PL2: the map and its panel side by side in one layout; the panel holds the seven tabs and their panes, in the prototype's order", async () => {
    const page = await openTrail(MAP);
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    const layout = d.getElementById("case-map-layout");
    expect(layout, "no layout").not.toBeNull();
    // 090 (v9's map `.head`): the line above the map comes first, a band over the map and the column.
    const [line, map, column] = Array.from(layout?.children ?? []);
    expect(line?.id).toBe("case-map-summary");
    expect(map?.id).toBe("case-map");
    // 0.7.5 N2 (R243, R244): the panel is the side column, `#sidecol`, the prototype's id; its one-row bar is made by the module, so the server
    // writes none: no bar, no Hide, no Show with scripts off (R250). The words the module makes them from are on the column.
    expect(column?.id).toBe("sidecol");
    expect(column?.querySelectorAll(".side-column-bar, #sc-hide, #sc-narrow, #sc-show, button[data-action]")).toHaveLength(0);
    expect(column?.getAttribute("data-label-title")).toBe("Side column");
    expect(column?.getAttribute("data-name-show")).toBe("Show the side column");
    const panel = d.getElementById("case-map-panel");
    expect(panel?.parentElement).toBe(column);
    // R132: the panel takes the side column's smaller text by B1's class, whose 16 px B1's FL3b measures in a browser.
    expect(panel?.classList.contains("app-side-type")).toBe(true);
    // 0.7.5 group 3: in the panel, the seven tabs and then their seven panes, in the prototype's order.
    const order = ["case-map-tabs", "case-map-pane-throwovers", "case-map-pane-places", "case-map-pane-trail", "case-map-pane-hotspots", "case-map-pane-boundary", "case-map-pane-layers", "case-map-pane-keys"].map((id) => d.getElementById(id));
    for (const el of order) expect(el && panel?.contains(el), el?.id).toBe(true);
    for (let i = 1; i < order.length; i += 1) expect(after(order[i - 1] as Element, order[i] as Element), order[i]?.id).toBe(true);
    // The layers and key work only with a script, so with scripts off they are not offered: hidden until the module shows them.
    expect(d.getElementById("case-map-side")?.hasAttribute("hidden")).toBe(true);
    expect(d.getElementById("case-map-key")?.hasAttribute("hidden")).toBe(true);
    // One pane is open: Throw-overs, as the prototype opens; the trail and the typed boundary are whole with scripts off, in their panes.
    expect(Array.from(d.querySelectorAll("#case-map-panel [data-pane]:not([hidden])")).map((e) => e.getAttribute("data-pane"))).toEqual(["throwovers"]);
    const trail = await openTrail(`${MAP}&tab=trail`);
    expect(doc(trail.html).getElementById("case-map-trail")?.closest("[hidden]")?.id ?? null).toBeNull();
    const boundary = await openTrail(`${MAP}&tab=boundary`);
    expect(doc(boundary.html).getElementById("case-map-boundary-form")?.closest("[hidden]")?.id ?? null).toBeNull();
    // The pointer group is the script's own: drawn inside the open pane, shown once the map is.
    expect(doc(boundary.html).getElementById("case-map-draw")?.closest("#case-map-pane-boundary")).not.toBeNull();
  }, 30_000);

  it("PL3: the places and hotspot tables are the side column's panes; every other table is below the map, folded, its fold saying what it holds", async () => {
    switchReads({ heat: true });
    const page = await openPage(MAP, { recording: "map-depots-heat" });
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    const layout = d.getElementById("case-map-layout") as Element;
    expect(layout).not.toBeNull();
    // In their panes (0.7.5 group 3), each under the tab's own heading.
    for (const [id, pane] of [["hotspots-heading", "hotspots"], ["heat-heading", "hotspots"], ["places-heading", "places"]] as const) {
      expect(d.getElementById(id)?.closest(`#case-map-pane-${pane}`), `${id}: in the ${pane} pane`).not.toBeNull();
    }
    const sections: [string, string][] = [
      ["links-heading", CASE_MAP_WORDS.linksHeading],
      ["find-heading", PLACES_WORDS.heading],
      ["gazetteers-heading", PLACES_WORDS.gazetteersHeading],
    ];
    for (const [id, heading] of sections) {
      const fold = foldOf(d, id);
      expect(fold, `${id}: not in a fold`).not.toBeNull();
      expect(after(layout, fold as Element), `${id}: above the map`).toBe(true);
      expect(layout.contains(fold as Element)).toBe(false);
      expect(fold?.hasAttribute("open"), `${id}: drawn open`).toBe(false);
      expect(words(fold?.querySelector("summary")).startsWith(heading), `${id}: the fold says ${words(fold?.querySelector("summary"))}`).toBe(true);
    }
    // No table of the page sits outside a fold or a pane.
    for (const table of Array.from(d.querySelectorAll("main table"))) expect(table.closest("details, .case-map-pane"), words(table.querySelector("caption"))).not.toBeNull();

    const graph = await openPage(GRAPH_MAP, { recording: graphMapWorld() });
    const g = doc(graph.html);
    expect(foldOf(g, "items-heading")?.hasAttribute("open")).toBe(false);
    expect(words(foldOf(g, "items-heading")?.querySelector("summary")).startsWith(GRAPH_MAP_WORDS.itemsHeading)).toBe(true);
  }, 30_000);

  it("PL4: the pane or fold is drawn open over what the reader has just chosen in it: a place, a hotspot cell, a place searched", async () => {
    switchReads({ heat: true });
    const chosen = await openPage(`${MAP}&place=0`, { recording: "map-depots-heat" });
    expect(chosen.status).toBe(200);
    // The Places pane is the one open over the place chosen, never another.
    expect(Array.from(doc(chosen.html).querySelectorAll("#case-map-panel [data-pane]:not([hidden])")).map((e) => e.getAttribute("data-pane"))).toEqual(["places"]);
    expect(foldOf(doc(chosen.html), "links-heading")?.hasAttribute("open")).toBe(false);

    const page = await openPage(MAP, { recording: "map-depots-heat" });
    const bar = words(doc(page.html).querySelector("#case-map-hotspot-bars a"));
    const cell = await follow(page, bar);
    expect(cell.status).toBe(200);
    await checkPage(cell);
    expect(Array.from(doc(cell.html).querySelectorAll("#case-map-panel [data-pane]:not([hidden])")).map((e) => e.getAttribute("data-pane"))).toEqual(["hotspots"]);

    // A search the page itself refuses at its field (one letter): said in the fold, so the fold is open over it.
    const found = await openPage(`${MAP}&find=D`, { recording: "map-depots-heat" });
    expect(found.status).toBe(200);
    expect(foldOf(doc(found.html), "find-heading")?.hasAttribute("open")).toBe(true);
  }, 30_000);
});
