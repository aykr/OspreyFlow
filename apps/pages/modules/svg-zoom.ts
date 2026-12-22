// The shared zoom and full-screen control on a server-drawn SVG canvas: the pipeline canvas and the Domain model's diagram (ADR-155
// decision 6 and Amendment 1; hand-off 001 A; the dataset map, drawn in HTML since draft v9.1, mounts the same camera in `dataset-map.ts`). One module for the two, found by the figure each draws; a figure with no control in
// it is left alone. What the wheel, a drag, the keys and full screen do is the shared camera's (`canvas-camera.ts`, 0.7.6 UX01: the owner's
// UX-1 and D-046), the same on every canvas.
//
//   the percentage   100% is the drawing at its own size; −, + and the keys step it through the shared steps, Ctrl (Cmd) with the wheel
//                    and a pinch zoom about the pointer (a plain wheel scrolls the page: UX-12a, D-190); the drawing is scaled by its width
//                    and height attributes, so its coordinates, and every gesture that reads them (`getScreenCTM`), are unchanged.
//   the floor        D-193: no lower than the larger of 50% and the percentage at which the whole drawing fits the box (the drawing's
//                    size is asked of here: `bounds`); − is `aria-disabled` there, and worked out again on a resize and in full screen.
//   fit              the whole drawing inside the box it scrolls in (never larger than 100%).
//   full screen      the shared module's (`canvas-zoom.ts`): the drawing's region takes the window below the marking, and keeps its zoom
//                    and its middle (no refit: the 83% to 100% jump of UX-1 is gone); the side panel is hidden and brought back by "Show
//                    side column"; Esc, or "Exit full screen (Esc)", leaves.
//   the keys         the dataset map's and the diagram's arrows move the view; the pipeline's arrows choose a box, so Alt and an arrow
//                    move its view (the keys are said in each canvas's description).
// With no script the figure is what the server drew: the drawing at its own size in a box that scrolls, and no control (it is drawn hidden
// by the server's markup and shown here).

import { FLOOR_LEAST, floorPercent, mountCanvasCamera, scrollBoxCamera } from "./canvas-camera.js";
import type { ArrowUse, Size } from "./canvas-camera.js";
import { datasetLayoutPath, mountSavedView, pageCsrf } from "./canvas-view.js";

/** The least a diagram that is read opens at: its 12 px labels are then drawn at 9.6 px or more (ADR-155 Amendment 1). */
const LEAST_READ = 0.8;

/**
 * The percentage a diagram that is read opens at (0.7.6 UX05): fitted to its box's width, never over 100%, and never under the larger of
 * Amendment 1's 80% and D-193's floor (the larger of 50% and the whole drawing fitting the room). The two agree: the floor is at most the
 * width's fit or 50%, so it binds only where the whole drawing fits at more than 80% and the width alone would say less, which cannot
 * happen; it is taken all the same, so the opening zoom is never one the − button could not reach back to.
 */
export function openingPercent(natural: Size, room: Size): number {
  const fitted = room.width > 0 ? Math.min(100, (room.width / natural.width) * 100) : 100;
  return Math.max(LEAST_READ * 100, floorPercent(natural, room), fitted);
}

interface Place {
  /** The figure the control sits in. */
  figure: string;
  /** The box that scrolls the drawing. */
  scroll: string;
  /** What takes the window in full screen. */
  region: string;
  /** The panel full screen hides, if the page has one. */
  side: string | null;
  /** What the canvas's arrow keys already do (the pipeline's choose a box). */
  arrows: ArrowUse;
  /** A diagram that is read and not edited (ADR-155 Amendment 1): its box is a tab stop, named for its keys. */
  pan?: boolean;
  /** A canvas that is edited opens zoomed to fit its column, never above 100% and never below the zoom's least (sol2 015). */
  fit?: boolean;
}

const PLACES: Place[] = [
  { figure: "figure.pipeline-canvas", scroll: ".pipeline-canvas__scroll", region: "figure.pipeline-canvas", side: null, arrows: "alt", fit: true },
  // The Domain model page's diagram: a picture to read, in its own section (ADR-155 Amendment 1).
  { figure: "section.studio-model-diagram", scroll: ".studio-model-diagram__scroll", region: "section.studio-model-diagram", side: null, arrows: "pan", pan: true },
];

