// The per-person saved view on a canvas (0.7.6 hand-off 013 item 2, the owner's D-190 after UX-1's "saved on the server per user"; ADR-155
// Amendment 3). One small client for the five canvases the layouts API keeps: the dataset map, the pipeline editor, the live graph, the case
// map and the board. The shared camera (`canvas-camera.ts`) says what a canvas's view is; this reads the person's last one once when the
// canvas opens and puts it back, and keeps the next one.
//
//   the door        the same as every other page module's call of the Conduit: `fetch` of the `/v1` path on this origin, the person's
//                   cookie (`credentials: "same-origin"`) and the page's anti-forgery token in `X-CSRF-Token`; the page service forwards it
//                   as the person. `GET` and `PUT /v1/investigations/{case}/layouts/{graph|map|board:<id>}` and
//                   `/v1/datasets/{dataset}/layouts/{dataset-map|pipeline:<id>}`. A `PUT` body is `{"view": {"zoom", "x", "y"}}` and nothing
//                   else, so the person's positions, dividers and panels are untouched. (`sendBeacon` is not used: it can only POST and cannot
//                   carry the token's header, so a page that is going gets a `fetch` with `keepalive`.)
//   reading         once, as the canvas opens (`mountSavedView` starts the `GET`); `restore()` puts the view back when the canvas has made
//                   its own first framing, with no motion, inside the canvas's limits (the engine's own, and D-193's floor).
//   saving          about a second after the last change of zoom or centre; at once when the page is going (`pagehide`); never while
//                   restoring, and never what is already kept.
//   what wins       an explicit Fit by the person, any gesture of theirs before the view came back, and an address that asks for something
//                   (a chosen item, a focus, a place): the view is not put back over them. An address's ask keeps the saved view too: saving
//                   starts only when the person's own first gesture follows.
//   a refusal       a 403, 404, 422, an unreadable answer or no answer on the read: the canvas stays at its default view, nothing is said, and
//                   nothing is saved afterwards. A save that is refused stops saving; one that does not get through is tried again at the next change.
//
// The numbers are stable across sessions: the scaled canvases give their `percent()` and centre in drawing coordinates; Sigma its camera's
// `100 / ratio` and `x`, `y`; MapLibre its level as `100 * 2^level` and its centre as longitude (x) and latitude (y), never its
// `percent()`, which is measured against a zoom that is set again on every load.

/** A canvas's view as the server keeps it: the zoom in percent and the centre in the canvas's own coordinates. */
export interface ViewValue {
  zoom: number;
  x: number;
  y: number;
}

