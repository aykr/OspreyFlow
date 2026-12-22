// The one motion rule of the pages (izi 026; 0.7.6 item 6.1, motion on the graph, the map and the panels). Every animated move of a camera
// or a layout in the modules takes its time from here: a duration named once (`MOTION_MS`), one easing (`ease`, the design tokens'
// `--ease-graph`), and 0 for a reader who asked for reduced motion (WCAG 2.3.3), so the finished state shows at once. The engines' own
// motion (MapLibre's gesture inertia and label fade, Sigma's wheel, inertia and double-click zoom) is set here too (`mapMotion`,
// `sigmaMotion`). One place, so the answer is the same everywhere it is asked. `test/govuk/reduced-motion.test.ts` RM1 refuses a move in
// any module that does not come through here.
//
// The CSS keeps its own times (`packages/design/tokens.css`'s `--dur-*`, which its reduced-motion block sets to 0); a module writes none.

/** Whether the reader asked for reduced motion. */
export const prefersReducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A move's time: `ms`, or 0 when the reader asked for reduced motion. */
export const motionMs = (ms: number): number => (prefersReducedMotion() ? 0 : ms);

/**
 * Each move's time, in milliseconds, named once. The map's are the frozen v9 prototype's (`map.html`'s `fly()`: fit 500, a place or a
 * group 450 by default, North 350, tilt 450, a turn 250, the zoom row 200); the graph's layout move is `--dur-graph`.
 */
export const MOTION_MS = {
  /** The graph's items moving to a new layout (`--dur-graph`; spec/02 §3.4: "the interpolation at 420ms"). */
  graphLayout: 420,
  /** A graph's camera: the zoom row, + and −, fit, and centring on an item (Sigma's own step time, as UX01 and 5.25 left it). */
  graphCamera: 150,
  /** A map's zoom row and + and − (v9 `zin`/`zout`). */
  mapStep: 200,
  /** A map's turn left or right (v9 `rl`/`rr`). */
  mapTurn: 250,
  /** North up, flat (v9 `north`). */
  mapNorth: 350,
  /** 3D on or off (v9 `tilt`). */
  mapTilt: 450,
  /** To a place, chosen in the table or by `]` and `[`, or into a group pressed (v9 `fly()`'s default). */
  mapSelect: 450,
  /** Fit, to the places (v9 `fit()`). */
  mapFit: 500,
  /** The map following a trail's playhead (not drawn in v9: proposed, kept at its 0.7.5 time). */
  mapFollow: 200,
  /** A place lighting or dimming at a step of the map's Play (MapLibre's own paint fade; MP123). */
  marksFade: 300,
} as const;

export type MotionKind = keyof typeof MOTION_MS;

/** `--ease-graph`: `cubic-bezier(.25,.1,.25,1)`, CSS's own `ease` and MapLibre's default curve. */
export const EASE_CURVE = [0.25, 0.1, 0.25, 1] as const;

/** One coordinate of a cubic Bézier from (0,0) to (1,1) with control points `p1` and `p2`, at `s`. */
const bezier = (p1: number, p2: number, s: number): number => 3 * p1 * s * (1 - s) ** 2 + 3 * p2 * s * s * (1 - s) + s ** 3;

/** The easing: the share of a move done at `t` (0 to 1) of its time, on `EASE_CURVE`, solved for x as CSS does. */
export function ease(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const [x1, y1, x2, y2] = EASE_CURVE;
  let lo = 0;
  let hi = 1;
  let s = t;
  for (let i = 0; i < 40; i++) {
    const x = bezier(x1, x2, s);
    if (Math.abs(x - t) < 1e-7) break;
    if (x < t) lo = s;
    else hi = s;
    s = (lo + hi) / 2;
  }
  return bezier(y1, y2, s);
}

/** A move's options for MapLibre and Sigma alike: its named time through the reader's setting, and the one easing. */
export function motion(kind: MotionKind): { duration: number; easing: (t: number) => number } {
  return { duration: motionMs(MOTION_MS[kind]), easing: ease };
}

/**
 * What a MapLibre map is made with. Under reduced motion: MapLibre's own reading of the setting fixed on (`reduceMotion`: no gesture
 * inertia, and every `easeTo`/`flyTo` it makes itself, its keys and double-click among them, at once) and no label fade. Otherwise nothing,
 * so MapLibre keeps its own live reading and defaults. MapLibre 6.19 has no option for its wheel zoom's own 200 ms smoothing.
 */
export function mapMotion(): { reduceMotion?: true; fadeDuration?: 0 } {
  return prefersReducedMotion() ? { reduceMotion: true, fadeDuration: 0 } : {};
}

/**
 * What a Sigma renderer is set with. Under reduced motion its wheel zoom, its drag's inertia (and the glide it would add) and its
 * double-click zoom are at once; otherwise nothing, so Sigma keeps its defaults (250, 200 and 200 ms).
 */
export function sigmaMotion(): { zoomDuration?: 0; inertiaDuration?: 0; inertiaRatio?: 0; doubleClickZoomingDuration?: 0 } {
  return prefersReducedMotion() ? { zoomDuration: 0, inertiaDuration: 0, inertiaRatio: 0, doubleClickZoomingDuration: 0 } : {};
}
