// How the live graph's first drawing moves its items so their labels are drawn clear (PV-GRAPH; D-299, hand-off 103), with no DOM in it: the
// page measures each drawn item and its label's box under the fitted camera (`drawnBoxes`), asks these for the moves, makes them and measures
// again, a few rounds. All in the canvas's pixels (the organic layout's spreader, `liveOrganic.ts`, asks the same in its room's pixels). The
// pages' Vitest suite runs them as they are (`test/govuk/live-label-placement.test.ts`).
import type { Box } from "./liveLabelThinning.js";

/** A drawn item: its middle and its disc's radius. */
export interface Disc {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/** A drawn item with a label: its middle, its disc and its label's box, as the page measures them. */
export interface SpacedItem extends Disc {
  label: Box;
}

/** A move for an item, in the canvas's pixels. */
export interface Move {
  dx: number;
  dy: number;
}

const overlaps = (a: Box, b: Box): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

const add = (moves: Map<string, Move>, id: string, dx: number, dy: number): void => {
  const was = moves.get(id) ?? { dx: 0, dy: 0 };
  moves.set(id, { dx: was.dx + dx, dy: was.dy + dy });
};

/** Whether a box and a disc overlap: the box's nearest point to the disc's middle is inside it. */
export const boxOverDisc = (box: Box, disc: Disc): boolean => {
  const nx = Math.max(box.l, Math.min(disc.x, box.r));
  const ny = Math.max(box.t, Math.min(disc.y, box.b));
  return Math.hypot(disc.x - nx, disc.y - ny) < disc.radius;
};

/** The shortest of the four moves (up, down, left, right) that takes `box` clear of `other` (a box) by `gap`. */
const shortestOff = (box: Box, other: Box, gap: number): Move => {
  const options: Move[] = [
    { dx: 0, dy: other.b - box.t + gap },
    { dx: 0, dy: -(box.b - other.t + gap) },
    { dx: other.r - box.l + gap, dy: 0 },
    { dx: -(box.r - other.l + gap), dy: 0 },
  ];
  return options.reduce((best, m) => (Math.abs(m.dx) + Math.abs(m.dy) < Math.abs(best.dx) + Math.abs(best.dy) ? m : best));
};

/**
 * The moves that take the labels in `items` clear of one another, of `obstacles` (the group labels drawn on the canvas: a community's
 * chip, a bubble's name) and of every other item's disc in `discs` (D-299, hand-off 103, part 2), each kept `gap` pixels clear. Where two
 * labels overlap, their items are moved apart, each half the overlap and the gap, up and down or sideways, whichever is the shorter. Where a
 * label lies under an obstacle or another item's disc, its own item is moved off it, up, down or sideways, whichever is the shortest. An
 * empty map when nothing overlaps.
 */
export function spacingMoves(items: readonly SpacedItem[], obstacles: readonly Box[], gap: number, discs: readonly Disc[] = []): Map<string, Move> {
  const moves = new Map<string, Move>();
  for (let i = 0; i < items.length; i++) {
    for (let k = i + 1; k < items.length; k++) {
      const a = items[i] as SpacedItem;
      const b = items[k] as SpacedItem;
      if (!overlaps(a.label, b.label)) continue;
      const [upper, lower] = a.y <= b.y ? [a, b] : [b, a];
      const needY = (upper.label.b - lower.label.t + gap) / 2;
      const [left, right] = a.label.l <= b.label.l ? [a, b] : [b, a];
      const needX = (left.label.r - right.label.l + gap) / 2;
      if (needX < needY) {
        add(moves, left.id, -needX, 0);
        add(moves, right.id, needX, 0);
      } else {
        add(moves, upper.id, 0, -needY);
        add(moves, lower.id, 0, needY);
      }
    }
  }
  for (const item of items) {
    for (const obstacle of obstacles) {
      if (!overlaps(item.label, obstacle)) continue;
      const down = obstacle.b - item.label.t + gap;
      const up = item.label.b - obstacle.t + gap;
      add(moves, item.id, 0, down <= up ? down : -up);
    }
    for (const disc of discs) {
      if (disc.id === item.id || !boxOverDisc(item.label, disc)) continue;
      const m = shortestOff(item.label, { l: disc.x - disc.radius, t: disc.y - disc.radius, r: disc.x + disc.radius, b: disc.y + disc.radius }, gap);
      add(moves, item.id, m.dx, m.dy);
    }
  }
  return moves;
}

/** The distance from a point to a segment, and the segment's nearest point. */
const nearestOn = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): { d: number; x: number; y: number } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  const x = a.x + t * dx;
  const y = a.y + t * dy;
  return { d: Math.hypot(p.x - x, p.y - y), x, y };
};

/**
 * The nudges that take an item off a link drawn through its disc where it is neither end (D-299, hand-off 103, part 2): a short move at a
 * right angle to the link, out to the disc's edge and `gap` beyond it, on the side the item already lies (the link's left where it lies on
 * the line). An empty map when no link passes through an item.
 */
export function linkNudges(discs: readonly Disc[], links: readonly (readonly [string, string])[], gap: number): Map<string, Move> {
  const byId = new Map(discs.map((d) => [d.id, d]));
  const moves = new Map<string, Move>();
  for (const [s, t] of links) {
    const a = byId.get(s);
    const b = byId.get(t);
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    // The link's left-hand normal.
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    for (const c of discs) {
      if (c.id === s || c.id === t) continue;
      const near = nearestOn(c, a, b);
      if (near.d >= c.radius) continue;
      const side = (c.x - near.x) * nx + (c.y - near.y) * ny >= 0 ? 1 : -1;
      const push = c.radius + gap - near.d;
      add(moves, c.id, side * nx * push, side * ny * push);
    }
  }
  return moves;
}

/**
 * The moves that take discs drawn over one another apart (D-299, hand-off 103, part 3: where two items lie nearer at the fit than the least
 * disc lets them be drawn clear, `discCaps` cannot part them by size alone): each pair that overlaps is pushed apart along the line between
 * their middles, each half the overlap and `gap` (sideways where the two share a middle). `overlaps`: the pairs that overlapped. An empty
 * map when none does.
 */
export function discsApart(discs: readonly Disc[], gap: number): { moves: Map<string, Move>; overlaps: number } {
  const moves = new Map<string, Move>();
  let overlaps = 0;
  for (let i = 0; i < discs.length; i++) {
    for (let k = i + 1; k < discs.length; k++) {
      const a = discs[i] as Disc;
      const b = discs[k] as Disc;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d >= a.radius + b.radius) continue;
      overlaps++;
      const push = (a.radius + b.radius - d + gap) / 2;
      const ux = d === 0 ? 1 : (b.x - a.x) / d;
      const uy = d === 0 ? 0 : (b.y - a.y) / d;
      add(moves, a.id, -ux * push, -uy * push);
      add(moves, b.id, ux * push, uy * push);
    }
  }
  return { moves, overlaps };
}
