// The live graph's label placement (D-299, hand-off 103, T2), run as the page calls it: boxes in the canvas's pixels, a label's box as the
// page's `drawnBoxes` gives it (12px Arial plus 3, from the disc's edge, the font's height about the item's middle) and a group label's box as
// the page reads a chip's or a bubble name's place on the canvas.
//
// Which test fails if it is broken (rule 12):
//  - an item's label drawn under a community's chip or a bubble's name on a thinned graph                 -> GLP1
//  - a chip left over a drawn label where a clear spot on its boundary exists, or moved when it was clear  -> GLP2
//  - the first drawing's spacing leaving a label under a group label                                       -> GLP3
//  - a label left over another item's disc, or a label moved only up and down where sideways is shorter     -> GLP4, GLP5
//  - an item left with a link drawn through its disc where it is neither end                                -> GLP6
//  - the organic layout leaving a label over a disc or a link through an item on a hub with spokes          -> GLP7
//  - a large graph's discs drawn over one another at the fit, or one made under 8 pixels across             -> GLP8, GLP9 (GQ6 on the page)
//  - two discs left over one another at the fit where their size alone cannot part them                      -> GLP10 (GQ6 on the page)
import { describe, expect, it } from "vitest";

import { discsApart, linkNudges, spacingMoves } from "../../modules/graph/liveLabelSpacing.js";
import type { SpacedItem } from "../../modules/graph/liveLabelSpacing.js";
import { chooseLabels } from "../../modules/graph/liveLabelThinning.js";
import type { Box, LabelCandidate } from "../../modules/graph/liveLabelThinning.js";
import { DISC_LEAST_PX, discCaps } from "../../modules/graph/liveLook.js";
import { organicPlace } from "../../modules/graph/liveOrganic.js";
import { chipSpot } from "../../modules/graph/liveRegions.js";

const LABEL_PX = 12;
/** A label's box as `drawnBoxes` gives it: from the disc's edge, `width` the text's measured width plus 3. */
const labelAt = (x: number, y: number, radius: number, width: number): Box => ({ l: x + radius, t: y - LABEL_PX / 2, r: x + radius + width, b: y + LABEL_PX / 2 });
const overlap = (a: Box, b: Box): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const room: Box = { l: 0, t: 0, r: 900, b: 600 };

describe("group labels in the clearance checks (part 1)", () => {
  // A community's chip as the page places it: 6 in from its boundary's left and 5 down from its top, "▾ Vance, Callum and 5 · 6" in 12px.
  const chip: Box = { l: 206, t: 105, r: 356, b: 124 };

  it("GLP1: a thinned graph draws no item's label under a chip, and still names a chosen item under one", () => {
    const candidates: LabelCandidate[] = [
      { id: "under", box: labelAt(220, 116, 10, 90), links: 9 },
      { id: "clear", box: labelAt(220, 300, 10, 90), links: 1 },
      { id: "me", box: labelAt(330, 112, 10, 60), links: 0 },
    ];
    const shown = chooseLabels(candidates, new Set(["me"]), new Set(), new Set(), room, [chip]);
    expect(shown.has("under"), "a label under the chip is not drawn").toBe(false);
    expect(shown.has("clear")).toBe(true);
    expect(shown.has("me"), "the chosen item is always named").toBe(true);
    // Without the chip the same label is drawn: it is the chip, not the room or another label, that leaves it out.
    expect(chooseLabels(candidates, new Set(["me"]), new Set(), new Set(), room).has("under")).toBe(true);
  });

  it("GLP2: a chip over a drawn label moves to the first clear spot on its boundary, keeps a clear spot, and stays first where none is clear", () => {
    // The spots `mountRegions` tries for a boundary from 200,100 to 500,300 and a chip of 150 by 19: inside top left, top right, foot left,
    // foot right, then outside above and below.
    const size = { w: 150, h: 19 };
    const spots = [
      { x: 206, y: 105 },
      { x: 344, y: 105 },
      { x: 206, y: 276 },
      { x: 344, y: 276 },
      { x: 206, y: 81 },
      { x: 206, y: 302 },
    ];
    const label = labelAt(220, 112, 10, 90);
    expect(chipSpot(spots, size, [label], 0)).not.toBe(0);
    const moved = spots[chipSpot(spots, size, [label], 0)]!;
    expect(overlap({ l: moved.x, t: moved.y, r: moved.x + size.w, b: moved.y + size.h }, label)).toBe(false);
    // Clear where it is: it stays (no jump to an earlier spot that has since come clear).
    expect(chipSpot(spots, size, [labelAt(400, 280, 10, 60)], 1)).toBe(1);
    expect(chipSpot(spots, size, [], undefined)).toBe(0);
    // Nowhere clear: the first spot.
    const everywhere: Box = { l: 0, t: 0, r: 900, b: 600 };
    expect(chipSpot(spots, size, [everywhere], 3)).toBe(0);
    // Nowhere clear, but the boundary's top is under two labels and its foot under one: the first spot at the foot.
    expect(chipSpot(spots, size, [everywhere, { l: 0, t: 0, r: 900, b: 200 }], undefined)).toBe(2);
  });

  it("GLP3: the first drawing's spacing moves a label off a group label as well as off another label", () => {
    const items: SpacedItem[] = [{ id: "a", x: 220, y: 116, radius: 10, label: labelAt(220, 116, 10, 90) }];
    const moves = spacingMoves(items, [chip], 4);
    const m = moves.get("a");
    expect(m, "the item under the chip is moved").toBeDefined();
    const after = labelAt(220 + m!.dx, 116 + m!.dy, 10, 90);
    expect(overlap(after, chip)).toBe(false);
    expect(spacingMoves(items, [], 4).size).toBe(0);
  });
});

