/// <reference lib="dom" />
/**
 * One canvas behaviour on every canvas (0.7.6 UX01; the owner's UX-1 and D-046 of 16 December 2026; ADR-155 decision 6 and its proposed
 * Amendment 2): the shared module's maths (`modules/canvas-camera.ts`), and the real canvas modules run in a jsdom window on the frame's own
 * markup (`ui/canvasFrame.njk`), with the layout jsdom does not do given by hand (a box that scrolls, a drawing in it, and the box wider in
 * full screen). The browser walks are `keyboard/canvas-behaviour.spec.ts` (CI only: Playwright cannot run on the build server).
 *
 * Which test fails if it is broken (rule 12):
 *  UX-12a (the owner's D-190, which supersedes D-046's wheel: a plain wheel scrolls the page; pinch or Ctrl and the wheel zoom):
 *  - a plain wheel over a canvas kept from the page (`preventDefault` back), or the canvas holding the page   -> CB-W1, CB-W2, CB-W3, CB-W6
 *  - a plain wheel or a swipe zooming or moving the view                                                     -> CB-W1, CB-W2, CB-W3, CB-M2
 *  - Ctrl (Cmd) and the wheel, or a pinch, not zooming about the pointer, or letting the page scroll         -> CB-W1, CB-W3, CB-M2
 *  - the hint missing, said every time, drawn twice for a region, or never leaving                           -> CB-H1, CB-H2, CB-H3
 *  - the floor (D-193) ignoring the drawing's fit, or going below 50%, or the zoom row's − not saying so      -> CB-L1 to CB-L5
 *  - full screen refitting the drawing (the 83% to 100% jump), or losing its middle                    -> CB-F1, CB-F2
 *  - full screen resetting a canvas in steps to 100%                                                   -> CB-F3
 *  - the keys not moving, zooming or fitting the view, or Alt and an arrow reaching a box's own keys   -> CB-K1, CB-K2, CB-M3
 *  - a drag on an empty part not moving the view, or a drag from a box moving it                       -> CB-D1
 *  - zoom steps or limits differing from canvas to canvas                                              -> CB-M1
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { FLOOR_LEAST, HINT_MS, LEAST, MOST, STEPS, anchoredScroll, centreOf, clampPercent, floorPercent, isMouseWheel, keyIntent, stepFrom, wheelIntent } from "../../modules/canvas-camera.js";
import { drawn } from "../kit/atomDom.js";

const JSDOM_NAME = "jsdom";
const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "SVGElement", "Event", "KeyboardEvent", "MouseEvent", "WheelEvent", "PointerEvent", "FocusEvent", "getComputedStyle"];

afterEach(() => {
  vi.unstubAllGlobals();
});

// ------------------------------------------------------------------------------------------------ the maths

describe("the shared camera's maths", () => {
  it("CB-M1: one set of steps and limits: 25% to 400%, the steps between, the ends held", () => {
    expect([LEAST, MOST]).toEqual([25, 400]);
    expect(STEPS[0]).toBe(LEAST);
    expect(STEPS[STEPS.length - 1]).toBe(MOST);
    expect(stepFrom(100, 1)).toBe(125);
    expect(stepFrom(100, -1)).toBe(75);
    expect(stepFrom(83, 1)).toBe(100);
    expect(stepFrom(83, -1)).toBe(75);
    expect(stepFrom(400, 1)).toBe(400);
    expect(stepFrom(25, -1)).toBe(25);
    expect(clampPercent(1000)).toBe(400);
    expect(clampPercent(5)).toBe(25);
  });

  it("CB-M2: only Ctrl (Cmd) with the wheel, or a pinch, zooms; a plain wheel and a swipe are the page's (UX-12a, D-190; was D-046)", () => {
    const wheel = { deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false };
    // A notch of a mouse wheel (Chrome: 100 a notch; Firefox: lines; a Mac's Safari: multiples of 4.000244140625) is still told from a trackpad's
    // small amounts, now only to choose the zoom's rate.
    expect(isMouseWheel(wheel)).toBe(true);
    expect(isMouseWheel({ ...wheel, deltaY: 3, deltaMode: 1 })).toBe(true);
    expect(isMouseWheel({ ...wheel, deltaY: 4.000244140625 * 2 })).toBe(true);
    // Plain: a notch, a swipe, a sideways swipe, Shift and a notch: the page's, none a zoom or a move of the view.
    expect(wheelIntent(wheel)).toEqual({ kind: "page" });
    expect(wheelIntent({ ...wheel, deltaY: -100 })).toEqual({ kind: "page" });
    expect(wheelIntent({ ...wheel, deltaX: 12, deltaY: 3 })).toEqual({ kind: "page" });
    expect(wheelIntent({ ...wheel, deltaY: 7.5 })).toEqual({ kind: "page" });
    expect(wheelIntent({ ...wheel, shiftKey: true })).toEqual({ kind: "page" });
    // Ctrl and a notch zoom (a notch down is out); Cmd the same; a pinch arrives as Ctrl and the wheel in small amounts.
    const down = wheelIntent({ ...wheel, ctrlKey: true });
    expect(down.kind).toBe("zoom");
    expect(down.kind === "zoom" && down.factor).toBeLessThan(1);
    const up = wheelIntent({ ...wheel, deltaY: -100, metaKey: true });
    expect(up.kind === "zoom" && up.factor).toBeGreaterThan(1);
    const pinch = wheelIntent({ ...wheel, deltaY: -3.5, ctrlKey: true });
    expect(pinch.kind === "zoom" && pinch.factor).toBeGreaterThan(1);
  });

  it("CB-L1: the floor is the larger of 50% and the percentage at which the whole drawing fits (D-193), never above 100%", () => {
    const view = { width: 1000, height: 600 };
    expect(FLOOR_LEAST).toBe(50);
    // A large drawing: it fits at 20%, so the floor is 50.
    expect(floorPercent({ width: 5000, height: 3000 }, view)).toBe(50);
    // A middling one: 1200 by 800 fits at 75% (the height); 1500 by 600 at 66.7% (the width).
    expect(floorPercent({ width: 1200, height: 800 }, view)).toBe(75);
    expect(floorPercent({ width: 1500, height: 600 }, view)).toBeCloseTo(66.667, 2);
    // A small one fits at 250%, past the drawing's own size: the floor stops at 100% (proposed reading: 100% is where it opens).
    expect(floorPercent({ width: 400, height: 240 }, view)).toBe(100);
    // No view measured (a box not laid out): the zoom's own least.
    expect(floorPercent({ width: 1200, height: 800 }, { width: 0, height: 0 })).toBe(LEAST);
  });

  it("CB-M3: Alt and an arrow move the view on every canvas; the arrows alone only where they mean nothing else; + − zoom; F and 0 fit", () => {
    const k = (key: string, mods: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });
    const free = { arrows: "pan" as const, zoom: true, fit: true };
    const taken = { arrows: "alt" as const, zoom: true, fit: true };
    expect(keyIntent(k("ArrowRight"), free)).toEqual({ kind: "pan", x: 1, y: 0 });
    expect(keyIntent(k("ArrowRight"), taken)).toBeNull();
    expect(keyIntent(k("ArrowUp", { altKey: true }), taken)).toEqual({ kind: "pan", x: 0, y: -1 });
    expect(keyIntent(k("ArrowUp", { altKey: true }), { ...free, arrows: "engine" })).toEqual({ kind: "pan", x: 0, y: -1 });
    // Shift, Ctrl or Alt with Shift and an arrow are the canvas's own (the graph moves its selection; the map turns).
    expect(keyIntent(k("ArrowLeft", { shiftKey: true }), free)).toBeNull();
    expect(keyIntent(k("ArrowLeft", { altKey: true, shiftKey: true }), free)).toBeNull();
    expect(keyIntent(k("ArrowLeft", { ctrlKey: true }), free)).toBeNull();
    expect(keyIntent(k("+"), free)).toEqual({ kind: "zoom", direction: 1 });
    expect(keyIntent(k("="), free)).toEqual({ kind: "zoom", direction: 1 });
    expect(keyIntent(k("-"), free)).toEqual({ kind: "zoom", direction: -1 });
    expect(keyIntent(k("f"), free)).toEqual({ kind: "fit" });
    expect(keyIntent(k("0"), free)).toEqual({ kind: "fit" });
    expect(keyIntent(k("0", { ctrlKey: true }), free)).toBeNull();
    expect(keyIntent(k("+"), { ...free, zoom: false })).toBeNull();
  });

  it("CB-M4: a zoom holds the point under the pointer still, and full screen keeps the drawing's middle", () => {
    // The drawing 1000 px wide at x 0, scrolled 0; zoomed to 2000 px, the point under x 250 (a quarter in) stays under x 250.
    const after = anchoredScroll({ left: 0, top: 0, width: 1000, height: 500 }, { left: 0, top: 0, width: 2000, height: 1000 }, { x: 250, y: 100 }, { left: 0, top: 0 });
    expect(after).toEqual({ left: 250, top: 100 });
    expect(centreOf({ left: -500, top: 0, width: 2000, height: 1000 }, { left: 0, top: 0, width: 1000, height: 1000 })).toEqual({ u: 0.5, v: 0.5 });
  });
});

// ------------------------------------------------------------------------------------------------ the canvases, in a jsdom window

type Win = Window & typeof globalThis;

/** The layout jsdom does not do: the box that scrolls is `room()` wide and high, below a 100 px header; the drawing is its width and height
 * attributes in pixels (or a percentage of the box), moved by the box's scroll. */
