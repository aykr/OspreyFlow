/**
 * The pipeline canvas's boxes as the prototype draws them (izi 069; the owner, 15 December 2026: "the canvas does not look anything like the
 * prototype"). `canvasOf` is a pure function of the pipeline's own read, so the boxes' parts are checked on its answer.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a source not listing its columns one to a row, each with its dot on the right edge                                   -> BX1
 *  - an item not titled "ref: Type" with its match line, or a link not saying its ends                                    -> BX2
 *  - a transformation without its name and what it is, or a Join without a row for each of its two inputs                 -> BX3
 *  - a box not 170 wide (v9.2, hand-off 097), a height not following its rows, or a line not leaving from the title row's dot -> BX4
 */
import { describe, expect, it } from "vitest";

import { canvasOf } from "../../server/views/pipelineCanvasWords.js";
import type { CanvasView } from "../../server/views/pipelineCanvasWords.js";

const node = (id: string, kind: string, label: string): Record<string, unknown> => ({ id, kind, label, config: {} });
const BODY = {
  pipeline: {
    nodes: [node("orders", "source", "Orders"), node("suppliers", "source", "Suppliers"), node("join_s", "join", "Orders and suppliers"), node("load", "load", "Load")],
    edges: [
      { source: "orders", target: "join_s" },
      { source: "suppliers", target: "join_s" },
      { source: "join_s", target: "load" },
    ],
  },
  row_template: {
    entities: [
      { ref: "org", type: "Organisation", match_on: "identifier", on_match: "reference" },
      { ref: "depot", type: "Depot", match_on: null, on_match: "create" },
    ],
    edges: [{ type: "SUPPLIES", from: "org", to: "depot" }],
  },
};
const EDIT = { columns: { orders: ["order_id", "supplier", "quantity"], suppliers: ["code", "name"] }, inputs: { join_s: ["orders", "suppliers"] }, named: {}, linkTypes: {}, expertRight: false, focus: null, tips: {} };

function drawn(): CanvasView {
  const view = canvasOf(BODY, { here: "/studio/pipelines?x", datasetName: "Harbour", chosen: null, edit: EDIT as never });
  if (view === null || view === "tooLarge") throw new Error("no canvas");
  return view;
}
const box = (view: CanvasView, key: string) => {
  const b = view.boxes.find((x) => x.key === key);
  if (b === undefined) throw new Error(`no box ${key}`);
  return b;
};

describe("the pipeline canvas's boxes (izi 069)", () => {
  it("BX1: a source lists its columns one to a row, each with its dot on the right edge, under a title row with the source's name", () => {
    const b = box(drawn(), "step:orders");
    expect(b.head).toBe("Orders");
    expect(b.columns.map((c) => c.text)).toEqual(["order_id", "supplier", "quantity"]);
    expect(b.columns.every((c) => c.dot)).toBe(true);
    expect(b.columns.map((c, i) => (i === 0 ? 0 : c.y - (b.columns[i - 1]?.y ?? 0)))).toEqual([0, 20, 20]);
    expect(b.columns[0]?.y ?? 0).toBeGreaterThan(b.ruleY);
    expect(b.notes, "a source with columns says nothing else under them").toEqual([]);
  });

  it("BX2: an item is titled ref and type with its match on the line under, a link says its ends", () => {
    const view = drawn();
    const org = box(view, "item:1");
    expect(org.head).toBe("org: Organisation");
    expect(org.notes.map((n) => n.text)).toEqual(["match on identifier"]);
    const depot = box(view, "item:2");
    expect(depot.head).toBe("depot: Depot");
    expect(depot.notes.map((n) => n.text)).toEqual(["always created"]);
    const link = box(view, "link:1");
    expect(link.head).toBe("SUPPLIES");
    // A row is as many characters as the box is wide; a longer one ends in an ellipsis and the box's title (its tooltip) holds the whole.
    expect(link.notes.map((n) => n.text)).toEqual(["from Organisation to Depot"]);
    expect(link.title).toContain("Organisation to Depot");
  });

  it("BX3: a transformation is titled by its name with what it is under; a Join has a row for each of its two inputs", () => {
    const join = box(drawn(), "step:join_s");
    expect(join.head).toBe("Orders and suppliers");
    expect(join.notes.map((n) => n.text)).toEqual(["Join, left input", "Join, right input"]);
    expect(join.sides).toBe(true);
  });

  it("BX4: boxes are 170 wide and as tall as their rows (30 + 20 a row + 8; v9.2, hand-off 097); the line out of a box leaves its title row, and a Join's two lines enter its two rows", () => {
    const view = drawn();
    for (const b of view.boxes) expect(b.w, b.key).toBe(170);
    const orders = box(view, "step:orders");
    expect(orders.h).toBe(30 + 3 * 20 + 8);
    const join = box(view, "step:join_s");
    // In the editor its name, too long for a title row beside v9.2's fold button, takes two lines (sol2 017's 46).
    expect(join.headH).toBe(46);
    expect(join.h).toBe(46 + 2 * 20 + 8);
    const into = view.lines.filter((l) => l.to === "step:join_s");
    expect(into).toHaveLength(2);
    const ys = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const first = ys(into[0]?.d ?? "");
    const second = ys(into[1]?.d ?? "");
    expect(first[1], "the line leaves the source's title row").toBe(box(view, into[0]?.from ?? "").y + 15);
    expect(first.at(-1), "the first line enters the left row").toBe(join.y + join.headH + 10);
    expect(second.at(-1), "the second enters the right row").toBe(join.y + join.headH + 30);
  });
});
