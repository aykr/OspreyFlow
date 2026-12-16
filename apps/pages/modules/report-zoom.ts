// The report canvas's zoom and full screen (ADR-155 decision 6): the shared control, by steps (`canvas-zoom-steps.ts`). The report's
// blocks are text and tables drawn on the server; zooming sets the region's `data-zoom` (a step of the stylesheet's, never a style).
import { mountStepZoom } from "./canvas-zoom-steps.js";

function start(): void {
  const region = document.getElementById("report-region");
  const group = region?.querySelector<HTMLElement>("[data-canvas-zoom]") ?? null;
  const content = region?.querySelector<HTMLElement>("[data-zoom-content]") ?? null;
  if (!region || !group || !content) return;
  // The control is drawn hidden: without a script nothing of it is offered (the page is whole at 100%).
  group.parentElement?.removeAttribute("hidden");
  mountStepZoom({ group, region, canvas: region, apply: (percent) => content.setAttribute("data-zoom", String(percent)) });
}

start();
