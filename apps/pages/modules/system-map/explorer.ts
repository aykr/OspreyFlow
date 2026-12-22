// Admin › System map's drawing (0.7.6 item WM-1b; D-185 and D-197): the links the table holds, drawn as a Sankey or a matrix, and the
// picture "Download this view" saves. d3 and d3-sankey are vendored into this page's own bundle (`apps/pages/scripts/assets.mjs`: `DRAWING_MODULES`),
// served from the deployment; nothing here reads an address outside it. Every colour and size is an attribute of the drawing itself, so
// the SVG stands alone when it is turned into the picture.
import { select } from "d3";
import { sankey, sankeyLinkHorizontal } from "d3-sankey";

import { matrixOf, sankeyGraph, svgPngSource } from "./explorer-logic.js";
import type { Edge } from "./explorer-logic.js";

/** The call kinds' colours, and the ink and the box colours: DESIGN.md's light palette (the colour gate holds every literal to it),
 * as attributes of the drawing so that the picture stands alone: read the accent, write `--error`, push `--success`, background violet,
 * the rest `--border-strong`. */
export const KIND_COLOUR: Record<string, string> = { read: "#1d70b8", write: "#a82f22", push: "#0f7a52", background: "#562182", all: "#66696a" };
const INK = "#0b0c0c";
const BOX = "#66696a";
const CHOSEN = "#ffdd00";
const FONT = "Arial, Helvetica, sans-serif";
const SVG = "http://www.w3.org/2000/svg";

export interface Drawn {
  width: number;
  height: number;
}
interface Options {
  width: number;
  chosen?: string | null;
  onChoose?: (id: string) => void;
}

function prepare(svg: SVGSVGElement, width: number, height: number): void {
  svg.setAttribute("xmlns", SVG);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
}

const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

/** The Sankey of `edges`; a loop's link is left out (the table holds it). `chosen` is a box lit in yellow. */
export function drawSankey(svg: SVGSVGElement, edges: readonly Edge[], o: Options): Drawn & { dropped: number } {
  const root = select(svg);
  root.selectAll("*").remove();
  const g = sankeyGraph(edges);
  const margin = 190;
  const graph = (): { nodes: object[]; links: object[] } => ({ nodes: g.nodes.map((n, index) => ({ ...n, index })), links: g.links.map((l) => ({ ...l })) });
  // A first layout to learn the columns, then the height the busiest one needs.
  const probe = sankey().nodeId((n) => n.index).nodeWidth(14).nodePadding(8).extent([[margin, 10], [o.width - margin, 400]]).iterations(16)(graph());
  const columns = new Map<number, number>();
  for (const n of probe.nodes) columns.set(Math.round(n.x0), (columns.get(Math.round(n.x0)) ?? 0) + 1);
  const height = Math.max(360, Math.max(1, ...columns.values()) * 24 + 20);
  const laid = sankey().nodeId((n) => n.index).nodeWidth(14).nodePadding(8).extent([[margin, 10], [o.width - margin, height - 10]]).iterations(32)(graph());
  prepare(svg, o.width, height);
  root.append("rect").attr("width", o.width).attr("height", height).attr("fill", "#ffffff");
  root
    .append("g")
    .attr("fill", "none")
    .selectAll("path")
    .data(laid.links)
    .join("path")
    .attr("data-link", "")
    .attr("d", sankeyLinkHorizontal())
    .attr("stroke", (l: { kind: string }) => KIND_COLOUR[l.kind] ?? KIND_COLOUR["all"])
    .attr("stroke-opacity", 0.45)
    .attr("stroke-width", (l: { width: number }) => Math.max(1, l.width))
    .append("title")
    .text((l: { source: { name: string }; target: { name: string }; value: number; kind: string }) => `${l.source.name} to ${l.target.name}: ${l.kind}, ${l.value}`);
  root
    .append("g")
    .selectAll("rect")
    .data(laid.nodes)
    .join("rect")
    .attr("data-box", (n: { id: string }) => n.id)
    .attr("x", (n: { x0: number }) => n.x0)
    .attr("y", (n: { y0: number }) => n.y0)
    .attr("width", (n: { x0: number; x1: number }) => n.x1 - n.x0)
    .attr("height", (n: { y0: number; y1: number }) => Math.max(1, n.y1 - n.y0))
    .attr("fill", (n: { id: string }) => (n.id === o.chosen ? CHOSEN : BOX))
    .attr("stroke", INK)
    .attr("stroke-width", (n: { id: string }) => (n.id === o.chosen ? 2 : 0))
    .attr("cursor", o.onChoose ? "pointer" : null)
    .on("click", (_e: unknown, n: { id: string }) => o.onChoose?.(n.id))
    .append("title")
    .text((n: { name: string; kind: string }) => `${n.name} (${n.kind})`);
  root
    .append("g")
    .attr("font-family", FONT)
    .attr("font-size", 12)
    .attr("fill", INK)
    .selectAll("text")
    .data(laid.nodes)
    .join("text")
    .attr("x", (n: { x0: number; x1: number }) => (n.x0 < o.width / 2 ? n.x1 + 6 : n.x0 - 6))
    .attr("y", (n: { y0: number; y1: number }) => (n.y0 + n.y1) / 2)
    .attr("dy", "0.35em")
    .attr("text-anchor", (n: { x0: number }) => (n.x0 < o.width / 2 ? "start" : "end"))
    .attr("stroke", "#ffffff")
    .attr("stroke-width", 3)
    .attr("paint-order", "stroke")
    .text((n: { name: string }) => clip(n.name, 30));
  return { width: o.width, height, dropped: g.dropped };
}

