// The drawing board's zoom and full screen (ADR-155 decision 6), for every reader of a board's picture: the shared control, by steps
// (`canvas-zoom-steps.ts`). The picture is an SVG; its width, an attribute, is the percentage of its region, and the region scrolls when
// it is wider than the window. Moving and linking items is `board.ts`'s, which runs alongside for the board's creator.
import { mountStepZoom } from "./canvas-zoom-steps.js";

function start(): void {
  const region = document.getElementById("board-region");
  const group = region?.querySelector<HTMLElement>("[data-canvas-zoom]") ?? null;
  const svg = region?.querySelector<SVGSVGElement>("svg.board-picture") ?? null;
  if (!region || !group || !svg) return;
  // The control is drawn hidden: without a script nothing of it is offered (the page is whole at 100%).
  group.parentElement?.removeAttribute("hidden");
  mountStepZoom({
    group,
    region,
    canvas: region,
    apply: (percent) => svg.setAttribute("width", percent + "%"),
  });
}

start();
