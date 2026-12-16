/**
 * The Domain model page's diagram (0.7.5; ADR-140 Amendment 29 decision 2: "the Domain model is a page, not a canvas, its diagram is a
 * picture to read"; the frozen prototype's "The model as a diagram"). The entity types and the links declared between them, as an
 * entity-relationship diagram, the draft's changes dashed. Plain logic from the types and links the page already read to the shapes the
 * template draws: no read, no script and no choice about who sees what (rule 3: the types are those the person's own `GET /v1/ontology`
 * and `GET /v1/datasets/{id}/model` named).
 *
 * Two layouts, the person's to choose and nothing else changes with the choice:
 *
 *   columns by kind   One column for each class that has a type (Object, Person, Location, Event, Organisation), types stacked under it.
 *   organised         The types laid out by link distance from the most-linked type (a breadth-first layer for each distance, the
 *                     most-linked type alone in the first), each layer ordered by the mean place of its neighbours in the layer before
 *                     it, several passes, to keep the lines from crossing. At full size and, if it is wider than the page, scrolling
 *                     sideways (`wide`).
 *
 * Nothing is dropped: a type with no link is placed too (the layer after the last), and every link whose two ends are drawn is a line.
 * A link whose end is not a drawn type is left out of the picture and is still in the page's own table of link types (From and To).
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
}

export interface DiagramEdge {
  /** The label as drawn: the link's name, or the names of every link between the pair joined, or the first and how many ("DEPICTS ×3"). */
  label: string;
  /** The first of the names, kept as the edge's own `name` (a loop or a single link has one). */
  name: string;
  /** Every link name this line stands for, sorted: the label's, the hover title's and the text alternative's. */
  names: string[];
  /** The line's whole text, for the hover title: each name, with its direction where the pair's links run both ways. */
  title: string;
  /** The two types, sorted and joined by "|": one line is drawn for a pair, and a loop for a type alone. */
  pair: string;
  /** Links run both ways between the pair: an arrowhead at each end. */
  both: boolean;
  fresh: boolean;
  /** A link from a type to itself: drawn as a loop above or below the type, its own place for each. */
  loop: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Where the line's label sits (its text's baseline, at its middle), and which way it hangs from there. */
  lx: number;
  ly: number;
  anchor: "middle" | "end" | "start";
  /** A path for a loop; empty for a straight line. */
  path: string;
}

