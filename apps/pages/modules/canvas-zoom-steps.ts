// Zoom by steps for a canvas the server drew whole (the drawing board's picture, the report canvas): −, + and the keys move through the
// shared STEPS and say the percentage; Ctrl (Cmd) and the wheel, or a pinch, zoom a step at a time about the pointer (a plain wheel scrolls the page: UX-12a), a drag on an empty
// part move the view, and full screen keeps the zoom and the middle. All of that is the shared camera's (`canvas-camera.ts`, 0.7.6 UX01),
// and full screen, the percentage's words and Esc are the shared control's (`canvas-zoom.ts`, ADR-155 decision 6), which this mounts and
// does not copy. 100% is the canvas fitted to its region. The canvas's own code is `apply`, which sets an attribute, never a style
// (ADR-152 decision 8). With no script the control is not drawn visible and the page is whole at 100%.
import { mountCanvasCamera, scrollBoxCamera } from "./canvas-camera.js";
import type { CanvasCamera } from "./canvas-camera.js";
import type { CanvasZoom } from "./canvas-zoom.js";

export { STEPS, stepFrom } from "./canvas-camera.js";

export interface StepZoomOptions {
  /** The group the server drew (`ui/canvasZoom.njk`). */
  group: HTMLElement;
  /** What takes the window in full screen. */
  region: HTMLElement;
  /** Takes the focus and keeps it, and its keys. */
  canvas: HTMLElement;
  /** Draws the canvas at `percent` (100 is fitted). */
  apply: (percent: number) => void;
  /** Clears a selection if there is one; true when it did. Defaults to none. */
  clearSelection?: () => boolean;
  /** The box that scrolls the drawing: the region's `.canvas-region__scroll` unless given. */
  scroller?: HTMLElement;
  /** The drawing in the box (the board's picture); the box's own content unless given (the report's text). */
  drawing?: Element;
  /** What a press on is never a pan (an item the canvas moves itself). */
  items?: string;
  /** The drawing's own coordinate size (the board's viewBox): with it the camera gives its view to the saved view. */
  extent?: () => { width: number; height: number } | null;
}

export function mountStepZoom(options: StepZoomOptions): { control: CanvasZoom; percent: () => number; camera: CanvasCamera } {
  let percent = 100;
  // The canvas takes the focus by script only (a stop never drawn into a page that has none): `tabindex="-1"`, set here.
  if (!options.canvas.hasAttribute("tabindex")) options.canvas.setAttribute("tabindex", "-1");
  const scroller = options.scroller ?? options.region.querySelector<HTMLElement>(".canvas-region__scroll") ?? options.region;
  const write = (next: number): void => {
    percent = next;
    options.apply(percent);
  };
  const camera = mountCanvasCamera({
    group: options.group,
    region: options.region,
    canvas: options.canvas,
    surface: scroller,
    noSideColumn: true,
    clearSelection: options.clearSelection ?? (() => false),
    steps: true,
    keys: { arrows: "pan", zoom: true, fit: true },
    describe: "pan",
    ...(options.items !== undefined ? { items: options.items } : {}),
    camera: scrollBoxCamera({
      scroller,
      drawing: options.drawing ?? scroller,
      read: () => percent,
      write,
      ...(options.extent ? { extent: options.extent } : {}),
      fit: () => {
        write(100);
        scroller.scrollLeft = 0;
        scroller.scrollTop = 0;
      },
    }),
  });
  write(100);
  camera.show();
  return { control: camera.control, percent: () => percent, camera };
}
