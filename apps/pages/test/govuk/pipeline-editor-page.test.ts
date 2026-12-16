/**
 * The Pipeline editor page around the canvas (dfl 009; the owner's critical item; trial 92's walk): the leaf lands on a pipeline the
 * person can edit, a deployed one offers Reopen for editing and says what it does, the page gives the focus back to what was just
 * changed, and the Source, Profile, Map and Load steps say where their settings are set rather than offering nothing.
 *  - the leaf landing on a deployed pipeline while a draft exists                                                      -> EP1
 *  - no draft: the first pipeline read-only, with no Reopen for editing, or one that does not say what it does          -> EP2
 *  - Reopen from the editor's page not landing in the editor, or writing anything but the one new version (rule 4)      -> EP3, EP4
 *  - focus after a change in Guided (no script) left at the top of the page                                            -> EP5
 *  - focus after a drawer opened or settings applied in Expert, or a refusal not taking it first                     -> EP6
 *  - a page that takes the focus on a plain arrival                                                                    -> EP5
 *  - the Source, Profile, Map or Load step offering nothing to set and not saying where it is set                      -> EP7
 *  - the first source drawn with no columns when the pipeline has no profile of its own but its source has (dfl 016) -> EP8
 *  - the demo's draft (its source node names no source_id; its file is the draft's own) drawn with no columns (dfl 019) -> EP9
 */
