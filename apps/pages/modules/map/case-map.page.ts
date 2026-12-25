// The case map page's map (slice GG5b2; ADR-152 decisions 1, 3, 8 and 9; scenario MP's case-map rows), reworked in 0.7.5 batch 7 so the map
// library owns the camera (piece 2; R29, which reverses the ruling on slice GG5f that Sigma's graph layer replaces the map's own markers;
// R40): a page entry of the map module, built into the production bundle by `apps/pages/scripts/assets.mjs` under the `map` folder's
// allowance, and loaded by `views/case-map.njk` alone.
//
// It reads the places, the links among them and the places' own shapes (each by place index, never an id), the basemap's local source,
// the worker's address and its words from the page's data block, and asks the Conduit for nothing about them: the server read them once
// for the render. Before it draws, it checks the browser has WebGL 2 (without it the page says so in the map's place, and the tables stay
// whole), then reads the archive's first 127 bytes by range through the `/v1` forwarder: a 404 is a basemap not built, said in the page's
// own words (never the route's detail, which names a server path), and the header gives the archive's own centre for a view with no place.
//
// THE MAP. One MapLibre map, with its own handlers on: drag to move, scroll to zoom, the right button or Ctrl to turn and tilt, and its
// own keys (the arrows move, `+` and `-` zoom, Shift with an arrow turns or tilts). Over the restyled basemap (piece 1), the case's own
// layers (`caseLayers`): the places as symbols, each its type's shape in its type's colour; the links as lines; a place with a polygon as
// its shape, raised by its own height in 3D. The buttons do what the keys and the pointer do (dragging is never the only way): zoom in
// and out, turn left and right 15°, north up and flat, 3D (the buildings and the shapes raised, the map tilted to 60°) and fit to the
// places. On the focused map, `]` and `[` step to the next and the previous place, centre it and say its name in the live line.
//
// THE PARTS. Once the map has loaded, each part of the page that draws on it is given the map and the data block
// (`caseMapContext.ts`): the responsive map (piece 3), drawing a boundary (piece 4) and the trail (piece 5), each a file of its own.
//
// WHAT IT REPORTS, on the container (`#map`), read by the tests, never a timer: `data-map-state` (GG5b1's `watchReady`); after each move,
// `data-zoom`, `data-centre`, `data-bearing`, `data-pitch` and `data-3d`; once the map is idle after drawing, `data-drawn-places` (every
// place drawn, those inside a group included), `data-grouped-places` (batch 7, piece 3),
// `data-drawn-links`, `data-drawn-shapes` and `data-raised-shapes` (what MapLibre rendered of each layer, counted by place), then
// `data-layers-state="ready"`; and `data-key-lag-ms`, the time from a key on the map to the map's first move, the lag the page records.
//
// A failure keeps the tables and says why in place of the map; it never leaves a blank map. No inline style attribute and no markup
// written as a string (decision 3): text is set with `textContent`, and this module makes no CSSOM write of its own: the map's size and its
// least height are the stylesheet's (`packages/design/caseMap.css`, batch 7 piece 3) (MapLibre places its own layers by CSSOM).
import { Map as MapLibreMap, ScaleControl } from "maplibre-gl";
import type { LngLatBoundsLike, MapGeoJSONFeature, StyleSpecification } from "maplibre-gl";

