/**
 * The Domain model page's diagram (0.7.5; ADR-140 Amendment 29 decision 2: "the Domain model is a page, not a canvas, its diagram is a
 * picture to read"; the frozen prototype's "The model as a diagram"). The entity types and the links declared between them, as an
 * entity-relationship diagram, the draft's changes dashed. Plain logic from the types and links the page already read to the shapes the
 * template draws: no read, no script and no choice about who sees what (rule 3: the types are those the person's own `GET /v1/ontology`
 * and `GET /v1/datasets/{id}/model` named).
 *
 * Two layouts, the person's to choose and nothing else changes with the choice (v9's two):
 *
 *   columns by kind   One column for each class that has a type (Object, Person, Location, Event, Organisation), types stacked under it.
 *   organised         The types laid out by link distance from the most-linked type (a breadth-first layer for each distance, the
 *                     most-linked type alone in the first), left to right. At full size and, if it is wider than the page, scrolling
 *                     sideways (`wide`).
 *
 * Readable at a glance (the owner's UX-3 of 16 December 2026, 0.7.6 UX05; the parts v9 does not draw are proposed):
 *
 *   crossings         In either layout the order of the types down each column is chosen to keep lines from crossing each other and from
 *                     running through a type's box: the order v9 starts from, and the order by the mean place of each type's neighbours,
 *                     each improved by moving one type at a time while the count falls; the better is drawn. The same model always lays
 *                     out the same way.
 *   links to itself   A link from a type to itself is a named row inside the type's box, under its name, with a small mark, never a loop
 *                     drawn on the box (proposed: v9 draws loops).
 *   no link at all    The types with no link are gathered under the rest in one group, "Not linked to anything yet" (proposed words),
 *                     not placed among the linked types as if they were part of them. A model none of whose types has a link has no group.
 *   labels            A label never meets another label, a type's box, the group, or a line that is not its own (ADR-155 Amendment 1).
 *
 * Nothing is dropped: every type is drawn, and every link whose two ends are drawn is a line or a row. A link whose end is not a drawn type
 * is left out of the picture and is still in the page's own table of link types (From and To).
 */

export interface DiagramEntity {
  name: string;
  /** The class's label ("Person"), the column it sits under. */
  cls: string;
  /** In the draft and not in the live version. */
  fresh: boolean;
}

export interface DiagramLink {
  name: string;
  from: string;
  to: string;
  fresh: boolean;
}

export interface DiagramInput {
  entities: readonly DiagramEntity[];
  links: readonly DiagramLink[];
}

export interface DiagramNode extends DiagramEntity {
  x: number;
  y: number;
  /** The box's size: wider and taller than the least where it holds its links to itself. */
  w: number;
  h: number;
}

