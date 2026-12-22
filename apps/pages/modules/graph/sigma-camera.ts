// The shared frame and camera on a read-only Sigma canvas (0.7.6 item 5.25; ADR-155 decision 6 and its proposed Amendment 2; UX01's
// `canvas-camera.ts`, applied as the live graph applies it): the saved view, Studio Verify's graph, the pipeline's Preview graph and the Map
// step's template graph. One place, so the four behave alike and alike with the live graph:
//
//   the row       the frame's −, the percentage, +, fit and full screen (`ui/canvasFrame.njk`), shown here (the server draws it hidden where
//                 the picture is there without a script). − and + are Sigma's own step (×1.5, as the live graph's), fit is the canvas's
//                 own first framing; the percentage is 100 at that framing.
//   the wheel     UX-12a (D-190): a plain wheel and a swipe scroll the page: the shared camera keeps them from Sigma (a capture-phase stop
//                 on the container, before Sigma's mouse captor on its layer hears them) and shows the hint. Ctrl or Cmd with the wheel,
//                 and a pinch, are Sigma's own: it zooms about the pointer and holds the page.
//   a drag        Sigma's own (it drags the view).
//   the keys      + and − zoom, F or 0 fits (on the focused canvas, never with Ctrl, Alt or Cmd); Alt and an arrow move the view. The
//                 arrows alone stay the canvas's own (they walk the links or the elements). The keys are added to the canvas's description.
//   full screen   keeps the zoom and the middle: Sigma is told its new size and the camera is put back, nothing refits (UX-1). Esc clears
//                 a selection first where the canvas has one (`clearSelection`), then leaves.
//
// A move a button or a key asks for is animated for the motion rule's `graphCamera` time, so with reduced motion it is instant. It reads and writes no storage.
import { mountCanvasCamera } from "../canvas-camera.js";
import type { CanvasCamera } from "../canvas-camera.js";
import { motion } from "../reducedMotion.js";

export interface SigmaState {
  x: number;
  y: number;
  ratio: number;
  angle: number;
}

/** What this reads of Sigma 4's camera. */
export interface SigmaCameraLike {
  ratio: number;
  getState(): SigmaState;
  setState(state: Partial<SigmaState>): unknown;
  animate(state: Partial<SigmaState>, options: { duration: number; easing?: (t: number) => number }): unknown;
  getBoundedRatio(ratio: number): number;
  on(event: "updated", listener: () => void): unknown;
}

/** What this reads of Sigma 4's renderer. */
export interface SigmaLike {
  getCamera(): SigmaCameraLike;
  viewportToFramedGraph(point: { x: number; y: number }): { x: number; y: number };
  resize(): unknown;
  refresh(): unknown;
}

/** Sigma's own zoom step, as the live graph's buttons and keys take it. */
export const SIGMA_ZOOM_STEP = 1.5;
/** The whole graph as Sigma first frames it. */
export const WHOLE_GRAPH: SigmaState = { x: 0.5, y: 0.5, ratio: 1, angle: 0 };

export interface SigmaCanvasOptions {
  /** The frame's row (`[data-canvas-zoom]`). */
  group: HTMLElement;
  /** What takes the window in full screen. */
  region: HTMLElement;
  /** Sigma's container: the focus and the keys. */
  canvas: HTMLElement;
  renderer: SigmaLike;
  /** The canvas's fit; the whole graph by default. */
  fit?: () => Partial<SigmaState>;
  /** Clears the selection if there is one; true when it did (Esc's first press). */
  clearSelection?: () => boolean;
}

export function mountSigmaCamera(o: SigmaCanvasOptions): CanvasCamera {
  const { group, region, canvas, renderer } = o;
  const camera = renderer.getCamera();
  const fitState = o.fit ?? ((): Partial<SigmaState> => WHOLE_GRAPH);
  const move = (state: Partial<SigmaState>): void => void camera.animate(state, motion("graphCamera"));
  const zoomIn = (): void => move({ ratio: camera.getBoundedRatio(camera.ratio / SIGMA_ZOOM_STEP) });
  const zoomOut = (): void => move({ ratio: camera.getBoundedRatio(camera.ratio * SIGMA_ZOOM_STEP) });
  const fit = (): void => move(fitState());
  /** A move of dx, dy screen pixels in the graph's framed units. */
  const screenStep = (dx: number, dy: number): { x: number; y: number } => {
    const a = renderer.viewportToFramedGraph({ x: 0, y: 0 });
    const b = renderer.viewportToFramedGraph({ x: dx, y: dy });
    return { x: b.x - a.x, y: b.y - a.y };
  };
  // Shown here: the server draws the row hidden where the picture stands without a script (the Preview and Map step graphs).
  group.hidden = false;
  canvas.setAttribute("data-canvas-grow", "");
  const mounted = mountCanvasCamera({
    group,
    region,
    canvas,
    noSideColumn: true,
    clearSelection: o.clearSelection ?? (() => false),
    wheel: "engine",
    drag: false,
    buttons: false,
    keys: { arrows: "alt", zoom: false, fit: false },
    describe: "alt",
    camera: {
      percent: () => 100 / camera.ratio,
      zoomTo: (percent) => move({ ratio: camera.getBoundedRatio(100 / percent) }),
      panBy: (dx, dy) => {
        const step = screenStep(dx, dy);
        const state = camera.getState();
        camera.setState({ x: state.x - step.x, y: state.y - step.y });
      },
      fit,
      hold: () => camera.getState(),
      keep: (held) => {
        // The canvas's new size, read now (Sigma reads it on a window resize alone), and the camera as it was: the same zoom and middle.
        renderer.resize();
        camera.setState(held as SigmaState);
        renderer.refresh();
      },
      size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    },
  });
  group.addEventListener("click", (event) => {
    const action = (event.target as Element).closest<HTMLButtonElement>("button[data-action]")?.dataset["action"];
    if (action === "zoom-in") zoomIn();
    else if (action === "zoom-out") zoomOut();
    else if (action === "fit") fit();
  });
  canvas.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") zoomIn();
    else if (event.key === "-" || event.key === "_") zoomOut();
    else if (event.key === "f" || event.key === "F" || event.key === "0") fit();
    else return;
    event.preventDefault();
  });
  // The camera, said on the canvas for the browser walks as the live graph says it (x, y and ratio): never an item.
  const show = (): void => {
    mounted.control.setPercent(100 / camera.ratio);
    const s = camera.getState();
    canvas.setAttribute("data-camera", `${s.x.toFixed(3)},${s.y.toFixed(3)},${s.ratio.toFixed(3)}`);
  };
  camera.on("updated", show);
  show();
  return mounted;
}