function layOut(win: Win, scroller: HTMLElement, drawing: Element, room: () => { width: number; height: number }): void {
  const size = (attr: string | null, of: number): number => (attr === null ? 0 : attr.endsWith("%") ? (of * Number(attr.slice(0, -1))) / 100 : Number(attr));
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  Object.defineProperty(scroller, "clientWidth", { configurable: true, get: () => room().width });
  Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => room().height });
  const drawnWidth = (): number => size(drawing.getAttribute("width"), room().width);
  const drawnHeight = (): number => {
    const h = drawing.getAttribute("height");
    if (h !== null) return size(h, room().height);
    const box = (drawing as SVGSVGElement).viewBox?.baseVal;
    return box && box.width > 0 ? (drawnWidth() * box.height) / box.width : 0;
  };
  Object.defineProperty(scroller, "scrollWidth", { configurable: true, get: () => Math.max(room().width, drawnWidth()) });
  Object.defineProperty(scroller, "scrollHeight", { configurable: true, get: () => Math.max(room().height, drawnHeight()) });
  scroller.getBoundingClientRect = () => rect(0, 100, room().width, room().height);
  drawing.getBoundingClientRect = () => rect(-scroller.scrollLeft, 100 - scroller.scrollTop, drawnWidth(), drawnHeight());
  void win;
}

