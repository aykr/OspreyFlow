/**
 * The Domain model page's diagram, the pure layout (0.7.5; ADR-140 Amendment 29; the frozen prototype's "The model as a diagram").
 * Each check below fails if the layout is wrong in the way its name says:
 *
 *  - a column for each class with a type, in the order Object, Person, Location, Event, Organisation     -> MD1
 *  - the draft's types and links carry `fresh`, so the page can dash them                                  -> MD2
 *  - organised: the most-linked type alone in the first layer, every other layer one step further out    -> MD3
 *  - a type with no link is placed all the same, in the group of types with no link (UX05), in either layout -> MD4
 *  - organised: the order inside a layer keeps lines from crossing (a layout whose columns order was worst) -> MD5
 *  - organised and wider than the page: `wide`, at full size; columns by kind never `wide` (it fits)        -> MD6
 *  - a link to or from a type that is not drawn is not a line, and a link to itself is a row, not a loop (UX05) -> MD7
 */
import { describe, expect, it } from "vitest";

import { crossings, diagramOf, layersOf } from "../../server/views/modelDiagram.js";
import type { DiagramInput } from "../../server/views/modelDiagram.js";

const ent = (name: string, cls: string, fresh = false) => ({ name, cls, fresh });
const link = (name: string, from: string, to: string, fresh = false) => ({ name, from, to, fresh });

const PRISON: DiagramInput = {
  entities: [ent("Person", "Person"), ent("Phone number", "Object"), ent("Call", "Event"), ent("Establishment", "Location"), ent("Visit", "Event"), ent("Contraband item", "Object", true)],
  links: [
    link("Owns", "Person", "Phone number"),
    link("Made", "Person", "Call"),
    link("Held at", "Person", "Establishment"),
    link("Attended", "Person", "Visit"),
    link("Found at", "Contraband item", "Establishment", true),
  ],
};

describe("the model diagram's layout", () => {
  it("MD1: columns by kind: one column for each class that has a type, in the page's order, types stacked and named", () => {
    const d = diagramOf(PRISON, false);
    expect(d.columns.map((c) => c.text)).toEqual(["OBJECT", "PERSON", "LOCATION", "EVENT"]);
    expect(d.organised).toBe(false);
    const x = (n: string): number => d.nodes.find((q) => q.name === n)?.x as number;
    expect(x("Phone number")).toBe(x("Contraband item"));
    expect(x("Phone number")).toBeLessThan(x("Person"));
    expect(x("Person")).toBeLessThan(x("Establishment"));
    expect(x("Establishment")).toBeLessThan(x("Call"));
    expect(x("Call")).toBe(x("Visit"));
    expect(d.nodes.map((n) => n.name).sort()).toEqual(PRISON.entities.map((e) => e.name).sort());
  });

  it("MD2: the draft's own types and links are marked fresh in the picture's data", () => {
    const d = diagramOf(PRISON, false);
    expect(d.nodes.filter((n) => n.fresh).map((n) => n.name)).toEqual(["Contraband item"]);
    expect(d.edges.filter((e) => e.fresh).map((e) => e.name)).toEqual(["Found at"]);
  });

  it("MD3: organised: the most-linked type is alone in the first layer and every other layer is one link further out", () => {
    const layers = layersOf(PRISON);
    expect(layers[0]).toEqual(["Person"]);
    expect(new Set(layers[1])).toEqual(new Set(["Phone number", "Call", "Establishment", "Visit"]));
    expect(layers[2]).toEqual(["Contraband item"]);
    const d = diagramOf(PRISON, true);
    expect(d.columns).toEqual([]);
    const x = (n: string): number => d.nodes.find((q) => q.name === n)?.x as number;
    expect(x("Person")).toBeLessThan(x("Call"));
    expect(x("Call")).toBeLessThan(x("Contraband item"));
  });

  it("MD4: a type with no link is placed all the same, in the group of types with no link (0.7.6 UX05; was the layer after the last), and nothing is dropped", () => {
    const withAlone: DiagramInput = { ...PRISON, entities: [...PRISON.entities, ent("Alone", "Object")] };
    expect(layersOf(withAlone).flat()).not.toContain("Alone");
    expect(layersOf(withAlone).at(-1)).toEqual(["Contraband item"]);
    for (const organised of [true, false]) {
      const d = diagramOf(withAlone, organised);
      expect(d.nodes).toHaveLength(7);
      const alone = d.nodes.find((n) => n.name === "Alone");
      expect(d.group?.heading).toBe("Not linked to anything yet");
      expect((alone?.y ?? 0) > (d.group?.y ?? Infinity)).toBe(true);
    }
  });

  it("MD5: organised: the order in a layer keeps lines from crossing: none, where the alphabetical order of the same layers crosses them", () => {
    // Two parents in layer 1 each with two children in layer 2, named so that alphabetical order crosses the lines.
    const input: DiagramInput = {
      entities: [ent("Hub", "Person"), ent("A parent", "Object"), ent("B parent", "Object"), ent("Child 1", "Event"), ent("Child 2", "Event"), ent("Child 3", "Event"), ent("Child 4", "Event"), ent("Extra 1", "Location"), ent("Extra 2", "Location")],
      links: [
        link("x", "Hub", "A parent"), link("x", "Hub", "B parent"), link("x", "Hub", "Extra 1"), link("x", "Hub", "Extra 2"),
        link("a1", "A parent", "Child 2"), link("a2", "A parent", "Child 4"),
        link("b1", "B parent", "Child 1"), link("b2", "B parent", "Child 3"),
      ],
    };
    const between = (parents: string[], children: string[]): number => {
      const pairs = input.links.filter((l) => parents.includes(l.from) && children.includes(l.to));
      let n = 0;
      for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
          const p = pairs[i]!;
          const q = pairs[j]!;
          if ((parents.indexOf(p.from) - parents.indexOf(q.from)) * (children.indexOf(p.to) - children.indexOf(q.to)) < 0) n += 1;
        }
      }
      return n;
    };
    const layers = layersOf(input);
    expect(layers[0]).toEqual(["Hub"]);
    expect(between(layers[1] as string[], layers[2] as string[])).toBe(0);
    expect(between(["A parent", "B parent"], ["Child 1", "Child 2", "Child 3", "Child 4"])).toBeGreaterThan(0);
    // And the drawn lines agree with the order: no two lines between the same two columns cross.
    expect(crossings(diagramOf(input, true))).toBe(0);
  });

  it("MD6: organised and wider than the page is wide, at full size; columns by kind fit the page and never are", () => {
    const chain: DiagramInput = {
      entities: ["a", "b", "c", "d", "e", "f"].map((n) => ent(n, "Object")),
      links: [link("l", "a", "b"), link("l", "b", "c"), link("l", "c", "d"), link("l", "d", "e"), link("l", "e", "f")],
    };
    const wide = diagramOf(chain, true);
    expect(wide.wide).toBe(true);
    expect(wide.width).toBeGreaterThan(1000);
    expect(diagramOf(chain, false).wide).toBe(false);
    expect(diagramOf(PRISON, true).wide).toBe(false);
  });

  it("MD7: a link to a type that is not drawn is not a line; a link from a type to itself is a row in its box, not a loop (0.7.6 UX05)", () => {
    const d = diagramOf({ entities: [ent("Person", "Person")], links: [link("Knows", "Person", "Person"), link("Ghost", "Person", "Nowhere")] }, false);
    expect(d.edges.map((e) => [e.name, e.loop])).toEqual([["Knows", true]]);
    expect(d.edges[0]?.path).toBe("");
    expect(d.nodes[0]?.h).toBeGreaterThan(34);
  });
});
