// The shared zoom and full-screen control's words (ADR-155 decision 6), the same on every canvas: spread into each canvas's own words, so a
// specialist reads one set. `ui/canvasZoom.njk` takes them as `words`.
export const CANVAS_ZOOM_WORDS = {
  zoomGroup: "Zoom",
  zoomOut: "Zoom out",
  zoomIn: "Zoom in",
  zoomFit: "Fit to view",
  fullScreen: "Full screen",
  exitFullScreen: "Exit full screen",
  exitFullScreenEsc: "Exit full screen (Esc)",
  showSideColumn: "Show side column",
  hideSideColumn: "Hide side column",
} as const;

// The same words keyed as the drawing board and the report canvas pass them to `ui/canvasZoom.njk` (`zoomWords`): one source, two shapes
// (merge of izi's canvases and sol's canvaszoom, 13 December 2026).
export const CANVAS_ZOOM_CONTROL_WORDS = {
  group: CANVAS_ZOOM_WORDS.zoomGroup,
  out: CANVAS_ZOOM_WORDS.zoomOut,
  in: CANVAS_ZOOM_WORDS.zoomIn,
  fit: CANVAS_ZOOM_WORDS.zoomFit,
  full: CANVAS_ZOOM_WORDS.fullScreen,
  exit: CANVAS_ZOOM_WORDS.exitFullScreen,
  exitEsc: CANVAS_ZOOM_WORDS.exitFullScreenEsc,
  showSide: CANVAS_ZOOM_WORDS.showSideColumn,
  hideSide: CANVAS_ZOOM_WORDS.hideSideColumn,
} as const;
