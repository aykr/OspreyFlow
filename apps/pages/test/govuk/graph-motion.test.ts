// The live graph's items move to a new layout over `--dur-graph` (420 ms, `--ease-graph`) instead of jumping, and at once under reduced
// motion (0.7.6 item 6.1; spec/02 §3.4: "Nodes interpolate position and never cross-fade, so identity is continuous through a re-layout";
// "under prefers-reduced-motion ... re-layout becomes an instant move"). `modules/graph/liveMove.ts`, run on a real graphology graph (the
// one Sigma draws) with a clock the test turns by hand. Sigma itself draws nothing in jsdom; the browser walk is
// `keyboard/motion-6-1.spec.ts` (CI only).
//
// Which test fails if it is broken (rule 12):
//  - the move ignoring reduced motion (frames asked for, or the places not set at once)                       -> GM1
//  - the items jumping rather than easing, or not landing exactly where the layout put them                   -> GM2
//  - the drawing's own follow-up (counts, regions) run before the items land, or run twice                      -> GM2, GM3
//  - a second layout mid-move starting from the old places, or the first one's follow-up still run           -> GM3
//  - a drag mid-move undone by the next frame; an item removed mid-move breaking it                            -> GM4
//  - a frame writing each item on its own (one graph event an item, one Sigma refresh each) rather than once  -> GM5
//  - a very large graph moved frame by frame, against the performance budget (spec/02 §5)                       -> GM6
import Graph from "graphology";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MOVE_AT_ONCE_ABOVE, nodeMover } from "../../modules/graph/liveMove.js";
import { MOTION_MS, ease } from "../../modules/reducedMotion.js";

type At = { x: number; y: number };

/** A clock turned by hand: `frame` queues, `turn(ms)` moves time on and runs what was queued. */
function handClock(): { now: () => number; frame: (run: () => void) => number; cancel: (h: number) => void; turn: (ms: number) => void; queued: () => number } {
  let t = 1000;
  let next = 1;
  const queue = new Map<number, () => void>();
  return {
    now: () => t,
    frame: (run) => {
      queue.set(next, run);
      return next++;
    },
    cancel: (h) => void queue.delete(h),
    turn: (ms) => {
      t += ms;
      const runs = [...queue.values()];
      queue.clear();
      for (const run of runs) run();
    },
    queued: () => queue.size,
  };
}

function graphOf(places: Record<string, At>): Graph {
  const g = new Graph({ multi: true, type: "undirected" });
  for (const [id, at] of Object.entries(places)) g.addNode(id, { ...at, size: 4 });
  return g;
}

const at = (g: Graph, id: string): At => ({ x: Number(g.getNodeAttribute(id, "x")), y: Number(g.getNodeAttribute(id, "y")) });
const reduced = (on: boolean): void => void vi.stubGlobal("matchMedia", (q: string) => ({ matches: on && q.includes("prefers-reduced-motion: reduce") }));

