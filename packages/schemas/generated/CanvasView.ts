// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Zoom = number;
export type X = number;
export type Y = number;

/**
 * Hand-off 013 item 2 (D-190): a canvas's view as the person left it: its zoom, in percent
 * (the camera's `percent()`), and the drawing's point at the view's middle.
 */
export interface CanvasView {
  zoom: Zoom;
  x: X;
  y: Y;
}
