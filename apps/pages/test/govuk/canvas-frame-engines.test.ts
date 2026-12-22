/// <reference lib="dom" />
/**
 * The other canvases in the shared frame (0.7.6 item 5.25; ADR-155 decision 6 and its proposed Amendment 2): the three modules that put
 * them there, run in a jsdom window on the frame's own markup (`ui/canvasFrame.njk`), with the drawing library each speaks to played by a
 * stand-in that records what it is asked (jsdom draws no WebGL, so neither Sigma nor MapLibre runs here). The browser walks on the built
 * pages are `keyboard/canvas-frame-525.spec.ts` and `scripts-off/canvas-frame-525.spec.ts` (CI only: Playwright cannot run on the build
 * server). And the graph dock's fold, open by default by the owner's D-046 and kept for the tab as the person leaves it.
 *
 * Which test fails if it is broken (rule 12):
 *  - a Sigma canvas's row not working, its percentage not following the zoom, or its keys not zooming or fitting      -> CE-S1, CE-S2
 *  - Alt and an arrow walking a link instead of moving the view; a plain arrow taken from the canvas's own walk      -> CE-S2
 *  - Sigma's own wheel zoom left on (a plain wheel reaching it), or Ctrl and the wheel kept from it (UX-12a, D-190) -> CE-S3
 *  - MapLibre's own wheel zoom left on, or Ctrl and the wheel / a pinch kept from it                                -> CE-M3
 *  - full screen refitting a Sigma canvas (UX-1), or Esc leaving before it clears a selection                       -> CE-S4
 *  - a map's row stepping other than a whole level, its percentage not against its fit, or F not fitting          -> CE-M1
 *  - full screen refitting a map, or Esc leaving before the rule area's drawing in progress is cancelled            -> CE-M2
 *  - the Timeline chart's zoom stretching its words or its counts, moving the lanes' or days' names, going below the
 *    whole span, or its plain wheel zooming it or holding the page                                                  -> CE-T1, CE-T2
 *  - the Timeline chart's full screen changing its zoom                                                           -> CE-T2
 *  - the dock's own fold not kept, or kept over what the address asked                                             -> CE-D1
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { drawn } from "../kit/atomDom.js";

const JSDOM_NAME = "jsdom";
const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "SVGElement", "Event", "KeyboardEvent", "MouseEvent", "WheelEvent", "PointerEvent", "FocusEvent", "getComputedStyle"];
type Win = Window & typeof globalThis;

afterEach(() => {
  vi.unstubAllGlobals();
});

async function page(body: string): Promise<{ win: Win; doc: Document }> {
  const { JSDOM } = (await import(JSDOM_NAME)) as { JSDOM: new (html: string, options: object) => { window: Win } };
  const dom = new JSDOM(`<!DOCTYPE html><html lang="en" class="govuk-template"><body><div class="app-marking-pin">OFFICIAL</div><main>${body}</main></body></html>`, { url: "https://pages.example.org/canvas", pretendToBeVisual: true });
  const win = dom.window;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.resetModules();
  return { win, doc: win.document };
}

const frame = (classes: string, hidden = true): string => drawn("canvasFrame", { classes, hidden });
const percentOf = (doc: Document): number => Number((doc.querySelector("[data-zoom-percent]")?.textContent ?? "").replace("%", ""));
const press = (doc: Document, action: string): void => {
  doc.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)?.dispatchEvent(new (doc.defaultView as Win).MouseEvent("click", { bubbles: true, cancelable: true }));
};
const key = (win: Win, target: Element, init: KeyboardEventInit): KeyboardEvent => {
  const event = new win.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};
const wheelAt = (win: Win, target: Element, init: WheelEventInit): WheelEvent => {
  const event = new win.WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 80));
const isFull = (doc: Document): boolean => doc.documentElement.hasAttribute("data-canvas-full");

// ------------------------------------------------------------------------------------------------ Sigma (`graph/sigma-camera.ts`)

interface State {
  x: number;
  y: number;
  ratio: number;
  angle: number;
}
/** Sigma's renderer and camera as `sigma-camera.ts` reads them: what it is asked, recorded; a move made at once. */
function fakeSigma(): { renderer: never; camera: { state: State; moves: { state: Partial<State>; duration: number }[]; resized: number } } {
  const listeners: (() => void)[] = [];
  const camera = {
    state: { x: 0.5, y: 0.5, ratio: 1, angle: 0 } as State,
    moves: [] as { state: Partial<State>; duration: number }[],
    resized: 0,
  };
  const set = (s: Partial<State>): void => {
    camera.state = { ...camera.state, ...s };
    for (const l of listeners) l();
  };
  const sigmaCamera = {
    get ratio() {
      return camera.state.ratio;
    },
    getState: () => ({ ...camera.state }),
    setState: set,
    animate: (s: Partial<State>, o: { duration: number }) => {
      camera.moves.push({ state: s, duration: o.duration });
      set(s);
    },
    getBoundedRatio: (r: number) => Math.min(10, Math.max(0.05, r)),
    on: (_: string, l: () => void) => listeners.push(l),
  };
  const renderer = {
    getCamera: () => sigmaCamera,
    // One framed unit is 1000 screen pixels at ratio 1.
    viewportToFramedGraph: (p: { x: number; y: number }) => ({ x: (p.x / 1000) * camera.state.ratio, y: (p.y / 1000) * camera.state.ratio }),
    resize: () => {
      camera.resized += 1;
    },
    refresh: () => undefined,
  };
  return { renderer: renderer as never, camera };
}