export interface Diagram {
  organised: boolean;
  /** The view box: its origin and size. Everything drawn, the labels and the loops included, is inside it. */
  originX: number;
  originY: number;
  width: number;
  height: number;
  /** Organised and wider than the page's own 1000: drawn at full size, in a box that scrolls sideways. */
  wide: boolean;
  columns: { text: string; x: number }[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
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

/** The layers of an organised layout: the type names of each layer, in their drawn order from the top. */
export function layersOf(input: DiagramInput): string[][] {
  if (input.entities.length === 0) return [];
  const near = neighbours(input);
  const names = input.entities.map((e) => e.name).sort(byName);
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
  // A type no link reaches from the hub (alone, or in a part of its own) goes in the layer after the last.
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

/** The loops of each type take places around it in this order: above, below, above again higher, below again lower. */
const LOOP_TIERS = (n: number): { top: number; bottom: number } => ({ top: Math.ceil(n / 2), bottom: Math.floor(n / 2) });
const LOOP_ROOM = (tiers: number): number => (tiers === 0 ? 0 : 26 * tiers + 30);

interface Group {
  from: string;
  to: string;
  fresh: boolean;
  forward: Set<string>;
  backward: Set<string>;
}

/** The lines between the placed types: one for each pair however many links join it, one loop for each link from a type to itself. */
function edgesOf(input: DiagramInput, at: Map<string, DiagramNode>): DiagramEdge[] {
  const out: DiagramEdge[] = [];
  const groups = new Map<string, Group>();
  const loops = new Map<string, { name: string; fresh: boolean }[]>();
  for (const l of input.links) {
    if (!at.has(l.from) || !at.has(l.to)) continue;
    if (l.from === l.to) {
      const seen = loops.get(l.from) ?? [];
      if (!seen.some((x) => x.name === l.name)) seen.push({ name: l.name, fresh: l.fresh });
      loops.set(l.from, seen);
      continue;
    }
    const [lo, hi] = l.from < l.to ? [l.from, l.to] : [l.to, l.from];
    const key = `${lo}|${hi}`;
    const g = groups.get(key) ?? { from: lo, to: hi, fresh: true, forward: new Set<string>(), backward: new Set<string>() };
    (l.from === lo ? g.forward : g.backward).add(l.name);
    g.fresh = g.fresh && l.fresh;
    groups.set(key, g);
  }
  const placed: Box[] = [...at.values()].map((n) => grow({ x0: n.x, y0: n.y, x1: n.x + NODE_W, y1: n.y + NODE_H }, 3));
  const put = (box: Box): void => void placed.push(grow(box, 2));
  const free = (box: Box): boolean => !placed.some((p) => meets(p, box));

  const lines: DiagramEdge[] = [];
  for (const [key, g] of groups) {
    const a = at.get(g.from) as DiagramNode;
    const b = at.get(g.to) as DiagramNode;
    const names = [...new Set([...g.forward, ...g.backward])].sort();
    const x1 = a.x + (b.x > a.x ? NODE_W : b.x < a.x ? 0 : NODE_W / 2);
    const y1 = a.y + (b.x === a.x ? (b.y > a.y ? NODE_H : 0) : NODE_H / 2);
    const x2 = b.x + (a.x > b.x ? NODE_W : a.x < b.x ? 0 : NODE_W / 2);
    const y2 = b.y + (a.x === b.x ? (a.y > b.y ? NODE_H : 0) : NODE_H / 2);
    const both = g.forward.size > 0 && g.backward.size > 0;
    // A line is drawn from the pair's first type to its second; the arrowhead is at the end the links point to.
    const title = both
      ? [...g.forward].sort().map((n) => `${n} (${g.from} to ${g.to})`).concat([...g.backward].sort().map((n) => `${n} (${g.to} to ${g.from})`)).join("; ")
      : `${names.join(", ")} (${g.backward.size > 0 ? g.to : g.from} to ${g.backward.size > 0 ? g.from : g.to})`;
    // The line runs from `from` to `to` in the drawing's own direction; swap it when the links run the other way.
    const reversed = !both && g.backward.size > 0;
    lines.push({
      label: labelOf(names), name: names[0] as string, names, title, pair: key, both, fresh: g.fresh, loop: false,
      x1: reversed ? x2 : x1, y1: reversed ? y2 : y1, x2: reversed ? x1 : x2, y2: reversed ? y1 : y2, lx: 0, ly: 0, anchor: "middle", path: "",
    });
  }
  // Shorter lines first: they have the fewest places for their label.
  lines.sort((p, q) => Math.hypot(p.x2 - p.x1, p.y2 - p.y1) - Math.hypot(q.x2 - q.x1, q.y2 - q.y1));
  // The loops next: each has its own place; its label slides along the loop's side to a place no other line runs through.
  const onLine = (other: DiagramEdge, box: Box): boolean => {
    const n = Math.max(2, Math.ceil(Math.hypot(other.x2 - other.x1, other.y2 - other.y1) / 1));
    for (let k = 0; k <= n; k += 1) {
      const x = other.x1 + ((other.x2 - other.x1) * k) / n;
      const y = other.y1 + ((other.y2 - other.y1) * k) / n;
      if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1) return true;
    }
    return false;
  };
  for (const [type, list] of loops) {
    const n = at.get(type) as DiagramNode;
    const cx = n.x + NODE_W / 2;
    list.forEach((l, i) => {
      const top = i % 2 === 0;
      const tier = Math.floor(i / 2);
      const h = 40 + tier * 26;
      const y = top ? n.y : n.y + NODE_H;
      const dir = top ? -1 : 1;
      const apex = y + dir * h * 0.75;
      const e: DiagramEdge = {
        label: l.name, name: l.name, names: [l.name], title: l.name, pair: type, both: false, fresh: l.fresh, loop: true,
        x1: cx - 14, y1: y, x2: cx + 14, y2: y, lx: cx, ly: top ? apex - 6 : apex + 14, anchor: "middle",
        path: `M${cx - 14},${y} C${cx - 30},${y + dir * h} ${cx + 30},${y + dir * h} ${cx + 14},${y}`,
      };
      let best: { lx: number; ly: number; cost: number } | null = null;
      for (const up of [0, 18, 36, 54, 72]) {
        for (const dx of [0, 70, -70, 140, -140, 210, -210, 280, -280, 360, -360]) {
          const ly = e.ly + dir * up;
          const box = labelBox({ label: e.label, lx: cx + dx, ly, anchor: "middle" });
          if (!free(box)) continue;
          const cost = Math.abs(dx) + up + lines.filter((o) => onLine(o, box)).length * 400;
          if (best === null || cost < best.cost) best = { lx: cx + dx, ly, cost };
        }
      }
      e.lx = best?.lx ?? cx;
      e.ly = best?.ly ?? e.ly;
      put(labelBox(e));
      out.push(e);
    });
  }

  // A label may sit over its own line (the page draws a halo behind its text) but never over another line, another label or a type (hand-off
  // 005: the prison model's lines run through each other's labels). Candidates are tried cheapest first: how far from the line's middle.
  const TS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88, 0.06, 0.94];
  for (const e of lines) {
    const w = e.label.length * CHAR_W;
    const vertical = Math.abs(e.x1 - e.x2) < 2;
    const dys = [0];
    for (let d = 15; d <= 180; d += 15) dys.push(-d, d);
    const dxs = vertical ? [w / 2 + 8, -(w / 2 + 8), w / 2 + 8 + w, -(w / 2 + 8 + w)] : [0];
    const tried: { lx: number; ly: number; base: number }[] = [];
    for (const dy of dys) for (const t of TS) for (const dx of dxs) {
      tried.push({ lx: e.x1 + (e.x2 - e.x1) * t + dx, ly: e.y1 + (e.y2 - e.y1) * t + dy + 4, base: Math.abs(dy) + Math.abs(t - 0.5) * 40 + Math.abs(dx) * 0.2 });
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
      const mx = (e.x1 + e.x2) / 2;
      const my = (e.y1 + e.y2) / 2;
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
    const at0 = (best ?? { lx: (e.x1 + e.x2) / 2, ly: (e.y1 + e.y2) / 2 }) as { lx: number; ly: number };
    e.lx = at0.lx;
    e.ly = at0.ly;
    put(labelBox(e));
  }
  // Drawn in the model's own order, loops last as they were put down: stable for the template and the tests.
  return [...lines, ...out];
}

/** The view box that holds every node, label and loop, with a margin, and the column headings. */
function bounds(nodes: readonly DiagramNode[], edges: readonly DiagramEdge[], headings: boolean): { x0: number; y0: number; x1: number; y1: number } {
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
  for (const n of nodes) take({ x0: n.x - 6, y0: n.y - 6, x1: n.x + NODE_W + 6, y1: n.y + NODE_H + 6 });
  for (const e of edges) {
    take(labelBox(e));
    for (const m of e.path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) take({ x0: Number(m[1]), y0: Number(m[2]), x1: Number(m[1]), y1: Number(m[2]) });
  }
  if (headings && nodes.length > 0) y0 = Math.min(y0, 8);
  return { x0, y0, x1, y1 };
}

/** The columns' types top to bottom, each placed with room around it for its loops, the column centred on the tallest's middle. */
function place(columns: readonly (readonly DiagramEntity[])[], xOf: (ci: number) => number, loopsOf: Map<string, number>, top: number, centre: boolean): Map<string, DiagramNode> {
  const at = new Map<string, DiagramNode>();
  const heights = columns.map((col) => {
    let h = 0;
    col.forEach((e, k) => {
      const t = LOOP_TIERS(loopsOf.get(e.name) ?? 0);
      h += (k === 0 ? LOOP_ROOM(t.top) : 56 + LOOP_ROOM(t.top)) + NODE_H + LOOP_ROOM(t.bottom);
    });
    return h;
  });
  const tallest = Math.max(0, ...heights);
  columns.forEach((col, ci) => {
    let y = top + (centre ? (tallest - (heights[ci] as number)) / 2 : 0);
    col.forEach((e, k) => {
      const t = LOOP_TIERS(loopsOf.get(e.name) ?? 0);
      y += k === 0 ? LOOP_ROOM(t.top) : 56 + LOOP_ROOM(t.top);
      at.set(e.name, { ...e, x: xOf(ci), y });
      y += NODE_H + LOOP_ROOM(t.bottom);
    });
  });
  return at;
}

export function diagramOf(input: DiagramInput, organised: boolean): Diagram {
  const drawn = new Set(input.entities.map((e) => e.name));
  const links = input.links.filter((l) => drawn.has(l.from) && drawn.has(l.to));
  const model: DiagramInput = { entities: input.entities, links };
  const byEntity = new Map(input.entities.map((e) => [e.name, e]));
  // A type's own links (a link from it to itself, one for each name) each take a place around it.
  const loopsOf = new Map<string, number>();
  const seenLoop = new Set<string>();
  for (const l of links) {
    if (l.from !== l.to || seenLoop.has(`${l.from}|${l.name}`)) continue;
    seenLoop.add(`${l.from}|${l.name}`);
    loopsOf.set(l.from, (loopsOf.get(l.from) ?? 0) + 1);
  }
  let columns: { text: string; x: number }[] = [];
  let at: Map<string, DiagramNode>;
  let width: number;
  if (organised) {
    // Layers from the most-linked type, as the prototype lays them out; a layer taller than a column holds is laid in side-by-side columns.
    const cols: DiagramEntity[][] = [];
    for (const layer of layersOf(model)) {
      const parts = Math.max(1, Math.ceil(layer.length / MAX_ROWS));
      const size = Math.ceil(layer.length / parts);
      for (let k = 0; k < layer.length; k += size) cols.push(layer.slice(k, k + size).map((n) => byEntity.get(n) as DiagramEntity));
    }
    at = place(cols, (ci) => 30 + ci * LAYER_GAP, loopsOf, 40, true);
    width = 60 + cols.length * LAYER_GAP;
  } else {
    const present = [...new Set(input.entities.map((e) => e.cls))].sort((p, q) => {
      const ip = CLASS_ORDER.indexOf(p);
      const iq = CLASS_ORDER.indexOf(q);
      return (ip < 0 ? 99 : ip) - (iq < 0 ? 99 : iq) || byName(p, q);
    });
    const cols = present.map((cls) => input.entities.filter((e) => e.cls === cls).sort((p, q) => byName(p.name, q.name)));
    // Each column starts at the top: not centred, the headings above them.
    at = place(cols, (ci) => 30 + ci * COLUMN_GAP, loopsOf, 40, false);
    columns = present.map((text, ci) => ({ text: text.toUpperCase(), x: 30 + ci * COLUMN_GAP }));
    width = 60 + present.length * COLUMN_GAP;
  }
  const nodes = [...at.values()];
  const edges = edgesOf(model, at);
  const box = bounds(nodes, edges, columns.length > 0);
  const originX = nodes.length === 0 ? 0 : Math.min(0, Math.floor(box.x0 - PAD));
  const originY = nodes.length === 0 ? 0 : Math.min(0, Math.floor(box.y0 - PAD));
  const right = nodes.length === 0 ? VIEW_W : Math.max(width, Math.ceil(box.x1 + PAD));
  const bottom = nodes.length === 0 ? 110 : Math.ceil(box.y1 + PAD);
  const w = Math.max(VIEW_W, right - originX);
  return { organised, originX, originY, width: w, height: bottom - originY, wide: organised && w > VIEW_W, columns, nodes, edges };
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
