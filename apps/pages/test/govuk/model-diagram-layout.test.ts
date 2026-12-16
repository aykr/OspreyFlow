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
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { NODE_H, NODE_W, diagramOf } from "../../server/views/modelDiagram.js";
import type { Diagram, DiagramEdge, DiagramInput } from "../../server/views/modelDiagram.js";

const HERE = dirname(fileURLToPath(import.meta.url));
/** The deployment's default ontology, and with its NIEM pack: what the gazetteer's and the prison dataset's models draw (a derived copy
 * of `packages/ontology/default.yaml` and `packs/niem.yaml`, links expanded as `diagramInput` expands them). */
const MODELS = JSON.parse(readFileSync(join(HERE, "../fixtures/model-diagram-seeded.json"), "utf8")) as Record<"gazetteer" | "pid", DiagramInput>;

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
const nodeBox = (d: Diagram): Box[] => d.nodes.map((n) => ({ x0: n.x, y0: n.y, x1: n.x + NODE_W, y1: n.y + NODE_H, what: `type ${n.name}` }));
const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const LAYOUTS = [true, false] as const;
const CASES = (["gazetteer", "pid"] as const).flatMap((m) => LAYOUTS.map((organised) => ({ m, organised, name: `${m}, ${organised ? "organised" : "by kind"}` })));

describe("the Domain model diagram's layout", () => {
  for (const c of CASES) {
    it(`LL1: no two label boxes meet, and none sits on a type (${c.name})`, () => {
      const d = diagramOf(MODELS[c.m], c.organised);
      const labels = d.edges.map(labelBox);
      const clashes: string[] = [];
      labels.forEach((a, i) => {
        for (const b of labels.slice(i + 1)) if (meets(a, b)) clashes.push(`${a.what} / ${b.what}`);
        for (const n of nodeBox(d)) if (meets(a, n)) clashes.push(`${a.what} / ${n.what}`);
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

  it("LL4: each self-loop of a type has its own place around it, and its label is clear of the others", () => {
    const d = diagramOf(MODELS.pid, true);
    const loops = d.edges.filter((e) => e.loop);
    expect(loops.length).toBeGreaterThan(3);
    expect(new Set(loops.map((e) => e.path)).size).toBe(loops.length);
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
  const crossings = (d: Diagram): { label: string; lines: number }[] =>
    d.edges.map((e) => {
      const b = labelBox(e);
      const hit = (l: DiagramEdge): boolean => {
        if (l === e || l.loop) return false;
        // The segment against the box: sampled every 2 px along the line, which is finer than a label is high.
        const n = Math.max(2, Math.ceil(Math.hypot(l.x2 - l.x1, l.y2 - l.y1) / 2));
        for (let k = 0; k <= n; k += 1) {
          const x = l.x1 + ((l.x2 - l.x1) * k) / n;
          const y = l.y1 + ((l.y2 - l.y1) * k) / n;
          if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
        }
        return false;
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
          const dx = e.x2 - e.x1;
          const dy = e.y2 - e.y1;
          const t = Math.max(0, Math.min(1, ((cx - e.x1) * dx + (cy - e.y1) * dy) / (dx * dx + dy * dy)));
          return { label: e.label, away: Math.round(Math.hypot(cx - (e.x1 + t * dx), cy - (e.y1 + t * dy))) };
        })
        .filter((x) => x.away > 150);
      expect(far).toEqual([]);
    });
  }

  it("LL6: the organised layout is layers left to right, none a tall column, and wide enough to scroll sideways", () => {
    for (const m of ["gazetteer", "pid"] as const) {
      const d = diagramOf(MODELS[m], true);
      const columns = new Map<number, number>();
      for (const n of d.nodes) columns.set(n.x, (columns.get(n.x) ?? 0) + 1);
      expect(Math.max(...columns.values()), m).toBeLessThanOrEqual(6);
      const xs = [...columns.keys()].sort((a, b) => a - b);
      expect(xs.length, m).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < xs.length; i += 1) expect((xs[i] as number) - (xs[i - 1] as number), m).toBeGreaterThanOrEqual(270);
    }
  });
});
