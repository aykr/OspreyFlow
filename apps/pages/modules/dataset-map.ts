// The dataset map's module (hand-off 080; draft v9.1, the owner's D-263; `tree-govuk/studio/dataset-map-drawing.njk`). The server draws
// everything a reader needs with scripts off; this adds what only a script can:
//
//   the lines       each `<path data-from data-to>` the server listed is drawn from its first box's right edge to its second box's left
//                   edge, a curve as v9.1's; a box in a folded group is drawn from (or to) its group's title (v9.2: a folded group
//                   keeps its wires). Redrawn on a fold, an unfold and a resize. Which lines are lit or faded is the server's.
//   the folds       prototype v9.2 (hand-off 097): each group's fold and each run-order stage's fold, links the server drew so they work
//                   with no script, become real buttons with `aria-expanded`; a fold hides its boxes or rows (out of the Tab order).
//                   "Fold every group" and "Fold every stage" (links with no script) become the library's buttons, folding them all or,
//                   when none is open, opening them all. Enter and Space are the native buttons'.
//   the run order   the Show switch (All, Needs you, Deployed) and Find a pipeline filter its rows as you choose and type, opening the
//                   stages that hold a match; with no script they are links and a GET form the server answers.
//
//   the zoom        the shared zoom row and camera (ADR-155 decision 6; `canvas-camera.ts`), as on every canvas: the columns are scaled
//                   (CSS `zoom`) and scroll in their frame; the lines are drawn again at each zoom. The person's saved view (D-190) is
//                   kept as the other canvases keep theirs.
//
// It moves no focus. The saved view is the only request, the camera's own (`canvas-view.ts`).

import { FLOOR_LEAST, mountCanvasCamera, scrollBoxCamera } from "./canvas-camera.js";
import { datasetLayoutPath, mountSavedView, pageCsrf } from "./canvas-view.js";

const SVG = "http://www.w3.org/2000/svg";

/** The columns' zoom now (1 is their own size); the lines' coordinates are the columns' own, so a box's place is read back through it. */
const scales = new WeakMap<HTMLElement, number>();
const scaleOf = (cols: HTMLElement): number => scales.get(cols) ?? 1;