const SAVED_VIEW = `<div class="saved-view__graph" id="saved-view-graph">${frame("saved-view__zoom", false)}<div class="saved-view__canvas" id="graph" role="application" tabindex="0" aria-label="The saved view as a graph"></div></div>`;

async function sigmaCanvas(clearSelection?: () => boolean) {
  const { win, doc } = await page(SAVED_VIEW);
  const { mountSigmaCamera } = await import("../../modules/graph/sigma-camera.js");
  const fake = fakeSigma();
  const canvas = doc.getElementById("graph") as HTMLElement;
  mountSigmaCamera({
    group: doc.querySelector("[data-canvas-zoom]") as HTMLElement,
    region: doc.getElementById("saved-view-graph") as HTMLElement,
    canvas,
    renderer: fake.renderer,
    ...(clearSelection ? { clearSelection } : {}),
  });
  return { win, doc, canvas, camera: fake.camera };
}

describe("a Sigma canvas in the shared frame (the saved view, Verify, Preview, the Map step)", () => {
  it("CE-S1: the row is shown and works at Sigma's own step; the percentage follows the zoom", async () => {
    const { doc, camera } = await sigmaCanvas();
    expect((doc.querySelector("[data-canvas-zoom]") as HTMLElement).hidden).toBe(false);
    expect(doc.querySelector('[data-action="full-screen"]')?.hasAttribute("hidden")).toBe(false);
    expect(percentOf(doc)).toBe(100);
    press(doc, "zoom-in");
    expect(camera.state.ratio).toBeCloseTo(1 / 1.5, 5);
    expect(percentOf(doc)).toBe(150);
    expect(camera.moves.at(-1)?.duration, "a move takes motionMs (150 ms with motion allowed)").toBe(150);
    press(doc, "zoom-out");
    press(doc, "zoom-out");
    expect(percentOf(doc)).toBe(67);
    press(doc, "fit");
    expect(camera.state).toEqual({ x: 0.5, y: 0.5, ratio: 1, angle: 0 });
    expect(percentOf(doc)).toBe(100);
  });

  it("CE-S2: on the canvas + and − zoom, F and 0 fit; Alt and an arrow move the view; a plain arrow is left to the canvas's walk", async () => {
    const { win, doc, canvas, camera } = await sigmaCanvas();
    expect(key(win, canvas, { key: "+" }).defaultPrevented).toBe(true);
    expect(percentOf(doc)).toBe(150);
    key(win, canvas, { key: "-" });
    expect(percentOf(doc)).toBe(100);
    key(win, canvas, { key: "+" });
    key(win, canvas, { key: "0" });
    expect(camera.state.ratio).toBe(1);
    key(win, canvas, { key: "+" });
    key(win, canvas, { key: "f" });
    expect(camera.state.ratio).toBe(1);
    // The canvas's own walk sees a plain arrow; Alt and an arrow never reach it.
    const walked: string[] = [];
    canvas.addEventListener("keydown", (e) => walked.push(`${e.altKey ? "Alt+" : ""}${e.key}`));
    const x0 = camera.state.x;
    const alt = key(win, canvas, { key: "ArrowRight", altKey: true });
    expect(alt.defaultPrevented).toBe(true);
    expect(camera.state.x, "the view moved: the drawing went left, the middle right").not.toBe(x0);
    expect(walked).toEqual([]);
    const plain = key(win, canvas, { key: "ArrowRight" });
    expect(plain.defaultPrevented).toBe(false);
    expect(walked).toEqual(["ArrowRight"]);
    // The keys are said in the canvas's description.
    const said = (canvas.getAttribute("aria-describedby") ?? "").split(" ").map((id) => doc.getElementById(id)?.textContent ?? "").join(" ");
    expect(said).toContain("Alt (Option on a Mac) and an arrow key move the view");
  });

  it("CE-S3: Sigma's own wheel zoom is off for a plain wheel and a swipe (they scroll the page); Ctrl or Cmd with the wheel, and a pinch, reach it (UX-12a, D-190)", async () => {
    const { win, doc, canvas, camera } = await sigmaCanvas();
    // Sigma's mouse captor listens on a layer inside its container and zooms, and holds the page, on any wheel it hears.
    const layer = doc.createElement("div");
    canvas.append(layer);
    let heard = 0;
    layer.addEventListener("wheel", (e) => {
      heard += 1;
      e.preventDefault();
    });
    for (const init of [{ deltaX: 0, deltaY: 100 }, { deltaX: 30, deltaY: 4.5 }, { deltaX: 0, deltaY: -100 }, { deltaX: 25, deltaY: 0 }]) {
      const plain = wheelAt(win, layer, { ...init, deltaMode: 0 });
      expect(plain.defaultPrevented, "the page scrolls").toBe(false);
    }
    expect(heard, "Sigma never hears a plain wheel").toBe(0);
    expect(camera.state, "the camera is where it was").toEqual({ x: 0.5, y: 0.5, ratio: 1, angle: 0 });
    const ctrl = wheelAt(win, layer, { deltaX: 0, deltaY: -100, deltaMode: 0, ctrlKey: true });
    const cmd = wheelAt(win, layer, { deltaX: 0, deltaY: -100, deltaMode: 0, metaKey: true });
    const pinch = wheelAt(win, layer, { deltaX: 0, deltaY: -4.5, deltaMode: 0, ctrlKey: true });
    expect(heard, "Ctrl, Cmd and a pinch are Sigma's to zoom on").toBe(3);
    expect([ctrl, cmd, pinch].every((e) => e.defaultPrevented)).toBe(true);
    // The hint, once, over the canvas's frame.
    const hints = doc.querySelectorAll(".app-canvas-wheel-hint");
    expect(hints.length).toBe(1);
    expect(hints[0]?.textContent).toBe("To zoom, pinch, or hold Ctrl (⌘ on a Mac) and scroll.");
  });

  it("CE-S4: full screen keeps the camera (no refit) and Sigma is told its new size; Esc clears the selection first, then leaves", async () => {
    let selected = 2;
    const { win, doc, canvas, camera } = await sigmaCanvas(() => {
      if (selected === 0) return false;
      selected = 0;
      return true;
    });
    press(doc, "zoom-in");
    camera.state = { ...camera.state, x: 0.3, y: 0.7 };
    const before = { ...camera.state };
    press(doc, "full-screen");
    expect(isFull(doc)).toBe(true);
    expect(doc.getElementById("saved-view-graph")?.hasAttribute("data-canvas-region-full")).toBe(true);
    expect(canvas.hasAttribute("data-canvas-grow"), "the canvas takes the room in full screen").toBe(true);
    await settle();
    expect(camera.resized).toBeGreaterThan(0);
    expect(camera.state).toEqual(before);
    expect(percentOf(doc)).toBe(150);
    // The marking stays: the root's custom property is the marking's bottom edge, and the marking is not hidden by the region.
    expect(doc.documentElement.style.getPropertyValue("--canvas-full-top")).not.toBe("");
    key(win, canvas, { key: "Escape" });
    expect(selected).toBe(0);
    expect(isFull(doc), "the first Esc cleared the selection and stayed").toBe(true);
    key(win, canvas, { key: "Escape" });
    expect(isFull(doc)).toBe(false);
    await settle();
    expect(camera.state).toEqual(before);
  });
});

