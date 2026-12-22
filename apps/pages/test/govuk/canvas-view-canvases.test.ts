/// <reference lib="dom" />
/**
 * The saved view on the scaled canvases (0.7.6 hand-off 013 item 2, D-190; ADR-155 Amendment 3): the dataset map, the pipeline editor
 * (`svg-zoom.ts`) and the board (`canvas-zoom-steps.ts`, `board-zoom.ts`), run in a jsdom window on the frame's own markup against the
 * layouts routes' stand-in (`test/support/fakeLayouts.ts`: it refuses as the real routes do). The percentage and the centre are saved in the
 * drawing's own coordinates. The live graph's and the case map's engines are `canvas-view.test.ts`'s (CV6, CV7); the browser walks are
 * `keyboard/canvas-view.spec.ts` (CI only).
 *
 * Which test fails if it is broken (rule 12):
 *  - the view not put back on the dataset map, the pipeline editor or the board, or not inside D-193's floor     -> CVC1, CVC2, CVC4, CVC7
 *  - a zoom, a button or a scroll not saved (in drawing coordinates, about a second after), or saved at restore  -> CVC3, CVC7
 *  - a refusal opening anything but the default, or saving                                                       -> CVC5
 *  - an address's chosen box, or a focus, or the person's Fit, restored over                                     -> CVC6
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { drawn } from "../kit/atomDom.js";
import { fakeLayouts } from "../support/fakeLayouts.js";
import type { Layouts } from "../support/fakeLayouts.js";

const JSDOM_NAME = "jsdom";
type Win = Window & typeof globalThis;
const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "SVGElement", "Event", "KeyboardEvent", "MouseEvent", "WheelEvent", "PointerEvent", "FocusEvent", "getComputedStyle"];

let layouts: Layouts;
beforeEach(() => {
  layouts = fakeLayouts({ known: ["c1", "d1"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const frame = (classes: string, hidden = true): string => drawn("canvasFrame", { classes, hidden });
const percentOf = (doc: Document): number => Number((doc.querySelector("[data-zoom-percent]")?.textContent ?? "").replace("%", ""));
const press = (doc: Document, action: string): void => {
  doc.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)?.dispatchEvent(new (doc.defaultView as Win).MouseEvent("click", { bubbles: true, cancelable: true }));
};
const later = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function layOut(scroller: HTMLElement, drawing: Element, room: { width: number; height: number }): void {
  const size = (attr: string | null, of: number): number => (attr === null ? 0 : attr.endsWith("%") ? (of * Number(attr.slice(0, -1))) / 100 : Number(attr));
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  Object.defineProperty(scroller, "clientWidth", { configurable: true, get: () => room.width });
  Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => room.height });
  const w = (): number => size(drawing.getAttribute("width"), room.width);
  const h = (): number => {
    const a = drawing.getAttribute("height");
    if (a !== null) return size(a, room.height);
    const box = (drawing as SVGSVGElement).viewBox?.baseVal;
    return box && box.width > 0 ? (w() * box.height) / box.width : 0;
  };
  Object.defineProperty(scroller, "scrollWidth", { configurable: true, get: () => Math.max(room.width, w()) });
  Object.defineProperty(scroller, "scrollHeight", { configurable: true, get: () => Math.max(room.height, h()) });
  scroller.getBoundingClientRect = () => rect(0, 100, room.width, room.height);
  drawing.getBoundingClientRect = () => rect(-scroller.scrollLeft, 100 - scroller.scrollTop, w(), h());
}

async function page(body: string, url: string): Promise<{ win: Win; doc: Document }> {
  const { JSDOM } = (await import(JSDOM_NAME)) as { JSDOM: new (html: string, options: object) => { window: Win } };
  const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head><meta name="csrf-token" content="tok"></head><body><main>${body}</main></body></html>`, { url, pretendToBeVisual: true });
  const win = dom.window;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.stubGlobal("fetch", (u: string, i?: RequestInit) => layouts.fetch(u, i));
  vi.resetModules();
  return { win, doc: win.document };
}

// The dataset map since draft v9.1 (hand-off 080): HTML columns, zoomed by `dataset-map.ts` on the shared camera; 1200 by 800 at 100%.
const MAP = (extra = "", box = ""): string =>
  `<section class="dataset-map-drawn"><figure class="dataset-map-drawing" data-dataset-map data-view-canvas="dataset-map" data-view-dataset="d1"${extra}>${frame("dataset-map-drawing__zoom")}<div class="dataset-map-drawing__scroll" role="group" tabindex="0" aria-label="The map"><div class="dataset-map-cols"><svg class="dataset-map-wires" aria-hidden="true"></svg><a href="/x" class="${box}" data-key="pipeline:p">P</a></div></div></figure><div class="dataset-map-below"><aside class="dataset-map-panel">Panel</aside></div></section>`;
/** The columns read as an SVG is by `layOut`: their width and height at the zoom the module wrote. */
function scaledColumns(cols: HTMLElement): HTMLElement {
  const zoom = (): number => Number(cols.style.getPropertyValue("zoom") || "1");
  Object.defineProperty(cols, "scrollWidth", { configurable: true, get: () => 1200 });
  Object.defineProperty(cols, "scrollHeight", { configurable: true, get: () => 800 });
  const real = cols.getAttribute.bind(cols);
  cols.getAttribute = (name: string): string | null => (name === "width" ? String(Math.round(1200 * zoom())) : name === "height" ? String(Math.round(800 * zoom())) : real(name));
  return cols;
}
const PIPELINE = (extra = ""): string =>
  `<figure class="pipeline-canvas" id="pipeline-drawing" tabindex="-1" data-view-canvas="pipeline:p1" data-view-dataset="d1"${extra}>${frame("pipeline-canvas__zoom")}<div class="pipeline-canvas__scroll"><svg class="pipeline-canvas__drawing" viewBox="0 0 1200 600" width="1200" height="600"><g data-key="step:a" tabindex="0"><rect x="40" y="40" width="80" height="40"/></g></svg></div></figure>`;
