/**
 * Seat 5, 0.7.6, the saved view of one item (the tracker's "Tracker: view"): the canvas was one solid grey block.
 *
 * Sigma 4.0.6 sizes an item in graph units (`itemSizesReference: "positions"`) and frames the items' own extent. With every item at one
 * place that extent is nothing, Sigma reads it as 1 unit, and so the 1380x480 canvas is one unit across: an item of size 2 is drawn 840
 * pixels in radius (measured in Chromium with the real Sigma, 19 December 2026). `mountGraph` therefore gives Sigma a box to frame round
 * such a place (`SINGLE_PLACE_SPAN`) and takes it away when the items are apart. Sigma needs WebGL, so a stand-in takes its place that
 * does what 4.0.6 does with the box (`dist/sigma.esm.js`, `scaleSize` and `getGraphDimensions`): an item's radius on the screen is its
 * size times the pixels in a graph unit, and a unit is the canvas's shorter side, less the stage padding, over the larger side of the
 * custom box, or else of the items' extent, with 1 for an extent of nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mountGraph, NODE_SIZE, SINGLE_PLACE_SPAN } from "../../modules/graph/index.js";

type Box = { x: [number, number]; y: [number, number] };
const VIEWPORT = { width: 1380, height: 480 };
const STAGE_PADDING = 30;

const seen = vi.hoisted(() => ({ renderers: [] as unknown[] }));

vi.mock("sigma/rendering", () => ({ sdfCircle: () => "circle", sdfSquare: () => "square", sdfDiamond: () => "diamond", sdfTriangle: () => "triangle", layerFill: () => "fill", layerDashed: (options: unknown) => ({ dashed: options }) }));
vi.mock("@sigma/node-image", () => ({ layerImage: (options: unknown) => ({ image: options }) }));

vi.mock("sigma", async () => {
  const { EventEmitter } = await import("node:events");
  interface Placed {
    forEachNode(callback: (id: string, attributes: Record<string, unknown>) => void): void;
    on(event: "nodeAdded" | "edgeAdded", listener: () => void): void;
  }
  class SigmaStandIn extends EventEmitter {
    box: Box | null = null;
    processed: Box = { x: [0, 0], y: [0, 0] };
    constructor(private readonly graph: Placed) {
      super();
      seen.renderers.push(this);
      graph.on("nodeAdded", () => this.scheduleRender());
      graph.on("edgeAdded", () => this.scheduleRender());
      this.refresh();
    }
    /** The items' extent, or the custom box over it, read when the items are processed, as Sigma reads them. */
    refresh(): void {
      const xs: number[] = [];
      const ys: number[] = [];
      this.graph.forEachNode((_id, a) => void (xs.push(a["x"] as number), ys.push(a["y"] as number)));
      this.processed = this.box ?? { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
      this.render();
    }
    render(): void {
      this.emit("afterRender");
    }
    scheduleRender(): void {}
    getCamera(): { animate(): void } {
      return { animate: () => undefined };
    }
    getSetting(): boolean {
      return false;
    }
    getCustomBBox(): Box | null {
      return this.box;
    }
    setCustomBBox(box: Box | null): this {
      this.box = box;
      return this;
    }
    scaleSize(size = 1): number {
      const width = this.processed.x[1] - this.processed.x[0] || 1;
      const height = this.processed.y[1] - this.processed.y[0] || 1;
      const unit = (Math.min(VIEWPORT.width, VIEWPORT.height) - 2 * STAGE_PADDING) / Math.max(width, height);
      return size * unit;
    }
    kill(): void {
      this.removeAllListeners();
    }
  }
  return { default: SigmaStandIn };
});

