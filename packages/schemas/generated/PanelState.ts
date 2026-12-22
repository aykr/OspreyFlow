// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type State = "open" | "narrow" | "hidden";
export type Width = number | null;

/**
 * 0.7.6 item S.9: a panel as the person left it: open, narrow or hidden, and its width in
 * pixels if they dragged it.
 */
export interface PanelState {
  state: State;
  width?: Width;
}