import { BASEMAP_SOURCE, BUILDINGS_3D_LAYER, BUILDINGS_FLAT_LAYER, GLYPH_SOURCE, archiveCentre, basemapLayers, boundsOf } from "./caseMapLogic.js";
import { BOUNDARY_SOURCE_ID, boundaryStyle } from "./boundaryLayer.js";
import { CLUSTERS_LAYER, LINKS_LAYER, PLACES_LAYER, SHAPES_3D_LAYER, SHAPES_LAYER, caseLayers, groupedPlaces, iconId, iconParts } from "./caseMapLayers.js";
import type { CaseMapContext, CaseMapData, CaseMapPart } from "./caseMapContext.js";
import { mountCanvasCamera } from "../canvas-camera.js";
import { caseLayoutPath, mapViewEngine, mountSavedView, pageCsrf } from "../canvas-view.js";
import { mountMapSideColumn } from "./map-side-column.js";
import { mountPlacesFilter } from "./caseMapFilter.js";
import { SITE_PLAN_SOURCE, sitePlanOf, sitePlanStyle } from "./sitePlanLayer.js";
import { mountMapTabs } from "./caseMapTabs.js";
import { mountMapBelow } from "./caseMapBelow.js";
import { mountDock } from "../timelineDock.js";
import type { DockData } from "../timelineDock.js";
import { MAP_STRIP_WORDS } from "../../server/views/caseMapStripWords.js";
import { dateWords } from "../../server/views/timelineWords.js";
import { wireDraw } from "./caseMapDraw.js";
import { wireRespond } from "./caseMapRespond.js";
import { wireTrail } from "./caseMapTrail.js";
import { MAP_MARKS, mountMapPlay } from "./caseMapPlay.js";
import { wireMapMarks } from "./caseMapMarks.js";
import { DOCK_WORDS } from "../../server/views/timelineDockWords.js";
import { HEAT_SOURCE_ID, heatStyle } from "./heatLayer.js";
import { ERROR_VALUE, READY_ATTRIBUTE, READY_VALUE, prepareMap, watchReady } from "./index.js";
import { MOTION_MS, mapMotion, motion } from "../reducedMotion.js";

/** The parts drawn on the map once it has loaded, each a file of its own (batch 7, pieces 3 to 5). */
const PARTS: readonly CaseMapPart[] = [wireRespond, wireDraw, wireTrail, wireMapMarks];

/** The map's own readiness of its case layers, on the same container. */
const LAYERS_ATTRIBUTE = "data-layers-state";
/** GG5b2's fit: the places' box with this padding, never closer than this zoom. */
const FIT_PADDING = 48;
/** Half the widest a place's name is drawn (the layer's 10 em at 12 px, centred under its pin), and how far its lines hang below it. */
const NAME_HALF = 60;
const NAME_DROP = 56;
const FIT_MAX_ZOOM = 16;
/** A turn of the buttons, in degrees, as MapLibre's own Shift and arrow keys turn. */
const TURN_STEP = 15;
/** The tilt of 3D: MapLibre's own most is 60° by default (the sketch's 3D button tilts about 50°). */
const TILT_3D = 60;
/** An icon's size in CSS pixels, drawn at twice that for a sharp edge. */
const ICON_PX = 18;
const ICON_RATIO = 2;

const isPair = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n));

function pageData(): CaseMapData | undefined {
  const block = document.getElementById("page-data");
  if (!block) return undefined;
  try {
    const data = JSON.parse(block.textContent ?? "") as CaseMapData;
    if (data.page !== "case-map" || !Array.isArray(data.places) || typeof data.worker !== "string") return undefined;
    const placed = (i: unknown): boolean => Number.isInteger(i) && (i as number) >= 0 && (i as number) < data.places.length;
    if (!Array.isArray(data.links) || !data.links.every((l) => placed(l.from) && placed(l.to))) return undefined;
    data.shapes = Array.isArray(data.shapes) ? data.shapes : [];
    if (!data.shapes.every((s) => placed(s.place) && Array.isArray(s.ring) && s.ring.length >= 4 && s.ring.every(isPair) && (s.height === null || typeof s.height === "number"))) return undefined;
    return data;
  } catch {
    return undefined;
  }
}

/** A token's value from the page's own stylesheet (`packages/design/tokens.css`, bundled into `pages.css`), read once a token, from the map
 * region itself: the map the person chose (B2 FE8, `data-basemap`) sets its own map tokens there. */
const tokens = new Map<string, string>();
function tokenValue(token: string): string {
  let value = tokens.get(token);
  if (value === undefined) {
    value = getComputedStyle(document.getElementById("case-map") ?? document.documentElement).getPropertyValue(`--${token}`).trim();
    tokens.set(token, value);
  }
  return value;
}

