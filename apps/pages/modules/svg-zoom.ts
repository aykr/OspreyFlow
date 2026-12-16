// The shared zoom and full-screen control on a server-drawn SVG canvas: the dataset map and the pipeline canvas (ADR-155 decision 6;
// hand-off 001 A). One module for both, found by the figure each draws; a figure with no control in it is left alone.
//
//   the percentage   100% is the drawing at its own size; − and + step it by a quarter (25% to 400%); the drawing is scaled by its width
//                    and height attributes, so its coordinates, and every gesture that reads them (`getScreenCTM`), are unchanged.
//   fit              the whole drawing inside the box it scrolls in (never larger than 100%).
//   full screen      the shared module's (`canvas-zoom.ts`): the drawing's region takes the window below the marking; the side panel is
//                    hidden and brought back by "Show side column"; Esc, or "Exit full screen (Esc)", leaves.
// With no script the figure is what the server drew: the drawing at its own size in a box that scrolls, and no control (it is drawn hidden
// by the server's markup and shown here).

import { mountCanvasZoom } from "./canvas-zoom.js";

const STEP = 1.25;
const LEAST = 0.25;
const MOST = 4;
/** The least a diagram that is read opens at: its 12 px labels are then drawn at 9.6 px or more (ADR-155 Amendment 1). */
const LEAST_READ = 0.8;

interface Place {
  /** The figure the control sits in. */
  figure: string;
  /** The box that scrolls the drawing (its boxes are the tab stops; the box itself is not one). */
  scroll: string;
  /** What takes the window in full screen. */
  region: string;
  /** The panel full screen hides, if the page has one. */
  side: string | null;
  /** A diagram that is read and not edited (ADR-155 Amendment 1): pans by dragging, and its box takes the arrow keys. */
  pan?: boolean;
  /** A canvas that is edited opens zoomed to fit its column, never above 100% and never below the zoom's least (sol2 015). */
  fit?: boolean;
}

const PLACES: Place[] = [
  { figure: "figure.dataset-map-drawing", scroll: ".dataset-map-drawing__scroll", region: ".dataset-map-layout", side: ".dataset-map-panel" },
  { figure: "figure.pipeline-canvas", scroll: ".pipeline-canvas__scroll", region: "figure.pipeline-canvas", side: null, fit: true },
  // The Domain model page's diagram: a picture to read, in its own section (ADR-155 Amendment 1).
  { figure: "section.studio-model-diagram", scroll: ".studio-model-diagram__scroll", region: "section.studio-model-diagram", side: null, pan: true },
];

/** Drag to pan: the box that scrolls the drawing follows the pointer (the arrow keys scroll it natively, the box being a stop of the page). */
function dragToPan(scroll: HTMLElement): void {
  let from: { x: number; y: number; left: number; top: number } | null = null;
  scroll.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target as Element).closest("a, button, input, select, textarea, summary")) return;
    from = { x: event.clientX, y: event.clientY, left: scroll.scrollLeft, top: scroll.scrollTop };
    scroll.setAttribute("data-panning", "");
    scroll.setPointerCapture(event.pointerId);
  });
  scroll.addEventListener("pointermove", (event) => {
    if (from === null) return;
    scroll.scrollLeft = from.left - (event.clientX - from.x);
    scroll.scrollTop = from.top - (event.clientY - from.y);
  });
  const end = (event: PointerEvent): void => {
    if (from === null) return;
    from = null;
    scroll.removeAttribute("data-panning");
    if (scroll.hasPointerCapture(event.pointerId)) scroll.releasePointerCapture(event.pointerId);
  };
  scroll.addEventListener("pointerup", end);
  scroll.addEventListener("pointercancel", end);
}

function mount(place: Place): void {
  const figure = document.querySelector<HTMLElement>(place.figure);
  const group = figure?.querySelector<HTMLElement>("[data-canvas-zoom]");
  const scroll = figure?.querySelector<HTMLElement>(place.scroll);
  const svg = scroll?.querySelector<SVGSVGElement>("svg");
  if (!figure || !group || !scroll || !svg) return;
  const box = svg.viewBox.baseVal;
  const natural = { width: box.width || Number(svg.getAttribute("width")), height: box.height || Number(svg.getAttribute("height")) };
  if (!(natural.width > 0) || !(natural.height > 0)) return;

  let scale = 1;
  const apply = (next: number): void => {
    scale = Math.min(MOST, Math.max(LEAST, next));
    svg.setAttribute("width", String(Math.round(natural.width * scale)));
    svg.setAttribute("height", String(Math.round(natural.height * scale)));
    control.setPercent(Math.round(scale * 100));
  };
  const fit = (): void => {
    const room = { width: scroll.clientWidth, height: scroll.clientHeight };
    const fitted = Math.min(1, room.width / natural.width, room.height > 0 ? room.height / natural.height : Infinity);
    apply(fitted > 0 ? fitted : 1);
    scroll.scrollTo({ left: 0, top: 0 });
  };

  const side = place.side ? document.querySelector<HTMLElement>(place.side) : null;
  const region = document.querySelector<HTMLElement>(place.region) ?? figure;
  const control = mountCanvasZoom({
    group,
    region,
    canvas: scroll,
    clearSelection: () => false,
    sideColumn: side,
    onChange: () => window.setTimeout(() => (scale < 1 ? fit() : undefined), 60),
  });
  group.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-action]");
    const action = button?.dataset["action"];
    if (action === "zoom-in") apply(scale * STEP);
    else if (action === "zoom-out") apply(scale / STEP);
    else if (action === "fit") fit();
  });
  group.hidden = false;
  if (place.pan === true) {
    // A box a keyboard can reach and scroll with the arrow keys, whatever the zoom makes of it; a pointer drags the picture.
    if (!scroll.hasAttribute("tabindex")) {
      scroll.setAttribute("tabindex", "0");
      scroll.setAttribute("role", "region");
      scroll.setAttribute("aria-label", scroll.getAttribute("data-pan-label") ?? "");
    }
    dragToPan(scroll);
  }
  if (place.pan === true) {
    // A diagram to read opens fitted to the box's width, never smaller than the least that keeps its 12 px labels readable (hand-off 005);
    // past that it scrolls sideways, and says so.
    const note = figure.querySelector<HTMLElement>("[data-scroll-note]");
    const fitted = scroll.clientWidth > 0 ? scroll.clientWidth / natural.width : 1;
    apply(Math.max(LEAST_READ, Math.min(1, fitted)));
    if (note) note.hidden = scroll.scrollWidth <= scroll.clientWidth + 2;
    return;
  }
  if (place.fit === true) {
    // The whole pipeline in its column when it will go (a drawing wider than the column at the zoom's least scrolls, and the zoom row says so).
    const fitted = scroll.clientWidth > 0 ? scroll.clientWidth / natural.width : 1;
    apply(Math.min(1, fitted));
    return;
  }
  apply(1);
}

if (typeof document !== "undefined") for (const place of PLACES) mount(place);
