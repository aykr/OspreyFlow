// Admin › System map's page module (0.7.6 item WM-1b; D-185 and D-197): draws the links the page holds, as a Sankey or a matrix, in the shared
// canvas frame with the shared camera; lets a person choose a box for its path tree; and saves the drawing as a PNG ("Download this view").
// This is the only bundle that carries d3 (`apps/pages/scripts/assets.mjs`: `DRAWING_MODULES`). The data is the page's own (`#page-data`, written by
// `server/admin/systemMap.ts` from the Conduit's answer, read as the person); this module asks nothing of anyone.
//
// With no script the page is the links table, whole: the explorer's section is drawn hidden and shown here. The drawing is a picture of what
// the table holds (`role="img"`, its label saying so); the path tree and the choice of a box are ordinary controls, so a keyboard and a
// screen reader reach everything the drawing shows through them and the table.
import { LEAST, mountCanvasCamera, scrollBoxCamera } from "../canvas-camera.js";

import { drawMatrix, drawSankey, saveAs, svgToPng } from "./explorer.js";
import { boxId, pathTree, pngName, readExplorerData } from "./explorer-logic.js";
import type { Edge, ExplorerData, TreeNode } from "./explorer-logic.js";

type View = "sankey" | "matrix";

function mount(): void {
  const section = document.querySelector<HTMLElement>("[data-system-map-explorer]");
  if (!section) return;
  const part = <T extends HTMLElement>(name: string): T | null => section.querySelector<T>(`[data-explorer-${name}]`);
  const status = part("status");
  const scroll = part("scroll");
  const svg = scroll?.querySelector<SVGSVGElement>("svg") ?? null;
  const group = section.querySelector<HTMLElement>("[data-canvas-zoom]");
  const tools = part("tools");
  const tree = part("tree");
  const choose = part<HTMLSelectElement>("choose");
  if (!status || !scroll || !svg || !group || !tools || !tree || !choose) return;
  const data: ExplorerData | undefined = readExplorerData(document.getElementById("page-data")?.textContent ?? "");
  section.hidden = false;
  if (data === undefined) {
    // No data, no drawing, and the page says so: the links table below still works.
    status.textContent = section.getAttribute("data-unreadable") ?? "";
    scroll.hidden = true;
    return;
  }
  const words = data.words;
  const say = (key: string, n?: number): string => (words[key] ?? "").replace("{n}", String(n ?? 0));
  tools.hidden = false;
  let view: View = "sankey";
  let chosen: string | null = null;
  let natural = { width: 1, height: 1 };
  let scale = 1;

  const write = (percent: number): void => {
    scale = percent / 100;
    svg.setAttribute("width", String(Math.round(natural.width * scale)));
    svg.setAttribute("height", String(Math.round(natural.height * scale)));
  };
  const fit = (): void => {
    const fitted = scroll.clientWidth > 0 ? Math.min(1, scroll.clientWidth / natural.width) : 1;
    write(Math.max(LEAST, fitted * 100));
    scroll.scrollLeft = 0;
    scroll.scrollTop = 0;
  };
  const camera = mountCanvasCamera({
    group,
    region: section,
    canvas: scroll,
    camera: scrollBoxCamera({ scroller: scroll, drawing: svg, read: () => scale * 100, write, fit }),
    keys: { arrows: "pan", zoom: true, fit: true },
    describe: "pan",
  });
  group.hidden = false;

  const renderTree = (): void => {
    tree.replaceChildren();
    const found = chosen === null ? undefined : pathTree(data.edges, chosen);
    if (found === undefined) return;
    const heading = document.createElement("h3");
    heading.textContent = `${say("treeHeading")} ${found.box.name}`;
    const callers = document.createElement("p");
    callers.textContent = found.callers.length === 0 ? say("noCallers") : `${say("callers")} ${found.callers.map((c) => `${c.name} (${c.kind}, ${c.count})`).join("; ")}`;
    const list = (nodes: TreeNode[]): HTMLUListElement => {
      const ul = document.createElement("ul");
      for (const n of nodes) {
        const li = document.createElement("li");
        li.append(`${n.name} (${n.kind}, ${n.call}, ${n.count})`);
        if (n.callees.length > 0) li.append(list(n.callees));
        ul.append(li);
      }
      return ul;
    };
    const calls = document.createElement("p");
    calls.textContent = found.callees.length === 0 ? say("noCalls") : say("calls");
    tree.append(heading, callers, calls);
    if (found.callees.length > 0) tree.append(list(found.callees));
  };

  const draw = (): void => {
    const width = Math.max(720, scroll.clientWidth || 960);
    const options = { width, chosen, onChoose: (id: string) => pick(id) };
    if (view === "sankey") {
      const drawn = drawSankey(svg, data.edges, options);
      natural = { width: drawn.width, height: drawn.height };
      status.textContent = `${say("drawnSankey")}${drawn.dropped > 0 ? ` ${say("loops", drawn.dropped)}` : ""}`;
    } else {
      const drawn = drawMatrix(svg, data.edges, options);
      natural = { width: drawn.width, height: drawn.height };
      status.textContent = `${say("drawnMatrix")}${drawn.moreRows + drawn.moreCols > 0 ? ` ${say("matrixCut", drawn.moreRows + drawn.moreCols)}` : ""}`;
    }
    fit();
    camera.show();
  };
  const pick = (id: string): void => {
    chosen = chosen === id ? null : id;
    choose.value = chosen ?? "";
    renderTree();
    draw();
  };

  // The boxes, for the choice a keyboard and a screen reader use: every box in the data, by name.
  const boxes = new Map<string, string>();
  for (const e of data.edges as Edge[]) {
    boxes.set(boxId(e.sourceKind, e.source), `${e.source} (${e.sourceKind})`);
    boxes.set(boxId(e.targetKind, e.target), `${e.target} (${e.targetKind})`);
  }
  choose.add(new Option(say("chooseNone"), ""));
  for (const [id, text] of [...boxes].sort((a, b) => a[1].localeCompare(b[1]))) choose.add(new Option(text, id));
  choose.addEventListener("change", () => {
    chosen = choose.value === "" ? null : choose.value;
    renderTree();
    draw();
  });

  const buttons = tools.querySelectorAll<HTMLButtonElement>("[data-explorer-view]");
  for (const b of buttons) {
    b.addEventListener("click", () => {
      view = b.getAttribute("data-explorer-view") === "matrix" ? "matrix" : "sankey";
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === b));
      draw();
    });
  }
  const download = part<HTMLButtonElement>("download");
  download?.addEventListener("click", () => {
    download.disabled = true;
    svgToPng(svg)
      .then((blob) => {
        saveAs(blob, pngName(data.release, data.level, data.profile, view));
      })
      .catch(() => {
        status.textContent = say("pngFailed");
      })
      .finally(() => {
        download.disabled = false;
      });
  });

  if (data.edges.length === 0) {
    status.textContent = say("nothing");
    scroll.hidden = true;
    group.hidden = true;
    tools.hidden = true;
    return;
  }
  draw();
}

if (typeof document !== "undefined") mount();