export interface DiagramEdge {
  /** The label as drawn: the link's name, or the names of every link between the pair joined, or the first and how many ("DEPICTS ×3"). */
  label: string;
  /** The first of the names, kept as the edge's own `name` (a link to itself or a single link has one). */
  name: string;
  /** Every link name this line stands for, sorted: the label's, the hover title's and the text alternative's. */
  names: string[];
  /** The line's whole text, for the hover title: each name, with its direction where the pair's links run both ways. */
  title: string;
  /** The two types, sorted and joined by "|": one line is drawn for a pair; the type's own name for a link to itself. */
  pair: string;
  /** Links run both ways between the pair: an arrowhead at each end. */
  both: boolean;
  fresh: boolean;
  /** A link from a type to itself: a row inside the type's box (since 0.7.6 UX05), not a line. */
  loop: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Where the label sits (its text's baseline), and which way it hangs from there; a row's text starts at `lx`. */
  lx: number;
  ly: number;
  anchor: "middle" | "end" | "start";
  /** Kept empty: no link is drawn as a path (a loop was one until 0.7.6 UX05). */
  path: string;
  /** The line's route as drawn, for a line that is not straight: a link between two types of one column with others between them goes
   * out to the column's side and back ("x,y x,y x,y x,y"), never under the boxes between (UX05). Empty for a straight line. */
  points: string;
}

/** The group of types with no link: its frame, and its heading's baseline. */
export interface DiagramGroup {
  x: number;
  y: number;
  width: number;
  height: number;
  heading: string;
  hx: number;
  hy: number;
}

export interface Diagram {
  organised: boolean;
  /** The view box: its origin and size. Everything drawn, the labels and the group included, is inside it. */
  originX: number;
  originY: number;
  width: number;
  height: number;
  /** Organised and wider than the page's own 1000: drawn at full size, in a box that scrolls sideways. */
  wide: boolean;
  columns: { text: string; x: number }[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /** The types with no link, gathered; null when there are none, or when no type has a link. */
  group: DiagramGroup | null;
}

export const NODE_W = 170;
export const NODE_H = 34;
export const VIEW_W = 1000;
const COLUMN_GAP = 225;
/** The prototype's gap between two columns of an organised diagram. */
const LAYER_GAP = 270;
const SWEEPS = 6;
/** A layer taller than this is laid in as many side-by-side columns as it takes (the hub's fan-out is not drawn as one tall column). */
export const MAX_ROWS = 6;
/** A label's size as the browser draws 12 px type: a capital about this wide, the line this high (ADR-155: labels are 12 px). */
const CHAR_W = 8.2;
const LABEL_ABOVE = 11;
const LABEL_BELOW = 3;
/** The longest label drawn as the names of every link between a pair; more is the first name and how many. */
const LIST_CHARS = 14;
const PAD = 24;
/** The space between two types in a column. */
const STACK_GAP = 56;
/** A row of a type's links to itself: its height, where its text starts in the box (after the mark), and the room under the last. */
const ROW_H = 16;
const ROW_TEXT = 26;
const ROW_FOOT = 6;
/** The group of types with no link: how far under the rest, its inner margin, its heading's line, and the space between its types. */
const GROUP_GAP = 40;
const GROUP_PAD = 10;
const GROUP_HEAD = 24;
const GROUP_STEP = 20;
/** How hard a line through a type's box counts against a layout, beside one crossing. */
const THROUGH_WEIGHT = 2;
const MOVE_PASSES = 30;
/** How many placings the search may weigh, for each of its two starts: a page is laid out on each request, so the time has a ceiling
 * (a made-up model of forty types and ninety links takes about half a second here), and a count, not a clock, keeps the picture the same. */
const TRIES = 1000;
/** How far a column may be set down, so that lines between columns further apart pass between its boxes rather than through them. */
const SHIFT = Math.round((NODE_H + STACK_GAP) / 2);
/** A line out to a column's side: the first this far out from the boxes, each further one this much further. */
const BRACKET = 12;
const BRACKET_STEP = 9;

/** The classes in the order the columns run. */
export const CLASS_ORDER: readonly string[] = ["Object", "Person", "Location", "Event", "Organisation"];

export const DIAGRAM_WORDS = {
  heading: "The model as a diagram",
  intro: "Entity types and the links declared between them",
  draftDashed: "; the draft's changes are dashed",
  marked: " and marked in yellow",
  nothingToMark: "There are no changes in the draft to mark.",
  columnsNote: "Columns by kind: Object, Person, Location, Event. Organise places them for reading.",
  organisedNote: "Organised: placed to keep linked types close and lines from crossing.",
  /** Proposed (UX05): what the box's rows and the group are, said once in the hint line. */
  selfNote: " A type's links to itself are listed in its box.",
  unlinked: "Not linked to anything yet",
  organise: "Organise",
  back: "Back to columns by kind",
  scrolls: "The diagram scrolls sideways",
  scrollNote: "The diagram is wider than the page: scroll sideways, drag it, or use the arrow keys, to see the rest.",
  linksList: "Links as a list",
  linksListNote: "Every line in the picture, by the types it joins. A line that stands for several links names them all.",
  loopOf: " (a link from the type to itself)",
  pans: "The diagram: the arrow keys move it, and so does dragging",
  draftSuffix: " (draft)",
  label: (entities: number, links: number): string => `The domain model as a diagram: ${entities} entity types and ${links} link types`,
  noTypes: "There are no entity types to draw.",
  unread: "The diagram could not be drawn: the types could not be read just now.",
} as const;

const byName = (a: string, b: string): number => a.localeCompare(b, "en-GB");

/** The distinct neighbours of each type, over links between two different types that are both drawn. */
function neighbours(input: DiagramInput): Map<string, Set<string>> {
  const near = new Map<string, Set<string>>(input.entities.map((e) => [e.name, new Set<string>()]));
  for (const l of input.links) {
    if (l.from === l.to) continue;
    near.get(l.from)?.add(l.to);
    near.get(l.to)?.add(l.from);
  }
  return near;
}

/** The types no link reaches or leaves (not even one to itself), when some other type has a link: the group's. */
export function unlinkedOf(input: DiagramInput): Set<string> {
  const linked = new Set(input.links.flatMap((l) => [l.from, l.to]));
  const alone = input.entities.filter((e) => !linked.has(e.name)).map((e) => e.name);
  return alone.length === input.entities.length ? new Set() : new Set(alone);
}

/** The layers of an organised layout: the type names of each layer, in their order from the top. The types with no link are not in them. */
export function layersOf(input: DiagramInput): string[][] {
  const alone = unlinkedOf(input);
  const entities = input.entities.filter((e) => !alone.has(e.name));
  if (entities.length === 0) return [];
  const near = neighbours(input);
  const names = entities.map((e) => e.name).sort(byName);
  // The most-linked type; a tie goes to the first by name, so the same model always lays out the same way.
  const hub = names.reduce((best, n) => ((near.get(n)?.size ?? 0) > (near.get(best)?.size ?? 0) ? n : best), names[0] as string);
  const layer = new Map<string, number>([[hub, 0]]);
  const queue = [hub];
  for (let at = 0; at < queue.length; at += 1) {
    const here = queue[at] as string;
    for (const m of [...(near.get(here) ?? [])].sort(byName)) {
      if (!layer.has(m)) {
        layer.set(m, (layer.get(here) as number) + 1);
        queue.push(m);
      }
    }
  }
  const last = Math.max(...layer.values());
  // A linked type the hub's links do not reach (a part of its own, or a type linked only to itself) goes in the layer after the last.
  for (const n of names) if (!layer.has(n)) layer.set(n, last + 1);
  const layers: string[][] = [];
  for (const n of names) (layers[layer.get(n) as number] ??= []).push(n);
  const dense = layers.map((l) => l ?? []);
  const order = new Map<string, number>();
  for (const l of dense) l.forEach((n, k) => order.set(n, k));
  for (let pass = 0; pass < SWEEPS; pass += 1) {
    dense.forEach((l, ci) => {
      if (ci === 0) return;
      const centre = (n: string): number => {
        const before = [...(near.get(n) ?? [])].filter((m) => layer.get(m) === ci - 1);
        return before.length === 0 ? (order.get(n) as number) : before.reduce((sum, m) => sum + (order.get(m) as number), 0) / before.length;
      };
      l.sort((x, y) => centre(x) - centre(y) || byName(x, y));
      l.forEach((n, k) => order.set(n, k));
    });
  }
  return dense;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const grow = (b: Box, by: number): Box => ({ x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by });
const boxOf = (n: DiagramNode): Box => ({ x0: n.x, y0: n.y, x1: n.x + n.w, y1: n.y + n.h });

/** A label's box: the text's width, the line above and below its baseline, hung from `lx` as `anchor` says. */
export function labelBox(e: Pick<DiagramEdge, "label" | "lx" | "ly" | "anchor">): Box {
  const w = e.label.length * CHAR_W;
  const x0 = e.anchor === "end" ? e.lx - w : e.anchor === "start" ? e.lx : e.lx - w / 2;
  return { x0, y0: e.ly - LABEL_ABOVE, x1: x0 + w, y1: e.ly + LABEL_BELOW };
}

/** A pair's links as one label: every name when they fit, else the first and how many. */
function labelOf(names: readonly string[]): string {
  const joined = names.join(" · ");
  return names.length === 1 || joined.length <= LIST_CHARS ? joined : `${names[0]} ×${names.length}`;
}

/** Each type's links to itself, by name, sorted: the rows of its box. */
function selvesOf(links: readonly DiagramLink[]): Map<string, { name: string; fresh: boolean }[]> {
  const out = new Map<string, { name: string; fresh: boolean }[]>();
  for (const l of links) {
    if (l.from !== l.to) continue;
    const seen = out.get(l.from) ?? [];
    const had = seen.find((x) => x.name === l.name);
    if (had) had.fresh = had.fresh && l.fresh;
    else seen.push({ name: l.name, fresh: l.fresh });
    out.set(l.from, seen);
  }
  for (const list of out.values()) list.sort((p, q) => byName(p.name, q.name));
  return out;
}

/** A row's words: the link's name, and " (draft)" where it is the draft's (said in words, not only by a dashed line). */
const rowText = (r: { name: string; fresh: boolean }): string => `${r.name}${r.fresh ? DIAGRAM_WORDS.draftSuffix : ""}`;

/** A type's box: the least, or as tall as its rows of links to itself and as wide as the longest of them. */
function sizeOf(name: string, selves: Map<string, { name: string; fresh: boolean }[]>): { w: number; h: number } {
  const rows = selves.get(name) ?? [];
  if (rows.length === 0) return { w: NODE_W, h: NODE_H };
  const longest = Math.max(...rows.map((r) => rowText(r).length));
  return { w: Math.max(NODE_W, Math.ceil(ROW_TEXT + longest * CHAR_W + 8)), h: NODE_H + rows.length * ROW_H + ROW_FOOT };
}

type Pt = [number, number];

/**
 * The route of each line between placed types, from the pair's first type to its second (keyed "first|second"): between two columns,
 * straight from the side of one box to the facing side of the other, at the name's row; between two neighbours in a column, straight from
 * the bottom of the upper to the top of the lower; between two types of one column with others between them, out to the column's left
 * and back (a bracket), the longer brackets further out, so that no line runs under a box it does not join.
 */
function routesOf(at: Map<string, DiagramNode>, pairs: readonly [string, string][]): Map<string, Pt[]> {
  const out = new Map<string, Pt[]>();
  const brackets: { key: string; a: DiagramNode; b: DiagramNode }[] = [];
  for (const [p, q] of pairs) {
    const a = at.get(p) as DiagramNode;
    const b = at.get(q) as DiagramNode;
    const key = `${p}|${q}`;
    if (a.x !== b.x) {
      const right = b.x > a.x;
      out.set(key, [[right ? a.x + a.w : a.x, a.y + NODE_H / 2], [right ? b.x : b.x + b.w, b.y + NODE_H / 2]]);
      continue;
    }
    const [hi, lo] = a.y < b.y ? [a, b] : [b, a];
    const between = [...at.values()].some((n) => n.x === a.x && n.y > hi.y && n.y < lo.y);
    if (!between) {
      const down = b.y > a.y;
      out.set(key, [[a.x + a.w / 2, down ? a.y + a.h : a.y], [b.x + b.w / 2, down ? b.y : b.y + b.h]]);
      continue;
    }
    brackets.push({ key, a, b });
  }
  // The shorter brackets nearer the boxes; one column's brackets each a step further out than the last.
  brackets.sort((m, n) => m.a.x - n.a.x || Math.abs(m.b.y - m.a.y) - Math.abs(n.b.y - n.a.y) || Math.min(m.a.y, m.b.y) - Math.min(n.a.y, n.b.y));
  // A column's brackets go out on the side fewer of its other lines come in from (the left on a tie).
  const nodes = [...at.values()];
  const sideOf = new Map<number, { right: boolean; edge: number }>();
  for (const x of new Set(brackets.map((m) => m.a.x))) {
    let left = 0;
    let right = 0;
    for (const [p, q] of pairs) {
      const [px, qx] = [(at.get(p) as DiagramNode).x, (at.get(q) as DiagramNode).x];
      if (px === x && qx !== x) (qx < x ? (left += 1) : (right += 1));
      if (qx === x && px !== x) (px < x ? (left += 1) : (right += 1));
    }
    sideOf.set(x, { right: right < left, edge: x + Math.max(...nodes.filter((n) => n.x === x).map((n) => n.w)) });
  }
  let column = Number.NaN;
  let k = 0;
  for (const { key, a, b } of brackets) {
    k = a.x === column ? k + 1 : 0;
    column = a.x;
    const side = sideOf.get(a.x) as { right: boolean; edge: number };
    const bx = side.right ? side.edge + BRACKET + k * BRACKET_STEP : a.x - BRACKET - k * BRACKET_STEP;
    const ya = a.y + NODE_H / 2;
    const yb = b.y + NODE_H / 2;
    out.set(key, [[side.right ? a.x + a.w : a.x, ya], [bx, ya], [bx, yb], [side.right ? b.x + b.w : b.x, yb]]);
  }
  return out;
}

/** A route as straight segments. */
const segmentsOf = (pts: readonly Pt[]): { x1: number; y1: number; x2: number; y2: number }[] =>
  pts.slice(1).map((q, i) => ({ x1: (pts[i] as Pt)[0], y1: (pts[i] as Pt)[1], x2: q[0], y2: q[1] }));

/** The columns placed: each column's types top to bottom, the next column after the widest box of this one; centred or from the top. */
function place(columns: readonly (readonly DiagramEntity[])[], gap: number, selves: Map<string, { name: string; fresh: boolean }[]>, top: number, centre: boolean, shifts: readonly number[] = []): { at: Map<string, DiagramNode>; xs: number[]; right: number } {
  const at = new Map<string, DiagramNode>();
  const sized = columns.map((col) => col.map((e) => ({ e, ...sizeOf(e.name, selves) })));
  const heights = sized.map((col) => col.reduce((h, s, k) => h + (k === 0 ? 0 : STACK_GAP) + s.h, 0));
  const tallest = Math.max(0, ...heights);
  const xs: number[] = [];
  let x = 30;
  sized.forEach((col, ci) => {
    xs.push(x);
    let y = top + (centre ? (tallest - (heights[ci] as number)) / 2 : 0) + (shifts[ci] ?? 0);
    for (const s of col) {
      at.set(s.e.name, { ...s.e, x, y, w: s.w, h: s.h });
      y += s.h + STACK_GAP;
    }
    x += Math.max(NODE_W, ...col.map((s) => s.w)) + gap - NODE_W;
  });
  return { at, xs, right: x - (gap - NODE_W) };
}

/** Whether a straight line passes through a box (Liang and Barsky's clip: some part of the segment is strictly inside). */
function through(s: { x1: number; y1: number; x2: number; y2: number }, b: Box): boolean {
  // Most boxes are nowhere near the line: their bounds do not meet (the search asks this many thousands of times).
  if (Math.max(s.x1, s.x2) <= b.x0 || Math.min(s.x1, s.x2) >= b.x1 || Math.max(s.y1, s.y2) <= b.y0 || Math.min(s.y1, s.y2) >= b.y1) return false;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q > 0;
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    return t0 < t1;
  };
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  return clip(-dx, s.x1 - b.x0) && clip(dx, b.x1 - s.x1) && clip(-dy, s.y1 - b.y0) && clip(dy, b.y1 - s.y1) && t1 - t0 > 1e-6;
}

/** What a placing costs: the pairs of lines that cross, and the lines through a type's box (counted the heavier). */
function cost(at: Map<string, DiagramNode>, pairs: readonly [string, string][]): number {
  const routes = routesOf(at, pairs);
  const segs = pairs.flatMap(([p, q]) => segmentsOf(routes.get(`${p}|${q}`) as Pt[]).map((g) => ({ p, q, ...g })));
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  let n = 0;
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i] as (typeof segs)[number];
    for (let j = i + 1; j < segs.length; j += 1) {
      const t = segs[j] as (typeof segs)[number];
      if (s.p === t.p || s.p === t.q || s.q === t.p || s.q === t.q) continue;
      if (side(t.x1, t.y1, t.x2, t.y2, s.x1, s.y1) * side(t.x1, t.y1, t.x2, t.y2, s.x2, s.y2) < 0 && side(s.x1, s.y1, s.x2, s.y2, t.x1, t.y1) * side(s.x1, s.y1, s.x2, s.y2, t.x2, t.y2) < 0) n += 1;
    }
    for (const node of at.values()) if (node.name !== s.p && node.name !== s.q && through(s, boxOf(node))) n += THROUGH_WEIGHT;
  }
  return n;
}