// ------------------------------------------------------------------------------------------------ MapLibre (`map/map-camera.ts`)

function fakeMap(doc: Document, container: HTMLElement) {
  const canvasEl = doc.createElement("canvas");
  canvasEl.tabIndex = 0;
  container.append(canvasEl);
  const on = new Map<string, (() => void)[]>();
  const once = new Map<string, (() => void)[]>();
  const fire = (event: string): void => {
    for (const l of on.get(event) ?? []) l();
    const just = once.get(event) ?? [];
    once.set(event, []);
    for (const l of just) l();
  };
  const state = { zoom: 14, center: { lng: -1.2, lat: 51.4 }, resized: 0, zooms: [] as { zoom: number; duration: number }[] };
  const map = {
    getZoom: () => state.zoom,
    zoomTo: (zoom: number, o: { duration: number }) => {
      state.zooms.push({ zoom, duration: o.duration });
      state.zoom = zoom;
      fire("zoom");
    },
    panBy: ([dx, dy]: [number, number]) => {
      state.center = { lng: state.center.lng + dx * 1e-5, lat: state.center.lat - dy * 1e-5 };
      fire("moveend");
    },
    getCenter: () => ({ ...state.center }),
    jumpTo: (o: { center: { lng: number; lat: number }; zoom: number }) => {
      state.center = { ...o.center };
      state.zoom = o.zoom;
      fire("zoom");
      fire("moveend");
    },
    isMoving: () => false,
    resize: () => {
      state.resized += 1;
    },
    on: (e: string, l: () => void) => on.set(e, [...(on.get(e) ?? []), l]),
    once: (e: string, l: () => void) => once.set(e, [...(once.get(e) ?? []), l]),
    getContainer: () => container,
    getCanvas: () => canvasEl,
  };
  return { map, state, fire, canvas: canvasEl };
}

