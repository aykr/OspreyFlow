/**
 * The Domain model diagram's layout (0.7.5; hand-off 002, owner's look at `sweep` of 13 December 2026; ADR-140 Amendment 29 decision 2,
 * ADR-155 decision 6 and its Amendment 1). Each check fails if the picture is wrong in the way its name says (rules 12 and 15: each is shown
 * red against the layout that drew one tall column with labels piled on each other, on the two seeded models, never on a convenient
 * hand-made one: the fixture is the deployment's own default ontology, and its NIEM pack for the prison dataset).
 *
 *  - a label's box meeting another label's, or a type's box                                          -> LL1, LL2
 *  - two lines between one pair of types, each with its own label                                    -> LL3
 *  - two self-loops of a type in one place, or a loop label on another's                              -> LL4
 *  - an edge of the picture cut off by the view box                                                   -> LL5
 *  - the organised layout one tall column, or not left to right in layers                             -> LL6
 *
 * And the owner's UX-3 (16 December 2026, "Dense: stacked link labels, loops on boxes, many crossing lines; Alert and SimCard float
 * unlinked. Wanted: readable at a glance"; 0.7.6 UX05), on the two seeded models and a synthetic dense one (`model-diagram-dense.json`,
 * eighteen types and thirty-eight links, made up), each shown red on the 0.7.5 layout:
 *
 *  - LL1, LL3, LL5, LL7 and LL8 on the dense model too; a label meeting the group of types with no link       -> LL9
 *  - a link from a type to itself drawn as a loop on the box, not a named row inside it                      -> LL10
 *  - more lines crossing than the 0.7.5 layout drew, or as many on the dense model                           -> LL11
 *  - a type with no link scattered among the linked, not gathered in one labelled group                      -> LL12
 *  - the diagram opening under 80% (Amendment 1) or under D-193's floor, or over 100%                         -> LL13
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { floorPercent } from "../../modules/canvas-camera.js";
import { openingPercent } from "../../modules/svg-zoom.js";
import { NODE_H, NODE_W, diagramOf } from "../../server/views/modelDiagram.js";
import type { Diagram, DiagramEdge, DiagramInput } from "../../server/views/modelDiagram.js";

const HERE = dirname(fileURLToPath(import.meta.url));
/** The deployment's default ontology, and with its NIEM pack: what the gazetteer's and the prison dataset's models draw (a derived copy
 * of `packages/ontology/default.yaml` and `packs/niem.yaml`, links expanded as `diagramInput` expands them). */
const SEEDED = JSON.parse(readFileSync(join(HERE, "../fixtures/model-diagram-seeded.json"), "utf8")) as Record<"gazetteer" | "pid", DiagramInput>;
/** A synthetic dense model (made up; the 0.7.5 layout drew it with 84 crossings by kind): every class, links to themselves, two types
 * with no link. */
const DENSE = (JSON.parse(readFileSync(join(HERE, "../fixtures/model-diagram-dense.json"), "utf8")) as { dense: DiagramInput }).dense;
const MODELS = { ...SEEDED, dense: DENSE };

/** A label's box as the browser draws it: 12 px type, about 7.6 px a capital, a 14 px line, `anchor` as the label says it. */
const CHAR = 8.2;
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  what: string;
}
function labelBox(e: DiagramEdge): Box {
  const w = e.label.length * CHAR;
  const x0 = e.anchor === "end" ? e.lx - w : e.anchor === "start" ? e.lx : e.lx - w / 2;
  return { x0, y0: e.ly - 11, x1: x0 + w, y1: e.ly + 3, what: `label ${e.label}` };
}
/** A type's box as drawn: its own width and height where it has them (a box grows to hold its links to itself, UX05). */
const sizeOf = (n: Diagram["nodes"][number]): { w: number; h: number } => {
  const own = n as { w?: number; h?: number };
  return { w: own.w ?? NODE_W, h: own.h ?? NODE_H };
};
const nodeBox = (d: Diagram): Box[] => d.nodes.map((n) => ({ x0: n.x, y0: n.y, x1: n.x + sizeOf(n).w, y1: n.y + sizeOf(n).h, what: `type ${n.name}` }));
const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** A line's segments as drawn: its `points` where it is not straight (a bracket, UX05), else its two ends. */
const route = (e: DiagramEdge): [number, number, number, number][] => {
  const pts = ((e as { points?: string }).points ?? "").trim();
  if (pts === "") return [[e.x1, e.y1, e.x2, e.y2]];
  const xy = pts.split(/\s+/).map((p) => p.split(",").map(Number) as [number, number]);
  return xy.slice(1).map((q, i) => [(xy[i] as [number, number])[0], (xy[i] as [number, number])[1], q[0], q[1]]);
};

