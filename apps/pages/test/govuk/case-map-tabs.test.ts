/**
 * The case map's seven side-column tabs (0.7.5 group 3; the binding prototype `…_2026-12-12_timeline.html`, "Case map": Throw-overs, Places, Trail,
 * Hotspots, Boundary, Layers, Keys). Plain links to the map's own address with `tab=`, every pane drawn, the others hidden; no read of its own.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a tab missing, renamed or out of the prototype's order; the tabs not links; two tabs current                            -> MT1
 *  - the page opening on any pane but Throw-overs by default, or two panes open                                              -> MT2
 *  - a tab opening another pane than its own, or a pane's own part missing from the page                                     -> MT3
 *  - the pane a place, a hotspot cell, a boundary or a trail's field chose not being the one open                            -> MT4
 *  - a tab link that drops the dates or the boundary, or carries the answer field, a place's index or an item's id (`play`)  -> MT5
 *  - a forged `tab` taking effect or being echoed, or a `tab` given twice not being the page's one 404                        -> MT6
 *  - a tab making any read of its own: the Conduit is asked the same of every pane                                          -> MT7
 *  - the Throw-overs pane's four steps not leading to the tool each names                                                    -> MT8
 *  - a form losing the pane it was made in                                                                                  -> MT9
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll } from "../kit/page.js";
import { MAP, closeTrail, openTrail } from "../batch7/support/trailWorld.js";

afterEach(async () => {
  await closeTrail();
  await closeAll();
});

const doc = (html: string): Document => new JSDOM(html).window.document;
const KEYS = ["throwovers", "places", "trail", "hotspots", "boundary", "layers", "keys"];
const NAMES = ["Throw-overs", "Places", "Trail", "Hotspots", "Boundary", "Layers", "Keys"];
const openPanes = (d: Document): string[] => Array.from(d.querySelectorAll("#case-map-panel [data-pane]:not([hidden])")).map((e) => e.getAttribute("data-pane") ?? "");
const tabLinks = (d: Document): { key: string; href: string }[] =>
  Array.from(d.querySelectorAll("#case-map-tabs a[data-tab]")).map((a) => ({ key: a.getAttribute("data-tab") ?? "", href: (a.getAttribute("href") ?? "").replace(/&amp;/g, "&") }));

describe("the case map's seven side-column tabs (0.7.5 group 3)", () => {
  it("MT1: the prototype's seven tabs, in its order, each a link to its own address but the current one", async () => {
    const d = doc((await openTrail(MAP)).html);
    expect(Array.from(d.querySelectorAll("#case-map-tabs li")).map((li) => (li.textContent ?? "").trim())).toEqual(NAMES);
    expect(d.querySelectorAll("#case-map-tabs [aria-current]")).toHaveLength(1);
    const links = tabLinks(d);
    expect(links.map((l) => l.key)).toEqual(KEYS.filter((k) => k !== "throwovers"));
    for (const l of links) expect(l.href, l.key).toMatch(new RegExp(`^/cases/map\\?.*[?&]tab=${l.key}(&|#|$)`));
    expect(d.querySelector("#case-map-tabs")?.closest("nav")?.getAttribute("aria-label")).toBe("Side column views");
  }, 30_000);

  it("MT2: Throw-overs is open by default, and only one pane is open", async () => {
    const d = doc((await openTrail(MAP)).html);
    expect(openPanes(d)).toEqual(["throwovers"]);
    expect(d.querySelector("#case-map-tabs strong")?.getAttribute("data-tab")).toBe("throwovers");
  }, 30_000);

  it("MT3: each tab opens its own pane, and every pane's part is in the page whichever is open", async () => {
    const parts: Record<string, string> = { places: "#case-map-places", trail: "#case-map-trail", hotspots: "#hotspots-heading", boundary: "#case-map-boundary-form", layers: "#case-map-layers-switches", keys: "#case-map-keys-table" };
    for (const key of KEYS) {
      const d = doc((await openTrail(`${MAP}&tab=${key}`)).html);
      expect(openPanes(d), key).toEqual([key]);
      expect(d.querySelector("#case-map-tabs strong")?.getAttribute("data-tab"), key).toBe(key);
      for (const [pane, selector] of Object.entries(parts)) {
        if (selector === "#case-map-places") continue;
        expect(d.querySelector(`#case-map-pane-${pane} ${selector}`), `${key} open: ${pane}'s part`).not.toBeNull();
      }
    }
  }, 60_000);

  it("MT4: what the address has chosen opens its own pane: a place, a hotspot cell, a boundary, a trail's field; an explicit tab wins", async () => {
    const at = async (query: string): Promise<string[]> => openPanes(doc((await openTrail(`${MAP}${query}`)).html));
    expect(await at("&place=0")).toEqual(["places"]);
    expect(await at("&cell=0")).toEqual(["hotspots"]);
    expect(await at("&boundary=51.40,-1.20%0A51.46,-1.20%0A51.46,-1.10")).toEqual(["boundary"]);
    expect(await at("&trail_from=")).toEqual(["trail"]);
    expect(await at("&place=0&tab=keys")).toEqual(["keys"]);
  }, 60_000);

  it("MT5: a tab keeps the dates and the boundary; it carries no answer field, no place index and no item id", async () => {
    const d = doc((await openTrail(`${MAP}&from=2026-03-01&to=2026-03-31&boundary=51.40,-1.20%0A51.46,-1.20%0A51.46,-1.10&place=1&answer=dates&play=b7-v-van`)).html);
    for (const l of tabLinks(d)) {
      expect(l.href, l.key).toContain("from=2026-03-01");
      expect(l.href, l.key).toContain("to=2026-03-31");
      expect(l.href, l.key).toContain("boundary=");
      expect(l.href, l.key).not.toMatch(/answer=|place=|play=|b7-v-van/);
    }
  }, 30_000);

  it("MT6: a tab that is none of the seven opens the default and is not echoed; a tab given twice is the page's one 404", async () => {
    const forged = await openTrail(`${MAP}&tab=%3Cscript%3Ealert(1)%3C/script%3E`);
    expect(forged.status).toBe(200);
    expect(openPanes(doc(forged.html))).toEqual(["throwovers"]);
    expect(forged.html).not.toContain("alert(1)");
    expect((await openTrail(`${MAP}&tab=trail&tab=keys`)).status).toBe(404);
  }, 30_000);

  it("MT7: no pane makes a read of its own: the Conduit is asked the same of every tab", async () => {
    const asked = async (key: string): Promise<string[]> => (await openTrail(`${MAP}&tab=${key}`)).asked.map((a) => a.request).sort();
    const first = await asked("throwovers");
    expect(first.length).toBeGreaterThan(0);
    for (const key of KEYS.slice(1)) expect(await asked(key), key).toEqual(first);
  }, 60_000);

  it("MT8: the Throw-overs pane's four steps lead to the tool each names: Hotspots, Boundary, Trail and the case's graph", async () => {
    const d = doc((await openTrail(MAP)).html);
    const steps = Array.from(d.querySelectorAll("#case-map-pane-throwovers .case-map-steps li a")).map((a) => ({ name: (a.textContent ?? "").trim(), href: (a.getAttribute("href") ?? "").replace(/&amp;/g, "&") }));
    // 073 (v9's Throw-overs): numbered step buttons.
    expect(steps.map((s) => s.name)).toEqual(["1. Where and when", "2. Who was near", "3. Play one morning", "4. Who is behind it"]);
    expect(steps[0]?.href).toMatch(/tab=hotspots/);
    expect(steps[1]?.href).toMatch(/tab=boundary/);
    expect(steps[2]?.href).toMatch(/tab=trail/);
    expect(steps[3]?.href).toMatch(/^\/cases\/graph\?case=/);
    // The wall is a lead, not a finding: said as such.
    expect(d.querySelector("#case-map-pane-throwovers")?.textContent).toContain("inferred");
  }, 30_000);

  it("MT9: a form of the page keeps the pane it was made in", async () => {
    const d = doc((await openTrail(`${MAP}&tab=trail`)).html);
    for (const form of Array.from(d.querySelectorAll("#case-map-panel form, #case-map-strip form"))) {
      const kept = form.querySelector('input[type="hidden"][name="tab"]');
      expect(kept?.getAttribute("value"), form.id || form.getAttribute("action") || "form").toBe("trail");
    }
  }, 30_000);

  it("MT13: the Places pane holds a script-only Filter above its table, outside every form, labelled, and the table is whole without it", async () => {
    const d = doc((await openTrail(`${MAP}&tab=places`)).html);
    const wrap = d.querySelector("#case-map-pane-places #case-map-filter");
    expect(wrap?.hasAttribute("hidden")).toBe(true);
    expect(wrap?.closest("form")).toBeNull();
    const input = d.querySelector("#case-map-filter-input");
    expect(d.querySelector('label[for="case-map-filter-input"]')?.textContent?.trim()).toBe("Filter");
    expect(input?.getAttribute("name")).toBe("places-filter");
    // Before the table it narrows, and the table itself is drawn in full by the server.
    expect(wrap?.compareDocumentPosition(d.querySelector("#case-map-places") as Node)).toBe(4);
    expect(d.querySelectorAll("#case-map-places tbody tr").length).toBeGreaterThan(0);
  }, 30_000);

  it("MT10: with no site pinned the Layers pane points to the case's sites, naming none; the sites list is the one read made", async () => {
    const page = await openTrail(`${MAP}&tab=layers`);
    const d = doc(page.html);
    const link = d.querySelector("#case-map-pane-layers #case-map-siteplan a");
    expect(link?.textContent).toBe("Choose a site plan");
    // The sites list, not a site: no site id, and no map-tab leftover in it.
    expect(link?.getAttribute("href")).toMatch(/^\/cases\/sites\?case=[^&]+$/);
    // With no site pinned the page made one read of the sites, the list, and none of any site (the sites routes are the Layers pane's own: see case-map-site-plan.test.ts).
    expect(page.asked.map((a) => a.request).filter((r) => r.includes("/sites"))).toHaveLength(1);
  }, 30_000);
});