const RULE_AREA = `<div id="case-map">${frame("rule-area__zoom")}<div class="case-map__map" id="map" role="region" aria-label="The map"></div><div id="case-map-draw"><button type="button" data-draw="cancel">Cancel</button></div></div>`;

async function mapCanvas(clearSelection?: () => boolean) {
  const { win, doc } = await page(RULE_AREA);
  const { mountMapCamera } = await import("../../modules/map/map-camera.js");
  const container = doc.getElementById("map") as HTMLElement;
  const fake = fakeMap(doc, container);
  let fits = 0;
  mountMapCamera({
    group: doc.querySelector("[data-canvas-zoom]") as HTMLElement,
    region: doc.getElementById("case-map") as HTMLElement,
    map: fake.map,
    fit: () => {
      fits += 1;
      fake.map.jumpTo({ center: { lng: -1.2, lat: 51.4 }, zoom: 14 });
    },
    ...(clearSelection ? { clearSelection } : {}),
  });
  fake.fire("idle");
  return { win, doc, ...fake, fits: () => fits };
}

describe("a MapLibre map in the shared frame (the site plans' maps, the rule area)", () => {
  it("CE-M1: the row is shown; − and + are a whole zoom level; the percentage is against the fit; F and 0 fit", async () => {
    const { win, doc, state, canvas, fits } = await mapCanvas();
    expect((doc.querySelector("[data-canvas-zoom]") as HTMLElement).hidden).toBe(false);
    expect(percentOf(doc)).toBe(100);
    press(doc, "zoom-in");
    expect(state.zoom).toBe(15);
    expect(percentOf(doc)).toBe(200);
    press(doc, "zoom-out");
    press(doc, "zoom-out");
    expect(percentOf(doc)).toBe(50);
    expect(state.zooms.every((z) => z.duration === 200)).toBe(true);
    press(doc, "fit");
    expect(fits()).toBe(1);
    expect(percentOf(doc)).toBe(100);
    key(win, canvas, { key: "+" }); // MapLibre's own key: not this module's
    expect(state.zoom).toBe(14);
    key(win, canvas, { key: "0" });
    expect(fits()).toBe(2);
    key(win, canvas, { key: "F" });
    expect(fits()).toBe(3);
    const before = { ...state.center };
    const alt = key(win, canvas, { key: "ArrowRight", altKey: true });
    expect(alt.defaultPrevented).toBe(true);
    expect(state.center.lng).toBeGreaterThan(before.lng);
    expect(doc.getElementById("map")?.getAttribute("data-centre")).toBe(`${state.center.lng.toFixed(6)},${state.center.lat.toFixed(6)}`);
  });

  it("CE-M2: full screen keeps the zoom and the middle (the map told its new size, no refit); Esc cancels a drawing first, then leaves", async () => {
    let drawing = true;
    const { win, doc, state, canvas, fits } = await mapCanvas(() => {
      if (!drawing) return false;
      drawing = false;
      return true;
    });
    press(doc, "zoom-in");
    const zoom = state.zoom;
    const centre = { ...state.center };
    press(doc, "full-screen");
    expect(isFull(doc)).toBe(true);
    await settle();
    expect(state.resized).toBeGreaterThan(0);
    expect(state.zoom).toBe(zoom);
    expect(state.center).toEqual(centre);
    expect(fits()).toBe(0);
    expect(percentOf(doc)).toBe(200);
    key(win, canvas, { key: "Escape" });
    expect(drawing).toBe(false);
    expect(isFull(doc)).toBe(true);
    key(win, canvas, { key: "Escape" });
    expect(isFull(doc)).toBe(false);
    await settle();
    expect(state.zoom).toBe(zoom);
    expect(percentOf(doc)).toBe(200);
  });
});

