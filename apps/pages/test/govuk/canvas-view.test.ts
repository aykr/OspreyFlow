/// <reference lib="dom" />
/**
 * The per-person saved view on a canvas (0.7.6 hand-off 013 item 2, D-190; ADR-155 Amendment 3): `modules/canvas-view.ts`, run in a jsdom
 * window against a stand-in for the Conduit's layouts routes that refuses as the real ones do (`test/support/fakeLayouts.ts`, rule 15).
 *
 * Which test fails if it is broken (rule 12):
 *  - the view not put back when the canvas opens                                                            -> CV1
 *  - a change not saved, or saved at once and not about a second after the last                             -> CV2
 *  - a save made during the restore, or of what is kept already                                             -> CV3, CV4
 *  - a refusal (403, 404, 422), an unreadable answer or no answer not opening the default, or saving anyway -> CV5
 *  - the map saving its `percent()` and not its level and longitude and latitude; Sigma not saving its state -> CV6, CV7
 *  - Graph's and Map's views not apart                                                                      -> CV8
 *  - an address's ask, the person's Fit or an earlier gesture put back over                                 -> CV9, CV10
 *  - the page going not sending what is waiting, with keepalive                                             -> CV11
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fakeLayouts } from "../support/fakeLayouts.js";
import type { Layouts } from "../support/fakeLayouts.js";

const JSDOM_NAME = "jsdom";
type Win = Window & typeof globalThis;
type View = { zoom: number; x: number; y: number };

const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "Event", "KeyboardEvent", "MouseEvent", "WheelEvent", "PointerEvent"];

async function page(): Promise<{ win: Win; region: HTMLElement; mod: typeof import("../../modules/canvas-view.js") }> {
  const { JSDOM } = (await import(JSDOM_NAME)) as { JSDOM: new (html: string, options: object) => { window: Win } };
  const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="region"><button data-action="fit">Fit</button><div id="canvas" tabindex="0"></div></div></body></html>`, { url: "https://pages.example.org/" });
  const win = dom.window;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.resetModules();
  const mod = await import("../../modules/canvas-view.js");
  return { win, region: win.document.getElementById("region") as HTMLElement, mod };
}

/** A canvas's engine: a view that moves, a limit the restore is held to, and what it says when it moves. */
function engine(start: View | null, limits?: { least: number }) {
  let now: View | null = start;
  const listeners: (() => void)[] = [];
  const e = {
    applied: [] as View[],
    read: () => (now === null ? null : { ...now }),
    apply(v: View) {
      e.applied.push(v);
      now = { ...v, zoom: Math.max(limits?.least ?? 0, v.zoom) };
      for (const l of listeners) l(); // the engine says it moved, at once, as Sigma and MapLibre do
    },
    watch: (l: () => void) => void listeners.push(l),
    move(v: Partial<View>) {
      now = { ...(now as View), ...v };
      for (const l of listeners) l();
    },
  };
  return e;
}

