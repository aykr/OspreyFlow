// One canvas behaviour on every canvas (0.7.6 UX01; the owner's UX-1; ADR-155 decisions 5 and 6, and its proposed Amendment 2). What a
// pointer, a wheel, a trackpad and the keys do to a canvas's view is written here once; each canvas gives a `Camera` (its engine's own zoom
// and pan) and says which keys it already uses. The zoom row and full screen stay `canvas-zoom.ts`'s, which this mounts and does not copy.
//
//   the wheel        UX-12a (the owner's D-190, which supersedes D-046's wheel zoom; v9's graph page draws it): a plain wheel, and a plain
//                    two-finger swipe, scroll the page: nothing is prevented and the canvas neither zooms nor moves on them. Pinch (the
//                    browser's wheel with Ctrl held) and Ctrl (Cmd on a Mac) with the wheel zoom about the pointer, and the page does not
//                    scroll for those. A plain wheel over the canvas shows a short hint saying so (the frame's words, drawn once for a
//                    region and announced once). A canvas whose engine zooms on the wheel itself (Sigma, MapLibre: `wheel: "engine"`) never
//                    hears a plain wheel (stopped here, in the capture phase, before the engine's own listener); a Ctrl or Cmd wheel goes
//                    on to the engine, which zooms about the pointer and holds the page. A sideways swipe is the page's too (proposed).
//   a drag           on an empty part of the drawing moves the view; a press on anything that takes the focus or acts (a box, a link, a
//                    dot, a button) is that thing's, never a pan, and a drag never ends in a click.
//   the keys         on the focused canvas: Alt (Option on a Mac) and an arrow key move the view on every canvas, whatever the arrows do
//                    there; the arrow keys alone move it where they mean nothing else; + and − zoom by the steps below; F or 0 fits.
//   full screen      in and out keeps the zoom and the centre: the percentage means the same before and after, and the drawing's middle
//                    stays the view's middle. Nothing refits.
//   steps, limits    25% to 400%, the buttons and keys moving through STEPS; a canvas drawn in steps (the report) takes the wheel a step
//                    at a time. A canvas that gives its drawing's `bounds` (the dataset map, the pipeline editor, the domain model's
//                    diagram: D-193) goes no lower than the larger of 50% and the percentage at which the whole drawing fits, by the
//                    buttons, the keys, a pinch and the wheel alike; its zoom row's − is `aria-disabled` there.
//
// Nothing here animates the view (a view moved by the wheel, a drag or a key follows at once), so the reader's reduced-motion setting has
// nothing to stop; the hint fades by the stylesheet's rule (`.app-canvas-wheel-hint`, only where motion is allowed), and an engine's own
// animated move uses `reducedMotion.ts`'s `motionMs`. It reads and writes no storage and sends nothing.

import { containInnerScroll } from "@ospreyflow/glass-shared";

import type { ViewEngine } from "./canvas-view.js";
import { mountCanvasZoom } from "./canvas-zoom.js";
import type { CanvasZoom } from "./canvas-zoom.js";

/** The zoom's steps, in percent, for −, + and the keys, on every canvas the frame draws in steps or by a scale. */
export const STEPS = [25, 50, 75, 100, 125, 150, 200, 300, 400] as const;
/** The least and the most a canvas zooms to, in percent. */
export const LEAST = 25;
export const MOST = 400;
/** The least a canvas that gives its drawing's bounds zooms to, however large the drawing (D-193). */
export const FLOOR_LEAST = 50;
/** How long the hint stays after the last plain wheel (v9's 1.5 s). */
export const HINT_MS = 1500;

/** The drawing's size in pixels at 100%, and the room it is seen in. */
export interface Size {
  width: number;
  height: number;
}

/**
 * The floor of a canvas that gives its bounds (D-193): the larger of 50% and the percentage at which the whole drawing fits the view. A
 * drawing that fits past its own size (a small one) stops at 100%, where the canvas opens it (proposed reading); a view not measured
 * (a box not laid out) leaves the zoom's own least.
 */
export function floorPercent(bounds: Size, view: Size): number {
  if (!(bounds.width > 0) || !(bounds.height > 0) || !(view.width > 0) || !(view.height > 0)) return LEAST;
  const fit = Math.min(view.width / bounds.width, view.height / bounds.height) * 100;
  return Math.max(FLOOR_LEAST, Math.min(100, fit));
}