/**
 * The order down each column that keeps lines from crossing (UX05): from the given order and from the mean place of each type's neighbours
 * (several sweeps), each improved by moving one type at a time to another place in its column while the cost falls; the cheaper is kept,
 * the given order on a tie. Deterministic: the same model, the same picture.
 */
function arrange(
  columns: DiagramEntity[][],
  pairs: readonly [string, string][],
  lay: (cols: readonly (readonly DiagramEntity[])[], shifts?: readonly number[]) => Map<string, DiagramNode>,
  /** Each column's layer: the columns one layer was laid in side by side may trade types, none holding more than `MAX_ROWS`. */
  layerOf: readonly number[] = columns.map((_, k) => k),
): { cols: DiagramEntity[][]; shifts: number[] } {
  const none = columns.map(() => 0);
  if (pairs.length < 2) return { cols: columns, shifts: none };
  const near = new Map<string, string[]>();
  for (const [p, q] of pairs) {
    near.set(p, [...(near.get(p) ?? []), q]);
    near.set(q, [...(near.get(q) ?? []), p]);
  }
  const mean = (cols: DiagramEntity[][]): DiagramEntity[][] => {
    let now = cols.map((c) => [...c]);
    for (let pass = 0; pass < SWEEPS; pass += 1) {
      const at = lay(now);
      const centre = (e: DiagramEntity): number => {
        const ys = (near.get(e.name) ?? []).map((m) => at.get(m)?.y ?? 0);
        return ys.length === 0 ? (at.get(e.name)?.y ?? 0) : ys.reduce((s, y) => s + y, 0) / ys.length;
      };
      now = now.map((c) => [...c].sort((a, b) => centre(a) - centre(b) || byName(a.name, b.name)));
    }
    return now;
  };
  const improve = (start: DiagramEntity[][]): { cols: DiagramEntity[][]; shifts: number[]; cost: number } => {
    let cols = start.map((c) => [...c]);
    let shifts = [...none];
    let best = cost(lay(cols, shifts), pairs);
    let left = TRIES;
    const take = (tried: DiagramEntity[][], moved: number[]): boolean => {
      if (left <= 0) return false;
      left -= 1;
      const c = cost(lay(tried, moved), pairs);
      if (c >= best) return false;
      best = c;
      cols = tried;
      shifts = moved;
      return true;
    };
    for (let pass = 0; pass < MOVE_PASSES && best > 0 && left > 0; pass += 1) {
      let moved = false;
      for (let ci = 0; ci < cols.length; ci += 1) {
        const col = cols[ci] as DiagramEntity[];
        for (let i = 0; i < col.length; i += 1) {
          for (let j = 0; j < col.length; j += 1) {
            if (i === j) continue;
            const next = [...(cols[ci] as DiagramEntity[])];
            const [one] = next.splice(i, 1);
            next.splice(j, 0, one as DiagramEntity);
            if (take(cols.map((c, k) => (k === ci ? next : c)), shifts)) moved = true;
          }
        }
        // The column set down by half a step, or back.
        if (take(cols, shifts.map((v, k) => (k === ci ? SHIFT - v : v)))) moved = true;
        // A type moved to another column of its own layer.
        for (let cj = 0; cj < cols.length; cj += 1) {
          if (cj === ci || layerOf[cj] !== layerOf[ci] || (cols[cj] as DiagramEntity[]).length >= MAX_ROWS || (cols[ci] as DiagramEntity[]).length < 2) continue;
          for (let i = 0; i < (cols[ci] as DiagramEntity[]).length; i += 1) {
            for (let j = 0; j <= (cols[cj] as DiagramEntity[]).length; j += 1) {
              const from = [...(cols[ci] as DiagramEntity[])];
              const to = [...(cols[cj] as DiagramEntity[])];
              const [one] = from.splice(i, 1);
              to.splice(j, 0, one as DiagramEntity);
              if (take(cols.map((c, k) => (k === ci ? from : k === cj ? to : c)), shifts)) moved = true;
              if (i >= (cols[ci] as DiagramEntity[]).length || (cols[cj] as DiagramEntity[]).length >= MAX_ROWS || (cols[ci] as DiagramEntity[]).length < 2) break;
            }
          }
        }
      }
      if (!moved) break;
    }
    return { cols, shifts, cost: best };
  };
  const given = improve(columns);
  const byMean = improve(mean(columns));
  return byMean.cost < given.cost ? byMean : given;
}