describe("discs as obstacles, sideways moves and links off items (part 2)", () => {
  it("GLP4: the first drawing's spacing moves a label off another item's disc, sideways where that is the shorter move", () => {
    // `a`'s label runs 90 pixels right from its disc's edge; `b`'s disc, radius 12, sits just inside the label's right end, level with it.
    const a: SpacedItem = { id: "a", x: 100, y: 200, radius: 10, label: labelAt(100, 200, 10, 90) };
    const b = { id: "b", x: 205, y: 200, radius: 12 };
    const moves = spacingMoves([a], [], 4, [a, b]);
    const m = moves.get("a");
    expect(m, "the label's own item is moved").toBeDefined();
    expect(Math.abs(m!.dx), "sideways: 11 pixels left beats 22 up or down").toBeGreaterThan(0);
    expect(m!.dy).toBe(0);
    const after = labelAt(100 + m!.dx, 200 + m!.dy, 10, 90);
    const nx = Math.max(after.l, Math.min(b.x, after.r));
    const ny = Math.max(after.t, Math.min(b.y, after.b));
    expect(Math.hypot(b.x - nx, b.y - ny)).toBeGreaterThanOrEqual(b.radius);
    // Its own disc is never an obstacle to it.
    expect(spacingMoves([a], [], 4, [a]).size).toBe(0);
  });

  it("GLP5: two labels overlapping end to end are moved apart sideways, side by side up and down", () => {
    // The label rule alone (no discs given): `right`'s label starts 5 pixels inside `left`'s end, a pixel lower, so 4.5 sideways beats 7.5
    // up and down.
    const left: SpacedItem = { id: "l", x: 100, y: 200, radius: 10, label: labelAt(100, 200, 10, 90) };
    const right: SpacedItem = { id: "r", x: 185, y: 201, radius: 10, label: labelAt(185, 201, 10, 90) };
    const sideways = spacingMoves([left, right], [], 4, []);
    expect(sideways.get("l")!.dx).toBeLessThan(0);
    expect(sideways.get("r")!.dx).toBeGreaterThan(0);
    expect(sideways.get("l")!.dy).toBe(0);
    const under: SpacedItem = { id: "u", x: 100, y: 205, radius: 10, label: labelAt(100, 205, 10, 90) };
    const upDown = spacingMoves([left, under], [], 4, []);
    expect(upDown.get("l")!.dy).toBeLessThan(0);
    expect(upDown.get("u")!.dy).toBeGreaterThan(0);
  });

  it("GLP6: an item a link passes through, where it is neither end, is nudged off the link at a right angle", () => {
    const discs = [
      { id: "a", x: 0, y: 0, radius: 10 },
      { id: "b", x: 300, y: 0, radius: 10 },
      { id: "c", x: 150, y: 3, radius: 10 },
    ];
    const nudges = linkNudges(discs, [["a", "b"]], 4);
    expect([...nudges.keys()]).toEqual(["c"]);
    const m = nudges.get("c")!;
    expect(m.dx).toBeCloseTo(0, 6);
    expect(3 + m.dy).toBeGreaterThanOrEqual(10);
    // The ends of a link are never nudged off it, nor an item clear of it.
    expect(linkNudges([discs[0]!, discs[1]!, { id: "far", x: 150, y: 40, radius: 10 }], [["a", "b"]], 4).size).toBe(0);
  });

  it("GLP7: the organic layout keeps every label off other items' discs and no link through an item, on a hub with spokes and a chain", () => {
    // The shape of Fenwick Moor's set: one hub with twenty spokes, a short chain off one spoke, the names the page writes, the discs it draws.
    const ids = Array.from({ length: 22 }, (_, i) => `n${i}`);
    const nodes = ids.map((id, i) => ({ id, label: i === 0 ? "Vance, Callum" : `Item ${i} of the case`, x: Math.cos(i) * 50, y: Math.sin(i) * 50, radius: i === 0 ? 22 : 10 }));
    const edges: [string, string][] = [...ids.slice(1, 20).map((id) => ["n0", id] as [string, string]), ["n5", "n20"], ["n20", "n21"]];
    const placed = organicPlace(nodes, edges, { width: 900, height: 560 })!;
    const at = (id: string) => placed.get(id)!;
    const radius = (id: string) => nodes.find((n) => n.id === id)!.radius;
    let labelOnDisc = 0;
    for (const n of nodes) {
      const box = labelAt(at(n.id).x, at(n.id).y, n.radius, 6.4 * n.label.length + 4);
      for (const o of nodes) {
        if (o.id === n.id) continue;
        const nx = Math.max(box.l, Math.min(at(o.id).x, box.r));
        const ny = Math.max(box.t, Math.min(at(o.id).y, box.b));
        if (Math.hypot(at(o.id).x - nx, at(o.id).y - ny) < o.radius) labelOnDisc++;
      }
    }
    let through = 0;
    for (const [s, t] of edges) {
      for (const n of nodes) {
        if (n.id === s || n.id === t) continue;
        const a = at(s);
        const b = at(t);
        const c = at(n.id);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(c.x - (a.x + k * dx), c.y - (a.y + k * dy)) < radius(n.id)) through++;
      }
    }
    expect(labelOnDisc, "labels over another item's disc").toBe(0);
    expect(through, "links through an item that is neither end").toBe(0);
  });
});

