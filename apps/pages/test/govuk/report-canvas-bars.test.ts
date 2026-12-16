/**
 * izi 015: the bars an opened report draws come from the figures the route sent, as a share of the largest, and a table gets bars only when
 * every row ends in a count.
 *
 * Which test fails if it is broken (rule 12): a bar not in proportion, or a non-zero figure drawn as nothing -> RB1; bars on a table whose
 * last column is not a count (a name, a date), or on an empty table -> RB2.
 */
import { describe, expect, it } from "vitest";

import { barsOf, rowBarsOf } from "../../server/views/reportCanvasWords.js";

describe("a report's bars (izi 015)", () => {
  it("RB1: each point is its share of the largest, a non-zero one never thinner than 3, a zero none", () => {
    const bars = barsOf([{ label: "a", value: 0 }, { label: "b", value: 1 }, { label: "c", value: 200 }, { label: "d", value: 100 }]);
    expect(bars.map((b) => b.pct)).toEqual([0, 3, 100, 50]);
    expect(bars.map((b) => b.label)).toEqual(["a", "b", "c", "d"]);
  });

  it("RB2: a table gets bars only when every row ends in a whole number", () => {
    expect(rowBarsOf([["F", "5"], ["C", "2"], ["Not in custody", "1"]])).toEqual([100, 40, 20]);
    expect(rowBarsOf([["F", "5"], ["C", "two"]])).toEqual([]);
    expect(rowBarsOf([["Callum Vance", "2026-03-01"]])).toEqual([]);
    expect(rowBarsOf([])).toEqual([]);
    expect(rowBarsOf([["only"]])).toEqual([]);
  });
});
