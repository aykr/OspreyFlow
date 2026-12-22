/**
 * The dataset map to draft v9.1 (hand-off 080; the owner's D-263, "This is perfect"; `datasetmap-v91.html`), on the GOV.UK tree. What
 * the page draws on the server: the sources and the domain model in groups that fold (`<details open>`, each with its count), the
 * pipelines in the middle as the run order itself (stage bands, each pipeline once, numbered), the mapping lines as data for the page's
 * module to draw, the run order table under the map (one `<tbody>` a stage), "N not mapped yet" and its closed section, and the Detail
 * panel on the right. Folding, the lines' geometry and the keyboard are the browser walks' (`keyboard/studio-dataset-map-v91.spec.ts`,
 * `scripts-off/studio-dataset-map-v91.spec.ts`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a pipeline in two stages, or a stage worked out by anything but the stored order                                  -> V91-1, V91-2
 *  - a group that does not fold, or folds with no count                                                                 -> V91-3
 *  - a line left out, or one between two pipelines                                                                     -> V91-4
 *  - a run-order row that does not select its pipeline on the map                                                      -> V91-5
 *  - v9.1's words changed                                                                                              -> V91-6
 *  - a fold control that needs a script drawn with scripts off, or the content not there without one                   -> V91-7
 *  - a long group drawn whole, or cut with nothing said                                                                -> V91-8
 */
import { afterEach, describe, expect, it } from "vitest";

