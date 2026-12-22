/**
 * The Pipeline editor's boxes to prototype v9.2 (hand-off 097 point 3; D-288, approved by 099), built on D-254's fold (seat 3's PEB1 to PEB8):
 * each box folds to its title and a one-line summary by a button in its own title ("Fold this box", "Unfold this box"); "Fold every box" is
 * in the editor's bar; the lines stay drawn to a folded box's edge; and the spacing is tighter: a box 170 wide, rows of 20, gaps of 8.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a box not 170 wide, rows not 20 apart, boxes in a column not 8 apart, or a Join's lines not at its rows' middles -> F1
 *  - a folded box without its one-line summary, or a summary in other words than v9.2's for its kind                   -> F2
 *  - a folded box taller than its title and one row, or its lines not meeting its left or right edge                    -> F3
 *  - a box's fold not a real submit button in its title, with aria-expanded and v9.2's words; one on the load box       -> F4
 *  - the fold buttons drawn in Guided (the picture has nothing to press) or on the read-only page                        -> F4
 *  - Fold every box not in the bar, not folding every box, not turning to Unfold every box, or changing the pipeline    -> F5
 *  - the pressed fold button not given the focus again once the page is drawn after its post (scripts off)               -> F6
 */
import { afterEach, describe, expect, it } from "vitest";