describe("the live graph's items move to a new layout (0.7.6 item 6.1)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("GM1: under reduced motion the items are put where the layout says at once, with no frame asked for, and the follow-up runs then", () => {
    reduced(true);
    const g = graphOf({ a: { x: 0, y: 0 }, b: { x: 10, y: 0 } });
    const clock = handClock();
    const done = vi.fn();
    nodeMover(g, clock).move(new Map([["a", { x: 5, y: 5 }], ["b", { x: -5, y: 2 }]]), done);
    expect(at(g, "a")).toEqual({ x: 5, y: 5 });
    expect(at(g, "b")).toEqual({ x: -5, y: 2 });
    expect(done).toHaveBeenCalledTimes(1);
    expect(clock.queued()).toBe(0);
  });

  it("GM2: otherwise they ease from where they were over --dur-graph on its curve, land exactly, and the follow-up runs once, at the end", () => {
    reduced(false);
    const g = graphOf({ a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, c: { x: 3, y: 3 } });
    const clock = handClock();
    const done = vi.fn();
    const mover = nodeMover(g, clock);
    mover.move(new Map([["a", { x: 100, y: 50 }], ["b", { x: 10, y: -40 }]]), done);
    expect(at(g, "a"), "nothing jumps").toEqual({ x: 0, y: 0 });
    expect(mover.moving()).toBe(true);
    clock.turn(MOTION_MS.graphLayout / 2);
    const k = ease(0.5);
    expect(at(g, "a").x).toBeCloseTo(100 * k, 6);
    expect(at(g, "a").y).toBeCloseTo(50 * k, 6);
    expect(at(g, "b").y).toBeCloseTo(-40 * k, 6);
    expect(at(g, "c"), "an item the layout does not move stays").toEqual({ x: 3, y: 3 });
    expect(done).not.toHaveBeenCalled();
    clock.turn(MOTION_MS.graphLayout / 2);
    expect(at(g, "a")).toEqual({ x: 100, y: 50 });
    expect(at(g, "b")).toEqual({ x: 10, y: -40 });
    expect(done).toHaveBeenCalledTimes(1);
    expect(mover.moving()).toBe(false);
    expect(clock.queued(), "no frame after the move").toBe(0);
  });

  it("GM3: a second layout mid-move starts from where the items are, and only its own follow-up runs", () => {
    reduced(false);
    const g = graphOf({ a: { x: 0, y: 0 } });
    const clock = handClock();
    const first = vi.fn();
    const second = vi.fn();
    const mover = nodeMover(g, clock);
    mover.move(new Map([["a", { x: 100, y: 0 }]]), first);
    clock.turn(MOTION_MS.graphLayout / 2);
    const midway = at(g, "a");
    mover.move(new Map([["a", { x: -100, y: 0 }]]), second);
    expect(at(g, "a"), "no jump back to the start").toEqual(midway);
    clock.turn(1);
    expect(at(g, "a").x).toBeLessThanOrEqual(midway.x);
    clock.turn(MOTION_MS.graphLayout);
    expect(at(g, "a")).toEqual({ x: -100, y: 0 });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("GM4: an item dragged mid-move stays where the reader put it; an item removed mid-move is left out; the rest land", () => {
    reduced(false);
    const g = graphOf({ a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, c: { x: 0, y: 0 } });
    const clock = handClock();
    const done = vi.fn();
    nodeMover(g, clock).move(new Map([["a", { x: 10, y: 10 }], ["b", { x: 20, y: 20 }], ["c", { x: 30, y: 30 }]]), done);
    clock.turn(100);
    g.setNodeAttribute("a", "x", -7);
    g.setNodeAttribute("a", "y", -7);
    g.dropNode("b");
    clock.turn(MOTION_MS.graphLayout);
    expect(at(g, "a")).toEqual({ x: -7, y: -7 });
    expect(g.hasNode("b")).toBe(false);
    expect(at(g, "c")).toEqual({ x: 30, y: 30 });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("GM5: each frame writes every item's place in one update with Sigma's hint (x and y), so Sigma refreshes once a frame", () => {
    reduced(false);
    const g = graphOf(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`n${i}`, { x: i, y: 0 }])));
    const clock = handClock();
    const each = vi.fn();
    const one = vi.fn();
    g.on("eachNodeAttributesUpdated", each);
    g.on("nodeAttributesUpdated", one);
    nodeMover(g, clock).move(new Map(g.mapNodes((id, a) => [id, { x: Number(a["x"]), y: 50 }] as const)), () => undefined);
    clock.turn(100);
    clock.turn(100);
    expect(each).toHaveBeenCalledTimes(2);
    expect(each.mock.calls[0]?.[0]).toMatchObject({ hints: { attributes: ["x", "y"] } });
    expect(one).not.toHaveBeenCalled();
  });

  it("GM6: above MOVE_AT_ONCE_ABOVE items the move is at once even with motion allowed (a frame never carries a very large graph)", () => {
    reduced(false);
    const n = MOVE_AT_ONCE_ABOVE + 1;
    const g = graphOf(Object.fromEntries(Array.from({ length: n }, (_, i) => [`n${i}`, { x: i, y: 0 }])));
    const clock = handClock();
    const done = vi.fn();
    nodeMover(g, clock).move(new Map(g.mapNodes((id) => [id, { x: 0, y: 1 }] as const)), done);
    expect(at(g, "n7")).toEqual({ x: 0, y: 1 });
    expect(done).toHaveBeenCalledTimes(1);
    expect(clock.queued()).toBe(0);
  });
});