import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, deliveryRow, editor, editorConduit, seedPreview, supplierOrders } from "../support/pipelineEditorConduit.js";
import type { Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { draft, seedPublish } from "./publishConduit.js";
import { seed, source } from "./studioSourcesConduit.js";

const open: World[] = [];
async function make(me: Person = editor()): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const LEAF = `/studio/pipelines?dataset=${DATASET}`;
const PAGE = `${LEAF}&pipeline=${PIPELINE_ID}`;
const DEPLOYED = { recipe_id: "r-cameras", version: 3, status: "published", label: "Alpha cameras", dataset_id: DATASET };
const hidden = (html: string, name: string): string =>
  (new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const carried = (html: string, mode: string): Record<string, string> => ({
  dataset: DATASET,
  pipeline: PIPELINE_ID,
  mode,
  working: hidden(html, "working"),
  base: hidden(html, "base"),
  changes: hidden(html, "changes"),
  template: hidden(html, "template"),
  baseTemplate: hidden(html, "baseTemplate"),
  unmapped: hidden(html, "unmapped"),
});
const autofocused = (html: string): string[] => [...html.matchAll(/<[a-z]+ [^>]*\bautofocus\b[^>]*>/g)].map((m) => m[0]);
const drawerOf = (html: string): string => /<aside class="pipeline-drawer" id="drawer"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";

describe("the leaf lands on a pipeline the person can edit (item 1)", () => {
  it("EP1: with a deployed pipeline first by name and a draft after it, the leaf opens the draft in the editor", async () => {
    const w = await make(editor({ pipelines: [DEPLOYED, supplierOrders()] }));
    const leaf = await w.get(LEAF).redirects(0);
    expect(leaf.status).toBe(303);
    expect(leaf.headers["location"]).toBe(`${PAGE}&view=edit&mode=expert&from=menu`);
  });

  it("EP2: with no draft, the first pipeline opens read-only, offering Reopen for editing and saying what it does", async () => {
    const w = await make(editor({ pipelines: [supplierOrders({ status: "published" })] }));
    expect((await w.get(LEAF).redirects(0)).headers["location"]).toBe(PAGE);
    const html = (await w.get(PAGE)).text;
    const form = /<form method="post" action="\/studio\/publish"[^>]*>[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
    expect(form).toContain(`<input type="hidden" name="pipeline" value="${PIPELINE_ID}">`);
    expect(form).toContain('<input type="hidden" name="then" value="editor">');
    expect(form).toMatch(/<button type="submit" class="govuk-button[^"]*"[^>]*name="action" value="reopen"[^>]*>Reopen for editing<\/button>/);
    // What it does, truly: a new draft version, and the deployed one stops running until a version is deployed again.
    expect(textOf(html)).toContain(
      "Reopen for editing saves a new draft version you can change. The deployed version stops running, by hand or on a schedule, until a version is deployed again.",
    );
  });
});

describe("Reopen for editing from the editor's page (item 1)", () => {
  const PIPELINES = [{ recipe_id: "r2", version: 3, status: "published", label: "Subscribers", dataset_id: DATASET }];
  async function deployed(over: Parameters<typeof person>[0] = {}): Promise<World> {
    const w = await world(person({ pipelines: PIPELINES, ...over }), [], { tree: "govuk" });
    seedPublish(w.me, { drafts: [draft({ recipe_id: "r2", label: "Subscribers", version: 3, status: "published", git_path: "recipes/r2/v3.yaml" })] });
    open.push(w);
    return w;
  }
  const reopens = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && c.path.endsWith("/versions"));

  it("EP3: pressed from the pipeline's page, one new version is written and the person lands in its editor on the canvas", async () => {
    const w = await deployed();
    const done = await w.post("/studio/publish", { dataset: DATASET, pipeline: "r2", action: "reopen", then: "editor" });
    expect(done.status).toBe(303);
    expect(done.headers["location"]).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r2&view=edit&mode=expert&from=menu`);
    expect(reopens(w)).toHaveLength(1);
    // Without the field it returns where it always has (PB23): the Run now page. (A fresh world: r2 is a draft now.)
    const plain = await (await deployed()).post("/studio/publish", { dataset: DATASET, pipeline: "r2", action: "reopen" });
    expect(plain.headers["location"]).toBe(`/studio/publish?dataset=${DATASET}&pipeline=r2`);
  });

  it("EP4: refused for a person without the right to edit pipelines: the Conduit's refusal is said, and no editor is opened", async () => {
    // The page does not skip the post on a guess (PB25): the Conduit refuses, and the page says so in its own words.
    const w = await deployed({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") });
    const done = await w.post("/studio/publish", { dataset: DATASET, pipeline: "r2", action: "reopen", then: "editor" });
    expect(done.status).not.toBe(303);
    expect(done.headers["location"]).toBeUndefined();
    expect(textOf(done.text)).toContain("Reopening this pipeline is not available to you");
  });
});

describe("the focus goes back to what was just changed (item 3)", () => {
  it("EP5: in Guided, with no script, the drawer opened takes the focus; an add's words take it; a plain arrival takes none", async () => {
    const w = await make();
    const arrived = (await w.get(`${PAGE}&view=edit&mode=guided`)).text;
    expect(autofocused(arrived)).toEqual([]);
    const opened = (await w.post("/studio/pipelines", { ...carried(arrived, "guided"), action: "open:filter_open" })).text;
    expect(autofocused(opened)).toHaveLength(1);
    expect(autofocused(opened)[0]).toMatch(/^<aside class="pipeline-drawer" id="drawer" tabindex="-1" autofocus/);
    const added = (await w.post("/studio/pipelines", { ...carried(arrived, "guided"), action: "add", add: "step:filter", reads: "orders" })).text;
    expect(autofocused(added)).toHaveLength(1);
  });

  it("EP6: in Expert too, the drawer opened, or kept open by its settings applied, takes the focus; the box stays chosen (PC14b)", async () => {
    const w = await make();
    const arrived = (await w.get(`${PAGE}&view=edit&mode=expert`)).text;
    expect(autofocused(arrived)).toEqual([]);
    const opened = (await w.post("/studio/pipelines", { ...carried(arrived, "expert"), action: "open:filter_open" })).text;
    expect(autofocused(opened)).toHaveLength(1);
    expect(autofocused(opened)[0]).toMatch(/^<aside class="pipeline-drawer" id="drawer" tabindex="-1" autofocus/);
    expect(opened).toMatch(/class="[^"]*pipeline-canvas__box--chosen[^"]*"[^>]*data-key="step:filter_open"/);
    const applied = (await w.post("/studio/pipelines", { ...carried(opened, "expert"), action: "apply:filter_open" })).text;
    expect(autofocused(applied)).toHaveLength(1);
    // A refusal takes it before anything else: the problem is what changed.
    const refused = (await w.post("/studio/pipelines", { ...carried(arrived, "expert"), action: "add", add: "step:filter", reads: "nowhere" })).text;
    expect(autofocused(refused)).toEqual(['<div class="pipeline-editor__problem" tabindex="-1" autofocus>']);
  });
});

describe("the steps with nothing to set say where it is set (item 4)", () => {
  async function drawer(step: string): Promise<string> {
    const w = await make();
    const arrived = (await w.get(`${PAGE}&view=edit&mode=guided`)).text;
    return drawerOf((await w.post("/studio/pipelines", { ...carried(arrived, "guided"), action: `open:${step}` })).text);
  }

  it("EP7: Source and Profile point to the source's own pages, Map offers each item's mapping, Load points to Load rules", async () => {
    const source = await drawer("orders");
    expect(textOf(source)).toContain("A source's file, its marking and how often it is read are set on its own page.");
    expect(source).toMatch(new RegExp(`<a class="govuk-link" href="/studio/sources\\?dataset=${DATASET}">Sources</a>`));
    const profile = await drawer("profile");
    expect(textOf(profile)).toContain("The profile is read from the source's rows: see the source's profile on its own page.");
    const map = await drawer("map");
    expect(textOf(map)).toContain("Each item's fields are mapped from its columns here:");
    expect(map).toMatch(/<button type="submit" class="govuk-button govuk-button--secondary[^"]*"[^>]*name="action" value="map:item:org">Map its fields<span class="govuk-visually-hidden">: org<\/span><\/button>/);
    expect(map).toContain('value="map:item:depot"');
    const load = await drawer("load");
    expect(textOf(load)).toContain("Where each row is written, and what is held back, is set in the load rules.");
    expect(load).toMatch(new RegExp(`href="/studio/load-rules\\?dataset=${DATASET}&amp;pipeline=${PIPELINE_ID}"`));
  });

  describe("EP8: the first source's columns, from its registered source when the pipeline has no profile of its own (dfl 016)", () => {
    const EDIT = `${PAGE}&view=edit&mode=expert`;
    const columnsIn = (html: string, key: string): string[] => {
      const box = new RegExp(`<a class="[^"]*" id="box-[^"]*" data-key="${key}"[\\s\\S]*?</a>`).exec(html)?.[0] ?? "";
      return [...box.matchAll(/<text class="pipeline-canvas__column"[^>]*>([^<]*)<\/text>/g)].map((x) => x[1] as string);
    };
    const column = (name: string) => ({ name, sample_size: 3, null_count: 0, distinct_count: 3, inferred_type: "string", type_confidence: 1, sample_values: [], pattern_matches: [] });
    const ORDERS_PROFILE = { rows_sampled: 3, sample_is_whole_source: true, values_masked: false, columns: [column("ref"), column("placed_on")], anomalies: [] };
    const sources = [seed(source({ id: "src-orders", name: "Orders", location: "orders.csv" }), { profile: ORDERS_PROFILE })];

    it("the pipeline's own profile read nothing: the box lists its registered source's profile's columns", async () => {
      const w = await make(editor({ pipelines: [supplierOrders()], sources }));
      const html = (await w.get(EDIT)).text;
      expect(columnsIn(html, "step:orders")).toEqual(["ref", "placed_on"]);
    });

    it("the pipeline's own profile, where it has one, still comes first", async () => {
      const w = await make(seedPreview(editor({ pipelines: [supplierOrders()], sources }), { rows: [deliveryRow(0)] }));
      const html = (await w.get(EDIT)).text;
      expect(columnsIn(html, "step:orders")).toEqual(["order_ref", "supplier_code", "quantity", "status"]);
    });
  });

  describe("EP9: the demo's draft, whose source node names no registered source, still lists its file's columns (dfl 019)", () => {
    const EDIT = `${PAGE}&view=edit&mode=expert`;
    const columnsIn = (html: string, key: string): string[] => {
      const box = new RegExp(`<a class="[^"]*" id="box-[^"]*" data-key="${key}"[\\s\\S]*?</a>`).exec(html)?.[0] ?? "";
      return [...box.matchAll(/<text class="pipeline-canvas__column"[^>]*>([^<]*)<\/text>/g)].map((x) => x[1] as string);
    };
    const column = (name: string) => ({ name, sample_size: 3, null_count: 0, distinct_count: 3, inferred_type: "string", type_confidence: 1, sample_values: [], pattern_matches: [] });
    const REPORTS_PROFILE = { rows_sampled: 3, sample_is_whole_source: true, values_masked: false, columns: [column("report_ref"), column("title"), column("submitted_at")], anomalies: [] };
    // `seed_pid.starting_pipeline`'s shape: the source node holds its connector alone; the file is the draft row's `source_location`.
    const DEMO_GRAPH = {
      nodes: [
        { id: "domain", kind: "domain_model", label: "Domain model", config: { pack: "niem" } },
        { id: "source", kind: "source", label: "Intelligence reports", config: { connector_profile: "generic-csv" } },
        { id: "source-profile", kind: "profile", label: "Profile" },
        { id: "source-map", kind: "map", label: "Map" },
        { id: "source-load", kind: "load", label: "Load" },
      ],
      edges: [
        { source: "domain", target: "source" },
        { source: "source", target: "source-profile" },
        { source: "source-profile", target: "source-map" },
        { source: "source-map", target: "source-load" },
      ],
    };
    // The dataset's registered sources are the fake Conduit's listing (`SOURCES`: Deliveries at deliveries.csv, Suppliers); Deliveries'
    // profile is the one seeded here.
    const registered = [seed(source({ id: "src-deliveries", name: "Deliveries", location: "deliveries.csv" }), { profile: REPORTS_PROFILE })];
    const demo = (file: string) => editor({ pipelines: [supplierOrders({ pipeline: DEMO_GRAPH, source_location: file })], sources: registered });

    it("the registered source whose location is the draft's file gives the box its columns", async () => {
      const w = await make(demo("deliveries.csv"));
      const html = (await w.get(EDIT)).text;
      expect(columnsIn(html, "step:source")).toEqual(["report_ref", "title", "submitted_at"]);
    });

    it("no registered source at that file: none is guessed, and the box lists none", async () => {
      const w = await make(demo("intel_reports.csv"));
      const html = (await w.get(EDIT)).text;
      expect(columnsIn(html, "step:source")).toEqual([]);
    });
  });
});