async function page(body: string): Promise<{ win: Win; doc: Document }> {
  const { JSDOM } = (await import(JSDOM_NAME)) as { JSDOM: new (html: string, options: object) => { window: Win } };
  const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><body><main>${body}</main></body></html>`, { url: "https://pages.example.org/canvas", pretendToBeVisual: true });
  const win = dom.window;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.resetModules();
  return { win, doc: win.document };
}

const frame = (classes: string, hidden = true): string => drawn("canvasFrame", { classes, hidden });
const percentOf = (doc: Document): number => Number((doc.querySelector("[data-zoom-percent]")?.textContent ?? "").replace("%", ""));
const press = (doc: Document, action: string): void => {
  const button = doc.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`);
  button?.dispatchEvent(new (doc.defaultView as Win).MouseEvent("click", { bubbles: true, cancelable: true }));
};
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 150));
const isFull = (doc: Document): boolean => doc.documentElement.hasAttribute("data-canvas-full");

const PIPELINE = (natural: number): string =>
  `<figure class="pipeline-canvas" id="pipeline-drawing" tabindex="-1">${frame("pipeline-canvas__zoom")}<div class="pipeline-canvas__scroll"><svg class="pipeline-canvas__drawing" viewBox="0 0 ${natural} 600" width="${natural}" height="600"><rect class="empty" x="0" y="0" width="10" height="10"/><g data-key="step:a" tabindex="0" data-open="open:a"><rect x="40" y="40" width="80" height="40"/></g></svg></div></figure>`;
// The dataset map since draft v9.1 (hand-off 080): HTML columns in the frame that scrolls, zoomed by `dataset-map.ts` on the shared camera.
const datasetMap = (w: number, h: number): string =>
  `<section class="dataset-map-drawn"><figure class="dataset-map-drawing" data-dataset-map>${frame("dataset-map-drawing__zoom")}<div class="dataset-map-drawing__scroll" role="group" tabindex="0" aria-label="The map"><div class="dataset-map-cols" data-w="${w}" data-h="${h}"><svg class="dataset-map-wires" aria-hidden="true"><rect x="10" y="10" width="40" height="20"/></svg><a href="/x" data-key="pipeline:p">P</a></div></div></figure><div class="dataset-map-below"><aside class="dataset-map-panel">Panel</aside></div></section>`;
