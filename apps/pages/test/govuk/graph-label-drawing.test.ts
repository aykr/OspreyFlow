// 0.7.6 UX08: the graph's labels as 0.6.0 drew them (its `nodeLabel.ts` and `labelStyle.ts` in the workspace canvas folder at tag v0.6.0): 12px, cut in the
// middle over 28 characters, on a backing the colour of the canvas so no line runs through the text; link labels only close in or beside the
// item under the pointer or chosen; and the page's own link ink dark enough to see. No Sigma in it: the styles are plain data and a function.
import { describe, expect, it } from "vitest";

import { CLOSE_RATIO, LABEL_PX, LINK_LABEL_PX, edgeLabelStyle, linkLabelled, middleTruncate, nodeLabelStyle } from "../../modules/graph/liveLabelDrawing.js";

const INKS = { ink: "#0b0c0c", ground: "#f3f2f1" };
const EDGES = [
  { id: "e1", source: "a", target: "b" },
  { id: "e2", source: "b", target: "c" },
  { id: "e3", source: "c", target: "d" },
];

describe("UX08 node labels", () => {
  it("LD1: a name over 28 characters is cut in the middle, its first 19 and last 4 kept; a shorter one is whole", () => {
    expect(middleTruncate("Fenwick Moor Prison")).toBe("Fenwick Moor Prison");
    expect(middleTruncate("a".repeat(28))).toBe("a".repeat(28));
    const long = "Throw-over at Yard 04 near the east wing 2026";
    const cut = middleTruncate(long);
    expect(cut).toBe(`${long.slice(0, 19)}…${long.slice(-4)}`);
    expect(Array.from(cut)).toHaveLength(24);
  });

  it("LD2: the label style is 12px in the page's ink on a backing of the canvas's ground, and says the cut text", () => {
    const style = nodeLabelStyle(INKS);
    expect(LABEL_PX).toBe(12);
    expect(style.labelSize).toBe(12);
    expect(style.labelColor).toBe("#0b0c0c");
    expect(style.labelBackgroundColor).toBe("#f3f2f1");
    expect(style.labelBackgroundPadding).toBeGreaterThanOrEqual(2);
    expect((style.label as (a: { label: string }) => string)({ label: "x".repeat(40) })).toBe(`${"x".repeat(19)}…xxxx`);
    expect((style.label as (a: { label?: string }) => string)({})).toBe("");
  });
});

describe("UX08 link labels", () => {
  it("LD3: a link's label is 11px over the line, on the same backing, so the line does not run through it", () => {
    const style = edgeLabelStyle(INKS);
    expect(LINK_LABEL_PX).toBe(11);
    expect(style.labelSize).toBe(11);
    expect(style.labelPosition).toBe("over");
    expect(style.labelBackgroundColor).toBe("#f3f2f1");
    expect(style.labelColor).toBe("#0b0c0c");
  });

  it("LD4: far out, no link is labelled; the links of a chosen item or the item under the pointer are", () => {
    expect([...linkLabelled(EDGES, { chosen: new Set(), hovered: null, ratio: 1.2 })]).toEqual([]);
    expect([...linkLabelled(EDGES, { chosen: new Set(["a"]), hovered: null, ratio: 1.2 })]).toEqual(["e1"]);
    expect([...linkLabelled(EDGES, { chosen: new Set(), hovered: "c", ratio: 1.2 })].sort()).toEqual(["e2", "e3"]);
    expect([...linkLabelled(EDGES, { chosen: new Set(["a"]), hovered: "c", ratio: 1.2 })].sort()).toEqual(["e1", "e2", "e3"]);
  });

  it("LD5: zoomed in close (camera ratio at or under the line), every link is labelled; just outside it, none", () => {
    expect([...linkLabelled(EDGES, { chosen: new Set(), hovered: null, ratio: CLOSE_RATIO })].sort()).toEqual(["e1", "e2", "e3"]);
    expect([...linkLabelled(EDGES, { chosen: new Set(), hovered: null, ratio: CLOSE_RATIO + 0.01 })]).toEqual([]);
  });
});