describe("a MapLibre map's wheel (UX-12a)", () => {
  it("CE-M3: MapLibre's own wheel zoom is off for a plain wheel and a swipe (they scroll the page); Ctrl or Cmd with the wheel, and a pinch, reach it", async () => {
    const { win, doc } = await mapCanvas();
    const container = doc.getElementById("map") as HTMLElement;
    // MapLibre's scroll-zoom listens on its canvas container, inside the map's container, and holds the page on any wheel it hears.
    const inner = doc.createElement("div");
    container.append(inner);
    let heard = 0;
    inner.addEventListener("wheel", (e) => {
      heard += 1;
      e.preventDefault();
    });
    for (const init of [{ deltaX: 0, deltaY: 100 }, { deltaX: 30, deltaY: 4.5 }, { deltaX: 0, deltaY: -3, deltaMode: 1 }]) {
      const plain = wheelAt(win, inner, { deltaMode: 0, ...init });
      expect(plain.defaultPrevented, "the page scrolls").toBe(false);
    }
    expect(heard, "MapLibre never hears a plain wheel").toBe(0);
    const ctrl = wheelAt(win, inner, { deltaX: 0, deltaY: -100, deltaMode: 0, ctrlKey: true });
    const pinch = wheelAt(win, inner, { deltaX: 0, deltaY: -4.5, deltaMode: 0, ctrlKey: true });
    const cmd = wheelAt(win, inner, { deltaX: 0, deltaY: -100, deltaMode: 0, metaKey: true });
    expect(heard).toBe(3);
    expect([ctrl, pinch, cmd].every((e) => e.defaultPrevented)).toBe(true);
    expect(doc.querySelectorAll(".app-canvas-wheel-hint").length, "one hint for the region").toBe(1);
  });
});

// ------------------------------------------------------------------------------------------------ the Timeline page's chart