const BOARD = `<div class="canvas-region" id="board-region"><div class="canvas-region__tools" hidden>${frame("canvas-region__zoom", false)}</div><div class="canvas-region__scroll"><svg class="board-picture" viewBox="0 0 1000 500"><rect class="board-picture__surface" x="0" y="0" width="1000" height="500"/></svg></div></div>`;
const ROOM = { width: 1000, height: 600 };

async function mapPage(body = MAP(), url = "https://pages.example.org/studio/dataset-map?dataset=d1") {
  const { win, doc } = await page(body, url);
  const scroller = doc.querySelector<HTMLElement>(".dataset-map-drawing__scroll") as HTMLElement;
  const svg = scaledColumns(doc.querySelector<HTMLElement>(".dataset-map-cols") as HTMLElement) as unknown as SVGSVGElement;
  layOut(scroller, svg, ROOM);
  await import("../../modules/dataset-map.js");
  await later(40);
  return { win, doc, scroller, svg };
}

describe("the dataset map and the pipeline editor keep the person's view", () => {
  it("CVC1: the dataset map opens at the saved zoom and centre, in drawing coordinates, with no other call", async () => {
    layouts.kept.set("datasets:d1|dataset-map", { zoom: 150, x: 600, y: 400 });
    const { doc, scroller, svg } = await mapPage();
    expect(layouts.calls.filter((c) => c.method === "GET").map((c) => c.url)).toEqual(["/v1/datasets/d1/layouts/dataset-map"]);
    expect(percentOf(doc)).toBe(150);
    expect(svg.getAttribute("width")).toBe("1800");
    expect(scroller.scrollLeft).toBe(400); // 600 of 1200 is half: the middle of 1800 is 900, less half the 1000 px view
    expect(scroller.scrollTop).toBe(300);
    expect(layouts.puts()).toEqual([]);
  });

  it("CVC2: the pipeline editor, opened fitted to its column, is put back to the saved view of its own pipeline", async () => {
    layouts.kept.set("datasets:d1|pipeline:p1", { zoom: 100, x: 900, y: 300 });
    layouts.kept.set("datasets:d1|dataset-map", { zoom: 300, x: 1, y: 1 });
    const { doc } = await page(PIPELINE(), "https://pages.example.org/studio/pipelines?dataset=d1&pipeline=p1");
    const scroller = doc.querySelector<HTMLElement>(".pipeline-canvas__scroll") as HTMLElement;
    const svg = doc.querySelector<SVGSVGElement>(".pipeline-canvas__drawing") as SVGSVGElement;
    layOut(scroller, svg, ROOM);
    await import("../../modules/svg-zoom.js");
    await later(40);
    expect(layouts.calls.filter((c) => c.method === "GET").map((c) => c.url)).toEqual(["/v1/datasets/d1/layouts/pipeline%3Ap1"]);
    expect(percentOf(doc)).toBe(100);
    expect(svg.getAttribute("width")).toBe("1200");
    expect(scroller.scrollLeft).toBe(400); // 900 of 1200 is three quarters: 900 px, less half the view
  });

  it("CVC3: a zoom and a scroll are saved about a second after the last, in drawing coordinates; the restore saves nothing", async () => {
    layouts.kept.set("datasets:d1|dataset-map", { zoom: 150, x: 600, y: 400 });
    const { win, doc, scroller } = await mapPage();
    await later(1200);
    expect(layouts.puts()).toEqual([]);
    press(doc, "zoom-in"); // 200%
    await later(300);
    scroller.scrollLeft = 1000; // 1000 + 500 of 2400 is 1500 of 2400: x 750
    scroller.dispatchEvent(new win.Event("scroll"));
    expect(layouts.puts()).toEqual([]);
    await later(1150);
    const last = layouts.puts().at(-1)?.body as { view: { zoom: number; x: number; y: number } };
    expect(layouts.puts().length).toBe(1);
    expect(last.view.zoom).toBe(200);
    expect(last.view.x).toBeCloseTo(750, 3);
    expect(last.view.y).toBeCloseTo(400, 3);
  }, 10000);

  it("CVC4: a saved zoom below D-193's floor is held at the floor, and what is kept is left alone", async () => {
    layouts.kept.set("datasets:d1|dataset-map", { zoom: 10, x: 600, y: 400 });
    const { doc, svg } = await mapPage();
    // 1200 by 800 in a 1000 by 600 room fits at 75% (the height): the floor
    expect(percentOf(doc)).toBe(75);
    expect(svg.getAttribute("width")).toBe("900");
    await later(1300);
    expect(layouts.puts()).toEqual([]);
  }, 10000);

  it.each([403, 404, 422, "garbled", "down"] as const)("CVC5: a read answered %s leaves the default view and saves nothing", async (how) => {
    layouts.refuse(how);
    const { doc, svg } = await mapPage();
    expect(percentOf(doc)).toBe(100);
    expect(svg.getAttribute("width")).toBe("1200");
    layouts.refuse(null);
    press(doc, "zoom-in");
    await later(1300);
    expect(layouts.puts()).toEqual([]);
  }, 10000);

  it("CVC6: a chosen box in the address (the page drew it chosen) is not restored over; a focus asked of the pipeline either", async () => {
    layouts.kept.set("datasets:d1|dataset-map", { zoom: 150, x: 600, y: 400 });
    const asked = await mapPage(MAP("", "dataset-map-drawing__box--chosen"), "https://pages.example.org/studio/dataset-map?dataset=d1&chosen=pipeline%3Ap");
    expect(percentOf(asked.doc)).toBe(100);
    expect(asked.svg.getAttribute("width")).toBe("1200");
    await later(1300);
    expect(layouts.puts()).toEqual([]);
    vi.unstubAllGlobals();
    layouts.kept.set("datasets:d1|pipeline:p1", { zoom: 100, x: 900, y: 300 });
    const { doc } = await page(PIPELINE(' data-focus="step:a"'), "https://pages.example.org/studio/pipelines?dataset=d1&pipeline=p1");
    const scroller = doc.querySelector<HTMLElement>(".pipeline-canvas__scroll") as HTMLElement;
    layOut(scroller, doc.querySelector(".pipeline-canvas__drawing") as Element, ROOM);
    await import("../../modules/svg-zoom.js");
    await later(40);
    expect(scroller.scrollLeft).toBe(0);
  }, 10000);

  it("CVC6: the person's Fit before the view came back is not undone by it", async () => {
    const slow = fakeLayouts();
    slow.kept.set("datasets:d1|dataset-map", { zoom: 150, x: 600, y: 400 });
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    layouts = { ...slow, fetch: async (u, i) => (await held, slow.fetch(u, i)) };
    const { doc, svg } = await mapPage();
    press(doc, "fit");
    release();
    await later(60);
    expect(percentOf(doc)).toBe(75);
    expect(svg.getAttribute("width")).toBe("900");
  });
});

