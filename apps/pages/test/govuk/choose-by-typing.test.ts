import { describe, expect, it } from "vitest";

import { cycleTo, uniqueStart } from "./chooseByTyping.js";

// 0.7.6 item 8.29: what the keyboard walks type to choose from a closed select (`chooseByTyping.ts`), the same on every platform.
const MARKINGS = ["PUBLIC", "OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"];

describe("what a walk types to choose an option (8.29)", () => {
  it("CT1: the shortest start no other option shares", () => {
    expect(uniqueStart(MARKINGS, 0)).toBe("P");
    expect(uniqueStart(MARKINGS, 3)).toBe("S");
    expect(uniqueStart(MARKINGS, 2)).toBe("OFFICIAL-");
    expect(uniqueStart(["Layout: Organic", "Layout: Tree", "Layout: Bubbles by type", "Layout: Bubbles by community"], 3)).toBe("Layout: Bubbles by c");
  });

  it("CT2: case does not count, as the typeahead's own match does not", () => {
    expect(uniqueStart(["apple", "Apricot"], 1)).toBe("Apr");
  });

  it("CT3: where an option's words begin another's, there is no unique start, and the first letter steps there from the chosen one", () => {
    expect(uniqueStart(MARKINGS, 1)).toBeNull();
    // From OFFICIAL-SENSITIVE, one O goes round the end to OFFICIAL.
    expect(cycleTo(MARKINGS, 2, 1)).toBe("O");
    // From PUBLIC, the first O is OFFICIAL; from OFFICIAL, OFFICIAL is two steps (OFFICIAL-SENSITIVE, then back).
    expect(cycleTo(MARKINGS, 0, 1)).toBe("O");
    expect(cycleTo(MARKINGS, 1, 1)).toBe("OO");
  });

  it("CT4: nothing to type for an option with no words", () => {
    expect(cycleTo(["", "A"], 1, 0)).toBeNull();
  });
});
