/**
 * "Find on the graph" (UX09e; v9's Live graph, screen 9): what a typed name finds among the items drawn on this graph, and what is said.
 * The words are v9's own. Only items drawn on the graph are looked through (a hidden item is not found); the first match, in the
 * graph's order, is the one chosen. Synthetic.
 *
 * Which test fails if the rule is broken (rule 12):
 *  - nothing typed not said in v9's words, or a search run on it                                  -> FG1
 *  - a match not case-blind or not by part of the name; the first in the graph's order not chosen -> FG2
 *  - several matches not counted, or one said as several                                           -> FG2
 *  - an item not drawn (hidden) found                                                               -> FG3
 *  - no match not said, with where to look further                                                  -> FG3
 */
import { describe, expect, it } from "vitest";

import { FIND_WORDS, findOnGraph } from "../../modules/graph/liveActions.js";

const ITEMS = [
  { id: "a", label: "Vance, Ryan", drawn: true },
  { id: "b", label: "R Vance", drawn: true },
  { id: "c", label: "Wing F", drawn: true },
  { id: "d", label: "Vance Holdings", drawn: false },
];

describe("Find on the graph (UX09e, v9)", () => {
  it("FG1: nothing typed is said in v9's words, and nothing is chosen", () => {
    expect(findOnGraph(ITEMS, "   ")).toEqual({ kind: "empty", says: "Type a name, number, registration or place." });
  });

  it("FG2: a part of a name, in any case, chooses the first drawn match in the graph's order; several are counted", () => {
    expect(findOnGraph(ITEMS, "wing")).toEqual({ kind: "found", id: "c", says: "Found in this case: Wing F." });
    expect(findOnGraph(ITEMS, "VANCE")).toEqual({ kind: "found", id: "a", says: "2 items in this case match. Showing Vance, Ryan." });
  });

  it("FG3: an item not drawn is not found; no match says so and where to look further", () => {
    expect(findOnGraph(ITEMS, "Holdings")).toEqual({
      kind: "none",
      says: "Nothing on the graph matches “Holdings”. To look further, use Search this case at the top.",
    });
    expect(FIND_WORDS.open).toBe("Find on the graph");
    expect(FIND_WORDS.placeholder).toBe("Find a name, number or place on this graph");
  });
});