interface Stand {
  getCustomBBox(): Box | null;
  scaleSize(size?: number): number;
}
const renderer = (): Stand => seen.renderers[seen.renderers.length - 1] as Stand;
const container = (): HTMLElement => ({ setAttribute: () => undefined, removeAttribute: () => undefined }) as unknown as HTMLElement;
const person = (id: string): { id: string; type: string } => ({ id, type: "Person" });
const at = (places: Record<string, [number, number]>) => ({ place: (id: string) => ({ x: (places[id] as [number, number])[0], y: (places[id] as [number, number])[1] }) });
/** An item's radius, in screen pixels, at the canvas's first framing. */
const radius = (): number => renderer().scaleSize(NODE_SIZE);

beforeEach(() => {
  seen.renderers.length = 0;
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  vi.spyOn(performance, "mark").mockImplementation(() => undefined as unknown as PerformanceMark);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a graph whose items are all at one place (the saved view of one item)", () => {
  it("draws its one item as a dot, not a block the size of the canvas", () => {
    mountGraph(container(), { nodes: [person("a")], edges: [] }, at({ a: [120, -40] }));
    expect(radius()).toBeGreaterThan(1);
    expect(radius(), "the radius on the screen, in pixels, against a canvas 480 high").toBeLessThan(20);
  });

  it("is framed on a box of SINGLE_PLACE_SPAN round the place, wherever the place is, the origin included", () => {
    for (const place of [[0, 0], [120, -40], [-3.5, 0.25]] as [number, number][]) {
      mountGraph(container(), { nodes: [person("a")], edges: [] }, at({ a: place }));
      expect(renderer().getCustomBBox(), String(place)).toEqual({ x: [place[0] - SINGLE_PLACE_SPAN / 2, place[0] + SINGLE_PLACE_SPAN / 2], y: [place[1] - SINGLE_PLACE_SPAN / 2, place[1] + SINGLE_PLACE_SPAN / 2] });
    }
  });

  it("is framed once at an awkward place, where the box's centre rounds away from it, and the mount does not loop (GW60; 099)", () => {
    // 0.1 and -0.7: ((x - 50) + (x + 50)) / 2 is not x in floating point, so a check against the box's recomputed centre never settles.
    for (const place of [[0.1, -0.7], [1 / 3, 12.345]] as [number, number][]) {
      expect(() => mountGraph(container(), { nodes: [person("a")], edges: [] }, at({ a: place })), String(place)).not.toThrow();
      // The next frame Sigma draws (the stand-in draws none of its own): it must find the place framed and leave it, not reframe forever.
      expect(() => (renderer() as unknown as { render(): void }).render(), String(place)).not.toThrow();
      expect(renderer().getCustomBBox(), String(place)).toEqual({ x: [place[0] - SINGLE_PLACE_SPAN / 2, place[0] + SINGLE_PLACE_SPAN / 2], y: [place[1] - SINGLE_PLACE_SPAN / 2, place[1] + SINGLE_PLACE_SPAN / 2] });
    }
  });

  it("is framed alike when several items are piled on the one place", () => {
    mountGraph(container(), { nodes: [person("a"), person("b"), person("c")], edges: [] }, at({ a: [5, 5], b: [5, 5], c: [5, 5] }));
    expect(radius()).toBeLessThan(20);
  });
});

describe("a graph whose items are apart", () => {
  it("is framed on its own items, as it always was", () => {
    mountGraph(container(), { nodes: [person("a"), person("b")], edges: [] }, at({ a: [0, 0], b: [400, 300] }));
    expect(renderer().getCustomBBox()).toBeNull();
    expect(radius()).toBeCloseTo((NODE_SIZE * (480 - 60)) / 400, 6);
  });

  it("loses the box when an expansion brings a second place, and gets it back never", async () => {
    const { expand } = mountGraph(container(), { nodes: [person("a")], edges: [] }, at({ a: [0, 0], b: [200, 0] }));
    expect(renderer().getCustomBBox()).not.toBeNull();
    void expand({ nodes: [person("b")], edges: [] });
    expect(renderer().getCustomBBox()).toBeNull();
  });
});