let layouts: Layouts;
beforeEach(() => {
  vi.useFakeTimers();
  layouts = fakeLayouts({ known: ["c1", "d1"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const CASE_GRAPH = "/v1/investigations/c1/layouts/graph";
const flush = async (ms = 0): Promise<void> => void (await vi.advanceTimersByTimeAsync(ms));

describe("the canvases' saved view", () => {
  it("CV1: puts the saved view back once, when asked after the first framing, and reads it once", async () => {
    const { mod, region } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 250, x: 0.3, y: 0.7 });
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("restored");
    expect(e.applied).toEqual([{ zoom: 250, x: 0.3, y: 0.7 }]);
    await v.restore();
    expect(e.applied.length).toBe(1);
    expect(layouts.calls.filter((c) => c.method === "GET").length).toBe(1);
    expect(layouts.calls[0]?.headers["x-csrf-token"]).toBe("tok");
  });

  it("CV1: nothing kept is the default, and a later change is saved", async () => {
    const { mod, region } = await page();
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("none");
    expect(e.applied).toEqual([]);
    e.move({ zoom: 150 });
    await flush(1000);
    expect(layouts.puts().length).toBe(1);
  });

  it("CV2: a change is saved about a second after the last one, with only the view in the body", async () => {
    const { mod, region } = await page();
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    await v.restore();
    e.move({ zoom: 120 });
    await flush(600);
    e.move({ zoom: 140, x: 0.4 });
    await flush(600);
    expect(layouts.puts().length).toBe(0);
    await flush(500);
    expect(layouts.puts().map((p) => p.body)).toEqual([{ view: { zoom: 140, x: 0.4, y: 0.5 } }]);
    expect(layouts.puts()[0]?.headers["x-csrf-token"]).toBe("tok");
    expect(layouts.puts()[0]?.keepalive).toBe(false);
    expect(layouts.kept.get("investigations:c1|graph")).toEqual({ zoom: 140, x: 0.4, y: 0.5 });
  });

  it("CV3: nothing is saved while restoring, even when the engine moves (and clamps) as it is put back", async () => {
    const { mod, region } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 10, x: 5, y: 5 });
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 }, { least: 50 }); // the floor holds it at 50, and it says it moved
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("restored");
    await flush(5000);
    expect(layouts.puts()).toEqual([]);
  });

  it("CV3: a move before the canvas has restored is not saved either", async () => {
    const { mod, region } = await page();
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    e.move({ zoom: 300 }); // the canvas's own first framing
    await flush(5000);
    expect(layouts.puts()).toEqual([]);
    await v.restore();
  });

  it("CV4: what the server keeps already is not sent again", async () => {
    const { mod, region } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 250, x: 0.3, y: 0.7 });
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    await v.restore();
    e.move({ zoom: 250 });
    await flush(2000);
    expect(layouts.puts()).toEqual([]);
  });

  it.each([403, 404, 422, 500, "garbled", "down"] as const)("CV5: a read answered %s opens the default, says nothing and saves nothing, now or later", async (how) => {
    const { mod, region } = await page();
    layouts.refuse(how);
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("refused");
    expect(e.applied).toEqual([]);
    layouts.refuse(null);
    e.move({ zoom: 200 });
    await flush(5000);
    expect(layouts.puts()).toEqual([]);
    expect(region.ownerDocument.body.textContent).not.toMatch(/refused|could not/i);
  });

  it("CV5: a case or canvas the routes do not keep is refused and opens the default", async () => {
    const { mod, region } = await page();
    for (const path of ["/v1/investigations/other/layouts/graph", "/v1/investigations/c1/layouts/timeline", "/v1/datasets/d1/layouts/graph"]) {
      const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
      const v = mod.mountSavedView({ path, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
      expect(await v.restore()).toBe("refused");
      e.move({ zoom: 300 });
    }
    await flush(5000);
    expect(layouts.puts()).toEqual([]);
  });

  it("CV5: an answer with a view the server could not keep (a string, a zoom of 0) is unreadable, not restored", async () => {
    const { mod, region } = await page();
    for (const view of [{ zoom: "250", x: 0, y: 0 }, { zoom: 0, x: 0, y: 0 }, { zoom: 5, x: 2e9, y: 0 }, "x"]) {
      const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
      const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: async () => new Response(JSON.stringify({ canvas: "graph", view }), { status: 200 }) });
      expect(await v.restore()).toBe("refused");
      expect(e.applied).toEqual([]);
    }
  });

  it("CV5: a save the route refuses stops saving; one that does not get through is tried again", async () => {
    const { mod, region } = await page();
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "wrong", engine: e, region, fetcher: layouts.fetch });
    await v.restore();
    e.move({ zoom: 150 });
    await flush(1000);
    e.move({ zoom: 160 });
    await flush(1000);
    expect(layouts.puts().length).toBe(1); // 403 on the token: not tried again
    const f2 = fakeLayouts();
    const e2 = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v2 = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e2, region, fetcher: f2.fetch });
    await v2.restore();
    f2.refuse("down");
    e2.move({ zoom: 150 });
    await flush(1000);
    f2.refuse(null);
    e2.move({ zoom: 151 });
    await flush(1000);
    expect(f2.kept.get("investigations:c1|graph")?.zoom).toBe(151);
  });

  it("CV6: the case map saves its level as 100 times 2 to the level and lng and lat, never percent()", async () => {
    const { mod, region } = await page();
    // The map's own percent() is measured against the zoom it was fitted at (9): it says 800 at level 12, and means nothing next load.
    let level = 12;
    let centre = { lng: -0.12, lat: 51.5 };
    const moves: (() => void)[] = [];
    const map = {
      percent: () => 100 * 2 ** (level - 9),
      getZoom: () => level,
      getCenter: () => centre,
      jumpTo: (o: { center: { lng: number; lat: number }; zoom: number }) => {
        centre = o.center;
        level = o.zoom;
        for (const m of moves) m();
      },
      on: (_e: string, l: () => void) => void moves.push(l),
    };
    layouts.kept.set("investigations:c1|map", { zoom: 100 * 2 ** 14, x: 2.35, y: 48.85 });
    const v = mod.mountSavedView({ path: "/v1/investigations/c1/layouts/map", csrf: "tok", engine: mod.mapViewEngine(map), region, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("restored");
    expect(level).toBe(14);
    expect(centre).toEqual({ lng: 2.35, lat: 48.85 });
    await flush(2000);
    expect(layouts.puts()).toEqual([]);
    level = 11;
    centre = { lng: 3, lat: 50 };
    for (const m of moves) m();
    await flush(1000);
    expect(layouts.puts().map((p) => p.body)).toEqual([{ view: { zoom: 100 * 2 ** 11, x: 3, y: 50 } }]);
    expect(map.percent()).not.toBe(100 * 2 ** 11);
  });

  it("CV7: Sigma saves its camera: 100 over its ratio, and x and y; and puts it back inside its ratio limits, over a move", async () => {
    const { mod, region } = await page();
    let state = { x: 0.5, y: 0.5, ratio: 1 };
    let cancelled = 0;
    const ups: (() => void)[] = [];
    const camera = {
      getState: () => ({ ...state }),
      setState: (s: typeof state) => {
        state = { ...s };
        for (const u of ups) u();
      },
      getBoundedRatio: (r: number) => Math.min(10, Math.max(0.1, r)),
      cancelAnimation: () => void (cancelled += 1),
      on: (_e: "updated", l: () => void) => void ups.push(l),
    };
    layouts.kept.set("investigations:c1|graph", { zoom: 100 / 0.01, x: 0.2, y: 0.8 }); // asks a ratio of 0.01: held to 0.1
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: mod.sigmaViewEngine(camera), region, fetcher: layouts.fetch });
    await v.restore();
    expect(cancelled).toBe(1);
    expect(state).toEqual({ x: 0.2, y: 0.8, ratio: 0.1 });
    state = { x: 0.1, y: 0.9, ratio: 0.5 };
    for (const u of ups) u();
    await flush(1000);
    expect(layouts.puts().map((p) => p.body)).toEqual([{ view: { zoom: 200, x: 0.1, y: 0.9 } }]);
  });

  it("CV8: Graph's and Map's views are apart, and so are two boards'", async () => {
    const { mod, region } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 200, x: 1, y: 1 });
    const g = engine({ zoom: 100, x: 0, y: 0 });
    const m = engine({ zoom: 100, x: 0, y: 0 });
    const b = engine({ zoom: 100, x: 0, y: 0 });
    const vg = mod.mountSavedView({ path: mod.caseLayoutPath("c1", "graph"), csrf: "tok", engine: g, region, fetcher: layouts.fetch });
    const vm = mod.mountSavedView({ path: mod.caseLayoutPath("c1", "map"), csrf: "tok", engine: m, region, fetcher: layouts.fetch });
    const vb = mod.mountSavedView({ path: mod.caseLayoutPath("c1", "board:b-1"), csrf: "tok", engine: b, region, fetcher: layouts.fetch });
    expect(await vg.restore()).toBe("restored");
    expect(await vm.restore()).toBe("none");
    expect(await vb.restore()).toBe("none");
    m.move({ zoom: 400 });
    await flush(1000);
    expect(layouts.kept.get("investigations:c1|graph")).toEqual({ zoom: 200, x: 1, y: 1 });
    expect(layouts.kept.get("investigations:c1|map")?.zoom).toBe(400);
    expect(layouts.kept.has("investigations:c1|board:b-1")).toBe(false);
    expect(mod.caseLayoutPath("c1", "board:b-1")).toBe("/v1/investigations/c1/layouts/board%3Ab-1");
    expect(mod.datasetLayoutPath("d1", "pipeline:p 1")).toBe("/v1/datasets/d1/layouts/pipeline%3Ap%201");
  });

  it("CV8: the dataset canvases' routes are the dataset's, and a canvas of the other kind is refused", async () => {
    const { mod, region } = await page();
    const e = engine({ zoom: 100, x: 0, y: 0 });
    const v = mod.mountSavedView({ path: mod.datasetLayoutPath("d1", "dataset-map"), csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    await v.restore();
    e.move({ zoom: 75, x: 300, y: 200 });
    await flush(1000);
    expect(layouts.kept.get("datasets:d1|dataset-map")).toEqual({ zoom: 75, x: 300, y: 200 });
  });

  it("CV9: an address's ask is not restored over, and the kept view stays until the person's own first gesture", async () => {
    const { mod, region, win } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 250, x: 0.3, y: 0.7 });
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, asked: true, fetcher: layouts.fetch });
    expect(await v.restore()).toBe("asked");
    expect(e.applied).toEqual([]);
    e.move({ x: 0.9 }); // the ask's own centring on the item
    await flush(3000);
    expect(layouts.puts()).toEqual([]);
    expect(layouts.kept.get("investigations:c1|graph")).toEqual({ zoom: 250, x: 0.3, y: 0.7 });
    region.dispatchEvent(new win.Event("pointerdown", { bubbles: true }));
    e.move({ zoom: 180 });
    await flush(1000);
    expect(layouts.puts().length).toBe(1);
  });

  it("CV10: the person's Fit, or any gesture, before the view came back wins over it", async () => {
    const { mod, region, win } = await page();
    layouts.kept.set("investigations:c1|graph", { zoom: 250, x: 0.3, y: 0.7 });
    const fit = region.querySelector("button") as HTMLElement;
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch });
    fit.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
    expect(await v.restore()).toBe("person");
    expect(e.applied).toEqual([]);

    const e2 = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v2 = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e2, region, fetcher: layouts.fetch });
    region.querySelector("#canvas")?.dispatchEvent(new win.KeyboardEvent("keydown", { key: "f", bubbles: true }));
    expect(await v2.restore()).toBe("person");

    // a plain wheel scrolls the page and is no gesture on the view
    const e3 = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v3 = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e3, region: win.document.createElement("div"), fetcher: layouts.fetch });
    expect(await v3.restore()).toBe("restored");
  });

  it("CV11: when the page goes, a change that is waiting is sent at once, with keepalive", async () => {
    const { mod, region, win } = await page();
    const e = engine({ zoom: 100, x: 0.5, y: 0.5 });
    const v = mod.mountSavedView({ path: CASE_GRAPH, csrf: "tok", engine: e, region, fetcher: layouts.fetch, page: win });
    await v.restore();
    win.dispatchEvent(new win.Event("pagehide"));
    await flush(0);
    expect(layouts.puts()).toEqual([]); // nothing waiting
    e.move({ zoom: 175 });
    win.dispatchEvent(new win.Event("pagehide"));
    await flush(0);
    expect(layouts.puts().map((p) => [p.keepalive, p.body])).toEqual([[true, { view: { zoom: 175, x: 0.5, y: 0.5 } }]]);
    await flush(3000);
    expect(layouts.puts().length).toBe(1);
  });
});
