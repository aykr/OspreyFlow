// Zoom by steps for a canvas the server drew whole (the drawing board's picture, the report canvas): −, + and fit move through STEPS and
// say the percentage; full screen, the percentage's words and Esc are the shared control's (`canvas-zoom.ts`, ADR-155 decision 6), which
// this mounts and does not copy. 100% is the canvas fitted to its region. The canvas's own code is `apply`, which sets an attribute, never
// a style (ADR-152 decision 8). With no script the control is not drawn visible and the page is whole at 100%.
import { mountCanvasZoom } from "./canvas-zoom.js";
import type { CanvasZoom } from "./canvas-zoom.js";

export const STEPS = [25, 50, 75, 100, 125, 150, 200, 300, 400] as const;

export interface StepZoomOptions {
  /** The group the server drew (`ui/canvasZoom.njk`). */
  group: HTMLElement;
  /** What takes the window in full screen. */
  region: HTMLElement;
  /** Takes the focus and keeps it. */
  canvas: HTMLElement;
  /** Draws the canvas at `percent` (100 is fitted). */
  apply: (percent: number) => void;
  /** Clears a selection if there is one; true when it did. Defaults to none. */
  clearSelection?: () => boolean;
}

/** The next step above or below `percent` (the same one at either end). */
export function stepFrom(percent: number, direction: 1 | -1): number {
  const found = direction === 1 ? STEPS.find((s) => s > percent) : [...STEPS].reverse().find((s) => s < percent);
  return found ?? (direction === 1 ? (STEPS[STEPS.length - 1] as number) : (STEPS[0] as number));
}

export function mountStepZoom(options: StepZoomOptions): { control: CanvasZoom; percent: () => number } {
  let percent = 100;
  // The canvas takes the focus by script only (a stop never drawn into a page that has none): `tabindex="-1"`, set here.
  if (!options.canvas.hasAttribute("tabindex")) options.canvas.setAttribute("tabindex", "-1");
  const control = mountCanvasZoom({
    group: options.group,
    region: options.region,
    canvas: options.canvas,
    noSideColumn: true,
    clearSelection: options.clearSelection ?? (() => false),
    onChange: () => set(100),
  });
  function set(next: number): void {
    percent = next;
    options.apply(percent);
    control.setPercent(percent);
  }
  for (const button of Array.from(options.group.querySelectorAll<HTMLButtonElement>("button[data-action]"))) {
    const action = button.getAttribute("data-action");
    if (action === "zoom-in") button.addEventListener("click", () => set(stepFrom(percent, 1)));
    else if (action === "zoom-out") button.addEventListener("click", () => set(stepFrom(percent, -1)));
    else if (action === "fit") button.addEventListener("click", () => set(100));
  }
  set(100);
  return { control, percent: () => percent };
}