const DATASET_MAP = datasetMap(1200, 800);
const MODEL = (w: number, h: number): string =>
  `<section class="studio-model-diagram" id="model-diagram">${frame("studio-model-diagram__zoom")}<p data-scroll-note hidden>It scrolls.</p><div class="studio-model-diagram__scroll" data-pan-label="Move the diagram"><svg class="model-diagram" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect x="10" y="10" width="40" height="20"/></svg></div></section>`;

/** The map's columns as the camera sees them: their own size (`data-w`, `data-h`) at 100%, and their width and height read at the zoom the
 * module wrote (CSS `zoom`), as an SVG's attributes are read by `layOut`. */
function scaledColumns(cols: HTMLElement): HTMLElement {
  const w = Number(cols.getAttribute("data-w"));
  const h = Number(cols.getAttribute("data-h"));
  const zoom = (): number => Number(cols.style.getPropertyValue("zoom") || "1");
  Object.defineProperty(cols, "scrollWidth", { configurable: true, get: () => w });
  Object.defineProperty(cols, "scrollHeight", { configurable: true, get: () => h });
  const real = cols.getAttribute.bind(cols);
  cols.getAttribute = (name: string): string | null => (name === "width" ? String(Math.round(w * zoom())) : name === "height" ? String(Math.round(h * zoom())) : real(name));
  return cols;
}

async function svgCanvas(body: string, scrollerSel: string, svgSel: string): Promise<{ win: Win; doc: Document; scroller: HTMLElement; svg: SVGSVGElement; room: { width: number; height: number } }> {
  const { win, doc } = await page(body);
  const scroller = doc.querySelector<HTMLElement>(scrollerSel) as HTMLElement;
  const map = svgSel === ".dataset-map-cols";
  const svg = (map ? scaledColumns(doc.querySelector<HTMLElement>(svgSel) as HTMLElement) : doc.querySelector<SVGSVGElement>(svgSel)) as SVGSVGElement;
  // 1000 by 600 on the page (a test may change it, as a window resize does); 1600 by 900 in full screen.
  const room = { width: 1000, height: 600 };
  layOut(win, scroller, svg, () => (isFull(doc) ? { width: 1600, height: 900 } : room));
  await import(map ? "../../modules/dataset-map.js" : "../../modules/svg-zoom.js");
  return { win, doc, scroller, svg, room };
}

