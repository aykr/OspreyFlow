/**
 * Hand-off sol 008 (sweep, 13 December 2026): the Wing F phones board opened with one item of twelve in view, and after Tidy its boxes touched.
 * The two layouts below are the shapes the real board has on `sweep`, not the harness's own: the demo seed (`scripts/pid_examples.py`, `board()`)
 * posts each drawn item at x 120 + 180 i, y 120 + 160 j (pixels, where the Conduit keeps fractions, so every one is kept at the board's far corner),
 * and Tidy is `arrangeBoard("tidy", 12, …)` as stored.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an item off the surface, or items standing on each other, when a board opens                    -> BO1, BO2
 *  - two boxes touching or a link joining two items at one place after Tidy, for 12 to 24 items     -> BO3
 */
import { describe, expect, it } from "vitest";

import { arrangeBoard } from "../../server/views/boardArrange.js";
import { boardPicture, type BoardPicture, type PictureNode } from "../../server/views/boardPicture.js";

const NAMES = [
  "Ryan Vance", "R. Vance (alias)", "07700 900 417", "Handset found in Wing F", "Second SIM in the handset", "Jay (visitor)",
  "Kieran Thackwray", "Harwood Grange", "Upcroft Court", "Wing F", "Visiting room", "Landing 2",
];
const nodes = (n: number): PictureNode[] => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: NAMES[i % NAMES.length] ?? "", drawn: i % 2 === 0, type: "Person" }));

function picture(value: BoardPicture | undefined): Extract<BoardPicture, { kind: "picture" }> {
  if (value === undefined || value.kind !== "picture") throw new Error("no picture");
  return value;
}

/** What the seed stores for twelve items: pixel values, which the picture keeps at the board's far corner. */
const seeded = (n: number): Record<string, { x: number; y: number }> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`n${i}`, { x: 120 + 180 * (i % 4), y: 120 + 160 * Math.floor(i / 4) }]));

const tidied = (n: number): Record<string, { x: number; y: number }> =>
  Object.fromEntries(arrangeBoard("tidy", nodes(n).map((m) => ({ type: m.type ?? "" })) as never, [], 0).map((p, i) => [`n${i}`, p]));

function touching(p: Extract<BoardPicture, { kind: "picture" }>, gap: number): string[] {
  const found: string[] = [];
  p.items.forEach((a, i) =>
    p.items.forEach((b, k) => {
      if (k <= i) return;
      const free = Math.max(Math.abs(a.x - b.x) - p.box.width, Math.abs(a.y - b.y) - p.box.height);
      if (free < gap) found.push(`${a.label} and ${b.label}: ${Math.round(free)} apart`);
    }),
  );
  return found;
}

describe("a board as it opens (hand-off 008)", () => {
  it("BO1: the seeded Wing F layout opens with every item inside the surface, none on another", () => {
    const p = picture(boardPicture(nodes(12), [], seeded(11)));
    for (const i of p.items) {
      expect(i.left).toBeGreaterThanOrEqual(0);
      expect(i.left + p.box.width).toBeLessThanOrEqual(p.width);
      expect(i.top).toBeGreaterThanOrEqual(0);
      expect(i.top + p.box.height).toBeLessThanOrEqual(p.height);
    }
    expect(touching(p, 8)).toEqual([]);
  });

  it("BO2: a stored layout of 12 items, one with no place, is drawn whole", () => {
    const p = picture(boardPicture(nodes(12), [{ source: "n0", target: "n1", drawn: true }], seeded(12)));
    expect(new Set(p.items.map((i) => `${i.x},${i.y}`)).size).toBe(12);
    expect(p.lines).toHaveLength(1);
  });

  it.each([[12, 24], [18, 24], [24, 16]])("BO3: Tidy leaves room between %i boxes (at least %i clear)", (n, gap) => {
    const p = picture(boardPicture(nodes(n), [], tidied(n)));
    expect(touching(p, gap)).toEqual([]);
  });

  it("BO4: a name of twenty characters is written whole on its box", () => {
    const p = picture(boardPicture([{ id: "a", label: "Handset found in Win", drawn: true, type: "Device" }], [], {}));
    expect(p.items[0]?.label).toBe("Handset found in Win");
  });
});

// 0.7.6 items 7.8, 8.26 and 8.35 (the board: boxes touching, names cut): a stored layout whose items overlap, short of being piled on one
// place (hand-off 008's case), drew one box over another, hiding both names. Now each item that would touch one already drawn is drawn at
// the nearest free place to its right, then the rows below; an item clear of the others keeps its own place, and nothing is written.
describe("no box drawn over another (0.7.6 items 7.8, 8.26, 8.35)", () => {
  it("BO7.8: two stored places that overlap are drawn apart; a third, clear of both, keeps its own place", () => {
    // Places are kept as fractions of the board (slice GG4e2): these two overlap by most of a box, short of being piled on one place.
    const layout = { n0: { x: 0.2, y: 0.2 }, n1: { x: 0.25, y: 0.22 }, n2: { x: 0.8, y: 0.8 } };
    const drawn = picture(boardPicture(nodes(3), [], layout));
    expect(touching(drawn, 8)).toEqual([]);
    const alone = picture(boardPicture(nodes(1).map((n) => ({ ...n, id: "n2" })), [], { n2: layout.n2 }));
    const third = drawn.items[2];
    expect([third?.x, third?.y]).toEqual([alone.items[0]?.x, alone.items[0]?.y]);
    // The first item stored keeps its place too.
    const first = picture(boardPicture(nodes(1), [], { n0: layout.n0 }));
    expect([drawn.items[0]?.x, drawn.items[0]?.y]).toEqual([first.items[0]?.x, first.items[0]?.y]);
  });
});