import * as WORDS from "../../server/views/datasetMapWords.js";
import { DEPOT_VISITS, SUPPLIER_ORDERS, item, reader, recipe } from "../support/datasetMapFixture.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
async function make(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/dataset-map?dataset=${DATASET}`;

// Two more pipelines, so the stored order has four stages and a pipeline that waits for two stages at once (the repeat's trap).
const COURIER_RETURNS = recipe("r-courier-returns", "Courier returns", "published", [{ id: "couriers", label: "Couriers", file: "couriers.csv" }], { entities: [item("delivery", "Delivery", "Event")], edges: [] });
const LATE_DELIVERIES = recipe("r-late-deliveries", "Late deliveries", "published", [{ id: "late", label: "Late", file: "late.csv" }], { entities: [item("delivery", "Delivery", "Event")], edges: [{ type: "SUPPLIED_BY", from: "delivery", to: "delivery", properties: {} }] });
const FOUR = [SUPPLIER_ORDERS, DEPOT_VISITS, COURIER_RETURNS, LATE_DELIVERIES];
/** Depot visits after Supplier orders; Courier returns after both; Late deliveries after Courier returns and Supplier orders. */
const ORDER = {
  version: 1,
  saved_by: "analyst-1",
  saved_at: "2026-12-20T09:00:00Z",
  runs_after: { "r-depot-visits": ["r-supplier-orders"], "r-courier-returns": ["r-supplier-orders", "r-depot-visits"], "r-late-deliveries": ["r-courier-returns", "r-supplier-orders"] },
};
async function ordered(over: Partial<Person> = {}): Promise<World> {
  const w = await make(reader({ pipelines: FOUR, ...over }));
  w.conduit.orders.set(DATASET, ORDER);
  return w;
}

// ------------------------------------------------------------------------------------------------ reading the page

const between = (html: string, start: RegExp, end: string): string => {
  const at = html.search(start);
  if (at < 0) return "";
  const to = html.indexOf(end, at);
  return to < 0 ? html.slice(at) : html.slice(at, to + end.length);
};
/** The map's middle column: from its heading to the domain model's column. */
const middleOf = (html: string): string => {
  const at = html.indexOf('data-col="pipelines"');
  const to = html.indexOf('data-col="model"');
  return at < 0 ? "" : html.slice(at, to < 0 ? undefined : to);
};
const keysIn = (html: string, prefix: string): string[] => [...html.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1] as string).filter((k) => k.startsWith(prefix));
const runTableOf = (html: string): string => between(html, /<table class="[^"]*dataset-map-run__table/, "</table>");
const tbodiesOf = (table: string): string[] => [...table.matchAll(/<tbody[\s\S]*?<\/tbody>/g)].map((m) => m[0]);
/** Prototype v9.2 (hand-off 097): the map's groups, each a box whose title is its fold: its id, its title, whether open, and its markup. */
const groupsOf = (html: string): { key: string; title: string; open: boolean; html: string }[] =>
  html
    .split(/<div class="dataset-map-group(?=[ "])/)
    .slice(1)
    .map((part) => {
      const chunk = part.split(/<div class="dataset-map-col"|<\/figure>/)[0] as string;
      return {
        key: /data-group="([^"]*)"/.exec(chunk)?.[1] ?? "",
        title: textOf(/<a class="dataset-map-group__fold"[\s\S]*?<\/a>/.exec(chunk)?.[0] ?? "").replace(/\s+/g, " ").trim(),
        open: !/<div class="dataset-map-group__boxes"[^>]*\shidden/.test(chunk),
        html: chunk,
      };
    })
    .filter((g) => g.key !== "" || g.title !== "");
const wiresOf = (html: string): string[] =>
  [...between(html, /<svg class="dataset-map-wires"/, "</svg>").matchAll(/<path class="([^"]*)" data-from="([^"]+)" data-to="([^"]+)"/g)].map((m) => `${m[2]} -> ${m[3]}`).sort();

describe("the dataset map to draft v9.1 (hand-off 080, D-263)", () => {
  it("V91-1: the stages come from the stored order alone, each pipeline in one stage, the longest wait deciding it, numbered in run order", () => {
    const runStages = (WORDS as Record<string, unknown>)["runStages"] as
      | ((p: { id: string; name: string }[], links: ReadonlyMap<string, readonly string[]>) => { number: number; pipelines: { id: string; order: number; waitsFor: string[] }[] }[])
      | undefined;
    expect(typeof runStages, "datasetMapWords.ts exports runStages, the one place the stages are worked out").toBe("function");
    const pipelines = [
      { id: "a", name: "Supplier orders" },
      { id: "b", name: "Depot visits" },
      { id: "c", name: "Courier returns" },
      { id: "d", name: "Late deliveries" },
      { id: "e", name: "Alpha alone" },
    ];
    const links = new Map<string, string[]>([
      ["b", ["a"]],
      ["c", ["a", "b"]],
      ["d", ["c", "a", "hidden-one"]],
    ]);
    const stages = (runStages as NonNullable<typeof runStages>)(pipelines, links);
    // Each pipeline exactly once, however many stages it waits for.
    const all = stages.flatMap((s) => s.pipelines.map((p) => p.id));
    expect([...all].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(new Set(all).size).toBe(all.length);
    expect(stages.map((s) => s.number)).toEqual([1, 2, 3, 4]);
    expect(stages.map((s) => s.pipelines.map((p) => p.id))).toEqual([["e", "a"], ["b"], ["c"], ["d"]]);
    // Numbered 1 to 5 in run order; what each waits for is what the order says of the pipelines given, never an id it does not hold.
    expect(stages.flatMap((s) => s.pipelines.map((p) => p.order))).toEqual([1, 2, 3, 4, 5]);
    expect(stages[3]?.pipelines[0]?.waitsFor).toEqual(["a", "c"]);
    // No order stored: one stage, nothing waits.
    const none = (runStages as NonNullable<typeof runStages>)(pipelines, new Map());
    expect(none.map((s) => s.pipelines.length)).toEqual([5]);
    // A cycle (refused at save, never stored) does not hang the page and still draws each pipeline once.
    const cycle = (runStages as NonNullable<typeof runStages>)(pipelines.slice(0, 2), new Map([["a", ["b"]], ["b", ["a"]]]));
    expect(cycle.flatMap((s) => s.pipelines.map((p) => p.id)).sort()).toEqual(["a", "b"]);
  });

  it("V91-2: the middle column is the run order: stage bands in order, each pipeline once with its number, and the table one tbody a stage", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    const middle = middleOf(html);
    expect(keysIn(middle, "pipeline:")).toEqual(["pipeline:r-supplier-orders", "pipeline:r-depot-visits", "pipeline:r-courier-returns", "pipeline:r-late-deliveries"]);
    const bands = [...middle.matchAll(/<p class="dataset-map-stage__head">([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1] as string));
    expect(bands).toEqual(["Stage 1 runs first, nothing waits", "Stage 2 waits for stage 1", "Stage 3 waits for stage 2", "Stage 4 waits for stage 3"]);
    expect([...middle.matchAll(/<span class="dataset-map-drawing__order">(\d+)<\/span>/g)].map((m) => m[1])).toEqual(["1", "2", "3", "4"]);
    // The run order table: one tbody a stage, its heading the stage and its count, each pipeline once.
    const table = runTableOf(html);
    expect(table).not.toBe("");
    // Prototype v9.2 (hand-off 097): the columns are #, Pipeline (with "writes … · after: …" under the name), State, Last run.
    expect([...table.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])).toEqual(["#", "Pipeline", "State", "Last run"]);
    const bodies = tbodiesOf(table).filter((b) => b.includes("dataset-map-run__stage"));
    expect(bodies.map((b) => textOf(/<tr class="dataset-map-run__stage"[\s\S]*?<\/tr>/.exec(b)?.[0] ?? "").replace(/\s+/g, " ").trim())).toEqual([
      "Stage 1 — runs first — 1 pipeline, 1 not run",
      "Stage 2 — after stage 1 — 1 pipeline, 1 draft",
      "Stage 3 — after stage 2 — 1 pipeline, 1 not run",
      "Stage 4 — after stage 3 — 1 pipeline, 1 not run",
    ]);
    // Each pipeline is one row; another pipeline is named again only in an "after:" line.
    const rows = [...table.matchAll(/<tr class="dataset-map-run__row[^"]*"[\s\S]*?<\/tr>/g)].map((m) => [...m[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()));
    expect(rows.map((r) => [r[0], r[1]?.replace(/ writes .* · after: /, " | ")])).toEqual([
      ["1", "Supplier orders | nothing"],
      ["2", "Depot visits | Supplier orders"],
      ["3", "Courier returns | Depot visits, Supplier orders"],
      ["4", "Late deliveries | Courier returns, Supplier orders"],
    ]);
    expect(rows).toHaveLength(4);
    // Deployed and never run is "Not run" (no runs in this world), a draft "Draft".
    expect(rows.map((r) => r[2])).toEqual(["Not run", "Draft", "Not run", "Not run"]);
  });

  it("V91-3: the domain model is grouped by kind, each group a details drawn open with its count; Group the model by None draws no group", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    // Prototype v9.2 (hand-off 097): a group is a box whose title is its fold, drawn open.
    const groups = groupsOf(html).filter((g) => g.key.startsWith("model-"));
    expect(groups.map((g) => g.title)).toEqual(["People and groups 2", "Places 1", "Objects 1", "Events 1", "Links 2"]);
    expect(groups.every((g) => g.open)).toBe(true);
    expect(html).toContain("Group the model by");
    const none = (await w.get(`${PATH}&model=none`)).text;
    expect(groupsOf(none).filter((g) => g.key.startsWith("model-"))).toEqual([]);
    expect(keysIn(none, "type:").sort()).toEqual(["type:Delivery", "type:Location", "type:Organisation", "type:Person", "type:Vehicle"]);
  });

  it("V91-4: the lines are there: each source to each pipeline that reads it, each pipeline to each type it writes, none between pipelines", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    expect(wiresOf(html)).toEqual(
      [
        "source:orders.csv -> pipeline:r-supplier-orders",
        "source:suppliers.csv -> pipeline:r-supplier-orders",
        "source:visits.csv -> pipeline:r-depot-visits",
        "source:couriers.csv -> pipeline:r-courier-returns",
        "source:late.csv -> pipeline:r-late-deliveries",
        "pipeline:r-supplier-orders -> type:Organisation",
        "pipeline:r-supplier-orders -> type:Delivery",
        "pipeline:r-supplier-orders -> link:SUPPLIED_BY",
        "pipeline:r-depot-visits -> type:Location",
        "pipeline:r-depot-visits -> type:Delivery",
        "pipeline:r-depot-visits -> link:AT",
        "pipeline:r-courier-returns -> type:Delivery",
        "pipeline:r-late-deliveries -> type:Delivery",
        "pipeline:r-late-deliveries -> link:SUPPLIED_BY",
      ].sort(),
    );
    expect(wiresOf(html).filter((l) => /^pipeline:.* -> pipeline:/.test(l))).toEqual([]);
    expect(between(html, /<svg class="dataset-map-wires"/, ">")).toContain('aria-hidden="true"');
  });

  it("V91-5: selecting a run-order row lights its pipeline: the row is marked, its box chosen, its lines lit and the rest faded", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    const link = /<tr class="dataset-map-run__row[^"]*"[\s\S]*?<a class="govuk-link" href="([^"]*)">Depot visits<\/a>/.exec(runTableOf(html))?.[1]?.replace(/&amp;/g, "&");
    expect(link).toBe(`${PATH}&chosen=pipeline:r-depot-visits#detail`);
    const chosen = (await w.get(link as string)).text;
    const row = /<tr class="(dataset-map-run__row[^"]*)"[^>]*>(?:(?!<\/tr>)[\s\S])*?Depot visits/.exec(runTableOf(chosen));
    expect(row?.[1]).toContain("dataset-map-run__row--chosen");
    expect(/<a class="([^"]*)" id="box-pipeline-r-depot-visits"/.exec(chosen)?.[1]).toContain("dataset-map-drawing__box--chosen");
    const lit = [...between(chosen, /<svg class="dataset-map-wires"/, "</svg>").matchAll(/<path class="([^"]*)" data-from="([^"]+)" data-to="([^"]+)"/g)];
    for (const m of lit) {
      const touches = m[2] === "pipeline:r-depot-visits" || m[3] === "pipeline:r-depot-visits";
      expect(m[1], `${m[2]} -> ${m[3]}`).toContain(touches ? "dataset-map-drawing__line--lit" : "dataset-map-drawing__line--faded");
    }
    // Its Detail is on the right, beside the run order.
    expect(chosen).toMatch(/<div class="dataset-map-below">[\s\S]*?id="dataset-map-run"[\s\S]*?<aside class="dataset-map-panel"/);
  });

  it("V91-6: v9.1's words: the sentence and the count, the toggles, the column heads, Not mapped yet, The map in tables and Detail", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    const text = textOf(html);
    expect(text).toContain("Sources on the left, the domain model on the right. Pipelines sit in the middle, in the order they run.");
    expect(html).toMatch(/<strong>\d+ of \d+ types are mapped\.<\/strong> <a class="govuk-link" href="#dataset-map-not-mapped">\d+ not mapped yet<\/a>/);
    expect(text).toContain("Group the model by Kind None");
    expect(html).toMatch(/<button\b(?=[^>]*\stype="button")(?=[^>]*\bgovuk-button--secondary\b)(?=[^>]*\sdata-fold-groups\b)(?=[^>]*\shidden\b)[^>]*>\s*Fold every group\s*<\/button>/); // REQ-002: GOV.UK's secondary button
    expect([...html.matchAll(/<p class="dataset-map-col__head">([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1] as string))).toEqual(["Sources 5", "Pipelines, in run order 4", "Domain model 7 types"]);
    // Prototype v9.2 (hand-off 097): the run order's sentence counts its pipelines and stages.
    expect(text).toContain("Run order 4 pipelines in 4 stages. A stage starts when the one above it has finished. Select a pipeline to show it on the map.");
    expect(html).toMatch(/<button\b(?=[^>]*\stype="button")(?=[^>]*\bgovuk-button--secondary\b)(?=[^>]*\sdata-fold-stages\b)(?=[^>]*\shidden\b)[^>]*>\s*Fold every stage\s*<\/button>/); // REQ-002: GOV.UK's secondary button
    // Both sections closed by default (D-255), in v9.1's order under the table.
    const sections = [...html.matchAll(/<details[^>]*? class="govuk-details ([^"]*)"([^>]*)>\s*<summary class="govuk-details__summary">\s*<span class="govuk-details__summary-text">\s*([^<]*?)\s*<\/span>/g)].map((m) => ({ cls: m[1], open: /\bopen\b/.test(m[2] as string), summary: m[3] }));
    const unmapped = sections.find((s) => s.summary?.startsWith("Not mapped yet"));
    const tables = sections.find((s) => s.summary === "The map in tables");
    expect(unmapped?.summary).toMatch(/^Not mapped yet \(\d+\)$/);
    expect(unmapped?.open).toBe(false);
    expect(tables?.open).toBe(false);
    expect(html.indexOf("Not mapped yet (")).toBeLessThan(html.indexOf("The map in tables"));
    expect(text).toContain("Detail Select a source, a pipeline, a type or a run-order row to see it here. Its links on the map light up and the rest fade.");
  });

  it("V91-7: with scripts off the content is all there: groups drawn open, stage headings plain, no control that needs a script shown", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    // Every group open; every fold control that needs the module is hidden until it runs.
    expect(groupsOf(html).length).toBeGreaterThan(0);
    expect(groupsOf(html).every((g) => g.open)).toBe(true);
    for (const m of html.matchAll(/<button[^>]*data-fold-(?:groups|stages)[^>]*>/g)) expect(m[0]).toMatch(/\shidden\b/);
    // Prototype v9.2 (hand-off 097): the stage headings hold a fold link that works with no script, made a button by the module.
    const heads = [...runTableOf(html).matchAll(/<tr class="dataset-map-run__stage"[\s\S]*?<\/tr>/g)].map((m) => m[0]);
    expect(heads).toHaveLength(4);
    for (const head of heads) {
      expect(head).not.toContain("<button");
      expect(head).toMatch(/<th scope="rowgroup" colspan="4"[^>]*data-stage-head><a class="dataset-map-run__stage-link" href="[^"]+" aria-expanded="(?:true|false)" data-fold-stage>/);
    }
    // The run order table carries every pipeline, and The map in tables every line.
    for (const name of ["Supplier orders", "Depot visits", "Courier returns", "Late deliveries"]) expect(textOf(runTableOf(html))).toContain(name);
    expect(html).toContain("What each pipeline reads and writes");
  });

  it("V91-8: a long group draws its first 6 boxes, then \"and N more · see the table\"", async () => {
    const many = Array.from({ length: 8 }, (_, n) => recipe(`r-many-${n}`, `Feed ${n + 1}`, "draft", [{ id: `f${n}`, label: `F${n}`, file: `feed_${n + 1}.csv` }], { entities: [], edges: [] }));
    const sources = many.map((_, n) => ({ id: `src-${n}`, dataset_id: DATASET, name: `Feed file ${n + 1}`, location: `feed_${n + 1}.csv`, connector_profile: "generic-csv", handling: { classification: "OFFICIAL" }, column_count: 3 }));
    const w = await make(reader({ rights: ALL_RIGHTS, pipelines: many, sources }));
    const html = (await w.get(PATH)).text;
    const group = groupsOf(html).find((g) => g.title.startsWith("Files (CSV)"));
    const files = group?.html ?? "";
    expect(group?.title).toBe("Files (CSV) 8");
    expect(keysIn(files, "source:")).toHaveLength(6);
    expect(textOf(files)).toContain("and 2 more · see the table");
    expect(files).toMatch(/<a class="govuk-link" href="#dataset-map-tables">see the table<\/a>/);
    expect(html).toContain("Group sources by");
  });
});