const wheelAt = (win: Win, target: Element, init: WheelEventInit): WheelEvent => {
  const event = new win.WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

describe("the Load data canvases (svg-zoom.ts, and the dataset map's own `dataset-map.ts` since v9.1) take the shared behaviour", () => {
  it("CB-F1: the pipeline canvas opened at 83% stays at 83% in full screen and out of it: no jump to 100% (UX-1)", async () => {
    const { doc } = await svgCanvas(PIPELINE(1200), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    expect(percentOf(doc)).toBe(83);
    press(doc, "full-screen");
    expect(isFull(doc)).toBe(true);
    await settle();
    expect(percentOf(doc), "the zoom kept in full screen").toBe(83);
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc), "the zoom kept after full screen").toBe(83);
  });

  it("CB-F2: full screen keeps the drawing's middle in the view's middle, in and out", async () => {
    const { doc, scroller, svg } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    press(doc, "zoom-in");
    expect(percentOf(doc)).toBe(200);
    expect(svg.getAttribute("width")).toBe("2400");
    scroller.scrollLeft = 700; // the middle of a 1000 px view: (700 + 500) / 2400, half way
    scroller.scrollTop = 500; // (500 + 300) / 1600, half way
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc)).toBe(200);
    // Half way still: the 1600 px view's middle, 800 px in, over 1200 of 2400.
    expect(scroller.scrollLeft).toBe(400);
    expect(scroller.scrollTop).toBe(350);
    press(doc, "full-screen");
    await settle();
    expect(scroller.scrollLeft).toBe(700);
    expect(scroller.scrollTop).toBe(500);
  });

  it("CB-W1: over the dataset map a plain wheel scrolls the page (not prevented, no zoom); Ctrl and the wheel zoom about the pointer and hold the page (UX-12a)", async () => {
    const { win, doc, scroller, svg } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    expect(percentOf(doc)).toBe(100);
    const rect = svg.querySelector("rect") as Element;
    const plain = wheelAt(win, rect, { deltaY: -100, deltaMode: 0, clientX: 300, clientY: 300 });
    expect(plain.defaultPrevented, "the page scrolls").toBe(false);
    expect(percentOf(doc), "a plain wheel does not zoom").toBe(100);
    expect([scroller.scrollLeft, scroller.scrollTop], "nor move the view").toEqual([0, 0]);
    // The pointer 300 px into the drawing (a quarter of its 1200), 200 px down (a quarter of 800).
    const up = wheelAt(win, rect, { deltaY: -100, deltaMode: 0, ctrlKey: true, clientX: 300, clientY: 300 });
    expect(up.defaultPrevented, "the browser's own page zoom is held").toBe(true);
    const zoomed = percentOf(doc);
    expect(zoomed).toBeGreaterThan(100);
    // The point under the pointer stays under it: a quarter of the zoomed drawing, less the scroll, is the pointer's 300 px.
    const width = Number(svg.getAttribute("width"));
    expect(Math.abs(width / 4 - scroller.scrollLeft - 300)).toBeLessThanOrEqual(2);
    const down = wheelAt(win, scroller, { deltaY: 100, deltaMode: 0, metaKey: true, clientX: 300, clientY: 300, timeStamp: 10_000 } as WheelEventInit);
    expect(down.defaultPrevented).toBe(true);
    expect(percentOf(doc), "Cmd and the wheel zoom out").toBeLessThan(zoomed);
  });

  it("CB-W2: two fingers on a trackpad, up and down or sideways, are the page's: the pipeline's view and zoom stay, nothing is prevented (proposed: no sideways pan)", async () => {
    const { win, doc, scroller, svg } = await svgCanvas(PIPELINE(2400), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    const before = percentOf(doc);
    for (const init of [{ deltaX: 40, deltaY: 6 }, { deltaX: 0, deltaY: 7.5 }, { deltaX: 40, deltaY: 0 }]) {
      const swipe = wheelAt(win, svg, { ...init, deltaMode: 0, clientX: 200, clientY: 200 });
      expect(swipe.defaultPrevented).toBe(false);
    }
    expect(percentOf(doc)).toBe(before);
    expect(scroller.scrollLeft).toBe(0);
    expect(scroller.scrollTop).toBe(0);
    // A pinch is Ctrl and the wheel in small amounts: it zooms.
    const pinch = wheelAt(win, svg, { deltaX: 0, deltaY: -4.5, deltaMode: 0, ctrlKey: true, clientX: 200, clientY: 200 });
    expect(pinch.defaultPrevented).toBe(true);
    expect(percentOf(doc)).toBeGreaterThan(before);
  });

  it("CB-W6: a plain wheel on a canvas never reaches a listener that holds the page (the region's `containInnerScroll`), so a box at its end hands on", async () => {
    const { win, doc } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    const region = doc.querySelector(".dataset-map-drawn") as HTMLElement;
    let seen = 0;
    region.addEventListener("wheel", () => (seen += 1));
    wheelAt(win, doc.querySelector(".dataset-map-cols rect") as Element, { deltaY: 100, deltaMode: 0 });
    expect(seen, "the canvas's wheel stops at the canvas").toBe(0);
    wheelAt(win, doc.querySelector(".dataset-map-panel") as Element, { deltaY: 100, deltaMode: 0 });
    expect(seen, "a wheel over the side panel still reaches the region").toBe(1);
  });

  it("CB-K1: on the pipeline, Alt and an arrow move the view and never reach the box's own arrows; + zooms a step; F fits", async () => {
    const { win, doc, scroller } = await svgCanvas(PIPELINE(2400), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    const box = doc.querySelector<SVGGElement>('[data-key="step:a"]') as SVGGElement;
    let boxSaw = 0;
    box.addEventListener("keydown", () => (boxSaw += 1));
    const key = (name: string, alt = false): KeyboardEvent => {
      const event = new win.KeyboardEvent("keydown", { key: name, altKey: alt, bubbles: true, cancelable: true });
      box.dispatchEvent(event);
      return event;
    };
    expect(key("ArrowRight", true).defaultPrevented).toBe(true);
    expect(boxSaw, "Alt and an arrow is the view's, not the box's").toBe(0);
    expect(scroller.scrollLeft).toBeGreaterThan(0);
    const opened = percentOf(doc);
    key("+");
    expect(percentOf(doc)).toBe(stepFrom(opened, 1));
    key("f");
    expect(percentOf(doc)).toBe(opened);
  });

  it("CB-D1: a drag on an empty part moves the view; a drag from a box does not", async () => {
    const { win, doc, scroller, svg } = await svgCanvas(PIPELINE(2400), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    void doc;
    const pointer = (type: string, on: Element, x: number, y: number): void => {
      on.dispatchEvent(new win.PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: y }));
    };
    scroller.scrollLeft = 500;
    const empty = svg.querySelector("rect.empty") as Element;
    pointer("pointerdown", empty, 400, 300);
    pointer("pointermove", scroller, 380, 300);
    pointer("pointermove", scroller, 300, 290);
    pointer("pointerup", scroller, 300, 290);
    expect(scroller.scrollLeft, "dragged 100 px left: the view moves 100 px right").toBe(600);
    expect(scroller.scrollTop, "and 10 px up: 10 px down").toBe(10);
    const box = svg.querySelector('[data-key="step:a"] rect') as Element;
    pointer("pointerdown", box, 400, 300);
    pointer("pointermove", scroller, 200, 300);
    pointer("pointerup", scroller, 200, 300);
    expect(scroller.scrollLeft, "a box's drag is the box's").toBe(600);
  });
});

