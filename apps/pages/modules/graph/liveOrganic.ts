// The organic layout as the live graph opens it (izi 014), with no DOM in it. The shared force layout settles a connected group into a
// clump and leaves unlinked items wherever repulsion threw them, so on a hub with twenty-odd spokes the picture was a knot, labels over one
// another, and a fit that zoomed out for two strays. Here the connected group is settled, spread to the room's own shape and then
// pushed apart until no two label boxes overlap; items with no links (and small separate groups) sit in rows along the room's foot, inside
// the room, so the fit frames the main group. Places are in room pixels, the drawing's scale at the opening zoom. Nothing is sent.
import { settleLayout } from "@ospreyflow/glass-shared";

import { boxOverDisc, linkNudges } from "./liveLabelSpacing.js";

export interface OrganicNode {
  id: string;
  label: string;
  x: number;
  y: number;
  /** The item's drawn disc's radius in the room's pixels (D-299, hand-off 103): given, another item's label is kept off it and the item is
   * kept off links it is not an end of. Not given (a graph past the page's `SMALL_GRAPH_MOST`), neither is. */
  radius?: number;
}

export interface OrganicRoom {
  width: number;
  height: number;
}

/** A label's box beside its item: the item's own size, a gap, then the text at the prototype's 12 px (about 6.4 px a character). */
const ITEM_PX = 16;
const GAP_PX = 4;
const CHAR_PX = 6.4;
const LINE_PX = 16;
const PAD_PX = 6;
const ROW_GAP_PX = 10;
const MAX_STRETCH = 3;
const PASSES = 400;
/** The rounds of nudging items off links they are not an end of, each followed by up to `RESPREAD_PASSES` of the spreader. */
const NUDGE_ROUNDS = 4;
const RESPREAD_PASSES = 60;

const widthOf = (label: string): number => ITEM_PX + GAP_PX + CHAR_PX * label.length;

interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
}