/** What a canvas gives: its view now (null while it cannot say), putting one back with no motion, and a way to hear that it changed. */
export interface ViewEngine {
  read(): ViewValue | null;
  apply(view: ViewValue): void;
  watch?(listener: () => void): void;
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** The saved zoom's and coordinates' bounds, as the server holds them (`packages/schemas/canvas_layouts.py`). */
export const VIEW_ZOOM_LEAST = 0.001;
export const VIEW_ZOOM_MOST = 2e9;
export const VIEW_REACH = 1e9;
/** How long after the last change the view is saved. */
export const SAVE_MS = 1000;

const isNumber = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** A view the server may keep, or null: three finite numbers, the zoom positive and every number inside the bounds. */
export function validView(value: unknown): ViewValue | null {
  if (typeof value !== "object" || value === null) return null;
  const { zoom, x, y } = value as Record<string, unknown>;
  if (!isNumber(zoom) || !isNumber(x) || !isNumber(y)) return null;
  if (zoom < VIEW_ZOOM_LEAST || zoom > VIEW_ZOOM_MOST || Math.abs(x) > VIEW_REACH || Math.abs(y) > VIEW_REACH) return null;
  return { zoom, x, y };
}

/** The route of a case canvas's layout: `graph`, `map` or `board:<id>`. */
export const caseLayoutPath = (caseId: string, canvas: string): string => `/v1/investigations/${encodeURIComponent(caseId)}/layouts/${encodeURIComponent(canvas)}`;
/** The route of a dataset canvas's layout: `dataset-map` or `pipeline:<id>`. */
export const datasetLayoutPath = (datasetId: string, canvas: string): string => `/v1/datasets/${encodeURIComponent(datasetId)}/layouts/${encodeURIComponent(canvas)}`;

// ------------------------------------------------------------------------------------------------ the engines' stable forms

/** What this reads of Sigma's camera. */
export interface SigmaViewCamera {
  getState(): { x: number; y: number; ratio: number };
  setState(state: { x: number; y: number; ratio: number }): unknown;
  getBoundedRatio(ratio: number): number;
  cancelAnimation?(): unknown;
  on(event: "updated", listener: () => void): unknown;
}

/** Sigma's view: the zoom is `100 / ratio` and the centre is the camera's own `x` and `y` (the graph's framed coordinates). Put back at
 * once, inside the camera's own ratio limits, over any move it is making. */
export function sigmaViewEngine(camera: SigmaViewCamera): ViewEngine {
  return {
    read: () => {
      const s = camera.getState();
      return s.ratio > 0 ? { zoom: 100 / s.ratio, x: s.x, y: s.y } : null;
    },
    apply: (view) => {
      camera.cancelAnimation?.();
      camera.setState({ x: view.x, y: view.y, ratio: camera.getBoundedRatio(100 / view.zoom) });
    },
    watch: (listener) => void camera.on("updated", listener),
  };
}

/** What this reads of a MapLibre map. */
export interface MapViewLike {
  getZoom(): number;
  getCenter(): { lng: number; lat: number };
  jumpTo(options: { center: { lng: number; lat: number }; zoom: number }): unknown;
  on(event: string, listener: () => void): unknown;
}

/**
 * The case map's view: the level as `100 * 2^level` and the centre as longitude (x) and latitude (y). Never the page's `percent()`: that is
 * measured against the zoom the map was fitted at, which is set again on every load, so it would mean something else next time. Put back with
 * `jumpTo` (no motion), inside the map's own zoom limits.
 */
export function mapViewEngine(map: MapViewLike): ViewEngine {
  return {
    read: () => {
      const c = map.getCenter();
      return { zoom: 100 * 2 ** map.getZoom(), x: c.lng, y: c.lat };
    },
    apply: (view) => void map.jumpTo({ center: { lng: view.x, lat: view.y }, zoom: Math.log2(view.zoom / 100) }),
    watch: (listener) => void map.on("move", listener),
  };
}

// ------------------------------------------------------------------------------------------------ the client

/** The page's anti-forgery token, as every module reads it (`<meta name="csrf-token">`). */
export const pageCsrf = (): string => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";

export interface SavedViewOptions {
  /** The canvas's layouts route (`caseLayoutPath`, `datasetLayoutPath`). */
  path: string;
  /** The page's anti-forgery token. */
  csrf: string;
  engine: ViewEngine;
  /** The canvas's region: the person's own gestures are heard here (a press, a key, Ctrl and the wheel, Fit). */
  region: HTMLElement;
  /** The address asked for something (a chosen item, a focus, a place): the saved view is not put back over it. */
  asked?: boolean;
  fetcher?: Fetcher;
  /** What is heard of the page going (the window); none in a test that does not need it. */
  page?: Pick<Window, "addEventListener">;
}

export type Restored = "restored" | "none" | "asked" | "person" | "refused";

export interface SavedView {
  /** Puts the saved view back, once, when the canvas has made its first framing; says what it did. Saving starts after it. */
  restore(): Promise<Restored>;
  /** The canvas's view changed (a canvas whose engine has no `watch` says so itself). */
  changed(): void;
}

const same = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const alike = (a: ViewValue, b: ViewValue): boolean => same(a.zoom, b.zoom) && same(a.x, b.x) && same(a.y, b.y);

export function mountSavedView(o: SavedViewOptions): SavedView {
  const fetcher: Fetcher = o.fetcher ?? ((u, i) => fetch(u, i));
  const headers = (): Record<string, string> => ({ Accept: "application/json", "X-CSRF-Token": o.csrf });

  /** The view as the server keeps it now (the last read or the last sent); null while it keeps none. */
  let kept: ViewValue | null = null;
  /** Saving is on once the view has been put back (or not) and nothing was refused. */
  let ready = false;
  let refused = false;
  let restoring = false;
  /** The person did something on the canvas, or fitted it. */
  let person = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // ---- the person's own gestures
  const acts = (): void => {
    person = true;
    if (armed === false) armed = true;
  };
  /** An address's ask holds saving back until the person's first gesture. */
  let armed = o.asked !== true;
  const field = (t: EventTarget | null): boolean => t instanceof Element && t.closest("input, textarea, select, [contenteditable]") !== null;
  o.region.addEventListener("pointerdown", acts, true);
  o.region.addEventListener(
    "keydown",
    (event) => {
      if (!field(event.target)) acts();
    },
    true,
  );
  o.region.addEventListener("wheel", (event) => ((event as WheelEvent).ctrlKey || (event as WheelEvent).metaKey ? acts() : undefined), true);
  o.region.addEventListener(
    "click",
    (event) => {
      if ((event.target as Element | null)?.closest?.('button[data-action="fit"]')) acts();
    },
    true,
  );

  // ---- reading: once, as the canvas opens
  const read: Promise<ViewValue | null | "refused"> = (async () => {
    try {
      const answer = await fetcher(o.path, { method: "GET", credentials: "same-origin", headers: headers() });
      if (answer.status !== 200) return "refused";
      const body = (await answer.json()) as { view?: unknown } | null;
      if (typeof body !== "object" || body === null) return "refused";
      if (body.view === null || body.view === undefined) return null;
      const view = validView(body.view);
      return view === null ? "refused" : view;
    } catch {
      return "refused";
    }
  })();

  // ---- saving
  const send = async (view: ViewValue, leaving: boolean): Promise<void> => {
    try {
      const answer = await fetcher(o.path, {
        method: "PUT",
        credentials: "same-origin",
        ...(leaving ? { keepalive: true } : {}),
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ view: { zoom: view.zoom, x: view.x, y: view.y } }),
      });
      if (answer.ok) kept = view;
      else if (answer.status === 403 || answer.status === 404 || answer.status === 422) refused = true;
    } catch {
      /* not got through: the next change tries again */
    }
  };
  /** The view to save now: the canvas's own, if it is a new one the server may keep. */
  const due = (): ViewValue | null => {
    const now = o.engine.read();
    const view = validView(now);
    if (view === null || (kept !== null && alike(view, kept))) return null;
    return view;
  };
  const changed = (): void => {
    if (!ready || restoring || refused || !armed) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      const view = due();
      if (view !== null) void send(view, false);
    }, SAVE_MS);
  };
  o.engine.watch?.(changed);
  o.page?.addEventListener("pagehide", () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    if (!ready || refused) return;
    const view = due();
    if (view !== null) void send(view, true);
  });

  let restored: Promise<Restored> | undefined;
  return {
    changed,
    restore: () =>
      (restored ??= (async (): Promise<Restored> => {
        const found = await read;
        if (found === "refused") {
          refused = true;
          return "refused";
        }
        kept = found;
        ready = true;
        if (found === null) return "none";
        if (o.asked === true) return "asked";
        if (person) return "person";
        restoring = true;
        try {
          o.engine.apply(found);
        } finally {
          restoring = false;
        }
        return "restored";
      })()),
  };
}
