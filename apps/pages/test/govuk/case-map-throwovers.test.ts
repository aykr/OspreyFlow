/**
 * The Throw-overs tab counts throw-over events only (0.7.5 group 3; the owner, 13 December: "filter the Throw-overs tab to throw-over
 * events (the seed has them now)"). A throw-over is an `Incident` item whose `category` is `throw_over`, placed by its `OCCURRED_AT` link;
 * the counts come from the items and links the page already read for the map, so the tab makes no read of its own.
 *
 * Which test fails if it is broken (rule 12):
 *  - an incident of another category counted (an assault, a find)                                   -> TO1, TO4
 *  - a throw-over counted twice for two links, or a link of another type counted                    -> TO4
 *  - a throw-over with no place on the map dropped without being said (rule 2)                      -> TO1, TO4
 *  - the tab asking the Conduit for anything more than the page's own reads                          -> TO3
 *  - the figures wrong for a case with no throw-overs                                                -> TO2
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { throwOversOf } from "../../server/caseMapThrowOvers.js";
import type { ItemRead, LinkRead } from "../../server/views/savedViewWords.js";
import { MAP, prisonWorld } from "../batch7/support/mapWorld.js";
import { closeAll, openPage } from "../kit/page.js";
import type { Item, Link } from "./savedViewConduit.js";

afterEach(closeAll);

const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

const incident = { name: "Incident", pole_class: "event", channel: "rose", shape: "circle", icon: null, icon_by_value: null, identifiers: [], properties: [{ name: "category", type: "string", required: false }], resolution: null };
const at = (id: string, category: string): Item => ({ id, type: "Incident", properties: { name: id, category }, marking: "OFFICIAL" });
const happened = (id: string, place: string, type = "OCCURRED_AT"): Link => ({ id: `l-${id}-${place}-${type}`, type, source: id, target: place, marking: "OFFICIAL" });

describe("the Throw-overs tab counts throw-over events (0.7.5 group 3)", () => {
  it("TO1: throw-overs are counted by place; an assault is not; one with no place is said, not dropped", async () => {
    const page = await openPage(MAP, {
      recording: prisonWorld({
        types: [incident],
        items: [at("to-1", "throw_over"), at("to-2", "throw_over"), at("to-3", "throw_over"), at("to-4", "throw_over"), at("as-1", "assault")],
        links: [happened("to-1", "b7-yard-04"), happened("to-2", "b7-yard-04"), happened("to-3", "b7-wing-f"), happened("as-1", "b7-yard-04")],
      }),
    });
    expect(page.status, page.html.slice(0, 1500)).toBe(200);
    const d = doc(page.html);
    expect(text(d.querySelector("#case-map-throwover-total"))).toBe("4 throw-overs on the case's graph.");
    const rows = Array.from(d.querySelectorAll("#case-map-throwovers tbody tr")).map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => text(c)));
    expect(rows).toEqual([["Yard 04", "2"], ["Wing F", "1"]]);
    expect(text(d.querySelector("#case-map-throwover-elsewhere"))).toBe("1 throw-over has no place on this map.");
    expect(d.querySelector("#case-map-throwover-none")).toBeNull();
  }, 30_000);

  it("TO2: a case with no throw-overs says so and shows no table", async () => {
    const page = await openPage(MAP, { recording: prisonWorld({ types: [incident], items: [at("as-1", "assault")], links: [happened("as-1", "b7-yard-04")] }) });
    const d = doc(page.html);
    expect(text(d.querySelector("#case-map-throwover-none"))).toMatch(/no throw-over incidents/);
    expect(d.querySelector("#case-map-throwovers")).toBeNull();
    expect(d.querySelector("#case-map-throwover-total")).toBeNull();
  }, 30_000);

  it("TO3: the tab asks the Conduit for nothing the other tabs do not: the same reads with or without throw-overs on the graph", async () => {
    const plain = await openPage(MAP, { recording: prisonWorld() });
    const rich = await openPage(MAP, { recording: prisonWorld({ types: [incident], items: [at("to-1", "throw_over")], links: [happened("to-1", "b7-yard-04")] }) });
    expect([...rich.calls].sort()).toEqual([...plain.calls].sort());
    expect(rich.unrecorded).toEqual([]);
  }, 30_000);

  it("TO4: by the function: another category, another link type and a second link are not counted, and each throw-over is placed once", () => {
    const item = (id: string, category: string): ItemRead => ({ id, type: "Incident", label: id, properties: { category }, marking: "OFFICIAL", provenance: "confirmed" } as unknown as ItemRead);
    const link = (id: string, source: string, target: string, type = "OCCURRED_AT"): LinkRead => ({ id, type, source, target, marking: "OFFICIAL", provenance: "confirmed" } as unknown as LinkRead);
    const places = [{ name: "Yard 03" }, { name: "Yard 04" }] as never;
    const indexOf = new Map([["y3", 0], ["y4", 1]]);
    const result = throwOversOf(
      [item("a", "throw_over"), item("b", "throw_over"), item("c", "find"), item("d", "throw_over")],
      [link("1", "a", "y4"), link("2", "a", "y3"), link("3", "b", "y4"), link("4", "c", "y4"), link("5", "d", "y4", "NEAR")],
      places,
      indexOf,
    );
    expect(result).toEqual({ total: 3, rows: [{ name: "Yard 04", count: 2 }], elsewhere: 1 });
  });
});