describe("the board keeps the person's view", () => {
  async function board(url = "https://pages.example.org/cases/boards?case=c1&board=b1") {
    const { win, doc } = await page(BOARD, url);
    const scroller = doc.querySelector<HTMLElement>(".canvas-region__scroll") as HTMLElement;
    const svg = doc.querySelector<SVGSVGElement>("svg.board-picture") as SVGSVGElement;
    layOut(scroller, svg, ROOM);
    await import("../../modules/board-zoom.js");
    await later(40);
    return { win, doc, scroller, svg };
  }

  it("CVC7: the board opens at its saved zoom and centre (the picture's own coordinates), and saves a change", async () => {
    layouts.kept.set("investigations:c1|board:b1", { zoom: 200, x: 500, y: 250 });
    layouts.kept.set("investigations:c1|graph", { zoom: 50, x: 1, y: 1 });
    const { doc, scroller, svg } = await board();
    expect(layouts.calls.filter((c) => c.method === "GET").map((c) => c.url)).toEqual(["/v1/investigations/c1/layouts/board%3Ab1"]);
    expect(percentOf(doc)).toBe(200);
    expect(svg.getAttribute("width")).toBe("200%");
    expect(scroller.scrollLeft).toBe(500);
    expect(scroller.scrollTop).toBe(200);
    expect(layouts.puts()).toEqual([]);
    press(doc, "zoom-in");
    await later(1150);
    expect(layouts.puts().length).toBe(1);
    expect(layouts.kept.get("investigations:c1|board:b1")?.zoom).toBe(300);
    expect(layouts.kept.get("investigations:c1|graph")).toEqual({ zoom: 50, x: 1, y: 1 });
  }, 10000);

  it("CVC5: a board the person may not open (404) opens at 100% and saves nothing", async () => {
    layouts = fakeLayouts({ known: ["c1"] });
    const { doc } = await board("https://pages.example.org/cases/boards?case=c9&board=b1");
    expect(percentOf(doc)).toBe(100);
    press(doc, "zoom-in");
    await later(1150);
    expect(layouts.puts()).toEqual([]);
  }, 10000);
});