interface Pair {
  from: string;
  to: string;
  fresh: boolean;
  forward: Set<string>;
  backward: Set<string>;
}

/** The lines between the placed types, one for each pair however many links join it, and a row for each link from a type to itself. */
function edgesOf(input: DiagramInput, at: Map<string, DiagramNode>, selves: Map<string, { name: string; fresh: boolean }[]>, obstacles: readonly Box[]): DiagramEdge[] {
  const groups = new Map<string, Pair>();
  for (const l of input.links) {
    if (!at.has(l.from) || !at.has(l.to) || l.from === l.to) continue;
    const [lo, hi] = l.from < l.to ? [l.from, l.to] : [l.to, l.from];
    const key = `${lo}|${hi}`;
    const g = groups.get(key) ?? { from: lo, to: hi, fresh: true, forward: new Set<string>(), backward: new Set<string>() };
    (l.from === lo ? g.forward : g.backward).add(l.name);
    g.fresh = g.fresh && l.fresh;
    groups.set(key, g);
  }
  const placed: Box[] = [...at.values()].map((n) => grow(boxOf(n), 3)).concat(obstacles.map((b) => grow(b, 3)));
  const put = (box: Box): void => void placed.push(grow(box, 2));
  const free = (box: Box): boolean => !placed.some((p) => meets(p, box));

  const routes = routesOf(at, [...groups.values()].map((g) => [g.from, g.to] as [string, string]));
  const lines: DiagramEdge[] = [];
  /** The part of each line its label is placed along: the whole of a straight one, the long side of a bracket. */
  const along = new Map<DiagramEdge, { x1: number; y1: number; x2: number; y2: number }>();
  const segs = new Map<DiagramEdge, { x1: number; y1: number; x2: number; y2: number }[]>();
  for (const [key, g] of groups) {
    const route = routes.get(key) as Pt[];
    const [x1, y1] = route[0] as Pt;
    const [x2, y2] = route[route.length - 1] as Pt;
    const names = [...new Set([...g.forward, ...g.backward])].sort();
    const both = g.forward.size > 0 && g.backward.size > 0;
    // A line is drawn from the pair's first type to its second; the arrowhead is at the end the links point to.
    const title = both
      ? [...g.forward].sort().map((n) => `${n} (${g.from} to ${g.to})`).concat([...g.backward].sort().map((n) => `${n} (${g.to} to ${g.from})`)).join("; ")
      : `${names.join(", ")} (${g.backward.size > 0 ? g.to : g.from} to ${g.backward.size > 0 ? g.from : g.to})`;
    // The line runs from `from` to `to` in the drawing's own direction; swap it when the links run the other way.
    const reversed = !both && g.backward.size > 0;
    const drawn = reversed ? [...route].reverse() : route;
    const e: DiagramEdge = {
      label: labelOf(names), name: names[0] as string, names, title, pair: key, both, fresh: g.fresh, loop: false,
      x1: reversed ? x2 : x1, y1: reversed ? y2 : y1, x2: reversed ? x1 : x2, y2: reversed ? y1 : y2, lx: 0, ly: 0, anchor: "middle", path: "",
      points: drawn.length > 2 ? drawn.map(([x, y]) => `${x},${y}`).join(" ") : "",
    };
    const parts = segmentsOf(drawn);
    segs.set(e, parts);
    along.set(e, parts.length > 2 ? (parts[1] as (typeof parts)[number]) : (parts[0] as (typeof parts)[number]));
    lines.push(e);
  }
  // Shorter lines first: they have the fewest places for their label.
  const span = (e: DiagramEdge): number => {
    const a = along.get(e) as { x1: number; y1: number; x2: number; y2: number };
    return Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
  };
  lines.sort((p, q) => span(p) - span(q));
  const onLine = (other: DiagramEdge, box: Box): boolean => (segs.get(other) ?? []).some((s) => through(s, box));

  // A type's links to itself: a row each inside its box, under its name (the box is already an obstacle, so no label comes near them).
  const rows: DiagramEdge[] = [];
  for (const n of at.values()) {
    (selves.get(n.name) ?? []).forEach((l, i) => {
      const ly = n.y + NODE_H + i * ROW_H + 12;
      rows.push({
        label: rowText(l), name: l.name, names: [l.name], title: l.name, pair: n.name, both: false, fresh: l.fresh, loop: true,
        x1: n.x + ROW_TEXT, y1: ly, x2: n.x + ROW_TEXT, y2: ly, lx: n.x + ROW_TEXT, ly, anchor: "start", path: "", points: "",
      });
    });
  }

  // A label may sit over its own line (the page draws a halo behind its text) but never over another line, another label, a type or the
  // group (hand-off 005: the prison model's lines run through each other's labels). Candidates are tried cheapest first: how far from the
  // line's middle.
  const TS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88, 0.06, 0.94];
  for (const e of lines) {
    const w = e.label.length * CHAR_W;
    const a = along.get(e) as { x1: number; y1: number; x2: number; y2: number };
    const vertical = Math.abs(a.x1 - a.x2) < 2;
    const dys = [0];
    for (let d = 15; d <= 180; d += 15) dys.push(-d, d);
    const dxs = vertical ? [w / 2 + 8, -(w / 2 + 8), w / 2 + 8 + w, -(w / 2 + 8 + w)] : [0];
    const tried: { lx: number; ly: number; base: number }[] = [];
    for (const dy of dys) for (const t of TS) for (const dx of dxs) {
      tried.push({ lx: a.x1 + (a.x2 - a.x1) * t + dx, ly: a.y1 + (a.y2 - a.y1) * t + dy + 4, base: Math.abs(dy) + Math.abs(t - 0.5) * 40 + Math.abs(dx) * 0.2 });
    }
    tried.sort((p, q) => p.base - q.base);
    let best: { lx: number; ly: number; cost: number } | null = null;
    for (const c of tried) {
      if (best !== null && c.base >= best.cost) break;
      const box = labelBox({ label: e.label, lx: c.lx, ly: c.ly, anchor: "middle" });
      if (!free(box)) continue;
      const cost = c.base + lines.filter((o) => o !== e && onLine(o, box)).length * 400;
      if (best === null || cost < best.cost) best = { lx: c.lx, ly: c.ly, cost };
    }
    if (best === null) {
      // Nothing near is free: the nearest free place on a widening ring, which always exists on a surface that has no edge.
      const mx = (a.x1 + a.x2) / 2;
      const my = (a.y1 + a.y2) / 2;
      search: for (let r = 400; r < 4000; r += 24) {
        for (let a = 0; a < 360; a += 15) {
          const lx = mx + r * Math.cos((a * Math.PI) / 180);
          const ly = my + r * Math.sin((a * Math.PI) / 180);
          if (free(labelBox({ label: e.label, lx, ly, anchor: "middle" }))) {
            best = { lx, ly, cost: r };
            break search;
          }
        }
      }
    }
    const at0 = (best ?? { lx: (a.x1 + a.x2) / 2, ly: (a.y1 + a.y2) / 2 }) as { lx: number; ly: number };
    e.lx = at0.lx;
    e.ly = at0.ly;
    put(labelBox(e));
  }
  // The lines, then the rows: stable for the template and the tests.
  return [...lines, ...rows];
}

