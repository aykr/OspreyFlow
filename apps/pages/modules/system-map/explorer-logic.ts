// Admin › System map's explorer: the layout logic, in plain TypeScript with no drawing library (0.7.6 item WM-1b; D-185 and D-197).
// It turns the links the page holds (the table's page, written into the page as data by the server) into a Sankey's nodes and links, a
// matrix, a path tree, and the name and source of the picture "Download this view" saves. `explorer.ts` draws it with d3.

/** One link, as the table holds it. `sourceKind` and `targetKind` are words ("Route", "Store"); `kind` is the call's own name. */
export interface Edge {
  source: string;
  sourceKind: string;
  target: string;
  targetKind: string;
  kind: string;
  count: number;
}

export type Profile = "lite" | "cluster";

/** What the page writes for the explorer. */
export interface ExplorerData {
  release: string;
  level: number;
  profile: Profile;
  total: number;
  offset: number;
  edges: Edge[];
  /** The page's own words for the drawing (one place: `adminSystemMapWords.ts`). */
  words: Record<string, string>;
}

export interface Box {
  id: string;
  name: string;
  kind: string;
}

/** Two boxes of different kinds that share a name are two boxes. */
export const boxId = (kind: string, name: string): string => `${kind}\u0001${name}`;
const sourceBox = (e: Edge): Box => ({ id: boxId(e.sourceKind, e.source), name: e.source, kind: e.sourceKind });
const targetBox = (e: Edge): Box => ({ id: boxId(e.targetKind, e.target), name: e.target, kind: e.targetKind });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** The data the page wrote, or `undefined` for text that is not of its shape (rule 2: nothing is then drawn). */
export function readExplorerData(text: string): ExplorerData | undefined {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isObject(body)) return undefined;
  const { release, level, profile, total, offset, edges, words } = body;
  if (!isString(release) || !isCount(level) || level > 4 || (profile !== "lite" && profile !== "cluster")) return undefined;
  if (!isCount(total) || !isCount(offset) || !Array.isArray(edges) || !isObject(words)) return undefined;
  const out: Edge[] = [];
  for (const e of edges) {
    if (!isObject(e) || !isString(e["s"]) || !isString(e["sk"]) || !isString(e["t"]) || !isString(e["tk"]) || !isString(e["k"]) || !isCount(e["n"])) return undefined;
    out.push({ source: e["s"], sourceKind: e["sk"], target: e["t"], targetKind: e["tk"], kind: e["k"], count: e["n"] });
  }
  const said: Record<string, string> = {};
  for (const [k, v] of Object.entries(words)) if (isString(v)) said[k] = v;
  return { release, level, profile, total, offset, edges: out, words: said };
}

// ------------------------------------------------------------------------------------------------------------------ the Sankey

export interface SankeyNode extends Box {}
export interface SankeyLink {
  source: number;
  target: number;
  value: number;
  kind: string;
}

/**
 * The Sankey's nodes and links. d3-sankey refuses a loop, so a link from a box to itself, and a link that closes a loop (found by walking
 * the links most calls first, so the heavy path stays), is left out of the layout and counted in `dropped`; the table still holds it.
 */
export function sankeyGraph(edges: readonly Edge[]): { nodes: SankeyNode[]; links: SankeyLink[]; dropped: number } {
  const nodes: SankeyNode[] = [];
  const index = new Map<string, number>();
  const at = (b: Box): number => {
    let i = index.get(b.id);
    if (i === undefined) {
      i = nodes.length;
      index.set(b.id, i);
      nodes.push(b);
    }
    return i;
  };
  const wanted = edges.map((e) => ({ source: at(sourceBox(e)), target: at(targetBox(e)), value: e.count, kind: e.kind }));
  const reaches = new Map<number, number[]>();
  const canReach = (from: number, to: number): boolean => {
    const seen = new Set<number>([from]);
    const stack = [from];
    while (stack.length > 0) {
      const next = stack.pop() as number;
      if (next === to) return true;
      for (const n of reaches.get(next) ?? []) if (!seen.has(n)) (seen.add(n), stack.push(n));
    }
    return false;
  };
  const kept = new Set<number>();
  const ranked = wanted.map((l, i) => ({ l, i })).sort((x, y) => y.l.value - x.l.value || x.i - y.i);
  for (const { l, i } of ranked) {
    if (l.source === l.target || canReach(l.target, l.source)) continue;
    (reaches.get(l.source) ?? reaches.set(l.source, []).get(l.source))?.push(l.target);
    kept.add(i);
  }
  // In the table's order, so the drawing and the table agree.
  return { nodes, links: wanted.filter((_, i) => kept.has(i)), dropped: wanted.length - kept.size };
}

// ------------------------------------------------------------------------------------------------------------------ the matrix