const LAYOUTS = [true, false] as const;
const CASES = (["gazetteer", "pid", "dense"] as const).flatMap((m) => LAYOUTS.map((organised) => ({ m, organised, name: `${m}, ${organised ? "organised" : "by kind"}` })));

describe("the Domain model diagram's layout", () => {
  for (const c of CASES) {
    it(`LL1: no two label boxes meet, and none sits on a type (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised);
      const labels = d.edges.map(labelBox);
      const clashes: string[] = [];
      labels.forEach((a, i) => {
        for (const b of labels.slice(i + 1)) if (meets(a, b)) clashes.push(`${a.what} / ${b.what}`);
        // A link from a type to itself is a row inside its own box (UX05, LL10): only another type's box counts against it.
        const own = d.edges[i]?.loop === true ? `type ${d.edges[i]?.pair}` : "";
        for (const n of nodeBox(d)) if (n.what !== own && meets(a, n)) clashes.push(`${a.what} / ${n.what}`);
      });
      expect(clashes).toEqual([]);
    });
  }

  it("LL2: the check finds a pile of labels when there is one (the planted fault takes the shape the page draws)", () => {
    const d = diagramOf(MODELS.pid, true);
    const piled: DiagramEdge[] = d.edges.map((e) => ({ ...e, lx: 0, ly: 0, anchor: "middle" as const }));
    const labels = piled.map(labelBox);
    expect(labels.some((a, i) => labels.slice(i + 1).some((b) => meets(a, b)))).toBe(true);
  });

  for (const c of CASES) {
    it(`LL3: one line between two types, whatever links join them, its label listing every name (${c.name})`, () => {
      const input = MODELS[c.m];
      const d = diagramOf(input, c.organised);
      const lines = d.edges.filter((e) => !e.loop);
      const pairs = lines.map((e) => e.pair);
      expect(new Set(pairs).size).toBe(pairs.length);
      const joined = new Map<string, Set<string>>();
      for (const l of input.links) {
        if (l.from === l.to) continue;
        const k = [l.from, l.to].sort().join("|");
        joined.set(k, (joined.get(k) ?? new Set()).add(l.name));
      }
      for (const e of lines) {
        const names = [...(joined.get(e.pair) ?? [])].sort();
        expect(e.names, e.pair).toEqual(names);
        // The label names them all, or says how many; the title (hover) and the text alternative hold every one.
        expect(e.names.every((n) => e.label.includes(n)) || e.label.endsWith(`×${names.length}`), e.pair).toBe(true);
        for (const n of names) expect(e.title, e.pair).toContain(n);
      }
    });
  }

  it("LL4: each link from a type to itself has its own place at the type (since UX05 its own row in the box), clear of the others", () => {
    const d = diagramOf(MODELS.pid, true);
    const loops = d.edges.filter((e) => e.loop);
    expect(loops.length).toBeGreaterThan(3);
    expect(new Set(loops.map((e) => `${e.pair}|${e.lx}|${e.ly}`)).size).toBe(loops.length);
    const byType = new Map<string, DiagramEdge[]>();
    for (const e of loops) byType.set(e.pair, [...(byType.get(e.pair) ?? []), e]);
    for (const [, same] of byType) expect(new Set(same.map((e) => `${e.lx}|${e.ly}`)).size).toBe(same.length);
  });

  for (const c of CASES) {
    it(`LL5: nothing is cut off by the picture's edges (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised);
      const [ox, oy, w, h] = [d.originX, d.originY, d.width, d.height];
      expect([ox, oy, w, h].every((n) => Number.isFinite(n))).toBe(true);
      const inside = (b: Box): boolean => b.x0 >= ox && b.y0 >= oy && b.x1 <= ox + w && b.y1 <= oy + h;
      const out = [...nodeBox(d), ...d.edges.map(labelBox)].filter((b) => !inside(b)).map((b) => b.what);
      expect(out).toEqual([]);
      // A loop's own path too: every number pair of it.
      for (const e of d.edges.filter((x) => x.loop)) {
        const pts = [...e.path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
        for (const [px, py] of pts) expect(px >= ox && px <= ox + w && py >= oy && py <= oy + h, `${e.label} ${px},${py}`).toBe(true);
      }
    });
  }

  /** The foreign lines a label's box is crossed by: a segment of another edge meeting the box (the label's own line may run under it). */
  // A row of a type's links to itself is inside the type's box, and every box is drawn over the lines (DP7), so no line shows across a row:
  // the rows are held by LL10 and LL1, the lines' labels here.
  const crossings = (d: Diagram): { label: string; lines: number }[] =>
    d.edges.filter((e) => !e.loop).map((e) => {
      const b = labelBox(e);
      const hit = (l: DiagramEdge): boolean => {
        if (l === e || l.loop) return false;
        // Each segment of the line as drawn against the box: sampled every 2 px, which is finer than a label is high.
        return route(l).some(([x1, y1, x2, y2]) => {
          const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
          for (let k = 0; k <= n; k += 1) {
            const x = x1 + ((x2 - x1) * k) / n;
            const y = y1 + ((y2 - y1) * k) / n;
            if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
          }
          return false;
        });
      };
      return { label: e.label, lines: d.edges.filter(hit).length };
    });

  for (const c of CASES) {
    it(`LL7: no label sits on a line that is not its own, on the seeded models as the prison dataset has them (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised);
      const over = crossings(d)
        .filter((x) => x.lines > 0)
        .map((x) => `${x.label} x${x.lines}`);
      expect(over).toEqual([]);
    });
  }

  for (const c of CASES) {
    it(`LL8: a label stays near its own line, so it can be read as that line's (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised);
      const far = d.edges
        .filter((e) => !e.loop)
        .map((e) => {
          const b = labelBox(e);
          const cx = (b.x0 + b.x1) / 2;
          const cy = (b.y0 + b.y1) / 2;
          // The nearest point of the line as drawn (a bracket's three segments, or the one).
          const away = Math.min(
            ...route(e).map(([x1, y1, x2, y2]) => {
              const dx = x2 - x1;
              const dy = y2 - y1;
              const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / (dx * dx + dy * dy || 1)));
              return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy));
            }),
          );
          return { label: e.label, away: Math.round(away) };
        })
        .filter((x) => x.away > 150);
      expect(far).toEqual([]);
    });
  }

  it("LL6: the organised layout is layers left to right, none a tall column, and wide enough to scroll sideways", () => {
    for (const m of ["gazetteer", "pid", "dense"] as const) {
      const d = diagramOf(MODELS[m], true) as Diagram & { group?: { y: number } | null };
      const columns = new Map<number, number>();
      // The types with no link are a row of their own under the layers (LL12), not a layer.
      for (const n of d.nodes.filter((q) => d.group == null || q.y < d.group.y)) columns.set(n.x, (columns.get(n.x) ?? 0) + 1);
      expect(Math.max(...columns.values()), m).toBeLessThanOrEqual(6);
      const xs = [...columns.keys()].sort((a, b) => a - b);
      expect(xs.length, m).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < xs.length; i += 1) expect((xs[i] as number) - (xs[i - 1] as number), m).toBeGreaterThanOrEqual(270);
    }
  });

  // ------------------------------------------------------------------------------------------------ UX-3: readable at a glance (UX05)

  /** The words over the group of types with no link (proposed: v9 draws no such group). */
  const GROUP = "Not linked to anything yet";
  type Grouped = Diagram & { group?: { x: number; y: number; width: number; height: number; heading: string; hx: number; hy: number } | null };
  const linkedNames = (input: DiagramInput): Set<string> => new Set(input.links.flatMap((l) => [l.from, l.to]));

  for (const c of CASES) {
    it(`LL9: no label meets the group of types with no link or its heading, and the heading meets no type (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised) as Grouped;
      const g = d.group;
      expect(g, "the group is drawn").toBeTruthy();
      if (!g) return;
      const frame: Box = { x0: g.x, y0: g.y, x1: g.x + g.width, y1: g.y + g.height, what: "the group" };
      expect(d.edges.map(labelBox).filter((b) => meets(b, frame)).map((b) => b.what)).toEqual([]);
      const heading: Box = { x0: g.hx, y0: g.hy - 11, x1: g.hx + g.heading.length * CHAR, y1: g.hy + 3, what: "heading" };
      expect(heading.x0 >= frame.x0 && heading.x1 <= frame.x1 && heading.y0 >= frame.y0 && heading.y1 <= frame.y1, "the heading is in the frame").toBe(true);
      expect(nodeBox(d).filter((n) => meets(n, heading)).map((n) => n.what)).toEqual([]);
    });
  }

  for (const c of CASES) {
    it(`LL10: a link from a type to itself is a named row inside the type's box, under its name, never a loop on it (${c.name})`, () => {
      const input = MODELS[c.m];
      const d = diagramOf(input, c.organised);
      const selves = new Set(input.links.filter((l) => l.from === l.to).map((l) => `${l.from}|${l.name}`));
      const rows = d.edges.filter((e) => e.loop);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.map((e) => `${e.pair}|${e.name}`).sort()).toEqual([...selves].sort());
      const boxes = new Map(nodeBox(d).map((b) => [b.what, b]));
      for (const e of rows) {
        expect(e.path, `${e.name} is drawn as a loop`).toBe("");
        const own = boxes.get(`type ${e.pair}`) as Box;
        const b = labelBox(e);
        expect(b.x0 >= own.x0 && b.x1 <= own.x1 && b.y0 >= own.y0 + NODE_H - 4 && b.y1 <= own.y1, `${e.pair}: ${e.name} in its box`).toBe(true);
      }
    });
  }

  /** Two straight lines cross where each one's ends are on either side of the other; lines that share a type never count. */
  const crossed = (d: Diagram): number => {
    const lines = d.edges.filter((e) => !e.loop);
    const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    let n = 0;
    lines.forEach((p, i) => {
      for (const q of lines.slice(i + 1)) {
        const ends = new Set(p.pair.split("|"));
        if (q.pair.split("|").some((t) => ends.has(t))) continue;
        // Each segment of one as drawn against each of the other's (a bracket is three).
        for (const [px1, py1, px2, py2] of route(p)) {
          for (const [qx1, qy1, qx2, qy2] of route(q)) {
            const a = side(qx1, qy1, qx2, qy2, px1, py1) * side(qx1, qy1, qx2, qy2, px2, py2);
            const b = side(px1, py1, px2, py2, qx1, qy1) * side(px1, py1, px2, py2, qx2, qy2);
            if (a < 0 && b < 0) n += 1;
          }
        }
      }
    });
    return n;
  };
  /** What the 0.7.5 layout drew, counted by `crossed` (19 December 2026, on 50eb68146, before UX05). */
  const BEFORE: Record<string, number> = {
    "gazetteer, organised": 8, "gazetteer, by kind": 16, "pid, organised": 40, "pid, by kind": 47, "dense, organised": 27, "dense, by kind": 84,
  };

  it("LL11 (the count finds what it counts): two lines planted across each other are one crossing; two that meet at a type are none", () => {
    const at = (pair: string, x1: number, y1: number, x2: number, y2: number): DiagramEdge =>
      ({ label: "x", name: "x", names: ["x"], title: "x", pair, both: false, fresh: false, loop: false, x1, y1, x2, y2, lx: 0, ly: 0, anchor: "middle", path: "", points: "" });
    const d = diagramOf(MODELS.gazetteer, true);
    expect(crossed({ ...d, edges: [at("a|b", 0, 0, 100, 100), at("c|d", 0, 100, 100, 0)] })).toBe(1);
    expect(crossed({ ...d, edges: [at("a|b", 0, 0, 100, 100), at("a|d", 0, 100, 100, 0)] })).toBe(0);
  });

  for (const c of CASES) {
    it(`LL11: no more lines cross than the 0.7.5 layout drew, and fewer on the dense model (${c.name})`, () => {
      const n = crossed(diagramOf(MODELS[c.m], c.organised));
      expect(n, `${n} crossings`).toBeLessThanOrEqual(BEFORE[c.name] as number);
      if (c.m === "dense") expect(n, `${n} crossings`).toBeLessThan(BEFORE[c.name] as number);
    });
  }

  for (const c of CASES) {
    it(`LL12: the types with no link are gathered in one group headed "${GROUP}", below the rest, in one row (${c.name})`, () => {
      const input = MODELS[c.m];
      const d = diagramOf(input, c.organised) as Grouped;
      const linked = linkedNames(input);
      const alone = input.entities.filter((e) => !linked.has(e.name)).map((e) => e.name).sort();
      expect(alone.length, "the fixture has types with no link").toBeGreaterThan(0);
      const g = d.group;
      expect(g?.heading).toBe(GROUP);
      if (!g) return;
      const inside = (n: Box): boolean => n.x0 >= g.x && n.x1 <= g.x + g.width && n.y0 >= g.y && n.y1 <= g.y + g.height;
      const boxes = nodeBox(d);
      expect(boxes.filter(inside).map((b) => b.what.slice(5)).sort(), "in the group: the types with no link, and only those").toEqual(alone);
      const rest = boxes.filter((b) => !inside(b));
      expect(Math.max(...rest.map((b) => b.y1)), "the group is below every linked type").toBeLessThan(g.y);
      expect(new Set(boxes.filter(inside).map((b) => b.y0)).size, "one row").toBe(1);
      expect(d.edges.filter((e) => !e.loop && Math.max(e.y1, e.y2) > g.y).map((e) => e.label), "no line reaches into the group").toEqual([]);
    });
  }

  it("LL12: a model none of whose types has a link draws no group (there is nothing to set them apart from)", () => {
    const d = diagramOf({ entities: [{ name: "Alert", cls: "Event", fresh: false }, { name: "SimCard", cls: "Object", fresh: false }], links: [] }, false) as Grouped;
    expect(d.group ?? null).toBeNull();
    expect(d.nodes).toHaveLength(2);
  });

  it("LL13: the diagram opens at the larger of 80% (Amendment 1) and D-193's floor, fitted to the box's width between, never over 100%", () => {
    // Each drawn model in a box 900 wide and in one 1400 wide, the room as tall as the drawing (the page's box grows) and limited (full screen).
    for (const c of CASES) {
      const d = diagramOf(MODELS[c.m], c.organised);
      const natural = { width: d.width, height: d.height };
      for (const room of [{ width: 900, height: Infinity }, { width: 1400, height: Infinity }, { width: 1400, height: 500 }, { width: 600, height: 300 }]) {
        const opened = openingPercent(natural, room);
        const floor = floorPercent(natural, room);
        const fitted = Math.min(100, (room.width / natural.width) * 100);
        expect(opened, `${c.name} in ${room.width}`).toBeGreaterThanOrEqual(80);
        expect(opened, `${c.name} in ${room.width}`).toBeGreaterThanOrEqual(floor);
        expect(opened, `${c.name} in ${room.width}`).toBeLessThanOrEqual(100);
        expect(opened, `${c.name} in ${room.width}`).toBe(Math.max(80, floor, fitted));
      }
    }
    // A drawing that fits whole at 90% (a floor over 80): it opens at 90%, not at the 80% the labels alone would allow.
    expect(openingPercent({ width: 1000, height: 400 }, { width: 900, height: 360 })).toBe(90);
    // A large drawing in a narrow box: 80%, and it scrolls (the floor is 50%).
    expect(openingPercent({ width: 4000, height: 1000 }, { width: 900, height: Infinity })).toBe(80);
  });
});
