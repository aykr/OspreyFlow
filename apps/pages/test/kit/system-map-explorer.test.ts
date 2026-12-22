/**
 * Admin › System map's drawn explorer: its layout logic, and the picture it saves (0.7.6 item WM-1b; the owner's D-185 and D-197). The
 * logic is plain TypeScript (`modules/system-map/explorer-logic.ts`); d3 and d3-sankey draw it (`explorer.ts`), and that part runs here in
 * jsdom (d3 only needs an SVG tree). Synthetic throughout (rule 9): made-up boxes.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the Sankey holding a link the table does not, or losing one that is not a loop           -> EX1
 *  - a link that loops back left in the layout (d3-sankey would throw)                        -> EX2
 *  - the matrix's counts differing from the links' counts                                     -> EX3
 *  - a path tree that misses a caller or a callee, or runs round a loop for ever              -> EX4
 *  - a body that is not the shape the page writes drawn as a map                              -> EX5
 *  - the picture's file name not carrying the release and the level                           -> EX6
 *  - the picture made from anything but the drawing, or fetching anything from outside        -> EX7
 *  - the drawing reading a web address (a CDN) anywhere in the module                         -> EX8
 *  - the drawing not drawing, or drawing a part of the table's links                          -> EX9
 */
// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { drawMatrix, drawSankey } from "../../modules/system-map/explorer.js";
import { boxId, matrixOf, pathTree, pngName, readExplorerData, sankeyGraph, svgPngSource } from "../../modules/system-map/explorer-logic.js";
import type { Edge } from "../../modules/system-map/explorer-logic.js";

const edge = (source: string, target: string, count: number, kind = "read", sourceKind = "Page", targetKind = "Route"): Edge => ({ source, sourceKind, target, targetKind, kind, count });

const EDGES: Edge[] = [
  edge("Home", "GET /a", 5),
  edge("Home", "GET /b", 3, "write"),
  edge("Case", "GET /a", 2),
  edge("GET /a", "Graph store", 7, "read", "Route", "Store"),
  edge("GET /b", "Graph store", 1, "write", "Route", "Store"),
];

describe("the Sankey's data", () => {
  it("EX1: every link the table holds is in the Sankey, once, with its calls", () => {
    const g = sankeyGraph(EDGES);
    expect(g.dropped).toBe(0);
    expect(g.nodes.map((n) => n.name).sort()).toEqual(["Case", "GET /a", "GET /b", "Graph store", "Home"]);
    expect(g.links).toHaveLength(5);
    expect(g.links.reduce((sum, l) => sum + l.value, 0)).toBe(18);
    // Two boxes of different kinds that share a name are two boxes.
    const same = sankeyGraph([edge("Orders", "X", 1, "read", "Page"), edge("Orders", "Y", 1, "read", "Store")]);
    expect(same.nodes.filter((n) => n.name === "Orders")).toHaveLength(2);
  });

  it("EX2: a link that loops back, and a link from a box to itself, are left out of the layout and counted", () => {
    const r = (a: string, b: string, n: number): Edge => edge(a, b, n, "read", "Route", "Route");
    const g = sankeyGraph([r("A", "B", 4), r("B", "C", 3), r("C", "A", 2), r("B", "B", 9)]);
    expect(g.dropped).toBe(2);
    expect(g.links).toHaveLength(2);
    const name = (i: number): string => g.nodes[i]?.name ?? "";
    expect(g.links.map((l) => `${name(l.source)}>${name(l.target)}`).sort()).toEqual(["A>B", "B>C"]);
  });
});

describe("the matrix", () => {
  it("EX3: rows are sources, columns are targets, each cell the calls between them, and the totals agree", () => {
    const m = matrixOf(EDGES);
    expect(m.rows.map((r) => r.name)).toEqual(["Home", "GET /a", "Case", "GET /b"]);
    expect(m.cols.map((c) => c.name)).toEqual(["Graph store", "GET /a", "GET /b"]);
    expect(m.cells.flat().reduce((a, b) => a + b, 0)).toBe(18);
    expect(m.cells[0]).toEqual([0, 5, 3]);
    expect(m.moreRows + m.moreCols).toBe(0);
  });

  it("EX3: a matrix too big to read is cut by the most calls, and says how much it left out", () => {
    const many = Array.from({ length: 50 }, (_, i) => edge(`S${i}`, `T${i}`, 100 - i));
    const m = matrixOf(many, { rows: 10, cols: 5 });
    expect(m.rows).toHaveLength(10);
    expect(m.cols).toHaveLength(5);
    expect(m.moreRows).toBe(40);
    expect(m.moreCols).toBe(45);
  });
});

describe("the path tree", () => {
  it("EX4: a chosen box shows who calls it and what it reaches, to three steps, and never round a loop", () => {
    const tree = pathTree(EDGES, boxId("Page", "Home"));
    expect(tree?.callers).toEqual([]);
    expect(tree?.callees.map((c) => c.name).sort()).toEqual(["GET /a", "GET /b"]);
    const a = tree?.callees.find((c) => c.name === "GET /a");
    expect(a?.callees.map((c) => c.name)).toEqual(["Graph store"]);
    const store = pathTree(EDGES, boxId("Store", "Graph store"));
    expect(store?.callers.map((c) => c.name)).toEqual(["GET /a", "GET /b"]);
    const loop = pathTree([edge("A", "B", 1, "read", "Page", "Page"), edge("B", "A", 1, "read", "Page", "Page")], boxId("Page", "A"));
    expect(loop?.callees[0]?.callees).toEqual([]);
    expect(pathTree(EDGES, "nothing")).toBeUndefined();
  });
});