describe("the board and the report (canvas-zoom-steps.ts) take the shared behaviour", () => {
  const BOARD = `<div class="canvas-region" id="board-region"><div class="canvas-region__tools" hidden>${frame("canvas-region__zoom", false)}</div><div class="canvas-region__scroll"><svg class="board-picture" viewBox="0 0 1000 500"><rect class="board-picture__surface" x="0" y="0" width="1000" height="500"/></svg></div></div>`;

  async function board(): Promise<{ win: Win; doc: Document; region: HTMLElement; scroller: HTMLElement; svg: SVGSVGElement }> {
    const { win, doc } = await page(BOARD);
    const scroller = doc.querySelector<HTMLElement>(".canvas-region__scroll") as HTMLElement;
    const svg = doc.querySelector<SVGSVGElement>("svg.board-picture") as SVGSVGElement;
    layOut(win, scroller, svg, () => (isFull(doc) ? { width: 1600, height: 900 } : { width: 1000, height: 600 }));
    await import("../../modules/board-zoom.js");
    return { win, doc, region: doc.getElementById("board-region") as HTMLElement, scroller, svg };
  }

  it("CB-F3: the board zoomed to 125% stays at 125% in full screen and out of it (no reset to 100%)", async () => {
    const { doc, svg } = await board();
    press(doc, "zoom-in");
    expect(percentOf(doc)).toBe(125);
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc)).toBe(125);
    expect(svg.getAttribute("width")).toBe("125%");
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc)).toBe(125);
  });

  it("CB-W3: on the board a plain wheel scrolls the page (not prevented, no zoom); Ctrl and the wheel zoom a step and hold the page", async () => {
    const { win, doc, svg } = await board();
    const plain = wheelAt(win, svg, { deltaY: -100, deltaMode: 0, clientX: 200, clientY: 200 });
    expect(plain.defaultPrevented).toBe(false);
    expect(percentOf(doc)).toBe(100);
    const up = wheelAt(win, svg, { deltaY: -100, deltaMode: 0, ctrlKey: true, clientX: 200, clientY: 200 });
    expect(up.defaultPrevented).toBe(true);
    expect(percentOf(doc)).toBe(125);
  });

  it("CB-K2: on the focused board, the arrows move the view, + and − zoom a step, and 0 fits", async () => {
    const { win, doc, region, scroller } = await board();
    const key = (name: string): void => void region.dispatchEvent(new win.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    key("+");
    key("+");
    expect(percentOf(doc)).toBe(150);
    key("ArrowRight");
    key("ArrowDown");
    expect(scroller.scrollLeft).toBeGreaterThan(0);
    expect(scroller.scrollTop).toBeGreaterThan(0);
    key("-");
    expect(percentOf(doc)).toBe(125);
    key("0");
    expect(percentOf(doc)).toBe(100);
  });
});

// ------------------------------------------------------------------------------------------------ the hint (UX-12a)