/** The group of types with no link: one row under everything else, from the left, in a frame with its heading. */
function gather(alone: readonly DiagramEntity[], below: number): { group: DiagramGroup; at: Map<string, DiagramNode> } {
  const at = new Map<string, DiagramNode>();
  const x0 = 30 - GROUP_PAD;
  const y0 = below + GROUP_GAP;
  let x = 30;
  let h = NODE_H;
  for (const e of alone) {
    const s = { w: NODE_W, h: NODE_H };
    at.set(e.name, { ...e, x, y: y0 + GROUP_HEAD + GROUP_PAD / 2, ...s });
    x += s.w + GROUP_STEP;
    h = Math.max(h, s.h);
  }
  const heading = DIAGRAM_WORDS.unlinked;
  const width = Math.max(x - GROUP_STEP + GROUP_PAD - x0, Math.ceil(heading.length * CHAR_W) + 2 * GROUP_PAD);
  return { group: { x: x0, y: y0, width, height: GROUP_HEAD + GROUP_PAD / 2 + h + GROUP_PAD, heading, hx: x0 + GROUP_PAD, hy: y0 + 17 }, at };
}

/** The view box that holds every node, label and the group, with a margin, and the column headings. */
function bounds(nodes: readonly DiagramNode[], edges: readonly DiagramEdge[], group: DiagramGroup | null, headings: boolean): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const take = (b: Box): void => {
    x0 = Math.min(x0, b.x0);
    y0 = Math.min(y0, b.y0);
    x1 = Math.max(x1, b.x1);
    y1 = Math.max(y1, b.y1);
  };
  for (const n of nodes) take(grow(boxOf(n), 6));
  for (const e of edges) {
    take(labelBox(e));
    for (const m of e.points.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) take({ x0: Number(m[1]) - 4, y0: Number(m[2]), x1: Number(m[1]), y1: Number(m[2]) });
  }
  if (group) take({ x0: group.x, y0: group.y, x1: group.x + group.width, y1: group.y + group.height });
  if (headings && nodes.length > 0) y0 = Math.min(y0, 8);
  return { x0, y0, x1, y1 };
}

