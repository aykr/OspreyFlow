// The shared frame and camera on a MapLibre map outside the case map (0.7.6 item 5.25; ADR-155 decision 6 and its proposed Amendment 2;
// UX01's `canvas-camera.ts`, applied as the case map applies it): a site plan's map, Add a site's pinning and check maps, and a rule's area
// map. One place, so they behave alike and alike with the case map:
//
//   the row       the frame's −, the percentage, +, fit and full screen (`ui/canvasFrame.njk`). − and + are MapLibre's own step (a whole
//                 zoom level, as the case map's); a second press during a move steps on from where the first is going. The percentage is
//                 the map's zoom against the zoom it was last fitted at (fit is 100%); fit is the map's own (`fit`).
//   the wheel     UX-12a (D-190): a plain wheel and a swipe scroll the page: the shared camera keeps them from MapLibre (a capture-phase
//                 stop on the map's container, before its scroll zoom on the canvas container hears them) and shows the hint. Ctrl or Cmd
//                 with the wheel, and a pinch, are MapLibre's own: it zooms about the pointer and holds the page.
//   a drag        MapLibre's own.
//   the keys      MapLibre's own arrows, + and −, and Shift and an arrow (turn and tilt); the shared camera adds Alt and an arrow, and F or
//                 0 to fit. Said in the map's description.
//   full screen   keeps the zoom and the middle: the map is told its new size and nothing refits (UX-1). Esc clears what the map holds
//                 first (`clearSelection`: the rule area's drawing in progress), then leaves.
//
// The container says its middle (`data-centre`, longitude and latitude to six places) once a move ends, for the browser walks. Moves the row
// asks for take the motion rule (`reducedMotion.ts`), so with reduced motion they are instant. It reads and writes no storage.
import { mountCanvasCamera } from "../canvas-camera.js";
import type { CanvasCamera } from "../canvas-camera.js";
import { MOTION_MS, motion } from "../reducedMotion.js";

/** What this reads of a MapLibre map. */
export interface MapLike {
  getZoom(): number;
  zoomTo(zoom: number, options: { duration: number; easing?: (t: number) => number }): unknown;
  panBy(offset: [number, number], options: { duration: number }): unknown;
  getCenter(): { lng: number; lat: number };
  jumpTo(options: { center: { lng: number; lat: number }; zoom: number }): unknown;
  isMoving(): boolean;
  resize(): unknown;
  on(event: string, listener: () => void): unknown;
  once(event: string, listener: () => void): unknown;
  getContainer(): HTMLElement;
  getCanvas(): HTMLElement;
}

export interface MapCanvasOptions {
  /** The frame's row (`[data-canvas-zoom]`). */
  group: HTMLElement;
  /** What takes the window in full screen. */
  region: HTMLElement;
  map: MapLike;
  /** The map's own fit: the plan's corners, the points placed, the archive's centre. */
  fit: () => void;
  /** Clears what the map holds, if anything; true when it did (Esc's first press). */
  clearSelection?: () => boolean;
}

/** How long a fit may take before the percentage is measured again regardless (the longest eased fit here is the rule's `mapFit`). */
const REBASE_AFTER_MS = MOTION_MS.mapFit + 150;

export function mountMapCamera(o: MapCanvasOptions): CanvasCamera {
  const { group, region, map } = o;
  const container = map.getContainer();
  const canvas = map.getCanvas();
  let base: number | undefined;
  // Where the row's buttons are taking the map: a second press during a move steps on from there (two presses are two zooms).
  let goal: number | undefined;
  map.on("moveend", () => {
    if (!map.isMoving()) goal = undefined;
  });
  const percent = (): number => (base === undefined ? 100 : 100 * 2 ** (map.getZoom() - base));
  const zoomBy = (levels: number): void => {
    goal = (goal ?? map.getZoom()) + levels;
    map.zoomTo(goal, motion("mapStep"));
  };
  group.hidden = false;
  container.setAttribute("data-canvas-grow", "");
  let mounted: CanvasCamera | null = null;
  const show = (): void => mounted?.control.setPercent(Math.round(percent()));
  const rebase = (): void => {
    base = map.getZoom();
    show();
  };
  const fit = (): void => {
    o.fit();
    map.once("moveend", rebase);
    window.setTimeout(rebase, REBASE_AFTER_MS);
  };
  mounted = mountCanvasCamera({
    group,
    region,
    canvas,
    surface: container,
    noSideColumn: true,
    clearSelection: o.clearSelection ?? (() => false),
    wheel: "engine",
    drag: false,
    buttons: false,
    keys: { arrows: "engine", zoom: false, fit: true },
    describe: "pan",
    camera: {
      percent,
      zoomTo: (p) => {
        if (base !== undefined) map.zoomTo(base + Math.log2(p / 100), motion("mapStep"));
      },
      panBy: (dx, dy) => void map.panBy([-dx, -dy], { duration: 0 }),
      fit,
      hold: () => ({ center: map.getCenter(), zoom: map.getZoom() }),
      keep: (held) => {
        map.resize();
        map.jumpTo(held as { center: { lng: number; lat: number }; zoom: number });
      },
      size: () => ({ width: container.clientWidth, height: container.clientHeight }),
    },
  });
  group.addEventListener("click", (event) => {
    const action = (event.target as Element).closest<HTMLButtonElement>("button[data-action]")?.dataset["action"];
    if (action === "zoom-in") zoomBy(1);
    else if (action === "zoom-out") zoomBy(-1);
    else if (action === "fit") fit();
  });
  map.on("zoom", show);
  map.on("moveend", () => {
    const c = map.getCenter();
    container.setAttribute("data-centre", `${c.lng.toFixed(6)},${c.lat.toFixed(6)}`);
  });
  // The first framing is 100%: measured once the map has settled where the page put it.
  map.once("idle", rebase);
  return mounted;
}