/** The matrix of `edges`: a cell for each caller and each thing it calls, darker for more calls, the count written in it. */
export function drawMatrix(svg: SVGSVGElement, edges: readonly Edge[], o: Options): Drawn & { moreRows: number; moreCols: number } {
  const root = select(svg);
  root.selectAll("*").remove();
  const m = matrixOf(edges);
  const left = 230;
  const top = 150;
  const cell = Math.max(26, Math.min(52, Math.floor((o.width - left - 10) / Math.max(1, m.cols.length))));
  const height = top + m.rows.length * 24 + 20;
  const width = Math.max(o.width, left + m.cols.length * cell + 10);
  prepare(svg, width, height);
  root.append("rect").attr("width", width).attr("height", height).attr("fill", "#ffffff");
  const most = Math.max(1, ...m.cells.flat());
  const shade = (n: number): string => (n === 0 ? "#f1f4f5" : `rgb(${Math.round(222 - 202 * (n / most))},${Math.round(236 - 150 * (n / most))},${Math.round(247 - 100 * (n / most))})`);
  const type = root.append("g").attr("font-family", FONT).attr("font-size", 12).attr("fill", INK);
  m.cols.forEach((c, j) => {
    type
      .append("text")
      .attr("transform", `translate(${left + j * cell + cell / 2},${top - 8}) rotate(-60)`)
      .attr("text-anchor", "start")
      .text(clip(c.name, 26));
  });
  m.rows.forEach((r, i) => {
    type
      .append("text")
      .attr("data-box", r.id)
      .attr("x", left - 8)
      .attr("y", top + i * 24 + 16)
      .attr("text-anchor", "end")
      .attr("font-weight", r.id === o.chosen ? "bold" : "normal")
      .attr("cursor", o.onChoose ? "pointer" : null)
      .on("click", () => o.onChoose?.(r.id))
      .text(clip(r.name, 32));
    m.cols.forEach((c, j) => {
      const n = m.cells[i]?.[j] ?? 0;
      root
        .append("rect")
        .attr("data-cell", `${r.id}|${c.id}`)
        .attr("x", left + j * cell)
        .attr("y", top + i * 24)
        .attr("width", cell - 2)
        .attr("height", 22)
        .attr("fill", shade(n));
      if (n > 0) {
        type
          .append("text")
          .attr("x", left + j * cell + (cell - 2) / 2)
          .attr("y", top + i * 24 + 16)
          .attr("text-anchor", "middle")
          .attr("fill", n / most > 0.55 ? "#ffffff" : INK)
          .text(String(n));
      }
    });
  });
  return { width, height, moreRows: m.moreRows, moreCols: m.moreCols };
}

/** The drawing as a PNG, twice its size, on white; made in the browser (SVG to canvas to PNG), with no fetch. */
export async function svgToPng(svg: SVGSVGElement): Promise<Blob> {
  const box = (svg.getAttribute("viewBox") ?? "").split(" ").map(Number);
  const width = box[2] || Number(svg.getAttribute("width"));
  const height = box[3] || Number(svg.getAttribute("height"));
  // The copy is at its own size whatever zoom the page shows.
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const image = new Image();
  image.src = svgPngSource(copy);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png"));
}

/** Saves `blob` as `name` by a link with a `download` name: no request is made. */
export function saveAs(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