/** The density chart as `views/timeline.njk` draws it (`server/views/timelineWords.ts`: plot from 40, 640 wide). */
const TIMELINE = `<aside data-timeline-rail>Kinds</aside><div class="timeline-canvas timeline-canvas--density">${frame("timeline-canvas__zoom")}<div class="timeline-canvas__scroll" data-timeline-canvas><svg class="timeline-chart" role="img" aria-labelledby="t d" viewBox="0 0 720 208"><title id="t">Events over time</title><desc id="d">By the day.</desc><rect class="timeline-chart__bar" x="40" y="100" width="320" height="80"><title>1 March: 4 events</title></rect><rect class="timeline-chart__bar" x="360" y="20" width="320" height="160"><title>2 March: 8 events</title></rect><text class="timeline-chart__axis" x="40" y="198">1 March</text><text class="timeline-chart__axis timeline-chart__axis--end" x="680" y="198">2 March</text><text class="name" x="12" y="60">Left</text><rect class="timeline-lanes__mark" x="193" y="14" width="14" height="14" data-half="7"/></svg></div></div>`;

async function timelineChart(boxWidth = 720) {
  const { win, doc } = await page(TIMELINE);
  const scroller = doc.querySelector<HTMLElement>("[data-timeline-canvas]") as HTMLElement;
  const svg = scroller.querySelector("svg") as SVGSVGElement;
  // The layout jsdom does not do: the chart drawn 720 pixels wide in a box 720 wide; the svg's size its attributes.
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  svg.getBoundingClientRect = () => rect(-scroller.scrollLeft, 100 - scroller.scrollTop, Number(svg.getAttribute("width") ?? 720), Number(svg.getAttribute("height") ?? 208));
  scroller.getBoundingClientRect = () => rect(0, 100, 720, 300);
  Object.defineProperty(scroller, "clientWidth", { configurable: true, get: () => boxWidth });
  Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => 300 });
  const { mountTimelineCharts } = await import("../../modules/timeline/chart.js");
  mountTimelineCharts(doc);
  return { win, doc, scroller, svg };
}
const attrOf = (svg: SVGSVGElement, sel: string, name: string): string | null => svg.querySelector(sel)?.getAttribute(name) ?? null;