export function diagramOf(input: DiagramInput, organised: boolean): Diagram {
  const drawn = new Set(input.entities.map((e) => e.name));
  const links = input.links.filter((l) => drawn.has(l.from) && drawn.has(l.to));
  const model: DiagramInput = { entities: input.entities, links };
  const byEntity = new Map(input.entities.map((e) => [e.name, e]));
  const selves = selvesOf(links);
  const alone = unlinkedOf(model);
  const pairs = [...new Set(links.filter((l) => l.from !== l.to).map((l) => [l.from, l.to].sort().join("|")))].map((k) => k.split("|") as [string, string]);
  let columns: { text: string; x: number }[] = [];
  let laid: ReturnType<typeof place>;
  if (organised) {
    // Layers from the most-linked type, as the prototype lays them out; a layer taller than a column holds is laid in side-by-side columns.
    const cols: DiagramEntity[][] = [];
    const layerOf: number[] = [];
    layersOf(model).forEach((layer, li) => {
      const parts = Math.max(1, Math.ceil(layer.length / MAX_ROWS));
      const size = Math.ceil(layer.length / parts);
      for (let k = 0; k < layer.length; k += size) {
        cols.push(layer.slice(k, k + size).map((n) => byEntity.get(n) as DiagramEntity));
        layerOf.push(li);
      }
    });
    const lay = (c: readonly (readonly DiagramEntity[])[], shifts?: readonly number[]) => place(c, LAYER_GAP, selves, 40, true, shifts);
    const best = arrange(cols, pairs, (c, shifts) => lay(c, shifts).at, layerOf);
    laid = lay(best.cols, best.shifts);
  } else {
    const present = [...new Set(input.entities.filter((e) => !alone.has(e.name)).map((e) => e.cls))].sort((p, q) => {
      const ip = CLASS_ORDER.indexOf(p);
      const iq = CLASS_ORDER.indexOf(q);
      return (ip < 0 ? 99 : ip) - (iq < 0 ? 99 : iq) || byName(p, q);
    });
    const cols = present.map((cls) => input.entities.filter((e) => e.cls === cls && !alone.has(e.name)).sort((p, q) => byName(p.name, q.name)));
    // Each column starts at the top: not centred, the headings above them.
    const lay = (c: readonly (readonly DiagramEntity[])[], shifts?: readonly number[]) => place(c, COLUMN_GAP, selves, 40, false, shifts);
    const best = arrange(cols, pairs, (c, shifts) => lay(c, shifts).at);
    laid = lay(best.cols, best.shifts);
    columns = present.map((text, ci) => ({ text: text.toUpperCase(), x: laid.xs[ci] as number }));
  }
  const at = laid.at;
  let group: DiagramGroup | null = null;
  if (alone.size > 0) {
    const below = Math.max(40, ...[...at.values()].map((n) => n.y + n.h));
    const gathered = gather(input.entities.filter((e) => alone.has(e.name)), below);
    group = gathered.group;
    for (const [k, v] of gathered.at) at.set(k, v);
  }
  const width = laid.right + 30;
  const nodes = input.entities.map((e) => at.get(e.name) as DiagramNode);
  const placedAt = new Map(nodes.map((n) => [n.name, n]));
  // What no label may sit on besides the types: the group, and the column headings (13 px capitals, about 9.5 px a letter).
  const obstacles: Box[] = columns.map((c) => ({ x0: c.x, y0: 22 - 12, x1: c.x + c.text.length * 9.5, y1: 22 + 3 }));
  if (group) obstacles.push({ x0: group.x, y0: group.y, x1: group.x + group.width, y1: group.y + group.height });
  const edges = edgesOf(model, placedAt, selves, obstacles);
  const box = bounds(nodes, edges, group, columns.length > 0);
  const originX = nodes.length === 0 ? 0 : Math.min(0, Math.floor(box.x0 - PAD));
  const originY = nodes.length === 0 ? 0 : Math.min(0, Math.floor(box.y0 - PAD));
  const right = nodes.length === 0 ? VIEW_W : Math.max(width, Math.ceil(box.x1 + PAD));
  const bottom = nodes.length === 0 ? 110 : Math.ceil(box.y1 + PAD);
  const w = Math.max(VIEW_W, right - originX);
  return { organised, originX, originY, width: w, height: bottom - originY, wide: organised && w > VIEW_W, columns, nodes, edges, group };
}

/** How many pairs of lines between neighbouring columns cross: what the organised layout works to keep small (a test's measure). */
export function crossings(diagram: Diagram): number {
  const lines = diagram.edges.filter((e) => !e.loop);
  let count = 0;
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const p = lines[i] as DiagramEdge;
      const q = lines[j] as DiagramEdge;
      const sameColumns = p.x1 === q.x1 && p.x2 === q.x2;
      if (!sameColumns) continue;
      if ((p.y1 - q.y1) * (p.y2 - q.y2) < 0) count += 1;
    }
  }
  return count;
}