import { canvasOf } from "../../server/views/pipelineCanvasWords.js";
import type { CanvasView, DrawnBox } from "../../server/views/pipelineCanvasWords.js";
import { PIPELINE_ID, deliveryRow, editor, editorConduit, seedPreview } from "../support/pipelineEditorConduit.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const node = (id: string, kind: string, label: string): Record<string, unknown> => ({ id, kind, label, config: {} });
const BODY = {
  pipeline: {
    nodes: [node("orders", "source", "Orders"), node("suppliers", "source", "Suppliers"), node("join_s", "join", "Orders and suppliers"), node("open", "filter", "Open orders"), node("load", "load", "Load")],
    edges: [
      { source: "orders", target: "join_s" },
      { source: "suppliers", target: "join_s" },
      { source: "join_s", target: "open" },
      { source: "open", target: "load" },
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
const EDIT = { columns: { orders: ["order_id", "supplier", "quantity"], suppliers: ["code", "name"] }, inputs: { join_s: ["orders", "suppliers"], open: ["join_s"] }, named: {}, linkTypes: {}, expertRight: false, focus: null, tips: {} };
const ALL_KEYS = ["step:orders", "step:suppliers", "step:join_s", "step:open", "item:1", "item:2", "link:1"];

function drawn(collapsed: string[] = []): CanvasView {
  const view = canvasOf(BODY, { here: "/studio/pipelines?x", datasetName: "Harbour", chosen: null, edit: { ...EDIT, collapsed: new Set(collapsed) } as never });
  if (view === null || view === "tooLarge") throw new Error("no canvas");
  return view;
}
const box = (view: CanvasView, key: string): DrawnBox => {
  const b = view.boxes.find((x) => x.key === key);
  if (b === undefined) throw new Error(`no box ${key}`);
  return b;
};

describe("the editor's boxes, v9.2's spacing and fold (hand-off 097 point 3)", () => {
  it("F1: boxes are 170 wide, rows 20 apart, boxes in one column 8 apart; a Join's two lines enter its two rows' middles", () => {
    const view = drawn();
    for (const b of view.boxes) expect(b.w, b.key).toBe(170);
    const orders = box(view, "step:orders");
    expect(orders.columns.map((c, i) => (i === 0 ? 0 : c.y - (orders.columns[i - 1]?.y ?? 0)))).toEqual([0, 20, 20]);
    expect(orders.h).toBe(30 + 3 * 20 + 8);
    // The two sources stand in one column: the second starts 8 under the row above.
    const suppliers = box(view, "step:suppliers");
    expect(suppliers.x).toBe(orders.x);
    expect(suppliers.y - (orders.y + orders.h)).toBe(8);
    const join = box(view, "step:join_s");
    const into = view.lines.filter((l) => l.to === "step:join_s");
    const ys = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    expect(ys(into[0]?.d ?? "").at(-1)).toBe(join.y + join.headH + 10);
    expect(ys(into[1]?.d ?? "").at(-1)).toBe(join.y + join.headH + 30);
  });

  it("F2: folded, each box says one line in v9.2's words: a source 'N columns · M joined', a transformation 'in → out', an item 'match on ...', a link 'from → to'", () => {
    const view = drawn(ALL_KEYS);
    const said = (key: string): string | undefined => box(view, key).summary?.text;
    expect(said("step:orders")).toBe("3 columns · 1 joined");
    expect(said("step:suppliers")).toBe("2 columns · 1 joined");
    // A line longer than the box ends in an ellipsis; the box's title (its tooltip, and what a screen reader reads) holds it whole (rule 2).
    expect(said("step:join_s")).toBe("Orders + Suppliers → Open…");
    expect(box(view, "step:join_s").title).toContain("Orders + Suppliers → Open orders");
    // The last step feeds the items and the load: "Organisation + Depot + Loads …", cut.
    expect(said("step:open")).toBe("Orders and suppliers → Or…");
    expect(said("item:1")).toBe("match on identifier");
    expect(said("item:2")).toBe("always created");
    expect(said("link:1")).toBe("Organisation → Depot");
    // A source whose columns the person's reads did not give says how many lines leave it, and no count of columns it does not know.
    const unread = canvasOf(BODY, { here: "/studio/pipelines?x", datasetName: "Harbour", chosen: null, edit: { ...EDIT, columns: { orders: EDIT.columns.orders }, collapsed: new Set(["step:suppliers"]) } as never });
    if (unread === null || unread === "tooLarge") throw new Error("no canvas");
    expect(box(unread, "step:suppliers").summary?.text).toBe("1 joined");
    // Open, no box says a summary.
    for (const b of drawn().boxes) expect(b.summary, b.key).toBeNull();
  });

  it("F3: a folded box is its title and one row; its lines still meet its edges", () => {
    const open = drawn();
    const view = drawn(ALL_KEYS);
    for (const key of ALL_KEYS) {
      const b = box(view, key);
      expect(b.collapsed, key).toBe(true);
      expect(b.h, key).toBe(b.headH + 20);
      expect(b.notes, key).toEqual([]);
      expect(b.columns, key).toEqual([]);
      expect(b.summary?.y ?? 0, key).toBeGreaterThan(b.ruleY);
      expect(b.summary?.y ?? 0, key).toBeLessThan(b.y + b.h);
      expect(b.h, key).toBeLessThan(box(open, key).h + (key.startsWith("link") || key.startsWith("item") ? 1 : 0));
    }
    const nums = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    for (const l of view.lines) {
      const a = box(view, l.from);
      const b = box(view, l.to);
      const n = nums(l.d);
      expect(n[0], `${l.from} -> ${l.to} leaves its right edge`).toBe(a.x + a.w);
      expect(n[1]).toBeGreaterThan(a.y);
      expect(n[1]).toBeLessThan(a.y + a.h);
      const head = nums(l.head);
      expect(head[2], `${l.from} -> ${l.to} meets the left edge`).toBe(b.x);
      expect(head[3]).toBeGreaterThan(b.y);
      expect(head[3]).toBeLessThan(b.y + b.h);
    }
  });
});

// ---- the page: the buttons, the bar, the post
const open: World[] = [];
async function make(): Promise<World> {
  const w = await world(seedPreview(editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] }), { rows: [deliveryRow(0), deliveryRow(1)] }), [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});
const EXPERT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const GUIDED = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=guided`;
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const hidden = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({
  dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", working: hidden(html, "working"), base: hidden(html, "base"), template: hidden(html, "template"),
  baseTemplate: hidden(html, "baseTemplate"), changes: hidden(html, "changes"), unmapped: hidden(html, "unmapped"), collapsed: hidden(html, "collapsed"),
});
async function act(w: World, html: string, fields: Record<string, string>): Promise<string> {
  return (await w.post("/studio/pipelines", { ...carried(html), ...fields })).text;
}
/** The drawing's own fold buttons (in its SVG, each in a foreignObject), by the box they fold. */
function foldsOf(html: string): Map<string, string> {
  const svg = /<svg class="pipeline-canvas__drawing"[\s\S]*?<\/svg>/.exec(html)?.[0] ?? "";
  const out = new Map<string, string>();
  for (const m of svg.matchAll(/<button[^>]*class="[^"]*\bpipeline-canvas__fold\b[^"]*"[^>]*>[\s\S]*?<\/button>/g)) out.set(/value="toggle:([^"]+)"/.exec(m[0])?.[1] ?? "", m[0]);
  return out;
}
const drawnKeys = (html: string): string[] => [...html.matchAll(/<a class="[^"]*pipeline-canvas__box[^"]*"[^>]*data-key="([^"]+)"/g)].map((m) => m[1] ?? "");
const collapsedOf = (html: string, key: string): string | undefined => new RegExp(`<a class="[^"]*pipeline-canvas__box[^"]*"[^>]*data-key="${key}"[^>]*data-collapsed="(true|false)"`).exec(html)?.[1];
const bar = (html: string): string => /<div class="pipeline-editor-block__bar">[\s\S]*?\n<\/div>/.exec(html)?.[0] ?? "";

describe("the fold buttons and Fold every box on the page (hand-off 097 point 3)", () => {
  it("F4: every box but the load has a real fold button in its title, aria-expanded, in v9.2's words; none in Guided or on the read-only page", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    const folds = foldsOf(html);
    const keys = drawnKeys(html);
    const foldable = keys.filter((k) => !k.startsWith("end:"));
    expect(foldable.length).toBeGreaterThan(5);
    expect([...folds.keys()].sort()).toEqual([...foldable].sort());
    for (const [key, button] of folds) {
      expect(button, key).toContain('type="submit"');
      expect(button, key).toContain('form="pipeline-fold"');
      expect(button, key).toContain('name="action"');
      expect(button, key).toContain('aria-expanded="true"');
      expect(textOf(button), key).toMatch(/^▾ ?Fold this box/);
      expect(button, key).not.toContain('tabindex="-1"');
    }
    // The button sits in its box's title row, at its right.
    const svg = /<svg class="pipeline-canvas__drawing"[\s\S]*?<\/svg>/.exec(html)?.[0] ?? "";
    const at = /<a [^>]*data-key="step:orders"[\s\S]*?<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"[\s\S]*?<\/a>\s*<foreignObject class="pipeline-canvas__fold-at" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    expect(at, "the fold of Orders follows its box").not.toBeNull();
    const [x = 0, y = 0, wd = 0, fx = 0, fy = 0, fw = 0, fh = 0] = (at ?? []).slice(1).map(Number);
    expect(fx + fw).toBeLessThanOrEqual(x + wd);
    expect(fx).toBeGreaterThan(x + wd / 2);
    expect(fy).toBeGreaterThanOrEqual(y);
    expect(fy + fh).toBeLessThanOrEqual(y + 30);
    // The form it posts carries the working copy.
    expect(html).toMatch(/<form id="pipeline-fold" method="post" action="\/studio\/pipelines" novalidate>[\s\S]*?name="working"/);
    expect(foldsOf((await w.get(GUIDED)).text).size, "Guided: the picture has nothing to press").toBe(0);
    expect(foldsOf((await w.get(`/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`)).text).size, "the read-only page").toBe(0);
  });

  it("F4b: pressed, its box folds and the button says Unfold this box, aria-expanded false; the pipeline is unchanged", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    const after = await act(w, html, { action: "toggle:step:orders" });
    expect(collapsedOf(after, "step:orders")).toBe("true");
    const button = foldsOf(after).get("step:orders") ?? "";
    expect(button).toContain('aria-expanded="false"');
    expect(textOf(button)).toMatch(/^▸ ?Unfold this box/);
    expect(hidden(after, "working")).toBe(hidden(html, "working"));
    expect(hidden(after, "changes")).toBe(hidden(html, "changes"));
    // Its one line is drawn under its title.
    const markup = /<a [^>]*data-key="step:orders"[\s\S]*?<\/a>/.exec(after)?.[0] ?? "";
    expect(markup).toMatch(/<text class="pipeline-canvas__summary"[^>]*>\d+ columns · \d+ joined<\/text>/);
  });

  it("F5: Fold every box is in the bar; pressed it folds every box and says Unfold every box; pressed again it opens them; no change to the pipeline", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    const fold = /<button[^>]*value="foldall"[^>]*>[\s\S]*?<\/button>/.exec(bar(html))?.[0] ?? "";
    expect(textOf(fold)).toBe("Fold every box");
    expect(fold).toContain('form="pipeline-fold"');
    const folded = await act(w, html, { action: "foldall" });
    for (const key of drawnKeys(folded).filter((k) => !k.startsWith("end:"))) expect(collapsedOf(folded, key), key).toBe("true");
    expect(textOf(/<button[^>]*value="foldall"[^>]*>[\s\S]*?<\/button>/.exec(bar(folded))?.[0] ?? "")).toBe("Unfold every box");
    expect(hidden(folded, "working")).toBe(hidden(html, "working"));
    expect(hidden(folded, "changes")).toBe(hidden(html, "changes"));
    // Seat 3's list folds with them (PEB5): no entry's details is open.
    expect(folded).not.toMatch(/<details class="pipeline-box" open>/);
    const opened = await act(w, folded, { action: "foldall" });
    for (const key of drawnKeys(opened).filter((k) => !k.startsWith("end:"))) expect(collapsedOf(opened, key), key).toBe("false");
    expect(hidden(opened, "collapsed")).toBe("");
    // One box open is enough for the bar to offer to fold every box.
    const one = await act(w, folded, { action: "toggle:step:orders" });
    expect(textOf(/<button[^>]*value="foldall"[^>]*>[\s\S]*?<\/button>/.exec(bar(one))?.[0] ?? "")).toBe("Fold every box");
  });

  it("F6: after the post, the button pressed has the focus (autofocus), the box's or the bar's", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    expect(html).not.toMatch(/class="[^"]*\bpipeline-canvas__fold\b[^"]*"[^>]*autofocus/);
    const after = await act(w, html, { action: "toggle:step:orders" });
    expect(foldsOf(after).get("step:orders")).toContain("autofocus");
    expect([...foldsOf(after).values()].filter((b) => b.includes("autofocus"))).toHaveLength(1);
    const all = await act(w, html, { action: "foldall" });
    expect(/<button[^>]*value="foldall"[^>]*>/.exec(bar(all))?.[0]).toContain("autofocus");
  });
});