/** A percentage held inside the limits. */
export function clampPercent(percent: number): number {
  return Math.min(MOST, Math.max(LEAST, percent));
}

/** The next step above or below `percent` (the same one at either end). */
export function stepFrom(percent: number, direction: 1 | -1): number {
  const found = direction === 1 ? STEPS.find((s) => s > percent + 0.5) : [...STEPS].reverse().find((s) => s < percent - 0.5);
  return found ?? (direction === 1 ? (STEPS[STEPS.length - 1] as number) : (STEPS[0] as number));
}

// ------------------------------------------------------------------------------------------------ the wheel

/** What a wheel event carries that the decision reads. */
export interface WheelLike {
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. */
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** What a wheel asks of the view: a zoom by a factor (above 1 is closer), or nothing: the page's (UX-12a). */
export type WheelIntent = { kind: "zoom"; factor: number } | { kind: "page" };

const LINE_PX = 16;
const PAGE_PX = 800;
/** How fast a mouse wheel zooms: a notch of 100 px is a factor of about 1.22, near a step. */
const WHEEL_RATE = 0.002;
/** How fast a pinch (Ctrl and the wheel, in small amounts) zooms. */
const PINCH_RATE = 0.01;
/** Safari and Firefox on a Mac send a mouse wheel's notch as a multiple of this (MapLibre's own test for it). */
const MAC_NOTCH = 4.000244140625;

/**
 * Whether a wheel event came from a mouse wheel rather than a trackpad's two fingers. A wheel with notches says lines or pages, or whole
 * pixels of 50 or more a notch on the vertical axis alone, or the Mac's notch; a trackpad sends small amounts, often fractional, and
 * sideways ones. Since UX-12a it only chooses the rate of a Ctrl or Cmd zoom (a notch, or a pinch's small amounts): a heuristic, as every
 * board tool's is, whose first answer the binding keeps for a gesture's length.
 */
export function isMouseWheel(e: WheelLike): boolean {
  if (e.deltaMode !== 0) return true;
  if (e.deltaX !== 0) return false;
  const y = Math.abs(e.deltaY);
  if (y === 0) return false;
  if (Number.isInteger(e.deltaY) && y >= 50) return true;
  return y % MAC_NOTCH === 0;
}

/** The wheel's decision, by UX-12a (D-190): Ctrl or Cmd with the wheel, and a pinch (which the browser sends as Ctrl and the wheel), zoom;
 * every other wheel, and a swipe in either direction, is the page's. `mouse` overrides the guess at the rate. */
export function wheelIntent(e: WheelLike, mouse: boolean = isMouseWheel(e)): WheelIntent {
  if (!e.ctrlKey && !e.metaKey) return { kind: "page" };
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? PAGE_PX : 1;
  return { kind: "zoom", factor: Math.exp(-e.deltaY * unit * (mouse ? WHEEL_RATE : PINCH_RATE)) };
}

// ------------------------------------------------------------------------------------------------ the keys

/** What the canvas's arrow keys already mean: nothing (`pan`: they move the view), a choice between its items (`alt`: Alt and an arrow
 * moves the view), or its engine's own move (`engine`: the map's, which moves the view itself; Alt and an arrow moves it too). */
export type ArrowUse = "pan" | "alt" | "engine";

export interface KeyRules {
  arrows: ArrowUse;
  /** + and − zoom (false where the canvas's own code already does). */
  zoom: boolean;
  /** F and 0 fit (false where the canvas's own code already does). */
  fit: boolean;
}

export interface KeyLike {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** What a key asks of the view: a move one step towards x, y (-1, 0 or 1 each: where the reader wants to look), a zoom step, or a fit. */
export type KeyIntent = { kind: "pan"; x: number; y: number } | { kind: "zoom"; direction: 1 | -1 } | { kind: "fit" } | null;

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Alt and an arrow, and nothing else held: the move every canvas takes, whatever its arrows mean. */
export const isAltArrow = (e: KeyLike): boolean => e.key in ARROWS && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;

export function keyIntent(e: KeyLike, rules: KeyRules): KeyIntent {
  const arrow = ARROWS[e.key];
  if (arrow) {
    if (isAltArrow(e)) return { kind: "pan", x: arrow[0], y: arrow[1] };
    if (rules.arrows === "pan" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) return { kind: "pan", x: arrow[0], y: arrow[1] };
    return null;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (rules.zoom && (e.key === "+" || e.key === "=")) return { kind: "zoom", direction: 1 };
  if (rules.zoom && (e.key === "-" || e.key === "_")) return { kind: "zoom", direction: -1 };
  if (rules.fit && (e.key === "f" || e.key === "F" || e.key === "0")) return { kind: "fit" };
  return null;
}

/** A key's move, in pixels: a tenth of the view's shorter side, at least 40. */
export const panStep = (width: number, height: number): number => Math.round(Math.max(40, Math.min(width, height) * 0.1));

// ------------------------------------------------------------------------------------------------ a drawing in a box that scrolls

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}

/** Where to scroll so that the point of the drawing under `at` (in the window's pixels) before a zoom is under it after: `before` and
 * `after` are the drawing's box measured with the scroll unchanged. */
export function anchoredScroll(before: Box, after: Box, at: Point, scroll: { left: number; top: number }): { left: number; top: number } {
  const u = before.width > 0 ? (at.x - before.left) / before.width : 0;
  const v = before.height > 0 ? (at.y - before.top) / before.height : 0;
  return { left: scroll.left + (after.left + u * after.width - at.x), top: scroll.top + (after.top + v * after.height - at.y) };
}

/** The point of the drawing at the view's middle, as fractions of the drawing (what full screen keeps). */
export function centreOf(drawing: Box, view: Box): { u: number; v: number } {
  return {
    u: drawing.width > 0 ? (view.left + view.width / 2 - drawing.left) / drawing.width : 0.5,
    v: drawing.height > 0 ? (view.top + view.height / 2 - drawing.top) / drawing.height : 0.5,
  };
}

/** A canvas's view, as its engine moves it. */
export interface Camera {
  /** The zoom, in percent: what the row says. */
  percent(): number;
  /** Zooms to `percent`, holding the point under `at` (the window's pixels) still; the view's middle without one. */
  zoomTo(percent: number, at?: Point): void;
  /** Moves the drawing by dx, dy pixels on the screen (positive: right and down). */
  panBy(dx: number, dy: number): void;
  /** The canvas's own fit. */
  fit(): void;
  /** What full screen keeps, read before it changes the page; `keep` puts it back once the page is laid out again. */
  hold(): unknown;
  keep(held: unknown): void;
  /** The view's size in pixels, for a key's step. */
  size(): { width: number; height: number };
  /** The canvas's view in the stable form the person's saved view keeps (`canvas-view.ts`, D-190): its zoom and centre in its own
   * drawing's coordinates, and putting them back with no motion. None where the canvas keeps none. */
  view?: ViewEngine;
}

export interface ScrollBoxOptions {
  /** The box that scrolls the drawing. */
  scroller: HTMLElement;
  /** The drawing in it; the box itself where the drawing is the box's own content (the report's text). */
  drawing: Element;
  /** The zoom now, in percent. */
  read(): number;
  /** Draws the drawing at `percent` (already within the limits). */
  write(percent: number): void;
  /** The canvas's fit. */
  fit(): void;
  /** The drawing's own coordinate size (an SVG's viewBox): with it the camera gives its view to the saved view (`Camera.view`). */
  extent?: () => Size | null;
}

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** A camera for a drawing in a box that scrolls (the SVG canvases, the board, the report): the zoom is the canvas's own, the move is the
 * box's scroll. */
export function scrollBoxCamera(o: ScrollBoxOptions): Camera {
  const { scroller } = o;
  // The box is held within the window and moved by this camera alone (the theme's `[data-canvas-scroll]`, plain.css).
  scroller.setAttribute("data-canvas-scroll", "");
  /** The drawing's box in the window: its own, or, when the drawing is the box's content, the box's whole scrolled content. */
  const drawn = (): Box => {
    if (o.drawing !== scroller) return boxOf(o.drawing);
    const view = boxOf(scroller);
    return { left: view.left - scroller.scrollLeft, top: view.top - scroller.scrollTop, width: scroller.scrollWidth, height: scroller.scrollHeight };
  };
  const middle = (): Point => {
    const view = boxOf(scroller);
    return { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  };
  const scrollTo = (to: { left: number; top: number }): void => {
    scroller.scrollLeft = Math.max(0, to.left);
    scroller.scrollTop = Math.max(0, to.top);
  };
  const keep = (held: { u: number; v: number }): void => {
    const d = drawn();
    const m = middle();
    scrollTo({ left: scroller.scrollLeft + (d.left + held.u * d.width - m.x), top: scroller.scrollTop + (d.top + held.v * d.height - m.y) });
  };
  // The saved view (D-190): what the camera tells of a change, and the scroll its own restore made (heard later as a scroll event, not a move).
  const watchers: (() => void)[] = [];
  const said = (): void => {
    for (const w of watchers) w();
  };
  let echo: { left: number; top: number } | null = null;
  scroller.addEventListener("scroll", () => {
    const own = echo !== null && echo.left === scroller.scrollLeft && echo.top === scroller.scrollTop;
    echo = null;
    if (!own) said();
  });
  const view: ViewEngine | undefined = o.extent
    ? {
        read: () => {
          const e = o.extent?.();
          if (!e || !(e.width > 0) || !(e.height > 0)) return null;
          const { u, v } = centreOf(drawn(), boxOf(scroller));
          return { zoom: o.read(), x: u * e.width, y: v * e.height };
        },
        apply: (saved) => {
          const e = o.extent?.();
          if (!e || !(e.width > 0) || !(e.height > 0)) return;
          o.write(clampPercent(saved.zoom));
          keep({ u: saved.x / e.width, v: saved.y / e.height });
          echo = { left: scroller.scrollLeft, top: scroller.scrollTop };
        },
        watch: (listener) => void watchers.push(listener),
      }
    : undefined;
  return {
    percent: () => o.read(),
    zoomTo(percent, at) {
      const point = at ?? middle();
      const before = drawn();
      o.write(clampPercent(percent));
      scrollTo(anchoredScroll(before, drawn(), point, { left: scroller.scrollLeft, top: scroller.scrollTop }));
      said();
    },
    panBy(dx, dy) {
      scrollTo({ left: scroller.scrollLeft - dx, top: scroller.scrollTop - dy });
      said();
    },
    fit: () => {
      o.fit();
      said();
    },
    hold: () => centreOf(drawn(), boxOf(scroller)),
    keep: (held) => keep(held as { u: number; v: number }),
    size: () => ({ width: scroller.clientWidth, height: scroller.clientHeight }),
    ...(view ? { view } : {}),
  };
}

// ------------------------------------------------------------------------------------------------ the binding

export interface CanvasCameraOptions {
  /** The zoom row the frame drew (`ui/canvasZoom.njk`). */
  group: HTMLElement;
  /** What takes the window in full screen. */
  region: HTMLElement;
  /** The canvas: takes the focus, and its keys. */
  canvas: HTMLElement;
  /** Where the wheel and a drag are read: the canvas unless given (the box that scrolls, the map's frame). */
  surface?: HTMLElement;
  camera: Camera;
  sideColumn?: HTMLElement | null;
  noSideColumn?: boolean;
  clearSelection?: () => boolean;
  /** `camera`: this module zooms on Ctrl or Cmd and the wheel, and a pinch (the default); `engine`: the canvas's engine zooms on those
   * itself (Sigma, MapLibre): this module keeps a plain wheel from it (the page scrolls) and lets those through. */
  wheel?: "camera" | "engine";
  /** The drawing's size in pixels at 100%, for a canvas that stops zooming out where the whole drawing fits (D-193); none: the zoom's
   * least of 25%. `null` while it cannot be read. */
  bounds?: () => Size | null;
  /** The room the drawing is seen in, for `bounds`; the camera's `size()` unless given (a box that is as high as its drawing says). */
  room?: () => Size;
  /** Drag on an empty part to move the view (false where the engine drags itself). Default true. */
  drag?: boolean;
  /** What the canvas's keys already do. Default: the arrows move, + − zoom, F 0 fit. */
  keys?: KeyRules;
  /** This module works the row's −, + and fit (false where the canvas's own code does). Default true. */
  buttons?: boolean;
  /** A canvas drawn in steps (the report's text): the wheel moves a step at a time. */
  steps?: boolean;
  /** What a press on is never a pan, beyond what takes the focus or acts. */
  items?: string;
  /** The keys' words added to the canvas's description (`aria-describedby`), from the row's `data-label-keys-*`; none where the canvas
   * says its keys itself. */
  describe?: "pan" | "alt" | null;
  /** Said after full screen changes and the view is kept. */
  onFull?: (full: boolean) => void;
}

export interface CanvasCamera {
  control: CanvasZoom;
  /** Writes the percentage the camera has now. */
  show(): void;
  /** The camera's view for the person's saved view, put back inside the limits (the zoom's 25% to 400%, or D-193's floor where the canvas
   * gave its bounds, and the engine's own) and the row shown after; none where the camera gives none. */
  view?: ViewEngine;
}

const KEY_WORDS: Record<string, string> = {
  pan: "Arrow keys move the view; plus and minus zoom; F or 0 fits. Hold Ctrl (\u2318 on a Mac) and scroll, or pinch, to zoom at the pointer; dragging an empty part moves the view.",
  alt: "Alt (Option on a Mac) and an arrow key move the view; plus and minus zoom; F or 0 fits. Hold Ctrl (\u2318 on a Mac) and scroll, or pinch, to zoom at the pointer; dragging an empty part moves the view.",
};

/** What takes the focus or acts: a press on it is never a pan, and a key in a field is the field's. */
const ACTS = "a, button, input, select, textarea, summary, label, [contenteditable], [role='button'], [tabindex]";
const isField = (target: EventTarget | null): boolean =>
  target instanceof Element && (target.closest("input, textarea, select, [contenteditable]") !== null);

/** A gesture's first answer is kept while its events come closer together than this (a swipe's momentum is not read as a wheel). */
const GESTURE_MS = 160;
/** A pointer moved less than this is a press, not a drag. */
const DRAG_PX = 4;
/** A canvas in steps takes a step once the wheel has asked for this much (about one notch). */
const STEP_LOG = Math.log(1.15);

let described = 0;
/** The hint drawn for each region: one element for a region, whatever cameras it has. */
const hints = new WeakMap<HTMLElement, HTMLElement>();

export function mountCanvasCamera(options: CanvasCameraOptions): CanvasCamera {
  const { group, region, canvas, camera } = options;
  const surface = options.surface ?? canvas;
  const keys: KeyRules = options.keys ?? { arrows: "pan", zoom: true, fit: true };
  const doc = canvas.ownerDocument;
  const view = doc.defaultView;
  const later = (run: () => void): void => {
    if (view && typeof view.requestAnimationFrame === "function") view.requestAnimationFrame(() => run());
    else setTimeout(run, 0);
  };

  let held: unknown = null;
  const outButton = group.querySelector<HTMLButtonElement>('button[data-action="zoom-out"]');
  const outName = outButton?.getAttribute("aria-label") ?? "";
  const outLeast = group.getAttribute("data-label-out-least");
  const control = mountCanvasZoom({
    group,
    region,
    canvas,
    clearSelection: options.clearSelection ?? (() => false),
    ...(options.sideColumn !== undefined ? { sideColumn: options.sideColumn } : {}),
    ...(options.noSideColumn !== undefined ? { noSideColumn: options.noSideColumn } : {}),
    onBeforeChange: () => {
      held = camera.hold();
    },
    onChange: (full) => {
      // Full screen in and out keeps the zoom and the middle (UX-1): put back now, and again once the page has drawn its new layout.
      const kept = held;
      if (kept !== null) camera.keep(kept);
      show();
      later(() => {
        if (kept !== null) camera.keep(kept);
        show();
        options.onFull?.(full);
      });
    },
  });
  /** The lowest this canvas zooms to now: 25%, or D-193's floor where it gave its drawing's bounds. */
  const least = (): number => {
    const bounds = options.bounds?.();
    if (!options.bounds || !bounds) return LEAST;
    return floorPercent(bounds, options.room ? options.room() : camera.size());
  };
  /** A zoom held inside the limits; where there is a floor, a canvas already under it (full screen's larger view) is not pushed up. */
  const clampZoom = (percent: number): number =>
    options.bounds ? Math.min(MOST, Math.max(Math.min(camera.percent(), least()), percent)) : clampPercent(percent);
  function show(): void {
    control.setPercent(camera.percent());
    if (!options.bounds || !outButton) return;
    // − says so where it can go no lower: `aria-disabled` (still reachable, as the tree's), and its words.
    const atFloor = camera.percent() <= least() + 0.5;
    outButton.setAttribute("aria-disabled", String(atFloor));
    const name = atFloor && outLeast ? outLeast : outName;
    outButton.setAttribute("aria-label", name);
    outButton.setAttribute("title", name);
  }
  const zoomStep = (direction: 1 | -1, at?: Point): void => {
    const now = camera.percent();
    const target = direction === 1 ? stepFrom(now, 1) : Math.max(stepFrom(now, -1), options.bounds ? Math.min(now, least()) : LEAST);
    if (direction === -1 && options.bounds && target >= now - 0.01) return;
    camera.zoomTo(target, at);
    show();
  };
  const fit = (): void => {
    camera.fit();
    show();
  };
  // The floor moves with the room: a window resize works it out again (full screen does, through `onChange`).
  if (options.bounds) view?.addEventListener("resize", show);

  if (options.buttons !== false) {
    group.addEventListener("click", (event) => {
      const action = (event.target as Element).closest<HTMLButtonElement>("button[data-action]")?.dataset["action"];
      if (action === "zoom-in") zoomStep(1);
      else if (action === "zoom-out") zoomStep(-1);
      else if (action === "fit") fit();
    });
  }

  // ---- the hint (UX-12a): v9's words, centred over the canvas, once for a region, in a polite status written once
  const hintWords = group.getAttribute("data-label-hint");
  let hint: HTMLElement | null = null;
  if (hintWords) {
    hint = hints.get(region) ?? null;
    if (hint === null) {
      const host = surface.parentElement ?? surface;
      // The hint is centred on its host, which must be a positioned box: one drawn in the page's flow is made one by an attribute the
      // stylesheet reads (never a style written here).
      if (view && view.getComputedStyle(host).position === "static") host.setAttribute("data-canvas-wheel-anchor", "");
      hint = doc.createElement("div");
      hint.className = "app-canvas-wheel-hint";
      hint.setAttribute("role", "status");
      hint.setAttribute("aria-live", "polite");
      host.append(hint);
      hints.set(region, hint);
    }
  }
  let hintTimer: number | undefined;
  const showHint = (): void => {
    if (hint === null) return;
    if (hint.textContent === "") {
      // Written the first time only: a change of words is what a status announces, so it is said once, not on every wheel.
      const mac = /Mac|iPhone|iPad|iPod/.test(view?.navigator.platform || view?.navigator.userAgent || "");
      hint.textContent = (mac ? group.getAttribute("data-label-hint-mac") : null) ?? hintWords ?? "";
    }
    hint.setAttribute("data-shown", "");
    if (hintTimer !== undefined) view?.clearTimeout(hintTimer);
    const shown = hint;
    hintTimer = view?.setTimeout(() => shown.removeAttribute("data-shown"), HINT_MS);
  };

  // ---- the wheel
  let gesture: { mouse: boolean; at: number } | null = null;
  let stepWant = 0;
  surface.addEventListener(
    "wheel",
    (event: WheelEvent) => {
      const now = event.timeStamp || Date.now();
      const mouse = gesture !== null && now - gesture.at < GESTURE_MS ? gesture.mouse : isMouseWheel(event);
      gesture = { mouse, at: now };
      const intent = wheelIntent(event, mouse);
      if (intent.kind === "page") {
        // The page scrolls: nothing is prevented. An engine that zooms on any wheel it hears (Sigma's mouse captor, MapLibre's scroll
        // zoom, on a layer inside the surface) never hears this one.
        if (options.wheel === "engine") event.stopImmediatePropagation();
        showHint();
        return;
      }
      if (options.wheel === "engine") return; // Ctrl, Cmd or a pinch: the engine zooms at the pointer, and holds the page itself
      event.preventDefault();
      const at = { x: event.clientX, y: event.clientY };
      if (options.steps === true) {
        stepWant += Math.log(intent.factor);
        if (Math.abs(stepWant) < STEP_LOG) return;
        const direction = stepWant > 0 ? 1 : -1;
        stepWant = 0;
        zoomStep(direction, at);
        return;
      }
      const wanted = clampZoom(camera.percent() * intent.factor);
      if (Math.abs(wanted - camera.percent()) < 0.01) return;
      camera.zoomTo(wanted, at);
      show();
    },
    { passive: false, capture: true },
  );
  // The canvas's own wheel ends at the canvas: a plain wheel over it never reaches `containInnerScroll` below, so a box that scrolls
  // (the drawing's own, once zoomed) hands the page on at its end instead of trapping it.
  surface.addEventListener("wheel", (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
  });
  // A scrolling box inside the region apart from the canvas (a side panel, a list) holds the page at its end, as everywhere else (the
  // owner's ruling of 15 November 2026).
  containInnerScroll(region);

  // ---- a drag on an empty part
  if (options.drag !== false) {
    surface.setAttribute("data-canvas-drag", "");
    const skip = options.items ? `${ACTS}, ${options.items}` : ACTS;
    let from: { id: number; x: number; y: number; moved: boolean } | null = null;
    surface.addEventListener("pointerdown", (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType === "touch") return;
      const hit = (event.target as Element | null)?.closest(skip);
      if (hit && hit !== surface && hit !== canvas && surface.contains(hit)) return;
      from = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    });
    surface.addEventListener("pointermove", (event: PointerEvent) => {
      if (from === null) return;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (!from.moved) {
        if (Math.hypot(dx, dy) < DRAG_PX) return;
        from.moved = true;
        surface.setAttribute("data-panning", "");
        if (typeof surface.setPointerCapture === "function" && event.pointerId !== undefined) {
          try {
            surface.setPointerCapture(event.pointerId);
          } catch {
            /* a pointer already gone: the drag ends on its own */
          }
        }
      }
      from.x = event.clientX;
      from.y = event.clientY;
      camera.panBy(dx, dy);
    });
    const end = (event: PointerEvent): void => {
      if (from === null) return;
      const moved = from.moved;
      from = null;
      surface.removeAttribute("data-panning");
      if (typeof surface.hasPointerCapture === "function" && event.pointerId !== undefined && surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
      if (moved) {
        // A drag never ends in a click on what it was let go over.
        const swallow = (click: Event): void => {
          click.stopPropagation();
          click.preventDefault();
        };
        surface.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => surface.removeEventListener("click", swallow, { capture: true }), 0);
      }
    };
    surface.addEventListener("pointerup", end);
    surface.addEventListener("pointercancel", end);
  }

  // ---- the keys
  const act = (intent: NonNullable<KeyIntent>): void => {
    if (intent.kind === "pan") {
      const size = camera.size();
      const step = panStep(size.width, size.height);
      camera.panBy(-intent.x * step, -intent.y * step);
    } else if (intent.kind === "zoom") zoomStep(intent.direction);
    else fit();
  };
  // Alt and an arrow first, before the canvas's own keys (a box's, an item's): it moves the view on every canvas, and nothing else.
  canvas.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      if (!isAltArrow(event) || isField(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      act(keyIntent(event, keys) as NonNullable<KeyIntent>);
    },
    { capture: true },
  );
  // The rest after the canvas's own: a key it has used is left alone.
  canvas.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.defaultPrevented || isField(event.target)) return;
    const intent = keyIntent(event, keys.arrows === "engine" ? { ...keys, arrows: "alt" } : keys);
    if (intent === null) return;
    event.preventDefault();
    act(intent);
  });

  // ---- the keys, said
  if (options.describe) {
    const words = group.getAttribute(`data-label-keys-${options.describe}`) ?? KEY_WORDS[options.describe] ?? "";
    if (words !== "") {
      described += 1;
      const said = doc.createElement("span");
      said.id = `canvas-keys-${described}`;
      said.hidden = true;
      said.textContent = words;
      group.after(said);
      const own = canvas.getAttribute("aria-describedby");
      canvas.setAttribute("aria-describedby", own ? `${own} ${said.id}` : said.id);
    }
  }

  show();
  const given = camera.view;
  const saved: ViewEngine | undefined = given
    ? {
        read: () => given.read(),
        apply: (want) => {
          given.apply({ ...want, zoom: Math.min(MOST, Math.max(options.bounds ? least() : LEAST, want.zoom)) });
          show();
        },
        ...(given.watch ? { watch: (listener: () => void) => given.watch?.(listener) } : {}),
      }
    : undefined;
  return { control, show, ...(saved ? { view: saved } : {}) };
}
