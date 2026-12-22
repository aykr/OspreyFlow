/**
 * The dataset map to prototype v9.2 (hand-off 097 points 1 and 2; the owner's D-288, approved by 099; `studio_v9_2.html`, Load data ›
 * Data mappings), on the GOV.UK tree. What the page draws on the server:
 *  - point 1: the canvas groups, each a box with a fold (a link the module makes a real button with `aria-expanded`) and its count, the
 *    group's boxes in one region that a fold hides; "Fold every group"; a folded group keeps its wires (the lines are still listed, and the
 *    module draws them to the group's title);
 *  - point 2: the run order: the "Show" switch (All, Needs you, Deployed), "Find a pipeline", the "Needs you" box (drafts, never run,
 *    failed: one line each, a link that opens its row and picks it on the map), "Jump to" stage links, one row a stage that folds with its
 *    line (when it runs, and a count summary), stages with nothing needing you folded, and the columns #, Pipeline (with "writes … · after:
 *    …" under the name), State and Last run.
 * With scripts off every fold and switch is a link or a form (the page's own pattern): the state is in the address and drawn by the server.
 * The browser's part (the buttons, live filtering, Tab) is `keyboard/studio-dataset-map-v92.spec.ts` and its scripts-off twin.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a group with no fold or no count, a folded group whose boxes stay reachable, or one that loses its wires          -> V92-1
 *  - "Fold every group" folding nothing with scripts off                                                              -> V92-2
 *  - the run order's words, columns or Show counts changed from v9.2's                                                -> V92-3
 *  - "Needs you" missing a draft, a never-run or a failed pipeline, or its link not picking the pipeline               -> V92-4
 *  - a stage's line or summary wrong, or a stage with nothing needing you drawn open (or one that needs you folded)    -> V92-5
 *  - Show, Find or a stage fold not working with scripts off                                                           -> V92-6
 *  - Jump to not landing on its stage, or a picked pipeline's stage left folded                                       -> V92-7
 *  - a count or a line made from anything but what the page already reads (a pipeline the Conduit keeps counted)      -> V92-8
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { DEPOT_VISITS, HIDDEN_RETURNS, SUPPLIER_ORDERS, item, reader, recipe } from "../support/datasetMapFixture.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/dataset-map?dataset=${DATASET}`;

const COURIER_RETURNS = recipe("r-courier-returns", "Courier returns", "published", [{ id: "couriers", label: "Couriers", file: "couriers.csv" }], { entities: [item("delivery", "Delivery", "Event")], edges: [] });
const LATE_DELIVERIES = recipe("r-late-deliveries", "Late deliveries", "published", [{ id: "late", label: "Late", file: "late.csv" }], { entities: [item("delivery", "Delivery", "Event")], edges: [{ type: "SUPPLIED_BY", from: "delivery", to: "delivery", properties: {} }] });
/**
 * Stage 1: Supplier orders (deployed, ran). Stage 2: Depot visits (a draft nothing runs after) and Courier returns (deployed, never run).
 * Stage 3: Late deliveries (after Courier returns; its last run failed). Hidden returns is another unit's: the Conduit keeps it.
 */