describe("the hint on a canvas (the frame's words; `canvas-camera.ts` draws it, once for a region)", () => {
  const V9 = "To zoom, pinch, or hold Ctrl (⌘ on a Mac) and scroll.";
  const MAC = "To zoom, pinch, or hold ⌘ and scroll.";
  const hintsIn = (doc: Document): HTMLElement[] => Array.from(doc.querySelectorAll<HTMLElement>(".app-canvas-wheel-hint"));

  it("CB-H1: a plain wheel shows v9's words over the canvas, in a polite status, and they leave after 1.5 s; Ctrl and the wheel show nothing", async () => {
    const { win, doc, svg } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    const [hint] = hintsIn(doc);
    expect(hintsIn(doc).length, "one hint element for the region").toBe(1);
    expect(hint?.getAttribute("role")).toBe("status");
    expect(hint?.getAttribute("aria-live")).toBe("polite");
    expect(hint?.textContent, "empty until a plain wheel").toBe("");
    wheelAt(win, svg, { deltaY: 100, deltaMode: 0, ctrlKey: true });
    expect(hint?.hasAttribute("data-shown"), "a zoom is not a reason for the hint").toBe(false);
    wheelAt(win, svg, { deltaY: 100, deltaMode: 0 });
    expect(hint?.textContent).toBe(V9);
    expect(hint?.hasAttribute("data-shown")).toBe(true);
    expect(HINT_MS).toBe(1500);
    await new Promise((done) => setTimeout(done, HINT_MS + 150));
    expect(hint?.hasAttribute("data-shown"), "gone 1.5 s after the last wheel").toBe(false);
  });

  it("CB-H2: it is announced once: the words are written the first time and not again on later wheel events; one element however many wheels", async () => {
    const { win, doc, svg } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    const [hint] = hintsIn(doc) as [HTMLElement];
    const seen = new win.MutationObserver(() => undefined);
    seen.observe(hint, { childList: true, characterData: true, subtree: true });
    wheelAt(win, svg, { deltaY: 100, deltaMode: 0 });
    expect(seen.takeRecords().length, "the first wheel writes the words").toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) wheelAt(win, svg, { deltaY: 100, deltaMode: 0, timeStamp: 1000 * i } as WheelEventInit);
    expect(seen.takeRecords().length, "the later ones write nothing, so say nothing").toBe(0);
    expect(hintsIn(doc).length).toBe(1);
    seen.disconnect();
  });

  it("CB-H3: on a Mac it says ⌘ and not Ctrl", async () => {
    const { win, doc, svg } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    Object.defineProperty(win.navigator, "platform", { configurable: true, value: "MacIntel" });
    wheelAt(win, svg, { deltaY: 100, deltaMode: 0 });
    expect(hintsIn(doc)[0]?.textContent).toBe(MAC);
  });

  it("CB-H4: the words live once, with the frame's: in `canvasFrame`, not in a module", async () => {
    const { doc } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    const group = doc.querySelector("[data-canvas-zoom]") as HTMLElement;
    expect(group.getAttribute("data-label-hint")).toBe(V9);
    expect(group.getAttribute("data-label-hint-mac")).toBe(MAC);
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../../modules/canvas-camera.ts", import.meta.url), "utf8");
    expect(source.includes("To zoom, pinch")).toBe(false);
  });
});

// ------------------------------------------------------------------------------------------------ the floor (D-193)

