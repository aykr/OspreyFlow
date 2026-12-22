// The live graph's items moving to a new layout (0.7.6 item 6.1; spec/02 §3.4: "Nodes interpolate position and never cross-fade, so
// identity is continuous through a re-layout. The design system fixes the interpolation at 420ms with a dedicated easing curve"). A
// layout run gives each item its new place; this moves them there over the motion rule's `graphLayout` time (`--dur-graph`) on its one
// easing (`--ease-graph`), and at once under reduced motion, where *Show previous positions* is the cue instead (§3.4). It changes only
// where the items are on the way: what is drawn, selected or hidden, and where each item ends, are the layout's.
//
//   one write a frame   every item's place is written in one `updateEachNodeAttributes` with Sigma's hint (`x`, `y`), so Sigma
//                       re-indexes once a frame, never once an item.
//   very large graphs   above MOVE_AT_ONCE_ABOVE items the move is at once, so a frame never carries a whole large graph (spec/02 §5).
//   a second layout     mid-move, starts from where the items are; only its own follow-up runs.
//   a drag mid-move     an item the reader (or anything else) moved since the last frame is left where it was put.
//
// `test/govuk/graph-motion.test.ts` (GM1 to GM6) holds each of these. It reads and writes no storage and sends nothing.
import { motion } from "../reducedMotion.js";

/** Above this many items a layout's move is at once. Measured 19 December 2026 (vitest on the loaded build server, graphology alone): one
 * frame's write is 0.18 ms (median) over 300 items and 0.41 ms over 2,000. Sigma's own re-index of them each frame is the larger part,
 * and is measured only in a browser (`test/perf/`, CI). */
export const MOVE_AT_ONCE_ABOVE = 2000;

type At = { x: number; y: number };

/** What this reads and writes of the graph Sigma draws (graphology's own methods). */
export interface MovableGraph {
  hasNode(id: string): boolean;
  getNodeAttribute(id: string, name: string): unknown;
  updateEachNodeAttributes(updater: (id: string, attributes: Record<string, unknown>) => Record<string, unknown>, hints?: { attributes?: string[] }): void;
}

/** The page's frames and time (the browser's own; a test turns its own by hand). */
export interface FrameClock {
  now(): number;
  frame(run: () => void): number;
  cancel(handle: number): void;
}

const BROWSER: FrameClock = {
  now: () => performance.now(),
  frame: (run) => requestAnimationFrame(() => run()),
  cancel: (handle) => cancelAnimationFrame(handle),
};

const HINT = { attributes: ["x", "y"] };

export interface NodeMover {
  /** Moves the items named to their places, then runs `done` once (at once, before returning, when the move is at once). */
  move(targets: ReadonlyMap<string, At>, done: () => void, atOnce?: boolean): void;
  /** Whether a move is under way. */
  moving(): boolean;
}

export function nodeMover(graph: MovableGraph, clock: FrameClock = BROWSER): NodeMover {
  let handle: number | null = null;
  const stop = (): void => {
    if (handle !== null) clock.cancel(handle);
    handle = null;
  };
  return {
    moving: () => handle !== null,
    move(targets, done, atOnce = false) {
      stop();
      const { duration, easing } = motion("graphLayout");
      if (atOnce || duration <= 0 || targets.size > MOVE_AT_ONCE_ABOVE) {
        graph.updateEachNodeAttributes((id, a) => {
          const to = targets.get(id);
          if (to) {
            a["x"] = to.x;
            a["y"] = to.y;
          }
          return a;
        }, HINT);
        done();
        return;
      }
      // Where each item starts, and where this move last put it (an item found elsewhere was moved by someone else, and is let go).
      const from = new Map<string, At>();
      const wrote = new Map<string, At>();
      for (const id of targets.keys()) {
        if (!graph.hasNode(id)) continue;
        const at = { x: Number(graph.getNodeAttribute(id, "x")), y: Number(graph.getNodeAttribute(id, "y")) };
        from.set(id, at);
        wrote.set(id, at);
      }
      const start = clock.now();
      const step = (): void => {
        const t = Math.min(1, (clock.now() - start) / duration);
        const k = easing(t);
        graph.updateEachNodeAttributes((id, a) => {
          const was = wrote.get(id);
          if (!was) return a;
          if (a["x"] !== was.x || a["y"] !== was.y) {
            wrote.delete(id);
            return a;
          }
          const f = from.get(id) as At;
          const to = targets.get(id) as At;
          const at = t >= 1 ? to : { x: f.x + (to.x - f.x) * k, y: f.y + (to.y - f.y) * k };
          wrote.set(id, at);
          a["x"] = at.x;
          a["y"] = at.y;
          return a;
        }, HINT);
        if (t >= 1) {
          handle = null;
          done();
          return;
        }
        handle = clock.frame(step);
      };
      handle = clock.frame(step);
    },
  };
}

const movers = new WeakMap<MovableGraph, NodeMover>();

/** The live graph's own call: `nodeMover`, one for each graph drawn, in the browser's frames. */
export function moveNodes(graph: MovableGraph, targets: ReadonlyMap<string, At>, done: () => void, atOnce = false): void {
  let mover = movers.get(graph);
  if (!mover) {
    mover = nodeMover(graph);
    movers.set(graph, mover);
  }
  mover.move(targets, done, atOnce);
}