/** Whether this browser can draw with WebGL 2, which MapLibre 6 needs. */
function webgl2Available(): boolean {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

type Preflight = { header: Uint8Array } | { failed: "not-built" | "failed" };

async function preflight(source: string): Promise<Preflight> {
  let response: Response;
  try {
    response = await fetch(source, { headers: { Range: "bytes=0-126" }, credentials: "same-origin" });
  } catch {
    return { failed: "failed" };
  }
  if (response.status === 404) return { failed: "not-built" };
  if (response.status !== 206 && response.status !== 200) return { failed: "failed" };
  try {
    return { header: new Uint8Array(await response.arrayBuffer()).subarray(0, 127) };
  } catch {
    return { failed: "failed" };
  }
}

function say(status: HTMLElement, words: string, alert: boolean): void {
  status.textContent = words;
  status.classList.remove("visually-hidden");
  if (alert) status.setAttribute("role", "alert");
  else status.removeAttribute("role");
}

function shows(data: CaseMapData, n: number): string {
  return n === 1 ? (data.words["mapShowsOne"] ?? "") : (data.words["mapShowsMany"] ?? "").replace("{n}", n.toLocaleString("en-GB"));
}

/** The basemap, then the heat and the boundary (batch 6), then the case's own shapes, links and places on top. */
function styleOf(data: CaseMapData, origin: string): StyleSpecification {
  const heat = heatStyle(data.heat, tokenValue);
  const boundary = boundaryStyle(data.boundary, tokenValue);
  const own = caseLayers(tokenValue, data);
  // The site plan, over the basemap and under everything the case draws (0.7.5 group 3).
  const plan = sitePlanStyle(data["sitePlan"], origin);
  return {
    version: 8,
    glyphs: origin + GLYPH_SOURCE.glyphs,
    sources: {
      [BASEMAP_SOURCE]: { type: "vector", url: `pmtiles://${origin}${data.basemap}` },
      ...(heat ? { [HEAT_SOURCE_ID]: heat.source } : {}),
      ...(boundary ? { [BOUNDARY_SOURCE_ID]: boundary.source } : {}),
      ...(plan ? { [SITE_PLAN_SOURCE]: plan.source } : {}),
      ...own.sources,
    } as StyleSpecification["sources"],
    layers: [...basemapLayers(tokenValue, { labels: true }), ...(plan ? [plan.layer] : []), ...(heat ? [heat.layer] : []), ...(boundary ? [boundary.layer] : []), ...own.layers] as StyleSpecification["layers"],
  };
}

/** A place icon, the type's shape in its colour with an edge, drawn on a 2D canvas: never a picture fetched from anywhere. */
function drawIcon(shape: string, fill: string, edge: string): ImageData | undefined {
  const size = ICON_PX * ICON_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return undefined;
  const c = size / 2;
  const r = size / 2 - 4;
  g.beginPath();
  if (shape === "square") g.rect(c - r * 0.85, c - r * 0.85, r * 1.7, r * 1.7);
  else if (shape === "diamond") {
    g.moveTo(c, c - r);
    g.lineTo(c + r, c);
    g.lineTo(c, c + r);
    g.lineTo(c - r, c);
    g.closePath();
  } else if (shape === "triangle") {
    g.moveTo(c, c - r);
    g.lineTo(c + r, c + r * 0.8);
    g.lineTo(c - r, c + r * 0.8);
    g.closePath();
  } else if (shape === "hexagon") {
    for (let k = 0; k < 6; k += 1) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      if (k === 0) g.moveTo(c + r * Math.cos(a), c + r * Math.sin(a));
      else g.lineTo(c + r * Math.cos(a), c + r * Math.sin(a));
    }
    g.closePath();
  } else if (shape === "page") {
    g.moveTo(c - r * 0.7, c - r);
    g.lineTo(c + r * 0.3, c - r);
    g.lineTo(c + r * 0.7, c - r * 0.6);
    g.lineTo(c + r * 0.7, c + r);
    g.lineTo(c - r * 0.7, c + r);
    g.closePath();
  } else if (shape === "pin") {
    g.arc(c, c - r * 0.25, r * 0.7, Math.PI * 0.85, Math.PI * 0.15);
    g.lineTo(c, c + r);
    g.closePath();
  } else g.arc(c, c, r * 0.8, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = edge;
  g.stroke();
  return g.getImageData(0, 0, size, size);
}

/** The number of distinct places (by their `i`) MapLibre rendered in a layer. */
function renderedPlaces(map: MapLibreMap, layer: string): number {
  if (!map.getLayer(layer)) return 0;
  const seen = new Set<number>();
  for (const f of map.queryRenderedFeatures({ layers: [layer] }) as MapGeoJSONFeature[]) seen.add(Number(f.properties["i"]));
  return seen.size;
}

/** The colour MapLibre painted at a place, read inside the frame it was drawn in (a WebGL canvas is cleared once shown). */
function paintedAt(map: MapLibreMap, lng: number, lat: number): string | undefined {
  const canvas = map.getCanvas();
  const at = map.project([lng, lat]);
  const scale = canvas.width / Math.max(1, canvas.clientWidth);
  const copy = document.createElement("canvas");
  copy.width = 1;
  copy.height = 1;
  const g = copy.getContext("2d");
  if (!g) return undefined;
  g.drawImage(canvas, Math.round(at.x * scale), Math.round(at.y * scale), 1, 1, 0, 0, 1, 1);
  const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data as unknown as [number, number, number, number];
  if (a === 0) return undefined;
  const two = (v: number): string => v.toString(16).padStart(2, "0");
  return "#" + two(r) + two(gr) + two(b);
}

function record(container: HTMLElement, map: MapLibreMap): void {
  const centre = map.getCenter();
  container.setAttribute("data-zoom", map.getZoom().toFixed(3));
  container.setAttribute("data-centre", `${Number(centre.lng.toFixed(5))},${Number(centre.lat.toFixed(5))}`);
  container.setAttribute("data-bearing", map.getBearing().toFixed(1));
  container.setAttribute("data-pitch", map.getPitch().toFixed(1));
}

function measure(container: HTMLElement, map: MapLibreMap): void {
  // Every place drawn, those inside a group included (batch 7, piece 3); the grouped ones also on their own.
  const grouped = groupedPlaces(map.getLayer(CLUSTERS_LAYER) && map.getLayoutProperty(CLUSTERS_LAYER, "visibility") !== "none" ? (map.queryRenderedFeatures({ layers: [CLUSTERS_LAYER] }) as MapGeoJSONFeature[]) : []);
  container.setAttribute("data-drawn-places", String(renderedPlaces(map, PLACES_LAYER) + grouped));
  container.setAttribute("data-grouped-places", String(grouped));
  container.setAttribute("data-drawn-links", String(renderedPlaces(map, LINKS_LAYER)));
  container.setAttribute("data-drawn-shapes", String(renderedPlaces(map, SHAPES_LAYER)));
  container.setAttribute("data-raised-shapes", String(map.getLayoutProperty(SHAPES_3D_LAYER, "visibility") === "visible" ? renderedPlaces(map, SHAPES_3D_LAYER) : 0));
}

/** The box of every place and every point of every shape, or none. */
function boxOf(data: CaseMapData): LngLatBoundsLike | undefined {
  const points = [...data.places, ...data.shapes.flatMap((s) => s.ring.map(([lng, lat]) => ({ lat, lng })))];
  return boundsOf(points);
}

/** 3D on or off: the buildings and the shapes raised and the map tilted, or flat again. */
function setThreeD(map: MapLibreMap, container: HTMLElement, button: HTMLButtonElement | null, on: boolean): void {
  map.setLayoutProperty(BUILDINGS_3D_LAYER, "visibility", on ? "visible" : "none");
  map.setLayoutProperty(BUILDINGS_FLAT_LAYER, "visibility", on ? "none" : "visible");
  map.setLayoutProperty(SHAPES_3D_LAYER, "visibility", on ? "visible" : "none");
  container.setAttribute("data-3d", on ? "on" : "off");
  button?.setAttribute("aria-pressed", String(on));
}

function draw(region: HTMLElement, container: HTMLElement, status: HTMLElement, data: CaseMapData, style: StyleSpecification, archive: { lng: number; lat: number; zoom: number } | undefined): void {
  const map = new MapLibreMap({ container, style, attributionControl: false, maxPitch: TILT_3D, ...mapMotion() });
  watchReady(container, map);
  // 081 (v9's `.scale`): MapLibre's own scale bar at the map's bottom left, metric, in the pack's colours (`caseMap.css`).
  map.addControl(new ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
  const canvas = map.getCanvas();
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", data.words["mapLabel"] ?? "");
  // Each place icon, drawn before any tile is laid out (batch 7, piece 3): with the places source grouped, tiles laid out at the same
  // time asked for a missing icon together and only the first was given it, so places in the other tiles lost their icon. The event stays
  // for any icon not known here.
  const addIcon = (id: string): void => {
    const parts = iconParts(id);
    if (!parts || map.hasImage(id)) return;
    const image = drawIcon(parts.shape, tokenValue(parts.colour), tokenValue("map-place-edge"));
    if (image) map.addImage(id, image, { pixelRatio: ICON_RATIO });
  };
  for (const id of new Set(data.places.map((p) => iconId(p.shape, p.colour)))) addIcon(id);
  map.on("styleimagemissing", (event: { id: string }) => addIcon(event.id));
  const said = document.getElementById("case-map-place");
  const box = boxOf(data);
  // izi 004: a map that opens with the site plan on is framed on the site first (the plan's four corners), so the prison is what is seen;
  // Fit, and every fit after the first, is the places and shapes as before.
  const plan = sitePlanOf(data["sitePlan"]);
  container.setAttribute("data-site-plan", plan === undefined ? "none" : plan.on ? "on" : "off");
  const siteBox = plan?.on ? boundsOf(plan.corners.map(([lng, lat]) => ({ lat, lng }))) : undefined;
  let framedOnSite = false;
  /** The padding the fit uses: FIT_PADDING all round, with room for the names, which hang centred under their pins (up to 120 px wide, so half a
   * name is 60 px to either side, and the lines of a name 56 px below), and more on the side the key sits on (the axis it takes the smaller
   * share of), so neither a pin nor the start of a name lies under it. */
  const fitPadding = (): { top: number; left: number; right: number; bottom: number } => {
    const pad = { top: FIT_PADDING, left: FIT_PADDING, right: Math.max(FIT_PADDING, NAME_HALF), bottom: Math.max(FIT_PADDING, NAME_DROP) };
    const key = document.querySelector<HTMLElement>(".case-map__legend");
    const frame = map.getContainer().getBoundingClientRect();
    if (key && !key.hidden && frame.width > 0 && frame.height > 0) {
      const k = key.getBoundingClientRect();
      const gap = FIT_PADDING / 3;
      const left = Math.ceil(k.right - frame.left) + gap + NAME_HALF;
      const top = Math.ceil(k.bottom - frame.top) + gap;
      if (left / frame.width <= top / frame.height) pad.left = Math.max(pad.left, left);
      else pad.top = Math.max(pad.top, top);
    }
    container.setAttribute("data-fit-padding", `${pad.top},${pad.left},${pad.bottom}`);
    return pad;
  };
  const fit = (animate: boolean): void => {
    const first = !framedOnSite;
    framedOnSite = true;
    const padding = fitPadding();
    if (data.centre) map.jumpTo({ center: [data.centre.lng, data.centre.lat], zoom: data.centre.zoom });
    else if (first && siteBox) map.fitBounds(siteBox, { padding, maxZoom: FIT_MAX_ZOOM, duration: 0 });
    else if (box) map.fitBounds(box, { padding, maxZoom: FIT_MAX_ZOOM, ...(animate ? motion("mapFit") : { duration: 0 }) });
    else if (archive) map.jumpTo({ center: [archive.lng, archive.lat], zoom: archive.zoom });
  };
  const threeD = region.querySelector<HTMLButtonElement>('button[data-action="three-d"]');
  let on3d = false;
  // Where the buttons are taking the map: a second press during a move steps on from where the first is going, not from where the map
  // happens to be in the middle of it (two presses of Zoom in are two zooms).
  let goal: { zoom: number; bearing: number } | undefined;
  const goalOf = (): { zoom: number; bearing: number } => goal ?? { zoom: map.getZoom(), bearing: map.getBearing() };
  map.on("moveend", () => {
    if (!map.isMoving()) goal = undefined;
  });
  for (const button of region.querySelectorAll<HTMLButtonElement>("button[data-action]")) {
    button.addEventListener("click", () => {
      const action = button.dataset["action"];
      const at = goalOf();
      if (action === "zoom-in" || action === "zoom-out") {
        goal = { ...at, zoom: at.zoom + (action === "zoom-in" ? 1 : -1) };
        map.zoomTo(goal.zoom, motion("mapStep"));
      } else if (action === "turn-left" || action === "turn-right") {
        goal = { ...at, bearing: at.bearing + (action === "turn-right" ? TURN_STEP : -TURN_STEP) };
        map.rotateTo(goal.bearing, motion("mapTurn"));
      }
      else if (action === "north-up") {
        on3d = false;
        setThreeD(map, container, threeD, false);
        map.easeTo({ bearing: 0, pitch: 0, ...motion("mapNorth") });
      } else if (action === "three-d") {
        on3d = !on3d;
        setThreeD(map, container, threeD, on3d);
        map.easeTo({ pitch: on3d ? TILT_3D : 0, ...motion("mapTilt") });
      } else if (action === "fit") fit(true);
    });
  }
  // ADR-155 decision 6: the zoom and full-screen control every canvas shares. Its percentage is the map's zoom against the zoom it was last
  // fitted at (Fit is 100%); full screen takes the case map's layout, hides the panel (shown by "Show side column") and leaves by Esc. The
  // map holds no selection, so Esc has nothing to clear first.
  const zoomGroup = region.querySelector<HTMLElement>("[data-canvas-zoom]");
  if (zoomGroup) {
    let base: number | undefined;
    const fitButton = zoomGroup.querySelector<HTMLButtonElement>('[data-action="fit"]');
    // 0.7.6 UX01 (the shared camera, `canvas-camera.ts`): MapLibre zooms on the wheel about the pointer, drags, and moves on the arrows and
    // + − itself; the shared module keeps a plain wheel from it (the page scrolls: UX-12a, D-190), adds Alt and an arrow, and F or 0
    // (Fit to the places), and full screen keeps the zoom and the middle: the map is told its new size and nothing refits (UX-1).
    const control = mountCanvasCamera({
      group: zoomGroup,
      region: document.getElementById("case-map-layout") ?? region,
      canvas,
      surface: map.getContainer(),
      clearSelection: () => false,
      sideColumn: document.getElementById("sidecol"),
      wheel: "engine",
      drag: false,
      buttons: false,
      keys: { arrows: "engine", zoom: false, fit: true },
      describe: "pan",
      camera: {
        percent: () => (base === undefined ? 100 : 100 * 2 ** (map.getZoom() - base)),
        zoomTo: (percent) => {
          if (base !== undefined) map.zoomTo(base + Math.log2(percent / 100), motion("mapStep"));
        },
        panBy: (dx, dy) => {
          map.panBy([-dx, -dy], { duration: 0 });
        },
        fit: () => fitButton?.click(),
        hold: () => ({ center: map.getCenter(), zoom: map.getZoom() }),
        keep: (held) => {
          const { center, zoom } = held as { center: ReturnType<typeof map.getCenter>; zoom: number };
          map.resize();
          map.jumpTo({ center, zoom });
        },
        size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
      },
    }).control;
    const showPercent = (): void => {
      if (base !== undefined) control.setPercent(Math.round(100 * 2 ** (map.getZoom() - base)));
    };
    const rebase = (): void => {
      base = map.getZoom();
      showPercent();
    };
    map.on("zoom", showPercent);
    map.once("idle", rebase);
    // The person's saved view of the map (D-190): the level as 100 * 2^level and the centre as lng and lat, never `percent()` (measured
    // against the zoom set on each load, above), put back with `jumpTo` once the map has settled and `rebase` has measured the fit as 100%.
    // What the address asked for (a place, a name, a search, a cell, a boundary, a trail step, a site plan) is not restored over.
    const address = new URL(window.location.href).searchParams;
    const mapCase = address.get("case");
    if (mapCase) {
      const asked = Boolean(data.centre) || ["at", "name", "find", "cell", "boundary", "inside", "trail_at", "place", "site"].some((key) => address.has(key));
      const saved = mountSavedView({ path: caseLayoutPath(mapCase, "map"), csrf: pageCsrf(), engine: mapViewEngine(map), region: document.getElementById("case-map-layout") ?? region, asked, page: window });
      map.once("idle", () => void saved.restore());
    }
    fitButton?.addEventListener("click", () => {
      map.once("moveend", rebase);
      window.setTimeout(rebase, MOTION_MS.mapFit + 150);
    });
  }
  // `]` and `[` step from place to place; MapLibre's own keyboard handler does the arrows, `+`, `-` and Shift with an arrow.
  let at = -1;
  let keyAt = 0;
  canvas.addEventListener("keydown", () => (keyAt = performance.now()), { capture: true });
  canvas.addEventListener("keydown", (event: KeyboardEvent) => {
    if ((event.key !== "]" && event.key !== "[") || data.places.length === 0) return;
    const n = data.places.length;
    at = event.key === "]" ? (at + 1) % n : (at - 1 + n) % n;
    const place = data.places[at];
    if (!place) return;
    map.easeTo({ center: [place.lng, place.lat], ...motion("mapSelect") });
    if (said) said.textContent = place.name;
    event.preventDefault();
  });
  map.on("move", () => {
    if (keyAt === 0) return;
    container.setAttribute("data-key-lag-ms", (performance.now() - keyAt).toFixed(1));
    keyAt = 0;
  });
  map.on("moveend", () => record(container, map));
  container.setAttribute("data-3d", "off");
  map.once("load", () => {
    // PV-MAP item 5 and its review's S2: the key and layers, in the side panel, are shown once there is a map for them to act on.
    const side = document.getElementById("case-map-side");
    if (side) side.hidden = false;
    // The key (the Keys pane) says what the map draws, so it is shown with the map.
    const key = document.getElementById("case-map-key");
    if (key) key.hidden = false;
    fit(false);
    const context: CaseMapContext = { map, data, region, container, said, token: tokenValue, fit };
    for (const part of PARTS) part(context);
    map.once("idle", () => {
      record(container, map);
      measure(container, map);
      container.setAttribute(LAYERS_ATTRIBUTE, READY_VALUE);
      say(status, shows(data, data.places.length), false);
      // 073 (v9): the places are said in the line above the map; drawn, this line is for a screen reader alone (a failure stays seen).
      status.classList.add("visually-hidden");
      // The colour painted at the first place, for the colour test (MP30), read inside the next frame.
      const first = data.places[0];
      if (first) {
        map.once("render", () => {
          const painted = paintedAt(map, first.lng, first.lat);
          if (painted) container.setAttribute("data-place-colours", painted);
        });
        map.triggerRepaint();
      }
      // Each later move is measured again once the map is idle, so a test reads what is drawn after a zoom, a turn or 3D.
      map.on("idle", () => measure(container, map));
    });
  });
  const watch = new MutationObserver(() => {
    if (container.getAttribute(READY_ATTRIBUTE) === ERROR_VALUE) {
      say(status, data.words["mapFailed"] ?? "", true);
      watch.disconnect();
    } else if (container.getAttribute(READY_ATTRIBUTE) === READY_VALUE) watch.disconnect();
  });
  watch.observe(container, { attributes: true, attributeFilter: [READY_ATTRIBUTE] });
}

async function start(): Promise<void> {
  const data = pageData();
  // The last UX round (item 2): the timeline docked under the map, whether or not a map can be drawn: its tabs, More's panels, the zoom
  // and the drag across the chart, which opens the map at those dates (the graph's own `from` and `to`), every other field kept.
  const caseId = new URL(window.location.href).searchParams.get("case") ?? "";
  const dockHandle = mountDock(document.getElementById("case-map-strip"), (data as unknown as { strip?: { periods: [number, number, number][]; span?: [number, number] } } | undefined)?.strip ? { interval: 86_400_000, ...((data as unknown as { strip: Omit<DockData, "interval"> }).strip) } : undefined, {
    spanHref: (from, to) => {
      const url = new URL(window.location.href);
      url.searchParams.set("from", from);
      url.searchParams.set("to", to);
      url.hash = "case-map-strip";
      return url.toString();
    },
    // A case over a year is drawn a bar a week (`server/caseMapStrip.ts`): a bar longer than a day is named by its week.
    titleOf: (p) => (p.end - p.start > 86_400_000 ? MAP_STRIP_WORDS.barWeek : MAP_STRIP_WORDS.bar)(dateWords(new Date(p.start).toISOString().slice(0, 10)), p.count),
    storageKey: `ospreyflow.timeline-zoom.${caseId}`,
    // D-296 (07:14): the map's strip arrives open, as v9's map; the person's own fold is kept for the tab and wins on the next visit, as
    // the graph's does (its own key: the two pages' first states differ).
    foldKey: `ospreyflow.map-timeline-fold.${caseId}`,
  });
  // The owner's ruling of 12 December 2026 (0.7.6 item 6.2): Play and Select what is shown on the map's dock, Play from one read of its steps.
  const stripData = (data as unknown as { strip?: { periods: [number, number, number][]; step?: number } } | undefined)?.strip;
  const datesData = (data as unknown as { dates?: { from: string; to: string; lit: number[] } } | undefined)?.dates;
  const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
  if (stripData && stripData.periods.length > 0 && dockHandle) {
    const lit = datesData ? datesData.lit : null;
    MAP_MARKS.draw(lit, []);
    mountMapPlay(document.getElementById("case-map-strip"), {
      step: stripData.step ?? 1,
      first: isoOf((stripData.periods[0] as [number, number, number])[0]),
      last: isoOf((stripData.periods[stripData.periods.length - 1] as [number, number, number])[1] - 1),
      chosen: datesData ? { from: datesData.from, to: datesData.to } : null,
      lit,
      names: (data?.places ?? []).map((p) => p.name),
      setSpan: (w) => dockHandle.setSpan(w.from, w.to),
      said: document.getElementById("case-map-place"),
      report: document.getElementById("map"),
      words: {
        failed: MAP_STRIP_WORDS.playFailed,
        end: MAP_STRIP_WORDS.playEnd,
        at: MAP_STRIP_WORDS.playAt,
        selected: MAP_STRIP_WORDS.selected,
        selectedNames: MAP_STRIP_WORDS.selectedNames,
        play: DOCK_WORDS.play,
        pause: DOCK_WORDS.pause,
        shown: MAP_STRIP_WORDS.shown,
        range: MAP_STRIP_WORDS.range,
        dimmed: DOCK_WORDS.dimmed,
        noneDimmed: DOCK_WORDS.noneDimmed,
        dateWords,
      },
    });
  }
  const region = document.getElementById("case-map");
  const container = document.getElementById("map");
  const status = document.getElementById("case-map-status");
  if (!data || !region || !container || !status) return;
  // F04b (review): the map is shown, and the layout leaves the page's column for the two-column one, only once it is known drawable. Until
  // the preflight has answered, the map and its buttons stay hidden (the server draws them shown), so a basemap not built never shows a
  // full-width layout for a moment and then jumps back.
  // The camera's buttons, the shared zoom control (ADR-155 decision 6) and the map's key go and come together: the key, placed over the map,
  // would otherwise sit over the page's own sentences when no map is drawn (layout tracker, 19 December 2026).
  const controlSets = Array.from(region.querySelectorAll<HTMLElement>(".case-map__controls, .case-map__canvas-zoom, .case-map__legend"));
  const showControls = (shown: boolean): void => controlSets.forEach((el) => (el.hidden = !shown));
  container.hidden = true;
  showControls(false);
  region.hidden = false;
  // PV-MAP review S2: where no map is drawn (no WebGL 2, no basemap, a basemap that cannot be read, a failure), the camera's buttons act
  // on nothing, so they go with the map; the key and layers are shown only once the map has loaded (`draw`).
  const noMap = (): void => {
    container.hidden = true;
    showControls(false);
  };
  if (!webgl2Available()) {
    noMap();
    say(status, data.words["noWebgl"] ?? "", true);
    return;
  }
  if (data.basemap === null) {
    noMap();
    say(status, data.words["noBasemap"] ?? "", true);
    return;
  }
  // The adviser's 066: a basemap the Conduit says is not built is said so in the same words, and nothing is asked of it (a request
  // that fails is a console error whatever the page does with it). One gone since is still met by the preflight's 404.
  const checked: Preflight = data.basemapBuilt === false ? { failed: "not-built" } : await preflight(data.basemap);
  if ("failed" in checked) {
    noMap();
    container.setAttribute(READY_ATTRIBUTE, checked.failed === "not-built" ? "not-built" : ERROR_VALUE);
    say(status, checked.failed === "not-built" ? (data.words["basemapNotBuilt"] ?? "") : (data.words["mapFailed"] ?? ""), true);
    return;
  }
  container.hidden = false;
  showControls(true);
  // 0.7.5 N2 (R243): the side column's Narrow and Hide, and Show over the map, once a map is drawn.
  mountMapSideColumn();
  mountMapTabs();
  mountMapBelow();
  mountPlacesFilter();
  try {
    const style = prepareMap(styleOf(data, window.location.origin), { workerUrl: data.worker }) as StyleSpecification;
    draw(region, container, status, data, style, archiveCentre(checked.header));
  } catch {
    noMap();
    say(status, data.words["mapFailed"] ?? "", true);
  }
}

void start();
