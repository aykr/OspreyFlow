// The drawing board's zoom and full screen (ADR-155 decision 6), for every reader of a board's picture: the shared control, by steps
// (`canvas-zoom-steps.ts`). The picture is an SVG; its width, an attribute, is the percentage of its region, and the region scrolls when
// it is wider than the window. Moving and linking items is `board.ts`'s, which runs alongside for the board's creator.
import { caseLayoutPath, mountSavedView, pageCsrf } from "./canvas-view.js";
import { mountStepZoom } from "./canvas-zoom-steps.js";

function start(): void {
  const region = document.getElementById("board-region");
  const group = region?.querySelector<HTMLElement>("[data-canvas-zoom]") ?? null;
  const svg = region?.querySelector<SVGSVGElement>("svg.board-picture") ?? null;
  if (!region || !group || !svg) return;
  // The control is drawn hidden: without a script nothing of it is offered (the page is whole at 100%).
  group.parentElement?.removeAttribute("hidden");
  const zoom = mountStepZoom({
    group,
    region,
    canvas: region,
    apply: (percent) => svg.setAttribute("width", percent + "%"),
    // The wheel, a drag on an empty part, the keys and full screen are the shared camera's (0.7.6 UX01); a press on an item, its label or
    // its link handle is `board.ts`'s (moving and linking), never a pan.
    drawing: svg,
    items: ".board-picture__item, .board-picture__label, .board-picture__type, .board-picture__handle",
    extent: () => {
      const box = svg.viewBox.baseVal;
      return box && box.width > 0 && box.height > 0 ? { width: box.width, height: box.height } : null;
    },
  });
  // The person's saved view of this board (D-190): its zoom and centre in the picture's own coordinates, put back once. The board takes
  // nothing from the address that moves its view, so nothing is asked.
  const address = new URLSearchParams(window.location.search);
  const caseId = address.get("case");
  const boardId = address.get("board");
  if (caseId && boardId && zoom.camera.view) {
    void mountSavedView({ path: caseLayoutPath(caseId, "board:" + boardId), csrf: pageCsrf(), engine: zoom.camera.view, region, page: window }).restore();
  }
}

start();
