// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Canvas = string;
export type X = number;
export type Y = number;
export type State = "open" | "narrow" | "hidden";
export type Width = number | null;
export type Zoom = number;
export type X1 = number;
export type Y1 = number;

/**
 * A person's own layout of one canvas, as they saved it; empty when they have saved none.
 */
export interface CanvasLayout {
  canvas: Canvas;
  positions?: Positions;
  dividers?: Dividers;
  panels?: Panels;
  view?: CanvasView | null;
}
export interface Positions {
  [k: string]: CanvasPosition;
}
export interface CanvasPosition {
  x: X;
  y: Y;
}
export interface Dividers {
  [k: string]: number;
}
export interface Panels {
  [k: string]: PanelState;
}
/**
 * 0.7.6 item S.9: a panel as the person left it: open, narrow or hidden, and its width in
 * pixels if they dragged it.
 */
export interface PanelState {
  state: State;
  width?: Width;
}
/**
 * Hand-off 013 item 2 (D-190): a canvas's view as the person left it: its zoom, in percent
 * (the camera's `percent()`), and the drawing's point at the view's middle.
 */
export interface CanvasView {
  zoom: Zoom;
  x: X1;
  y: Y1;
}
