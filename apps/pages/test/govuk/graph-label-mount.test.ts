// 0.7.6 UX08: `mountGraph` gives Sigma the label styles (12px, backing, cut in the middle) when the page asks for its own look, with
// Sigma standing in as in `test/server/singlePlaceFrame.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mountGraph } from "../../modules/graph/index.js";

type Options = { styles?: { nodes?: Record<string, unknown>; edges?: Record<string, unknown> }; settings?: Record<string, unknown> };
const seen = vi.hoisted(() => ({ options: [] as unknown[] }));
vi.mock("sigma/rendering", () => ({ sdfCircle: () => "circle", sdfSquare: () => "square", sdfDiamond: () => "diamond", sdfTriangle: () => "triangle", layerFill: () => "fill", layerDashed: (o: unknown) => ({ dashed: o }) }));
vi.mock("@sigma/node-image", () => ({ layerImage: (o: unknown) => ({ image: o }) }));
vi.mock("sigma", async () => {
  const { EventEmitter } = await import("node:events");
  class SigmaStandIn extends EventEmitter {
    constructor(_graph: unknown, _container: unknown, options: unknown) {
      super();
      seen.options.push(options);
    }
    refresh(): void {}
    scheduleRender(): void {}
    getCamera(): { animate(): void } {
      return { animate: () => undefined };
    }
    getSetting(): boolean {
      return false;
    }
    getCustomBBox(): null {
      return null;
    }
    setCustomBBox(): this {
      return this;
    }
    scaleSize(size = 1): number {
      return size * 10;
    }
    kill(): void {}
  }
  return { default: SigmaStandIn, DEFAULT_STYLES: { nodes: { backdropColor: "#fff", backdropShadowColor: "#000" }, edges: {} } };
});

const container = (): HTMLElement => ({ setAttribute: () => undefined, removeAttribute: () => undefined }) as unknown as HTMLElement;
const last = (): Options => seen.options[seen.options.length - 1] as Options;
const data = { nodes: [{ id: "a", type: "Person" }], edges: [] };

beforeEach(() => {
  seen.options.length = 0;
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  vi.spyOn(performance, "mark").mockImplementation(() => undefined as unknown as PerformanceMark);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("UX08 mountGraph's label styles", () => {
  it("LM1: the page's own look carries 12px node labels on a backing, link labels at 11px, and link labels switched on", () => {
    mountGraph(container(), data, { images: true, halo: "#fd0", labelInks: { ink: "#0b0c0c", ground: "#f3f2f1" } });
    expect(last().styles?.nodes?.["labelSize"]).toBe(12);
    expect(last().styles?.nodes?.["labelBackgroundColor"]).toBe("#f3f2f1");
    expect(last().styles?.nodes?.["labelColor"]).toBe("#0b0c0c");
    expect(typeof last().styles?.nodes?.["label"]).toBe("function");
    expect(last().styles?.edges?.["labelSize"]).toBe(11);
    expect(last().styles?.edges?.["labelPosition"]).toBe("over");
    expect(last().settings?.["renderEdgeLabels"]).toBe(true);
  });

  it("LM2: with no label inks given the module keeps its plain look: link labels off", () => {
    mountGraph(container(), data);
    expect(last().settings?.["renderEdgeLabels"]).toBe(false);
  });
});
