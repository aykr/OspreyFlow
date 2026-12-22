// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type Positions = {
  [k: string]: CanvasPosition;
} | null;
export type X = number;
export type Y = number;
export type Dividers = {
  /**
   * This interface was referenced by `undefined`'s JSON-Schema definition
   * via the `patternProperty` "^[a-z][a-z0-9-]{0,40}$".
   */
  [k: string]: number;
} | null;
export type Panels = {
  [k: string]: PanelState;
} | null;
export type State = "open" | "narrow" | "hidden";
export type Width = number | null;
export type Zoom = number;
export type X1 = number;
export type Y1 = number;

/**
 * What a person saves of a canvas: its positions, its dividers, its panels, its view, or any
 * of them. What is left out is kept as it was.
 */
export interface CanvasLayoutInput {
  positions?: Positions;
  dividers?: Dividers;
  panels?: Panels;
  view?: CanvasView | null;
}
export interface CanvasPosition {
  x: X;
  y: Y;
}
/**
 * 0.7.6 item S.9: a panel as the person left it: open, narrow or hidden, and its width in
 * pixels if they dragged it.
 *
 * This interface was referenced by `undefined`'s JSON-Schema definition
 * via the `patternProperty` "^[a-z][a-z0-9-]{0,40}$".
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