/** The ids of the largest connected group, then of every item outside it. */
export function groupsOf(nodes: readonly OrganicNode[], edges: readonly [string, string][]): { main: string[]; rest: string[] } {
  const parent = new Map<string, string>(nodes.map((n) => [n.id, n.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) as string;
    parent.set(id, root);
    return root;
  };
  for (const [a, b] of edges) if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  const sizes = new Map<string, string[]>();
  for (const n of nodes) {
    const root = find(n.id);
    const list = sizes.get(root);
    if (list) list.push(n.id);
    else sizes.set(root, [n.id]);
  }
  let main: string[] = [];
  for (const list of sizes.values()) if (list.length > main.length) main = list;
  const inMain = new Set(main);
  return { main, rest: nodes.filter((n) => !inMain.has(n.id)).map((n) => n.id) };
}

/** Where each item goes, in room pixels; `null` when the graph is past the shared layout's own size. */
export function organicPlace(
  nodes: readonly OrganicNode[],
  edges: readonly [string, string][],
  room: OrganicRoom,
): Map<string, { x: number; y: number }> | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const { main, rest } = groupsOf(nodes, edges);
  const settled = settleLayout(
    main.map((id) => ({ id, x: (byId.get(id) as OrganicNode).x, y: (byId.get(id) as OrganicNode).y })),
    edges,
  );
  if (settled === null) return null;

  // The rows of unlinked items along the foot: left to right, wrapping when the next label would pass the room's right edge.
  const rows: Box[][] = [[]];
  let cursor = 0;
  for (const id of rest) {
    const w = widthOf((byId.get(id) as OrganicNode).label) + PAD_PX;
    if (cursor + w > room.width && (rows[rows.length - 1] as Box[]).length > 0) {
      rows.push([]);
      cursor = 0;
    }
    (rows[rows.length - 1] as Box[]).push({ id, x: cursor, y: 0, w });
    cursor += w;
  }
  const rowCount = rest.length === 0 ? 0 : rows.length;
  const footHeight = rowCount === 0 ? 0 : rowCount * (LINE_PX + PAD_PX) + ROW_GAP_PX;
  const mainHeight = Math.max(LINE_PX * 4, room.height - footHeight);

  // The settled group spread to the room's shape, its long side stretched at most three to one, labels' half-width kept inside.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const at of settled.values()) {
    minX = Math.min(minX, at.x);
    maxX = Math.max(maxX, at.x);
    minY = Math.min(minY, at.y);
    maxY = Math.max(maxY, at.y);
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const widest = Math.max(...main.map((id) => widthOf((byId.get(id) as OrganicNode).label)), ITEM_PX);
  const usableW = Math.max(room.width - widest, ITEM_PX);
  const usableH = Math.max(mainHeight - LINE_PX, ITEM_PX);
  const uniform = Math.min(usableW / spanX, usableH / spanY);
  const scaleX = Math.min(usableW / spanX, uniform * MAX_STRETCH);
  const scaleY = Math.min(usableH / spanY, uniform * MAX_STRETCH);
  const placed = new Map<string, { x: number; y: number }>();
  for (const id of main) {
    const at = settled.get(id) as { x: number; y: number };
    placed.set(id, { x: (at.x - minX) * scaleX, y: (at.y - minY) * scaleY });
  }

  // Pushed apart until no two label boxes overlap, along the axis needing the smaller move, kept inside the room. With the discs given
  // (D-299, hand-off 103), a label is pushed off another item's disc too, up, down or sideways, whichever is the shorter.
  const boxOf = (id: string, at: { x: number; y: number }) => ({ l: at.x, r: at.x + widthOf((byId.get(id) as OrganicNode).label), t: at.y - LINE_PX / 2, b: at.y + LINE_PX / 2 });
  const radiusOf = (id: string): number | undefined => (byId.get(id) as OrganicNode).radius;
  const discs = main.every((id) => radiusOf(id) !== undefined);
  /** A label's own words' box: from its disc's edge, the gap, then the text. */
  const wordsOf = (id: string, at: { x: number; y: number }) => {
    const r = radiusOf(id) ?? ITEM_PX / 2;
    const l = at.x + r;
    return { l, r: l + GAP_PX + CHAR_PX * (byId.get(id) as OrganicNode).label.length, t: at.y - LINE_PX / 2, b: at.y + LINE_PX / 2 };
  };
  const pushApart = (a: { x: number; y: number }, b: { x: number; y: number }, overlapX: number, overlapY: number): void => {
    if (overlapY <= overlapX) {
      const push = overlapY / 2 + 0.5;
      if (a.y <= b.y) {
        a.y -= push;
        b.y += push;
      } else {
        a.y += push;
        b.y -= push;
      }
    } else {
      const push = overlapX / 2 + 0.5;
      if (a.x <= b.x) {
        a.x -= push;
        b.x += push;
      } else {
        a.x += push;
        b.x -= push;
      }
    }
  };
  /** `a`'s label off `b`'s disc: the two pushed apart along the axis needing the smaller move. Whether they were. */
  const offDisc = (ida: string, a: { x: number; y: number }, idb: string, b: { x: number; y: number }): boolean => {
    const words = wordsOf(ida, a);
    const rb = radiusOf(idb) as number;
    if (!boxOverDisc(words, { id: idb, x: b.x, y: b.y, radius: rb })) return false;
    const overlapX = Math.min(words.r, b.x + rb) - Math.max(words.l, b.x - rb) + PAD_PX / 2;
    const overlapY = Math.min(words.b, b.y + rb) - Math.max(words.t, b.y - rb) + PAD_PX / 2;
    pushApart(a, b, overlapX, overlapY);
    return true;
  };
  const keepInside = (): void => {
    for (const id of main) {
      const at = placed.get(id) as { x: number; y: number };
      const w = widthOf((byId.get(id) as OrganicNode).label);
      at.x = Math.min(Math.max(at.x, 0), Math.max(room.width - w, 0));
      at.y = Math.min(Math.max(at.y, LINE_PX / 2), Math.max(mainHeight - LINE_PX / 2, LINE_PX / 2));
    }
  };
  const spread = (passes: number): void => {
    for (let pass = 0; pass < passes; pass += 1) {
      let moved = false;
      for (let i = 0; i < main.length; i += 1) {
        for (let j = i + 1; j < main.length; j += 1) {
          const a = placed.get(main[i] as string) as { x: number; y: number };
          const b = placed.get(main[j] as string) as { x: number; y: number };
          const ba = boxOf(main[i] as string, a);
          const bb = boxOf(main[j] as string, b);
          const overlapX = Math.min(ba.r, bb.r) - Math.max(ba.l, bb.l) + PAD_PX;
          const overlapY = Math.min(ba.b, bb.b) - Math.max(ba.t, bb.t) + PAD_PX / 2;
          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            pushApart(a, b, overlapX, overlapY);
          }
          if (discs) {
            if (offDisc(main[i] as string, a, main[j] as string, b)) moved = true;
            if (offDisc(main[j] as string, b, main[i] as string, a)) moved = true;
          }
        }
      }
      keepInside();
      if (!moved) break;
    }
  };
  spread(PASSES);
  // D-299 (hand-off 103): an item a link passes through, where it is neither end, nudged off it at a right angle, a few rounds, the labels
  // spread again after each.
  if (discs) {
    const inMain = new Set(main);
    const mainLinks = edges.filter(([a, b]) => inMain.has(a) && inMain.has(b));
    for (let round = 0; round < NUDGE_ROUNDS; round += 1) {
      const nudges = linkNudges(
        main.map((id) => ({ id, x: (placed.get(id) as { x: number }).x, y: (placed.get(id) as { y: number }).y, radius: radiusOf(id) as number })),
        mainLinks,
        GAP_PX,
      );
      if (nudges.size === 0) break;
      for (const [id, move] of nudges) {
        const at = placed.get(id) as { x: number; y: number };
        at.x += move.dx;
        at.y += move.dy;
      }
      keepInside();
      spread(RESPREAD_PASSES);
    }
  }

  rows.forEach((row, r) => {
    const y = mainHeight + ROW_GAP_PX + r * (LINE_PX + PAD_PX) + LINE_PX / 2;
    for (const box of row) placed.set(box.id, { x: box.x, y });
  });
  return placed;
}