export interface Matrix {
  rows: Box[];
  cols: Box[];
  /** `cells[row][col]`: the calls from the row's box to the column's. */
  cells: number[][];
  moreRows: number;
  moreCols: number;
}

/** Rows are the callers, columns what they call, each most calls first; cut to `rows` and `cols`, and the cut said. */
export function matrixOf(edges: readonly Edge[], limit: { rows: number; cols: number } = { rows: 30, cols: 14 }): Matrix {
  const rowTotal = new Map<string, { box: Box; n: number }>();
  const colTotal = new Map<string, { box: Box; n: number }>();
  const pair = new Map<string, number>();
  for (const e of edges) {
    const r = sourceBox(e);
    const c = targetBox(e);
    for (const [map, b] of [[rowTotal, r], [colTotal, c]] as const) {
      const was = map.get(b.id);
      map.set(b.id, { box: b, n: (was?.n ?? 0) + e.count });
    }
    pair.set(`${r.id}\u0002${c.id}`, (pair.get(`${r.id}\u0002${c.id}`) ?? 0) + e.count);
  }
  const ranked = (map: Map<string, { box: Box; n: number }>): Box[] =>
    [...map.values()].map((v, i) => ({ ...v, i })).sort((a, b) => b.n - a.n || a.i - b.i).map((v) => v.box);
  const allRows = ranked(rowTotal);
  const allCols = ranked(colTotal);
  const rows = allRows.slice(0, limit.rows);
  const cols = allCols.slice(0, limit.cols);
  return {
    rows,
    cols,
    cells: rows.map((r) => cols.map((c) => pair.get(`${r.id}\u0002${c.id}`) ?? 0)),
    moreRows: allRows.length - rows.length,
    moreCols: allCols.length - cols.length,
  };
}

// ------------------------------------------------------------------------------------------------------------------ the path tree

export interface TreeNode extends Box {
  count: number;
  call: string;
  callees: TreeNode[];
}
export interface PathTree {
  box: Box;
  callers: { name: string; kind: string; count: number }[];
  callees: TreeNode[];
}

/** How many steps below a chosen box the tree goes. */
export const TREE_DEPTH = 3;

/** Who calls the chosen box, and what it reaches to three steps, never visiting a box twice on one path. `undefined` for a box not drawn. */
export function pathTree(edges: readonly Edge[], id: string): PathTree | undefined {
  const forward = new Map<string, Edge[]>();
  const backward = new Map<string, Edge[]>();
  let box: Box | undefined;
  for (const e of edges) {
    const s = sourceBox(e);
    const t = targetBox(e);
    if (s.id === id) box = s;
    if (t.id === id) box = t;
    (forward.get(s.id) ?? forward.set(s.id, []).get(s.id))?.push(e);
    (backward.get(t.id) ?? backward.set(t.id, []).get(t.id))?.push(e);
  }
  if (box === undefined) return undefined;
  const down = (from: string, depth: number, path: ReadonlySet<string>): TreeNode[] => {
    if (depth >= TREE_DEPTH) return [];
    return (forward.get(from) ?? [])
      .filter((e) => !path.has(boxId(e.targetKind, e.target)))
      .map((e) => {
        const t = targetBox(e);
        return { ...t, count: e.count, call: e.kind, callees: down(t.id, depth + 1, new Set([...path, t.id])) };
      });
  };
  return {
    box,
    callers: (backward.get(id) ?? []).map((e) => ({ name: e.source, kind: e.sourceKind, count: e.count })),
    callees: down(id, 0, new Set([id])),
  };
}

// ------------------------------------------------------------------------------------------------------------------ the picture

/** "Download this view": the file is named for the release and the level, and holds nothing a file name cannot. */
export function pngName(release: string, level: number, profile: Profile, view: "sankey" | "matrix"): string {
  const safe = release.replace(/[^A-Za-z0-9.]+/g, "-").replace(/^-+|-+$/g, "") || "release";
  return `ospreyflow_system-map_${safe}_level-${level}_${profile}_${view}.png`;
}

const DATA_ADDRESS = "data:image/svg+xml;charset=utf-8,";

/** The drawing's own markup as a data address: the one source the picture is made from (never a fetch, never an address outside). `svg` is
 * the picture's own copy (`svgToPng` clones the drawing): its `data-*` attributes are taken off first. A picture needs none of them, and
 * `data-box` holds box ids, which join a kind and a name with U+0001, a character XML forbids, so a browser could not decode the image and
 * Download this view saved nothing (SMX2; 099, D-349). The page's own drawing keeps them for its lookups. */
export function svgPngSource(svg: Element): string {
  for (const el of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
    for (const name of el.getAttributeNames()) if (name.startsWith("data-")) el.removeAttribute(name);
  }
  return DATA_ADDRESS + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
