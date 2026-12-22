/**
 * A graph whose every item is at one place is framed on a box round that place, once (cd412d9a5; 099, D-349). The page asks, after each
 * frame, what to do (`frameStep`): frame the place, unframe, or nothing. It must answer "nothing" once the place is framed, or the page
 * reframes and redraws forever and never opens (GW60: a single item, at a coordinate where `((x - h) + (x + h)) / 2 !== x`).
 *
 * Which test fails if it is broken (rule 12):
 *  - a single item at an awkward coordinate framed again after it was framed (the loop)          -> FP1
 *  - a graph spread over two places, or none, framed on a box                                      -> FP2
 *  - a graph that leaves its one place not unframed, or one that moves not framed afresh           -> FP3
 */
import { describe, expect, it } from "vitest";

import { SINGLE_PLACE_SPAN, frameStep } from "../../modules/graph/framePlace.js";

const HALF = SINGLE_PLACE_SPAN / 2;

describe("framing a graph whose items are all at one place (099)", () => {
  it("FP1: a single item at an awkward coordinate is framed once, then left alone, however its box's centre rounds", () => {
    for (const x of [0.1, -0.7, 1 / 3, 12.345, 0.123456789]) {
      // The coordinate is awkward: the box's centre, recomputed, is not the item's place (the old check compared those, and looped).
      expect(((x - HALF) + (x + HALF)) / 2).not.toBe(x);
      const place = { x, y: -x };
      const first = frameStep(place, undefined);
      expect(first).toEqual({ frame: place });
      // Framed: the next frame's look asks for nothing, so the page draws once and rests.
      expect(frameStep(place, place)).toBeNull();
      expect(frameStep({ ...place }, place)).toBeNull();
    }
  });

  it("FP2: a graph over two places or more, or empty, is framed on its own items: nothing to do while nothing is framed", () => {
    expect(frameStep(undefined, undefined)).toBeNull();
  });

  it("FP3: a graph that leaves its one place is unframed; one whose place moves is framed afresh", () => {
    const at = { x: 0.1, y: 0.2 };
    expect(frameStep(undefined, at)).toEqual({ frame: null });
    expect(frameStep({ x: 0.3, y: 0.2 }, at)).toEqual({ frame: { x: 0.3, y: 0.2 } });
  });
});
