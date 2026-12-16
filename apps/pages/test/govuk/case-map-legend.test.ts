/**
 * izi 017 (14 December 2026): the case map's key and its summary line, as the prototype's `map` screen: one entry for each type of place
 * on the map with its colour and shape and how many there are, and one line above the map saying how many places of how many types.
 * They are drawn from the places the person's own read of the map returned (each place already carries its type); nothing new is read and
 * nothing is sent that the table of places does not already show, so what a reader may not see is in neither.
 *
 * Which test fails if it is broken (rule 12):
 *  - an entry in the key for a type no place in the table has, a missing type, or a count that is not the table's -> CL1
 *  - the key's entries without a colour, a shape and a name, or counted places not summing to the places drawn   -> CL1
 *  - the summary line absent, or not the table's own count                                                       -> CL2
 *  - a key or summary on a page that has no map (a path nothing serves)                                -> CL3
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import { GRAPH_MAP, graphMapWorld } from "../batch7/support/graphMapWorld.js";

afterEach(closeAll);

const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The places table's rows: their type (the second column), by row. */
function tableTypes(d: Document): string[] {
  const table = Array.from(d.querySelectorAll("table")).find((t) => /place/i.test(text(t.querySelector("caption"))));
  return table === undefined ? [] : Array.from(table.querySelectorAll("tbody tr")).map((r) => text(r.querySelectorAll("th, td")[1]));
}

describe("the case map's key and summary line (izi 017)", () => {
  it("CL1: the key has one entry for each type of place in the table, with its count, colour and shape", async () => {
    const page = await openPage(GRAPH_MAP, { recording: graphMapWorld() });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    const types = tableTypes(d);
    expect(types.length, "the table of places has rows").toBeGreaterThan(0);
    const expected = new Map<string, number>();
    for (const t of types) expected.set(t, (expected.get(t) ?? 0) + 1);
    const entries = Array.from(d.querySelectorAll(".case-map__legend li"));
    expect(entries.length, "one entry for each type").toBe(expected.size);
    const found = new Map<string, number>();
    for (const li of entries) {
      const name = text(li.querySelector(".case-map__legend-type"));
      found.set(name, Number(text(li.querySelector(".case-map__legend-count"))));
      const key = li.querySelector(".case-map__key");
      expect(key?.getAttribute("data-channel") ?? "", `${name}: a colour`).not.toBe("");
      expect(key?.getAttribute("data-shape") ?? "", `${name}: a shape`).not.toBe("");
    }
    expect(found).toEqual(expected);
  }, 30_000);

  it("CL2: one line above the map says how many places of how many types, the table's own count", async () => {
    const page = await openPage(GRAPH_MAP, { recording: graphMapWorld() });
    const d = doc(page.html);
    const types = tableTypes(d);
    const line = d.getElementById("case-map-summary");
    expect(line, "the summary line").not.toBeNull();
    expect(text(line)).toContain(`${types.length}`);
    expect(text(line)).toContain(`${new Set(types).size}`);
    const map = d.getElementById("map") as Element;
    expect((line as Element).compareDocumentPosition(map) & 4, "above the map").not.toBe(0);
  }, 30_000);

  it("CL3: a page with no map has no key and no summary line", async () => {
    const refused = await openPage("/cases/map", { recording: { answers: [] } });
    const d = doc(refused.html);
    expect(d.querySelector(".case-map__legend")).toBeNull();
    expect(d.getElementById("case-map-summary")).toBeNull();
  }, 30_000);
});