describe("the Timeline page's chart in the shared frame", () => {
  it("CE-T1: zoomed along time: the bars and dates further along, the counts' heights and the words' sizes as drawn, the names left of the plot unmoved, never below the whole span", async () => {
    const { doc, scroller, svg } = await timelineChart();
    expect((doc.querySelector("[data-canvas-zoom]") as HTMLElement).hidden).toBe(false);
    expect(scroller.getAttribute("tabindex")).toBe("0");
    expect(scroller.getAttribute("aria-label")).toBe("Events over time");
    expect(percentOf(doc)).toBe(100);
    expect(svg.getAttribute("width")).toBe("720");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    expect(percentOf(doc)).toBe(200);
    expect(svg.getAttribute("viewBox")).toBe("0 0 1400 208");
    expect(svg.getAttribute("width")).toBe("1400");
    expect(svg.getAttribute("height"), "the counts keep their height").toBe("208");
    expect(attrOf(svg, "rect:nth-of-type(2)", "x")).toBe("680");
    expect(attrOf(svg, "rect:nth-of-type(2)", "width")).toBe("640");
    expect(attrOf(svg, "rect:nth-of-type(2)", "height")).toBe("160");
    expect(attrOf(svg, "text.timeline-chart__axis--end", "x")).toBe("1320");
    expect(attrOf(svg, "text.name", "x"), "a name left of the plot stays").toBe("12");
    expect(svg.querySelector("text")?.hasAttribute("font-size"), "no word resized").toBe(false);
    press(doc, "fit");
    expect(percentOf(doc)).toBe(100);
    expect(svg.getAttribute("viewBox")).toBe("0 0 720 208");
    press(doc, "zoom-out");
    expect(percentOf(doc), "the whole span is the least").toBe(100);
  });

  it("CE-T3 (030): the first draw is one drawing unit to a pixel: a chart in a box narrower than its drawing is laid out again to the box's width, its words, marks and names at the size drawn", async () => {
    const { doc, svg } = await timelineChart(540);
    expect(percentOf(doc)).toBe(100);
    // 720 drawn, plot from 40: the plot's 680 becomes 500, so the whole drawing is the box's 540 wide, not scaled down to it.
    expect(svg.getAttribute("viewBox")).toBe("0 0 540 208");
    expect(svg.getAttribute("width")).toBe("540");
    expect(attrOf(svg, "rect:nth-of-type(2)", "x")).toBe("275.29");
    expect(attrOf(svg, "rect:nth-of-type(2)", "width")).toBe("235.29");
    expect(attrOf(svg, "text.name", "x"), "a name left of the plot stays").toBe("12");
    // A mark is a square of its own size, moved by its middle: 200 was its middle (x 193 + 7), 40 + 160 * 0.7353 on.
    expect(attrOf(svg, "rect.timeline-lanes__mark", "width"), "a mark is never stretched").toBe("14");
    expect(attrOf(svg, "rect.timeline-lanes__mark", "x")).toBe("150.65");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    expect(percentOf(doc)).toBe(200);
    expect(svg.getAttribute("viewBox")).toBe("0 0 1040 208");
    press(doc, "fit");
    expect(svg.getAttribute("viewBox")).toBe("0 0 540 208");
  });

  it("CE-T2: a plain wheel scrolls the page and does not zoom it; Ctrl and the wheel zoom and hold the page; full screen keeps the zoom; the filter rail is the side column", async () => {
    const { win, doc, scroller } = await timelineChart();
    const plain = wheelAt(win, scroller, { deltaX: 0, deltaY: -300, deltaMode: 0, clientX: 300, clientY: 150 });
    expect(plain.defaultPrevented).toBe(false);
    expect(percentOf(doc)).toBe(100);
    const wheel = wheelAt(win, scroller, { deltaX: 0, deltaY: -300, deltaMode: 0, ctrlKey: true, clientX: 300, clientY: 150 });
    expect(wheel.defaultPrevented).toBe(true);
    expect(percentOf(doc)).toBeGreaterThan(100);
    const p = percentOf(doc);
    press(doc, "full-screen");
    expect(isFull(doc)).toBe(true);
    await settle();
    expect(percentOf(doc)).toBe(p);
    expect(doc.querySelector("[data-timeline-rail]")?.hasAttribute("data-canvas-full-side-column")).toBe(true);
    expect(doc.querySelector('.canvas-full-bar [data-action="full-side"]')?.textContent).toBe("Show side column");
    key(win, scroller, { key: "Escape" });
    expect(isFull(doc)).toBe(false);
    await settle();
    expect(percentOf(doc)).toBe(p);
  });
});

// ------------------------------------------------------------------------------------------------ the graph dock's fold (D-046)

describe("the graph's dock: open by default, the person's own fold kept for the tab", () => {
  it("CE-D1: a fold the person chose is put back on arrival, never over what the address asked; each change is kept", async () => {
    const dock = (asked: boolean): string => `<section class="timeline-dock" id="graph-timeline"><details class="timeline-dock__fold" id="graph-timeline-fold" open${asked ? " data-dock-asked" : ""}><summary>Timeline</summary><div>chart</div></details></section>`;
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    let { doc } = await page(dock(false));
    let { keepFold } = await import("../../modules/timelineDock.js");
    keepFold(doc.getElementById("graph-timeline") as HTMLElement, "fold", storage);
    const fold = (): HTMLDetailsElement => doc.getElementById("graph-timeline-fold") as HTMLDetailsElement;
    expect(fold().open, "open by default").toBe(true);
    fold().open = false;
    fold().dispatchEvent(new (doc.defaultView as Win).Event("toggle"));
    expect(kept.get("fold")).toBe("folded");
    ({ doc } = await page(dock(false)));
    ({ keepFold } = await import("../../modules/timelineDock.js"));
    keepFold(doc.getElementById("graph-timeline") as HTMLElement, "fold", storage);
    expect(fold().open, "the person's fold, put back").toBe(false);
    ({ doc } = await page(dock(true)));
    ({ keepFold } = await import("../../modules/timelineDock.js"));
    keepFold(doc.getElementById("graph-timeline") as HTMLElement, "fold", storage);
    expect(fold().open, "the address asked for what it shows: open").toBe(true);
  });
});