function mount(place: Place): void {
  const figure = document.querySelector<HTMLElement>(place.figure);
  const group = figure?.querySelector<HTMLElement>("[data-canvas-zoom]");
  const scroll = figure?.querySelector<HTMLElement>(place.scroll);
  const svg = scroll?.querySelector<SVGSVGElement>("svg");
  if (!figure || !group || !scroll || !svg) return;
  const box = svg.viewBox.baseVal;
  const natural = { width: box?.width || Number(svg.getAttribute("width")), height: box?.height || Number(svg.getAttribute("height")) };
  if (!(natural.width > 0) || !(natural.height > 0)) return;

  let scale = 1;
  const write = (percent: number): void => {
    scale = percent / 100;
    svg.setAttribute("width", String(Math.round(natural.width * scale)));
    svg.setAttribute("height", String(Math.round(natural.height * scale)));
  };
  const fit = (): void => {
    const view = room();
    const fitted = Math.min(1, view.width / natural.width, view.height > 0 ? view.height / natural.height : Infinity);
    write(Math.max(FLOOR_LEAST, (fitted > 0 ? fitted : 1) * 100));
    scroll.scrollLeft = 0;
    scroll.scrollTop = 0;
  };
  /** The room the drawing is seen in. A box as high as its drawing (it grows to its limit) says nothing of what fits, so its height counts
   * where the box is full, or has a limit in pixels; otherwise only its width does. */
  const room = (): { width: number; height: number } => {
    const full = scroll.scrollHeight > scroll.clientHeight + 1;
    const limit = parseFloat(getComputedStyle(scroll).maxHeight);
    return { width: scroll.clientWidth, height: full ? scroll.clientHeight : limit > 0 ? Math.max(limit, scroll.clientHeight) : Infinity };
  };
  if (place.pan === true && !scroll.hasAttribute("tabindex")) {
    // A box a keyboard can reach and move with the arrow keys, whatever the zoom makes of it.
    scroll.setAttribute("tabindex", "0");
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", scroll.getAttribute("data-pan-label") ?? "");
  }
  // Full screen gives the focus to the box: it takes it by script where the page drew it no stop (the pipeline's list is the keyboard's way).
  if (!scroll.hasAttribute("tabindex")) scroll.setAttribute("tabindex", "-1");

  const side = place.side ? document.querySelector<HTMLElement>(place.side) : null;
  const region = document.querySelector<HTMLElement>(place.region) ?? figure;
  const camera = mountCanvasCamera({
    group,
    region,
    canvas: scroll,
    camera: scrollBoxCamera({ scroller: scroll, drawing: svg, read: () => scale * 100, write, fit, extent: () => natural }),
    // D-193: the drawing's size at 100%, and the room it is seen in (the box's width; its height where the box is full or has a limit).
    bounds: () => natural,
    room,
    sideColumn: side,
    keys: { arrows: place.arrows, zoom: true, fit: true },
    describe: place.arrows === "pan" ? "pan" : "alt",
  });
  group.hidden = false;
  // The person's saved view (D-190): the dataset map's and a pipeline's, put back once the canvas has made its own first framing below.
  const keepView = (): void => {
    const canvasName = figure.getAttribute("data-view-canvas");
    const datasetId = figure.getAttribute("data-view-dataset");
    if (!canvasName || !datasetId || !camera.view) return;
    // What the address asked for (the page drew a box chosen, or named a box to focus) is not moved from.
    const asked = figure.querySelector('[class*="--chosen"]') !== null || figure.hasAttribute("data-focus");
    void mountSavedView({ path: datasetLayoutPath(datasetId, canvasName), csrf: pageCsrf(), engine: camera.view, region, asked, page: window }).restore();
  };
  if (place.pan === true) {
    // A diagram to read opens fitted to the box's width, never smaller than the least that keeps its 12 px labels readable (hand-off 005);
    // past that it scrolls sideways, and says so.
    const note = figure.querySelector<HTMLElement>("[data-scroll-note]");
    write(openingPercent(natural, scroll.clientWidth > 0 ? room() : { width: 0, height: 0 }));
    camera.show();
    if (note) note.hidden = scroll.scrollWidth <= scroll.clientWidth + 2;
    keepView();
    return;
  }
  if (place.fit === true) {
    // The whole pipeline in its column when it will go (a drawing wider than the column at the zoom's least scrolls, and the zoom row says so).
    const fitted = scroll.clientWidth > 0 ? scroll.clientWidth / natural.width : 1;
    write(Math.max(FLOOR_LEAST, Math.min(1, fitted) * 100));
    camera.show();
    keepView();
    return;
  }
  write(100);
  camera.show();
  keepView();
}

if (typeof document !== "undefined") for (const place of PLACES) mount(place);