describe("the disc-size cap on large graphs (part 3)", () => {
  const pairsOver = (discs: readonly { x: number; y: number; radius: number }[], factor: (i: number) => number): number => {
    let n = 0;
    for (let i = 0; i < discs.length; i++)
      for (let k = i + 1; k < discs.length; k++)
        if (Math.hypot(discs[i]!.x - discs[k]!.x, discs[i]!.y - discs[k]!.y) < discs[i]!.radius * factor(i) + discs[k]!.radius * factor(k)) n++;
    return n;
  };

  it("GLP8: discs drawn over one another at the fit are made smaller until none overlaps, a hub still the largest, none under 8 pixels across", () => {
    // A hub of radius 30 and a ring of eight leaves of radius 20, 40 pixels out: every leaf over the hub and over its neighbours.
    const discs = [{ id: "hub", x: 300, y: 300, radius: 30 }, ...Array.from({ length: 8 }, (_, i) => ({ id: `leaf${i}`, x: 300 + 40 * Math.cos((i * Math.PI) / 4), y: 300 + 40 * Math.sin((i * Math.PI) / 4), radius: 20 }))];
    expect(pairsOver(discs, () => 1)).toBeGreaterThan(0);
    const { factors, overlaps } = discCaps(discs);
    expect(overlaps).toBe(0);
    expect(pairsOver(discs, (i) => factors.get(discs[i]!.id)!)).toBe(0);
    for (const d of discs) {
      const f = factors.get(d.id)!;
      expect(f).toBeLessThanOrEqual(1);
      expect(2 * d.radius * f).toBeGreaterThanOrEqual(DISC_LEAST_PX);
    }
    expect(30 * factors.get("hub")!).toBeGreaterThanOrEqual(20 * factors.get("leaf0")!);
  });

  it("GLP9: discs already clear are kept as they are, and two items nearer than 8 pixels keep discs 8 across and are said to overlap", () => {
    const clear = [
      { id: "a", x: 0, y: 0, radius: 10 },
      { id: "b", x: 100, y: 0, radius: 10 },
      { id: "c", x: 0, y: 100, radius: 22 },
    ];
    const kept = discCaps(clear);
    expect([...kept.factors.values()]).toEqual([1, 1, 1]);
    expect(kept.overlaps).toBe(0);
    const near = discCaps([
      { id: "a", x: 0, y: 0, radius: 20 },
      { id: "b", x: 5, y: 0, radius: 20 },
    ]);
    expect(20 * near.factors.get("a")!).toBeCloseTo(DISC_LEAST_PX / 2, 6);
    expect(near.overlaps).toBe(1);
  });

  it("GLP10: discs still drawn over one another once capped are pushed apart along the line between them, each half the overlap; clear ones are not", () => {
    const discs = [
      { id: "a", x: 100, y: 100, radius: 4 },
      { id: "b", x: 104, y: 100, radius: 4 },
      { id: "far", x: 200, y: 100, radius: 4 },
      { id: "c", x: 300, y: 300, radius: 4 },
      { id: "d", x: 300, y: 300, radius: 4 },
    ];
    const { moves, overlaps } = discsApart(discs, 1);
    expect(overlaps).toBe(2);
    expect(moves.has("far")).toBe(false);
    const a = moves.get("a")!;
    const b = moves.get("b")!;
    expect(a.dx).toBeCloseTo(-2.5, 6);
    expect(b.dx).toBeCloseTo(2.5, 6);
    expect(a.dy).toBeCloseTo(0, 6);
    // After the moves the two are 9 apart: clear by the gap.
    expect(104 + b.dx - (100 + a.dx)).toBeCloseTo(9, 6);
    // Two at one middle are parted sideways.
    expect(Math.abs(moves.get("c")!.dx) + Math.abs(moves.get("d")!.dx)).toBeGreaterThan(0);
    expect(discsApart([discs[0]!, discs[2]!], 1).moves.size).toBe(0);
  });
});