/** A key inside a quoted attribute selector. */
const quoted = (key: string): string => key.replace(/["\\]/g, "\\$&");

/** Where a box's line meets it: the box, or its group's title when the group is folded (v9.2: a folded group keeps its wires); `null` for
 * a box not drawn. */
function anchorOf(box: Element): Element | null {
  const body = box.closest<HTMLElement>(".dataset-map-group__boxes");
  if (body !== null && body.hidden) return body.parentElement?.querySelector(".dataset-map-group__fold") ?? null;
  return box.getClientRects().length === 0 ? null : box;
}

/** Draws every line of one map, in the coordinates of its columns' box. */
export function drawLines(figure: HTMLElement): void {
  const cols = figure.querySelector<HTMLElement>(".dataset-map-cols");
  const svg = figure.querySelector<SVGSVGElement>("svg.dataset-map-wires");
  if (cols === null || svg === null) return;
  svg.setAttribute("width", String(cols.scrollWidth));
  svg.setAttribute("height", String(cols.scrollHeight));
  const origin = cols.getBoundingClientRect();
  // A box's place in the window is zoomed with the columns; the lines are drawn in the columns' own units.
  const k = scaleOf(cols);
  const own = (r: DOMRect): { left: number; right: number; top: number; height: number } => {
    // The browser gives a zoomed element's children's boxes zoomed, as it gives the columns' own (the origin).
    return { left: (r.left - origin.left) / k, right: (r.right - origin.left) / k, top: (r.top - origin.top) / k, height: r.height / k };
  };
  for (const path of Array.from(svg.querySelectorAll<SVGPathElement>("path[data-from][data-to]"))) {
    const from = figure.querySelector(`[data-key="${quoted(path.getAttribute("data-from") ?? "")}"]`);
    const to = figure.querySelector(`[data-key="${quoted(path.getAttribute("data-to") ?? "")}"]`);
    const a = from === null ? null : anchorOf(from);
    const b = to === null ? null : anchorOf(to);
    if (a === null || b === null) {
      path.setAttribute("d", "");
      continue;
    }
    const ra = own(a.getBoundingClientRect());
    const rb = own(b.getBoundingClientRect());
    const x1 = Math.round(ra.right);
    const y1 = Math.round(ra.top + ra.height / 2);
    const x2 = Math.round(rb.left);
    const y2 = Math.round(rb.top + rb.height / 2);
    const mid = Math.round((x1 + x2) / 2);
    path.setAttribute("d", `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`);
  }
}

/** A link the server drew for scripts off, made a real button with `aria-expanded` (rule 13): its children moved, never parsed. */
function buttonFor(link: HTMLAnchorElement, className: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  for (const name of ["aria-expanded", "aria-controls"]) {
    const value = link.getAttribute(name);
    if (value !== null) button.setAttribute(name, value);
  }
  button.append(...Array.from(link.childNodes));
  link.replaceWith(button);
  return button;
}

/** A pair of the server's: the link that works with no script, hidden, and the library's button for the same, shown. */
function swapIn(link: HTMLElement | null, button: HTMLButtonElement | null): HTMLButtonElement | null {
  if (button === null) return null;
  if (link !== null) link.hidden = true;
  button.hidden = false;
  return button;
}

/** Each group's fold (v9.2, hand-off 097 point 1) a button that hides its boxes (out of the Tab order) and redraws the lines; "Fold every
 * group" folds them all, or, when none is open, opens them all again. */
function mountGroups(figure: HTMLElement, doc: Document): void {
  const folds: HTMLButtonElement[] = [];
  const set = (button: HTMLButtonElement, open: boolean): void => {
    button.setAttribute("aria-expanded", String(open));
    const group = button.closest(".dataset-map-group");
    group?.classList.toggle("dataset-map-group--shut", !open);
    const body = group?.querySelector<HTMLElement>(".dataset-map-group__boxes");
    if (body) body.hidden = !open;
  };
  for (const link of Array.from(figure.querySelectorAll<HTMLAnchorElement>("a[data-fold-group]"))) {
    const button = buttonFor(link, "dataset-map-group__fold");
    button.addEventListener("click", () => {
      set(button, button.getAttribute("aria-expanded") !== "true");
      drawLines(figure);
    });
    folds.push(button);
  }
  const every = swapIn(doc.querySelector<HTMLElement>("a[data-fold-groups-link]"), doc.querySelector<HTMLButtonElement>("button[data-fold-groups]"));
  if (every === null) return;
  const words = { fold: every.getAttribute("data-word-fold") ?? "", open: every.getAttribute("data-word-open") ?? "" };
  every.addEventListener("click", () => {
    const anyOpen = folds.some((b) => b.getAttribute("aria-expanded") === "true");
    for (const b of folds) set(b, !anyOpen);
    every.textContent = anyOpen ? words.open : words.fold;
    drawLines(figure);
  });
}

/** The run order (v9.2, hand-off 097 point 2): each stage's fold a button that folds its rows (out of the Tab order), "Fold every stage";
 * the Show switch and Find a pipeline filter the rows as you choose and type, opening the stages that hold a match. */
export function mountRunOrder(doc: Document = document): void {
  const table = doc.querySelector<HTMLTableElement>("table.dataset-map-run__table");
  if (table === null || table.hasAttribute("data-run-mounted")) return;
  table.setAttribute("data-run-mounted", "");
  const folds: HTMLButtonElement[] = [];
  const set = (button: HTMLButtonElement, open: boolean): void => {
    button.setAttribute("aria-expanded", String(open));
    button.closest("tbody")?.classList.toggle("dataset-map-run__body--shut", !open);
  };
  for (const link of Array.from(table.querySelectorAll<HTMLAnchorElement>("a[data-fold-stage]"))) {
    const button = buttonFor(link, "dataset-map-run__stage-button");
    button.addEventListener("click", () => set(button, button.getAttribute("aria-expanded") !== "true"));
    folds.push(button);
  }
  const every = swapIn(doc.querySelector<HTMLElement>("a[data-fold-stages-link]"), doc.querySelector<HTMLButtonElement>("button[data-fold-stages]"));
  if (every !== null && folds.length > 0) {
    const words = { fold: every.getAttribute("data-word-fold") ?? "", open: every.getAttribute("data-word-open") ?? "" };
    every.addEventListener("click", () => {
      const anyOpen = folds.some((b) => b.getAttribute("aria-expanded") === "true");
      for (const b of folds) set(b, !anyOpen);
      every.textContent = anyOpen ? words.open : words.fold;
    });
  }
  const tools = doc.querySelector<HTMLElement>("[data-run-tools]");
  if (tools === null) return;
  const choices = Array.from(tools.querySelectorAll<HTMLAnchorElement>("a[data-show]"));
  const find = tools.querySelector<HTMLInputElement>('input[name="find"]');
  const apply = (): void => {
    const mode = choices.find((c) => c.getAttribute("aria-current") === "true")?.getAttribute("data-show") ?? "all";
    const words = (find?.value ?? "").trim().toLowerCase();
    const active = mode !== "all" || words !== "";
    for (const row of Array.from(table.querySelectorAll<HTMLTableRowElement>("tr.dataset-map-run__row"))) {
      const needs = row.getAttribute("data-needs") === "true";
      const match = (mode === "all" || (mode === "needs") === needs) && (words === "" || (row.getAttribute("data-find") ?? "").includes(words));
      row.hidden = active ? !match : row.hasAttribute("data-past");
    }
    for (const more of Array.from(table.querySelectorAll<HTMLTableRowElement>("tr.dataset-map-run__more"))) more.hidden = active;
    if (!active) return;
    for (const button of folds) {
      const body = button.closest("tbody");
      if (body !== null && Array.from(body.querySelectorAll<HTMLTableRowElement>("tr.dataset-map-run__row")).some((r) => !r.hidden)) set(button, true);
    }
  };
  for (const choice of choices)
    choice.addEventListener("click", (event) => {
      event.preventDefault();
      for (const c of choices) {
        if (c === choice) c.setAttribute("aria-current", "true");
        else c.removeAttribute("aria-current");
      }
      apply();
    });
  find?.addEventListener("input", apply);
  find?.form?.addEventListener("submit", (event) => {
    event.preventDefault();
    apply();
  });
}

/** Mounts the map's module on the page's one map. */
export function mountDatasetMap(doc: Document = document): void {
  mountRunOrder(doc);
  const figure = doc.querySelector<HTMLElement>("figure[data-dataset-map]");
  if (figure === null || figure.hasAttribute("data-dataset-map-mounted")) return;
  figure.setAttribute("data-dataset-map-mounted", "");
  const svg = figure.querySelector("svg.dataset-map-wires");
  if (svg !== null && svg.namespaceURI !== SVG) return;
  mountGroups(figure, doc);
  // A resize, the fonts arriving: the lines again.
  window.addEventListener("resize", () => drawLines(figure));
  void doc.fonts?.ready.then(() => drawLines(figure));
  drawLines(figure);
  mountZoom(figure);
}

/** The map's one CSSOM write (`packages/glass-shared/src/PATTERNS.md`): the columns' CSS `zoom`, and their width held in pixels while
 * zoomed (none at 100%, so they fill the frame again). */
function setDatasetMapZoom(cols: HTMLElement, scale: number, width: number | null): void {
  cols.style.setProperty("zoom", String(scale));
  if (width === null) cols.style.removeProperty("width");
  else cols.style.setProperty("width", `${width}px`);
}

/** The shared zoom row and camera on the map's columns (ADR-155 decision 6), and the person's saved view (D-190). */
function mountZoom(figure: HTMLElement): void {
  const group = figure.querySelector<HTMLElement>("[data-canvas-zoom]");
  const scroll = figure.querySelector<HTMLElement>(".dataset-map-drawing__scroll");
  const cols = figure.querySelector<HTMLElement>(".dataset-map-cols");
  if (group === null || scroll === null || cols === null) return;
  const natural = { width: cols.scrollWidth, height: cols.scrollHeight };
  if (!(natural.width > 0) || !(natural.height > 0)) return;
  const write = (percent: number): void => {
    scales.set(cols, percent / 100);
    // Held at their own width, so the columns scale as one picture rather than flow to fill the frame; at 100% they fill it again.
    setDatasetMapZoom(cols, percent / 100, percent === 100 ? null : natural.width);
    drawLines(figure);
  };
  // The room the columns are seen in: the frame's width; its height only where the frame is full (it grows with the columns).
  const room = (): { width: number; height: number } => ({ width: scroll.clientWidth, height: scroll.scrollHeight > scroll.clientHeight + 1 ? scroll.clientHeight : Infinity });
  const fit = (): void => {
    const view = room();
    const fitted = Math.min(1, view.width / natural.width, view.height / natural.height);
    write(Math.max(FLOOR_LEAST, (fitted > 0 ? fitted : 1) * 100));
    scroll.scrollLeft = 0;
    scroll.scrollTop = 0;
  };
  const region = figure.closest<HTMLElement>(".dataset-map-drawn") ?? figure;
  const camera = mountCanvasCamera({
    group,
    region,
    canvas: scroll,
    camera: scrollBoxCamera({ scroller: scroll, drawing: cols, read: () => scaleOf(cols) * 100, write, fit, extent: () => natural }),
    bounds: () => natural,
    room,
    sideColumn: document.querySelector<HTMLElement>(".dataset-map-panel"),
    keys: { arrows: "pan", zoom: true, fit: true },
    describe: "pan",
  });
  group.hidden = false;
  camera.show();
  const canvasName = figure.getAttribute("data-view-canvas");
  const datasetId = figure.getAttribute("data-view-dataset");
  if (!canvasName || !datasetId || !camera.view) return;
  // What the address asked for (a box chosen) is not moved from.
  const asked = figure.querySelector('[class*="--chosen"]') !== null;
  void mountSavedView({ path: datasetLayoutPath(datasetId, canvasName), csrf: pageCsrf(), engine: camera.view, region, asked, page: window }).restore();
}

mountDatasetMap();