describe("the floor on the three Load data canvases: the larger of 50% and the whole drawing fitting", () => {
  const out = (doc: Document): HTMLElement => doc.querySelector('button[data-action="zoom-out"]') as HTMLElement;
  const disabled = (doc: Document): boolean => out(doc).getAttribute("aria-disabled") === "true";
  const ctrlWheel = (win: Win, target: Element, deltaY: number): WheelEvent => wheelAt(win, target, { deltaY, deltaMode: 0, ctrlKey: true, clientX: 300, clientY: 300 });

  it("CB-L2: the dataset map (1200 by 800, in 1000 by 600) stops at 75%: the button, the key, Ctrl and the wheel and a pinch; the button says so", async () => {
    const { win, doc, svg, scroller } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    expect(disabled(doc), "at 100% there is room to go").toBe(false);
    press(doc, "zoom-out");
    expect(percentOf(doc), "the step below 100 is 75, the floor").toBe(75);
    expect(disabled(doc)).toBe(true);
    expect(out(doc).getAttribute("aria-label")).toBe("Zoom out (already at the smallest size)");
    press(doc, "zoom-out");
    scroller.dispatchEvent(new win.KeyboardEvent("keydown", { key: "-", bubbles: true, cancelable: true }));
    ctrlWheel(win, svg, 400);
    ctrlWheel(win, svg, 4.5);
    expect(percentOf(doc), "nothing takes it lower").toBe(75);
    expect(svg.getAttribute("width")).toBe("900");
    press(doc, "zoom-in");
    expect(percentOf(doc)).toBe(100);
    expect(disabled(doc)).toBe(false);
    expect(out(doc).getAttribute("aria-label"), "its own name back").toBe("Zoom out");
    // A big Ctrl and wheel from 100% lands on the floor, not past it.
    ctrlWheel(win, svg, 2000);
    expect(percentOf(doc)).toBe(75);
  });

  it("CB-L3: the pipeline canvas: a large drawing (5000 wide) opens at and stops at 50%, a small one (400 wide) at 100%", async () => {
    const large = await svgCanvas(PIPELINE(5000), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    expect(percentOf(large.doc), "fitted to its column but never under 50").toBe(50);
    expect(disabled(large.doc)).toBe(true);
    press(large.doc, "zoom-in");
    press(large.doc, "zoom-in");
    expect(percentOf(large.doc)).toBe(100);
    ctrlWheel(large.win, large.svg, 3000);
    expect(percentOf(large.doc), "50, not the old 25").toBe(50);
    press(large.doc, "zoom-out");
    expect(percentOf(large.doc)).toBe(50);
    const small = await svgCanvas(PIPELINE(400), ".pipeline-canvas__scroll", ".pipeline-canvas__drawing");
    expect(percentOf(small.doc)).toBe(100);
    expect(disabled(small.doc), "it already fits: nothing to zoom out to").toBe(true);
    ctrlWheel(small.win, small.svg, 3000);
    expect(percentOf(small.doc)).toBe(100);
  });

  it("CB-L4: the Domain model's diagram: a large one (4000 by 1000) stops at 50%, a small one (500 by 300) at 100%", async () => {
    const large = await svgCanvas(MODEL(4000, 1000), ".studio-model-diagram__scroll", "svg.model-diagram");
    expect(percentOf(large.doc), "opens at 80, the least that keeps its labels readable").toBe(80);
    press(large.doc, "zoom-out");
    expect(percentOf(large.doc)).toBe(75);
    press(large.doc, "zoom-out");
    expect(percentOf(large.doc)).toBe(50);
    expect(disabled(large.doc)).toBe(true);
    press(large.doc, "zoom-out");
    expect(percentOf(large.doc)).toBe(50);
    const small = await svgCanvas(MODEL(500, 300), ".studio-model-diagram__scroll", "svg.model-diagram");
    expect(percentOf(small.doc)).toBe(100);
    expect(disabled(small.doc)).toBe(true);
  });

  it("CB-L5: the floor is worked out again on full screen and on a window resize; the zoom a reader has is kept, never pushed up", async () => {
    const { win, doc, room } = await svgCanvas(DATASET_MAP, ".dataset-map-drawing__scroll", ".dataset-map-cols");
    press(doc, "zoom-out");
    expect(percentOf(doc)).toBe(75);
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc), "full screen keeps the zoom (UX-1)").toBe(75);
    expect(disabled(doc), "the 1600 by 900 view fits the drawing at 100%, so 75% is under the floor").toBe(true);
    press(doc, "full-screen");
    await settle();
    expect(percentOf(doc)).toBe(75);
    // The window shrinks to 600 by 400: the drawing fits at 50%, so there is room to go down again.
    room.width = 600;
    room.height = 400;
    win.dispatchEvent(new win.Event("resize"));
    expect(disabled(doc)).toBe(false);
    press(doc, "zoom-out");
    expect(percentOf(doc)).toBe(50);
    expect(disabled(doc)).toBe(true);
  });

  it("CB-L6: the other canvases keep the zoom's least of 25%", async () => {
    const { win, doc } = await page(
      `<div class="canvas-region" id="board-region"><div class="canvas-region__tools" hidden>${frame("canvas-region__zoom", false)}</div><div class="canvas-region__scroll"><svg class="board-picture" viewBox="0 0 1000 500"><rect x="0" y="0" width="1000" height="500"/></svg></div></div>`,
    );
    const scroller = doc.querySelector<HTMLElement>(".canvas-region__scroll") as HTMLElement;
    layOut(win, scroller, doc.querySelector("svg") as Element, () => ({ width: 1000, height: 600 }));
    await import("../../modules/board-zoom.js");
    for (let i = 0; i < 6; i++) press(doc, "zoom-out");
    expect(percentOf(doc)).toBe(25);
    expect(out(doc).getAttribute("aria-disabled")).not.toBe("true");
  });
});