describe("the page's data", () => {
  const good = { release: "v9.9.1", level: 2, profile: "lite", total: 250, offset: 0, edges: [{ s: "A", sk: "Page", t: "B", tk: "Route", k: "read", n: 3 }], words: { sankey: "Sankey" } };
  it("EX5: a body of the shape the page writes is read; any other is no data", () => {
    const data = readExplorerData(JSON.stringify(good));
    expect(data?.edges).toEqual([edge("A", "B", 3, "read", "Page", "Route")]);
    expect(data?.release).toBe("v9.9.1");
    expect(readExplorerData("not json")).toBeUndefined();
    expect(readExplorerData(JSON.stringify({ ...good, level: 9 }))).toBeUndefined();
    expect(readExplorerData(JSON.stringify({ ...good, profile: "mars" }))).toBeUndefined();
    expect(readExplorerData(JSON.stringify({ ...good, edges: [{ s: "A" }] }))).toBeUndefined();
    expect(readExplorerData(JSON.stringify({ ...good, edges: "x" }))).toBeUndefined();
  });
});

describe("the picture's file", () => {
  it("EX6: is named for the release and the level, with nothing a file name cannot hold", () => {
    expect(pngName("v0.7.6", 2, "lite", "sankey")).toBe("ospreyflow_system-map_v0.7.6_level-2_lite_sankey.png");
    expect(pngName("v 9/9:1", 4, "cluster", "matrix")).toBe("ospreyflow_system-map_v-9-9-1_level-4_cluster_matrix.png");
  });

  it("EX7: is made from the drawing's own markup, as a data address, and names no outside address", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100");
    svg.setAttribute("height", "50");
    svg.innerHTML = '<rect width="10" height="10"/><text x="1" y="1">Home</text>';
    const source = svgPngSource(svg);
    expect(source.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    const markup = decodeURIComponent(source.slice("data:image/svg+xml;charset=utf-8,".length));
    expect(markup).toContain("<text");
    expect(markup).toContain("Home");
    expect(markup.replace(/xmlns="[^"]*"/g, "")).not.toMatch(/https?:\/\//);
  });
});

describe("the drawing", () => {
  it("EX9: the Sankey draws a box for each box and a band for each link of the table; the matrix a cell for each pair", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
    document.body.append(svg);
    const drawn = drawSankey(svg, EDGES, { width: 900 });
    expect(svg.querySelectorAll("rect[data-box]")).toHaveLength(5);
    expect(svg.querySelectorAll("path[data-link]")).toHaveLength(5);
    expect(drawn.height).toBeGreaterThan(0);
    expect(Number(svg.getAttribute("width"))).toBe(900);
    expect(svg.getAttribute("viewBox")).toBe(`0 0 900 ${drawn.height}`);
    const m = drawMatrix(svg, EDGES, { width: 900 });
    expect(svg.querySelectorAll("path[data-link]")).toHaveLength(0);
    expect(svg.querySelectorAll("rect[data-cell]")).toHaveLength(4 * 3);
    expect(m.height).toBeGreaterThan(0);
  });
});

describe("the picture of a drawing (SMX2; 099, D-349)", () => {
  // XML 1.0 forbids these; a browser cannot decode an SVG image holding one, so Download this view saved nothing (box ids join a kind and a
  // name with U+0001, and the drawing writes them into its markup).
  const ILLEGAL_IN_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
  it("EX10: the picture's source of a drawn Sankey and of a drawn matrix holds no character XML forbids", () => {
    for (const draw of [drawSankey, drawMatrix]) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
      document.body.append(svg);
      draw(svg, EDGES, { width: 900 });
      expect(boxId("Page", "Home")).toMatch(ILLEGAL_IN_XML); // the ids themselves keep their separator: the page's lookups use them
      const markup = decodeURIComponent(svgPngSource(svg.cloneNode(true) as SVGSVGElement).slice("data:image/svg+xml;charset=utf-8,".length));
      expect(markup, draw.name).not.toMatch(ILLEGAL_IN_XML);
      expect(markup, draw.name).toContain("<rect");
    }
  });
});

describe("no outside address", () => {
  const FOLDER = join(import.meta.dirname, "..", "..", "modules", "system-map");
  const sources = readdirSync(FOLDER).filter((n) => n.endsWith(".ts")).map((n) => [n, readFileSync(join(FOLDER, n), "utf8")] as const);
  it("EX8: nothing in the explorer's modules reads a web address, or fetches", () => {
    expect(sources.length).toBeGreaterThanOrEqual(3);
    for (const [name, text] of sources) {
      // The SVG namespace is a name, not an address that is read.
      const stripped = text.replace(/https?:\/\/www\.w3\.org\/[0-9a-z/]+/g, "").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
      expect(stripped, name).not.toMatch(/https?:\/\/|\/\/cdn|jsdelivr|unpkg|cdnjs/i);
      expect(stripped, name).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|import\(\s*["']https?/);
    }
  });
});
