// The report canvas's zoom and full screen (ADR-155 decision 6): the shared control, by steps (`canvas-zoom-steps.ts`). The report's
// blocks are text and tables drawn on the server; zooming sets the content's `data-zoom` (a step of the stylesheet's: CSS `zoom` and a width, never a style or a font-size).
import { mountStepZoom } from "./canvas-zoom-steps.js";

function start(): void {
  const region = document.getElementById("report-region");
  const group = region?.querySelector<HTMLElement>("[data-canvas-zoom]") ?? null;
  const content = region?.querySelector<HTMLElement>("[data-zoom-content]") ?? null;
  if (!region || !group || !content) return;
  // The control is drawn hidden: without a script nothing of it is offered (the page is whole at 100%).
  group.parentElement?.removeAttribute("hidden");
  // The wheel, the keys, a drag between the blocks and full screen are the shared camera's (0.7.6 UX01); a press on a block's text is
  // the text's (a reader selects it), never a pan. The blocks are named by their own mark: the zoom content's one child is the drawing's
  // wrapper (`#report-canvas`), the empty part between the blocks, and naming it kept every press from panning (092, CBD5).
  mountStepZoom({ group, region, canvas: region, apply: (percent) => content.setAttribute("data-zoom", String(percent)), items: "[data-zoom-content] [data-block]" });
}

start();
