/**
 * 0.7.6 item 3b.1: what a source number in Ask's answer beside the graph lights (`modules/graph/liveAskLight.ts`), with no DOM in it.
 *
 * Which test fails if it is broken (rule 12):
 *  - a number lighting an item its data does not name, one the graph does not hold, or the wrong number's items      -> GL1
 *  - data not the server's shape (or a key from the object's prototype) lighting anything                           -> GL2
 *  - what was lit not said, or said with the wrong count                                                             -> GL3
 */
import { describe, expect, it } from "vitest";

import { ASK_LIGHT_WORDS, askLightOf } from "../../modules/graph/liveAskLight.js";

const held = (...ids: string[]) => (id: string): boolean => ids.includes(id);

describe("a source number's items beside the graph (3b.1)", () => {
  it("GL1: a number lights its own items the graph holds, each once, and nothing else", () => {
    const light = { "[S-1]": ["n-vance", "n-vance", "n-gone"], "[G-1]": ["n-marchbank"] };
    expect(askLightOf(light, "[S-1]", held("n-vance", "n-marchbank"))).toEqual(["n-vance"]);
    expect(askLightOf(light, "[G-1]", held("n-vance", "n-marchbank"))).toEqual(["n-marchbank"]);
    expect(askLightOf(light, "[S-2]", held("n-vance", "n-marchbank"))).toEqual([]);
  });

  it("GL2: data that is not the server's shape lights nothing", () => {
    for (const light of [undefined, null, [], "x", { "[S-1]": "n-vance" }, { "[S-1]": [1, null] }]) expect(askLightOf(light, "[S-1]", held("n-vance"))).toEqual([]);
    expect(askLightOf({}, "constructor", () => true)).toEqual([]);
  });

  it("GL3: what was lit is said with its number and count, or that it is not on the graph", () => {
    expect(ASK_LIGHT_WORDS.lit("[S-1]", 1)).toBe("[S-1] is lit on the graph: 1 item.");
    expect(ASK_LIGHT_WORDS.lit("[G-1]", 2)).toBe("[G-1] is lit on the graph: 2 items.");
    expect(ASK_LIGHT_WORDS.none("[S-1]")).toBe("[S-1] is not on the graph.");
  });
});