const ORDER = {
  version: 1,
  saved_by: "analyst-1",
  saved_at: "2026-12-20T09:00:00Z",
  runs_after: { "r-depot-visits": ["r-supplier-orders"], "r-courier-returns": ["r-supplier-orders"], "r-late-deliveries": ["r-courier-returns", "r-hidden-returns"] },
};
const RUNS = {
  "r-supplier-orders": [{ run_id: "x1", started_at: "2026-12-20T01:17:00Z", outcome: "succeeded" }],
  "r-courier-returns": [],
  "r-late-deliveries": [
    { run_id: "x3", started_at: "2026-12-20T02:05:00Z", outcome: "failed" },
    { run_id: "x2", started_at: "2026-12-19T02:05:00Z", outcome: "succeeded" },
  ],
};
async function ordered(over: Partial<Person> = {}): Promise<World> {
  const w = await world(reader({ pipelines: [SUPPLIER_ORDERS, DEPOT_VISITS, COURIER_RETURNS, LATE_DELIVERIES, HIDDEN_RETURNS], runs: RUNS, ...over }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.orders.set(DATASET, ORDER);
  return w;
}
const docOf = (html: string): Document => new JSDOM(html).window.document;
const said = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const hrefOf = (el: Element | null | undefined): string => el?.getAttribute("href") ?? "";
const params = (href: string): URLSearchParams => new URLSearchParams(href.slice(href.indexOf("?") + 1).replace(/#.*$/, ""));
const rowsShown = (doc: Document): string[] =>
  Array.from(doc.querySelectorAll<HTMLTableRowElement>("tr.dataset-map-run__row"))
    .filter((r) => !r.hidden && !r.closest("tbody")?.classList.contains("dataset-map-run__body--shut"))
    .map((r) => said(r.querySelector("td:nth-child(2) a")));

describe("the dataset map to prototype v9.2 (hand-off 097, D-288)", () => {
  it("V92-1: each group is a box with its fold and its count; a folded group hides its boxes and keeps its wires", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const groups = Array.from(doc.querySelectorAll('[data-col="model"] .dataset-map-group'));
    expect(groups.map((g) => said(g.querySelector(".dataset-map-group__fold")))).toEqual(["People and groups 2", "Places 1", "Objects 1", "Events 1", "Links 2"]);
    for (const g of groups) {
      const fold = g.querySelector(".dataset-map-group__fold");
      expect(fold?.getAttribute("aria-expanded")).toBe("true");
      const body = g.querySelector(".dataset-map-group__boxes");
      expect(body?.id).toBe(`dataset-map-group-${g.getAttribute("data-group")}`);
      expect(fold?.getAttribute("aria-controls")).toBe(body?.id);
      expect(body?.hasAttribute("hidden")).toBe(false);
      // With scripts off the fold is a link to the same map with the group folded, landing on it.
      expect(params(hrefOf(fold)).get("shut")).toBe(g.getAttribute("data-group"));
      expect(hrefOf(fold)).toMatch(new RegExp(`#dataset-map-group-${g.getAttribute("data-group")}$`));
    }
    // Folded by the address: its boxes hidden (out of the Tab order), its fold says so, and its wires are still there.
    const folded = docOf((await w.get(`${PATH}&shut=model-links`)).text);
    const links = folded.querySelector('[data-group="model-links"]');
    expect(links?.querySelector(".dataset-map-group__boxes")?.hasAttribute("hidden")).toBe(true);
    expect(links?.querySelector(".dataset-map-group__fold")?.getAttribute("aria-expanded")).toBe("false");
    expect(params(hrefOf(links?.querySelector(".dataset-map-group__fold"))).get("shut")).toBeNull();
    const wires = Array.from(folded.querySelectorAll("svg.dataset-map-wires path")).map((p) => `${p.getAttribute("data-from")} -> ${p.getAttribute("data-to")}`);
    expect(wires).toContain("pipeline:r-supplier-orders -> link:SUPPLIED_BY");
    expect(wires).toContain("pipeline:r-late-deliveries -> link:SUPPLIED_BY");
    // Another group's fold keeps this one folded.
    expect(params(hrefOf(folded.querySelector('[data-group="model-places"] .dataset-map-group__fold'))).get("shut")).toBe("model-links,model-places");
  });

  it("V92-2: \"Fold every group\" folds them all with scripts off, and then reads \"Open every group\"", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const link = doc.querySelector("a[data-fold-groups-link]");
    expect(said(link)).toBe("Fold every group");
    expect(params(hrefOf(link)).get("shut")).toBe("all");
    // The module's button is the library's, hidden until it runs.
    expect(doc.querySelector("button[data-fold-groups]")?.hasAttribute("hidden")).toBe(true);
    const all = docOf((await w.get(`${PATH}&shut=all`)).text);
    expect(Array.from(all.querySelectorAll(".dataset-map-group__boxes")).every((b) => b.hasAttribute("hidden"))).toBe(true);
    const again = all.querySelector("a[data-fold-groups-link]");
    expect(said(again)).toBe("Open every group");
    expect(params(hrefOf(again)).get("shut")).toBeNull();
  });

  it("V92-3: the run order's words: its sentence, Show All / Needs you / Deployed with counts, Find a pipeline, and v9.2's columns", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const run = doc.querySelector("#dataset-map-run");
    expect(said(run?.querySelector("h2"))).toBe("Run order");
    expect(said(run?.querySelector(".dataset-map-run__intro"))).toBe("4 pipelines in 3 stages. A stage starts when the one above it has finished. Select a pipeline to show it on the map.");
    const show = run?.querySelector('[role="group"][aria-label="Show in the run order"]');
    expect(said(show?.querySelector(".dataset-map-tools__label"))).toBe("Show");
    const choices = Array.from(show?.querySelectorAll("a.dataset-map-tools__choice") ?? []);
    expect(choices.map(said)).toEqual(["All 4", "Needs you 3", "Deployed 1"]);
    expect(choices.map((c) => c.getAttribute("aria-current"))).toEqual(["true", null, null]);
    expect(choices.map((c) => params(hrefOf(c)).get("show"))).toEqual([null, "needs", "deployed"]);
    const find = run?.querySelector<HTMLFormElement>("form.dataset-map-run__find");
    expect(find?.getAttribute("method")).toBe("get");
    expect(find?.getAttribute("action")).toBe("/studio/dataset-map");
    const input = find?.querySelector<HTMLInputElement>('input[type="search"][name="find"]');
    expect(said(find?.querySelector(`label[for="${input?.id}"]`))).toBe("Find a pipeline");
    expect(find?.querySelector<HTMLInputElement>('input[type="hidden"][name="dataset"]')?.value).toBe(DATASET);
    expect(Array.from(run?.querySelectorAll("table.dataset-map-run__table thead th") ?? []).map(said)).toEqual(["#", "Pipeline", "State", "Last run"]);
    // Each row: its number, its name (the link that picks it), "writes … · after: …" under it, its state and its last run.
    const rows = Array.from(run?.querySelectorAll("tr.dataset-map-run__row") ?? []).map((r) => Array.from(r.querySelectorAll("td")).map(said));
    expect(rows).toEqual([
      ["1", "Supplier orders writes Organisation, Delivery, SUPPLIED_BY · after: nothing", "Deployed", "20 Dec 01:17"],
      ["2", "Courier returns writes Delivery · after: Supplier orders", "Not run", "never"],
      ["3", "Depot visits writes Location, Delivery, AT · after: Supplier orders", "Draft", "never"],
      ["4", "Late deliveries writes Delivery, SUPPLIED_BY · after: Courier returns", "Failed", "20 Dec 02:05"],
    ]);
    expect(said(run?.querySelector("tr.dataset-map-run__row .dataset-map-run__writes"))).toBe("writes Organisation, Delivery, SUPPLIED_BY · after: nothing");
  });

  it("V92-4: \"Needs you\" lists the drafts, the never run and the failed, one line each, each link opening its row and picking it", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const box = doc.querySelector(".dataset-map-needs");
    expect(said(box?.querySelector(".dataset-map-needs__head"))).toBe("Needs you (3)");
    expect(Array.from(box?.querySelectorAll("li") ?? []).map(said)).toEqual([
      "2 Courier returns: not run yet; stage 2 runs without its Delivery items.",
      "3 Depot visits: draft, never run. Stage 2 waits for nothing from it.",
      "4 Late deliveries: last run failed 20 Dec 02:05.",
    ]);
    const link = box?.querySelector("li a");
    expect(hrefOf(link)).toBe(`${PATH}&chosen=pipeline:r-courier-returns#dataset-map-row-r-courier-returns`);
    // Followed: the pipeline is picked on the map, and its row is drawn open and marked.
    const picked = docOf((await w.get(hrefOf(link))).text);
    expect(picked.querySelector('[data-key="pipeline:r-courier-returns"]')?.className).toContain("dataset-map-drawing__box--chosen");
    const row = picked.querySelector("#dataset-map-row-r-courier-returns");
    expect(row?.className).toContain("dataset-map-run__row--chosen");
    expect(row?.closest("tbody")?.classList.contains("dataset-map-run__body--shut")).toBe(false);
    // Nothing needing you: no box.
    const calm = await world(reader({ pipelines: [SUPPLIER_ORDERS], runs: { "r-supplier-orders": RUNS["r-supplier-orders"] } }), [], { tree: "govuk" });
    open.push(calm);
    expect(docOf((await calm.get(PATH)).text).querySelector(".dataset-map-needs")).toBeNull();
  });

  it("V92-5: one row a stage that folds, saying when it runs and a count summary; a stage with nothing needing you starts folded", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const stages = Array.from(doc.querySelectorAll("tbody.dataset-map-run__body"));
    expect(stages.map((b) => said(b.querySelector("tr.dataset-map-run__stage")))).toEqual([
      "Stage 1 — runs first — 1 pipeline, all deployed",
      "Stage 2 — after stage 1 — 2 pipelines, 1 draft, 1 not run",
      "Stage 3 — after stage 2 — 1 pipeline, 1 failed",
    ]);
    expect(stages.map((b) => b.classList.contains("dataset-map-run__body--shut"))).toEqual([true, false, false]);
    const folds = stages.map((b) => b.querySelector("tr.dataset-map-run__stage a[data-fold-stage]"));
    expect(folds.map((f) => f?.getAttribute("aria-expanded"))).toEqual(["false", "true", "true"]);
    // Each fold, with scripts off, is a link to the map with that stage turned and the rest as they are.
    expect(folds.map((f) => params(hrefOf(f)).get("stages"))).toEqual(["1,2,3", "3", "2"]);
    expect(hrefOf(folds[0])).toMatch(/#dataset-map-stage-1$/);
    expect(stages.map((b) => b.querySelector("tr.dataset-map-run__stage")?.id)).toEqual(["dataset-map-stage-1", "dataset-map-stage-2", "dataset-map-stage-3"]);
    // "Fold every stage" with scripts off is a link; the module's library button is hidden until it runs.
    expect(params(hrefOf(doc.querySelector("a[data-fold-stages-link]"))).get("stages")).toBe("none");
    expect(doc.querySelector("button[data-fold-stages]")?.hasAttribute("hidden")).toBe(true);
    expect(rowsShown(doc)).toEqual(["Courier returns", "Depot visits", "Late deliveries"]);
  });

  it("V92-6: with scripts off, Show, Find and a stage's fold work from the address", async () => {
    const w = await ordered();
    const needs = docOf((await w.get(`${PATH}&show=needs`)).text);
    expect(rowsShown(needs)).toEqual(["Courier returns", "Depot visits", "Late deliveries"]);
    expect(Array.from(needs.querySelectorAll("[data-run-tools] a.dataset-map-tools__choice[aria-current]")).map(said)).toEqual(["Needs you 3"]);
    const deployed = docOf((await w.get(`${PATH}&show=deployed`)).text);
    // The stage that holds a match is opened for it.
    expect(rowsShown(deployed)).toEqual(["Supplier orders"]);
    const found = docOf((await w.get(`${PATH}&find=DEPOT`)).text);
    expect(rowsShown(found)).toEqual(["Depot visits"]);
    expect(found.querySelector<HTMLInputElement>('input[name="find"]')?.value).toBe("DEPOT");
    const stages = docOf((await w.get(`${PATH}&stages=1`)).text);
    expect(rowsShown(stages)).toEqual(["Supplier orders"]);
    const none = docOf((await w.get(`${PATH}&stages=none`)).text);
    expect(rowsShown(none)).toEqual([]);
    expect(said(none.querySelector("a[data-fold-stages-link]"))).toBe("Open every stage");
    // The other switches keep the groups as folded.
    const kept = docOf((await w.get(`${PATH}&shut=model-links`)).text);
    expect(params(hrefOf(kept.querySelector('a.dataset-map-tools__choice[href*="show=needs"]'))).get("shut")).toBe("model-links");
    expect(kept.querySelector<HTMLInputElement>('form.dataset-map-run__find input[name="shut"]')?.value).toBe("model-links");
  });

  it("V92-7: Jump to links land on each stage's row; a pipeline picked on the map opens its stage", async () => {
    const w = await ordered();
    const doc = docOf((await w.get(PATH)).text);
    const jump = doc.querySelector(".dataset-map-run__jump");
    expect(said(jump)).toBe("Jump to: Stage 1 · Stage 2 · Stage 3");
    expect(Array.from(jump?.querySelectorAll("a") ?? []).map(hrefOf)).toEqual(["#dataset-map-stage-1", "#dataset-map-stage-2", "#dataset-map-stage-3"]);
    const picked = docOf((await w.get(`${PATH}&chosen=pipeline:r-supplier-orders`)).text);
    expect(rowsShown(picked)).toContain("Supplier orders");
    expect(picked.querySelector("#dataset-map-row-r-supplier-orders")?.className).toContain("dataset-map-run__row--chosen");
  });

  it("V92-8: the counts and lines come from the pipelines the person sees: one the Conduit keeps is never counted or named", async () => {
    const w = await ordered();
    const html = (await w.get(PATH)).text;
    expect(html).not.toContain("Hidden returns");
    expect(textOf(html)).toContain("All 4");
    expect(textOf(html)).toContain("after: Courier returns");
  });
});
