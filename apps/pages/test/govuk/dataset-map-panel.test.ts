/**
 * The dataset map's detail panel on the GOV.UK tree (slice DM2; ADR-140 Amendment 23 point 8; Amendment 22 item 7; Scenario DM, rows
 * DM39 to DM49). A box of the drawn map chosen (`&chosen=<kind>:<id>`) opens an `<aside>` beside the drawing: a pipeline's facts and
 * its actions (Test, Deploy as v{n}, Deploy and run now, the scenario's Load now), a source's pipelines, a type's class and
 * pipelines. The actions are IS4e's own (`pipelineActions.ts`'s `runAction`, which calls the Test and Deploy pages' own
 * functions), posted to the map as the person, offered by right, never for a pipeline that writes nothing; a forged post is sent
 * and the Conduit's refusal said. The panel reads nothing the map has not read.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a field read by a call of the panel's own, or a fact left out                                                     -> DM39
 *  - a hidden pipeline named or counted                                                                                -> DM40
 *  - Open the source drawn for a reader who may not read sources                                                       -> DM41
 *  - Test not the Test page's own call, or the report not drawn                                                        -> DM42
 *  - the run sent after a refused deploy                                                                               -> DM43
 *  - Test or Deploy offered for a pipeline that writes nothing                                                         -> DM44
 *  - a hidden pipeline named in the notice                                                                             -> DM45
 *  - an action offered without its right, or a forged post not sent                                                    -> DM46
 *  - an action taken without the anti-forgery token                                                                    -> DM47
 */
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import { DEPOT_VISITS, SUPPLIER_ORDERS, reader, recipe } from "../support/datasetMapFixture.js";
import { editorConduit, refuseAction } from "../support/pipelineEditorConduit.js";
import { ALL_RIGHTS, CASE_ID, DATASET, caseRow, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";
import { follow } from "../kit/scriptsOff.js";
import { checkPage } from "../kit/pageRules.js";
import { worldPage } from "../support/worldPage.js";

const open: World[] = [];
async function make(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const MAP = `/studio/dataset-map?dataset=${DATASET}`;
const RECIPES = `/v1/datasets/${DATASET}/ingest/recipes`;
const RIGHTS = [...ALL_RIGHTS.filter((r) => r !== "add_ingest_files"), "verify_pipelines"];
const actor = (over: Partial<Person> = {}): Person => reader({ rights: RIGHTS, ...over });

const panelOf = (html: string): string => /<aside class="dataset-map-panel"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
const factsOf = (html: string): Record<string, string> =>
  Object.fromEntries(
    [...panelOf(html).matchAll(/<dt class="govuk-summary-list__key">([\s\S]*?)<\/dt>\s*<dd class="govuk-summary-list__value">([\s\S]*?)<\/dd>/g)].map((m) => [textOf(m[1] as string), textOf(m[2] as string)]),
  );
const buttonsOf = (html: string): string[] => [...panelOf(html).matchAll(/<button[^>]*name="action" value="([^"]+)"/g)].map((m) => m[1] as string);
const callsTo = (w: World, method: string, tail: string) => w.conduit.calls.filter((c) => c.method === method && c.path.endsWith(tail));
const act = (w: World, pipeline: string, action: string) => w.post("/studio/dataset-map", { dataset: DATASET, chosen: `pipeline:${pipeline}`, action });

describe("the dataset map's detail panel (Scenario DM, rows DM39 to DM49)", () => {
  it("DM39: Supplier orders chosen: its status, version, stages, reads, writes and last run, Open in the editor; no read of its own", async () => {
    const w = await make(actor());
    await w.get(MAP);
    const plain = w.conduit.calls.length;
    w.conduit.calls.length = 0;
    const html = (await w.get(`${MAP}&chosen=pipeline:r-supplier-orders`)).text;
    expect(w.conduit.calls.length).toBe(plain);
    expect(panelOf(html)).toContain("Supplier orders");
    const facts = factsOf(html);
    expect(facts).toMatchObject({ Status: "deployed", Version: "v2", Reads: "orders.csv, suppliers.csv", Writes: "Organisation, Delivery, SUPPLIED_BY", "Last run": "Not run yet" });
    expect(facts["Stages"]).toContain("Source");
    // A deployed pipeline's panel goes to its page, where Reopen for editing is (hand-off 074; DM74 holds the draft's editor link).
    expect(panelOf(html)).toContain(`href="/studio/pipelines?dataset=${DATASET}&amp;pipeline=r-supplier-orders"`);
    expect(textOf(panelOf(html))).toContain("Uses the saved pipeline");
  });

  it("DM40: Delivery chosen: its class and the two pipelines that write it, and none hidden", async () => {
    const w = await make(actor());
    const html = (await w.get(`${MAP}&chosen=type:Delivery`)).text;
    const facts = factsOf(html);
    // Exactly these facts: nothing counted besides.
    expect(facts).toEqual({ Class: "Event", "Written by": "Depot visits, Supplier orders" });
    expect(html).not.toContain("Hidden returns");
  });

  it("DM41: orders.csv chosen: the pipelines that read it, and no Open the source without the right", async () => {
    const w = await make(actor());
    const html = (await w.get(`${MAP}&chosen=source:orders.csv`)).text;
    expect(factsOf(html)).toMatchObject({ "Read by": "Supplier orders" });
    expect(textOf(panelOf(html))).not.toContain("Open the source");
  });

  it("DM42: Test on the map is IS4e's action, as the person, its report drawn in the panel", async () => {
    const w = await make(actor());
    const page = (await w.get(`${MAP}&chosen=pipeline:r-depot-visits`)).text;
    expect(buttonsOf(page)).toEqual(["test", "deploy", "deploy-run"]);
    const res = await act(w, "r-depot-visits", "test");
    expect(res.status).toBe(200);
    expect(callsTo(w, "POST", "/r-depot-visits/verify")).toHaveLength(1);
    expect(textOf(panelOf(res.text))).toContain("Test's report");
    expect(textOf(panelOf(res.text))).toContain("Uses the saved pipeline");
  });

  it("DM43: Deploy and run now with the deploy refused says the Conduit's words, and sends no run", async () => {
    const me = refuseAction(actor(), { publish: { status: 409, body: { error: "studio_recipe_not_verified", detail: "This draft has not been tested since it last changed." } } });
    const w = await make(me);
    const res = await act(w, "r-depot-visits", "deploy-run");
    expect(callsTo(w, "POST", "/r-depot-visits/publish")).toHaveLength(1);
    expect(callsTo(w, "POST", "/r-depot-visits/run")).toHaveLength(0);
    expect(panelOf(res.text)).toMatch(/role="alert"/);
  });

  it("DM44: a pipeline that writes nothing is offered neither Test nor Deploy, with the finish rule's words", async () => {
    const empty = recipe("r-empty", "Empty one", "draft", [{ id: "s", label: "S", file: "empty.csv" }], { entities: [], edges: [] });
    const w = await make(actor({ pipelines: [SUPPLIER_ORDERS, empty] }));
    const html = (await w.get(`${MAP}&chosen=pipeline:r-empty`)).text;
    expect(buttonsOf(html)).toEqual([]);
    expect(textOf(panelOf(html))).toContain("This pipeline writes nothing yet. A pipeline must finish in at least one item or link of the domain model.");
  });

  it("DM45: a box the map does not hold, and one it holds hidden, give the map, no panel, and the same notice", async () => {
    const w = await make(actor());
    const hidden = (await w.get(`${MAP}&chosen=pipeline:r-hidden-returns`)).text;
    const none = (await w.get(`${MAP}&chosen=pipeline:r-no-such-pipeline`)).text;
    for (const html of [hidden, none]) {
      expect(panelOf(html)).toBe("");
      expect(textOf(html)).toContain("That is not on this dataset's map.");
      expect(html).toContain('class="dataset-map-drawing"');
    }
    expect(hidden).not.toContain("Hidden returns");
    expect(textOf(hidden).replace(/r-hidden-returns|r-no-such-pipeline/g, "")).toBe(textOf(none).replace(/r-hidden-returns|r-no-such-pipeline/g, ""));
  });

  it("DM46: each action by its right; without it, in a composite dataset or forged, the post is sent and refused, nothing done", async () => {
    const noTest = await make(actor({ rights: RIGHTS.filter((r) => r !== "verify_pipelines") }));
    expect(buttonsOf((await noTest.get(`${MAP}&chosen=pipeline:r-depot-visits`)).text)).toEqual(["deploy", "deploy-run"]);
    const forced = await act(noTest, "r-depot-visits", "test");
    expect(callsTo(noTest, "POST", "/r-depot-visits/verify")).toHaveLength(1);
    expect(panelOf(forced.text)).toMatch(/role="alert"/);
    // Through the dataset's own route no case level is asked (R102, FC14): a viewer's level is not a refusal any more.
    for (const over of [{ datasetKind: "composite" as const }]) {
      const w = await make(actor(over));
      const res = await act(w, "r-depot-visits", "deploy-run");
      expect(res.status).not.toBe(200);
      expect(callsTo(w, "POST", "/r-depot-visits/run")).toHaveLength(0);
      expect((w.me.pipelines ?? []).find((p) => p["recipe_id"] === "r-depot-visits")?.["status"]).toBe("draft");
    }
    // A post forged for another unit's pipeline is sent, as the person, and the Conduit's refusal said.
    const w = await make(actor());
    const forged = await act(w, "r-hidden-returns", "deploy");
    // IS4e's Deploy reads the draft first (for its schedule): the forged post reaches the Conduit as that read, which refuses it,
    // and nothing is published.
    expect(w.conduit.calls.filter((c) => c.path === `${RECIPES}/r-hidden-returns`)).toHaveLength(1);
    expect(callsTo(w, "POST", "/r-hidden-returns/publish")).toHaveLength(0);
    expect(forged.status).toBe(404);
    expect(forged.text).not.toContain("Hidden returns");
    void DEPOT_VISITS;
  });

  it("DM47: an action posted without the anti-forgery token is refused, and nothing is sent", async () => {
    const w = await make(actor());
    await w.get(MAP);
    const before = w.conduit.calls.length;
    const res = await w.post("/studio/dataset-map", { dataset: DATASET, chosen: "pipeline:r-depot-visits", action: "test" }, false);
    expect(res.status).toBe(403);
    expect(w.conduit.calls.length).toBe(before);
    expect(callsTo(w, "POST", "/verify")).toHaveLength(0);
    void RECIPES;
  });
});

describe("the chosen pipeline's tabs on the map (batch 1, slice 5; gaps row 22)", () => {
  const tabsOf = (html: string): { label: string; href: string }[] =>
    [...panelOf(html).matchAll(/<a class="govuk-tabs__tab" href="([^"]+)">([\s\S]*?)<\/a>/g)].map((m) => ({ href: m[1] as string, label: textOf(m[2] as string) }));
  const tabPanel = (html: string, id: string): string => new RegExp(`<div class="govuk-tabs__panel[^"]*" id="${id}">([\\s\\S]*?)</div>`).exec(panelOf(html))?.[1] ?? "";
  const CHOSEN = `${MAP}&chosen=pipeline:r-supplier-orders`;

  it("DM61: a chosen pipeline's panel has the tabs Row template, Checks and Definition, each a link to its own panel, every panel there with scripts off", async () => {
    const w = await make(actor());
    const html = (await w.get(CHOSEN)).text;
    expect(tabsOf(html)).toEqual([
      { label: "Row template", href: "#pipeline-row-template" },
      { label: "Checks", href: "#pipeline-checks" },
      { label: "Definition", href: "#pipeline-definition" },
    ]);
    for (const id of ["pipeline-row-template", "pipeline-checks", "pipeline-definition"]) expect(tabPanel(html, id)).not.toBe("");
    // Database commands is offered only to a holder of read_store_commands (ADR-003 Amendment 2): this person holds it not.
    expect(panelOf(html)).not.toMatch(/Database commands|Gremlin|INSERT INTO/);
  });

  it("DM62: the Row template tab says each item and each link the pipeline writes, in words, from what the map already read", async () => {
    const w = await make(actor());
    await w.get(MAP);
    const plain = w.conduit.calls.length;
    w.conduit.calls.length = 0;
    const html = (await w.get(CHOSEN)).text;
    expect(w.conduit.calls.length).toBe(plain);
    const said = textOf(tabPanel(html, "pipeline-row-template"));
    expect(said).toContain("Organisation “org”: a new record for every row");
    expect(said).toContain("Delivery “delivery”: a new record for every row");
    expect(said).toContain("SUPPLIED_BY: from “delivery” to “org”");
  });

  it("DM63: the Checks tab leads to the pipeline's load rules, and the Definition tab to its definition", async () => {
    const w = await make(actor());
    const html = (await w.get(CHOSEN)).text;
    expect(tabPanel(html, "pipeline-checks")).toContain(`href="/studio/load-rules?dataset=${DATASET}&amp;pipeline=r-supplier-orders"`);
    expect(tabPanel(html, "pipeline-definition")).toContain(`href="/studio/pipelines?dataset=${DATASET}&amp;pipeline=r-supplier-orders&amp;view=definition"`);
  });
});

describe("the database commands tab (ADR-003 Amendment 2; the owner's rulings R6 and R22)", () => {
  const COMMANDS = `/v1/datasets/${DATASET}/pipelines/r-supplier-orders/store-commands`;
  const CHOSEN = `${MAP}&chosen=pipeline:r-supplier-orders`;
  const holder = (over: Partial<Person> = {}): Person => actor({ rights: [...RIGHTS, "read_store_commands"], ...over });
  const tabsOf = (html: string): string[] => [...panelOf(html).matchAll(/<a class="govuk-tabs__tab" href="[^"]+">([\s\S]*?)<\/a>/g)].map((m) => textOf(m[1] as string));
  const tabPanel = (html: string): string => /<div class="govuk-tabs__panel[^"]*" id="pipeline-database-commands">([\s\S]*?)<\/div>/.exec(panelOf(html))?.[1] ?? "";
  const reads = (w: World) => w.conduit.calls.filter((c) => c.path === COMMANDS);

  it("DM64: a holder of read_store_commands has the fourth tab, closed by default: no command drawn and none read", async () => {
    const w = await make(holder());
    const html = (await w.get(CHOSEN)).text;
    expect(tabsOf(html)).toEqual(["Row template", "Checks", "Definition", "Database commands"]);
    expect(textOf(tabPanel(html))).toContain("Hidden by default. For debugging: the Studio writes these commands, and they are never edited here.");
    expect(tabPanel(html)).not.toMatch(/INSERT INTO|addE/);
    expect(reads(w)).toEqual([]);
  });

  it("DM65: Show database commands, with scripts off, reads them as the person and draws them read-only; Hide closes them again", async () => {
    const w = await make(holder());
    const page = await worldPage(w, CHOSEN);
    const shown = await follow(page, "Show database commands");
    expect(reads(w)).toHaveLength(1);
    expect(String(reads(w)[0]?.headers["authorization"]).startsWith("Bearer ")).toBe(true);
    const panel = tabPanel(shown.html);
    expect(panel).toMatch(/<pre data-raw[^>]*>[\s\S]*INSERT INTO mx_Organisation SET id = :id/);
    expect(textOf(panel)).toContain("ArcadeDB SQL for items, Gremlin for links");
    expect(panel).not.toMatch(/<form|<textarea|<input(?![^>]*type="hidden")/);
    await checkPage(shown);
    const hidden = await follow(shown, "Hide database commands");
    expect(tabPanel(hidden.html)).not.toMatch(/INSERT INTO/);
    expect(reads(w)).toHaveLength(1);
  }, 20_000);

  it("DM66: without read_store_commands there is no fourth tab, and asking by the address draws nothing and reads nothing", async () => {
    const w = await make(actor());
    const html = (await w.get(`${CHOSEN}&commands=1`)).text;
    expect(tabsOf(html)).toEqual(["Row template", "Checks", "Definition"]);
    expect(panelOf(html)).not.toMatch(/Database commands|INSERT INTO/);
    expect(reads(w)).toEqual([]);
  });

  it("DM67: a store that cannot describe its commands is said so; a read refused is said as a refusal, never as the commands", async () => {
    const cannot = await make(holder({ storeCommands: { described: false, language: null, text: null } }));
    expect(textOf(tabPanel((await cannot.get(`${CHOSEN}&commands=1`)).text))).toContain("This store does not describe its commands.");
    const refused = await make(holder());
    refused.conduit.planted.set(COMMANDS, { status: 403, body: { detail: { error: "right_required", right: "read_store_commands" } } });
    const said = textOf(tabPanel((await refused.get(`${CHOSEN}&commands=1`)).text));
    expect(said).toContain("Reading the database commands needs Read store commands. Ask an administrator to give it to you.");
    expect(said).not.toMatch(/INSERT INTO/);
  });
});

// ------------------------------------------------------------------------------------------------ hand-off 074 (DM70 to DM77)
// The dataset map made usable, and joined up with the Pipeline editor (the owner's word of 15 December 2026, "the screen getting
// cropped"). Which test fails if it is broken (rule 12): DM70 the drawing wider than its column at 1440; DM71 a label longer than its box or
// the full name lost; DM72 the scroll frame unnamed or no tab stop; DM73 the Detail panel wider than 280 px; DM74 a draft's panel not
// opening the editor with the canvas on, or a deployed one's not saying how to reopen it; DM75 the map not honouring the pipeline the
// editor came back with; DM76 a source's or a type's panel without its link to its own page; DM77 Add a pipeline not going to where a
// pipeline is created. The browser half (DM78) is `keyboard/studio-dataset-map.spec.ts`.
const css = readFileSync(new URL("../../../../packages/design/primitives.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const figureOf = (html: string): string => /<figure class="dataset-map-drawing"[\s\S]*?<\/figure>/.exec(html)?.[0] ?? "";
const linkOf = (html: string, words: string): string | null => {
  for (const m of html.matchAll(/<a class="govuk-link" href="([^"]*)">([\s\S]*?)<\/a>/g)) if (textOf(m[2] as string) === words) return (m[1] as string).replace(/&amp;/g, "&");
  return null;
};

describe("the dataset map fits its column (hand-off 074 item 1)", () => {
  it("DM70: the drawing is no wider than the map's column at 1440 (the page's 1027 px less the 280 px panel and its gap)", async () => {
    const w = await make(actor());
    const html = (await w.get(MAP)).text;
    const width = Number(/<svg class="dataset-map-drawing__svg"[^>]* width="(\d+)"/.exec(html)?.[1]);
    expect(width).toBeGreaterThan(0);
    expect(width).toBeLessThanOrEqual(700);
  });

  it("DM71: a box's label fits the box, and its full name stays in the box's own name and its tooltip", async () => {
    const long = recipe("r-long", "Number-plate reads from the roadside cameras, one row per pass", "draft", [{ id: "cam", label: "Cameras", file: "pid_anpr_cameras_with_a_long_name.csv" }], { entities: [], edges: [] });
    const w = await make(actor({ rights: ALL_RIGHTS, pipelines: [SUPPLIER_ORDERS, DEPOT_VISITS, long] }));
    const html = figureOf((await w.get(MAP)).text);
    const box = /<a class="[^"]*" id="box-pipeline-r-long"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";
    expect(box).toContain('aria-label="Pipeline: Number-plate reads from the roadside cameras, one row per pass');
    expect(box).toMatch(/<title>Pipeline: Number-plate reads from the roadside cameras, one row per pass/);
    for (const m of html.matchAll(/<text class="dataset-map-drawing__(?:kind|name)"[^>]*>([^<]*)<\/text>/g)) expect((m[1] as string).length, m[1]).toBeLessThanOrEqual(27);
    expect(box).toContain("…");
  });

  it("DM72: the drawing scrolls in a named frame that is one tab stop, as the tables do", async () => {
    const w = await make(actor());
    const html = (await w.get(MAP)).text;
    expect(html).toMatch(/<div class="dataset-map-drawing__scroll" role="group" tabindex="0" aria-label="The dataset map, scrolling">/);
  });

  it("DM73: the Detail panel is a column of 280 px at most, and the layout stays one column from 1024 down", () => {
    expect(css).toMatch(/\.dataset-map-layout \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(14rem, 17\.5rem\)/);
    expect(css).toMatch(/@media \(max-width: 64em\) \{ \.dataset-map-layout \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
  });
});

describe("the dataset map and the Pipeline editor are one piece of work (hand-off 074 item 3)", () => {
  it("DM74: a draft's panel opens the editor with the canvas on; a deployed pipeline's goes to its page and says how to reopen it", async () => {
    const w = await make(actor());
    const draft = panelOf((await w.get(`${MAP}&chosen=pipeline:r-depot-visits`)).text);
    expect(linkOf(draft, "Open in the pipeline editor")).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r-depot-visits&view=edit&mode=expert#editor`);
    const deployed = panelOf((await w.get(`${MAP}&chosen=pipeline:r-supplier-orders`)).text);
    expect(linkOf(deployed, "Open the pipeline's page")).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r-supplier-orders`);
    expect(textOf(deployed)).toContain("Reopen for editing");
    expect(textOf(deployed)).not.toContain("Open in the pipeline editor");
    // Without the right to edit pipelines a draft is not offered the editor either.
    const reading = await make(actor({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines" && r !== "add_ingest_files") }));
    const none = panelOf((await reading.get(`${MAP}&chosen=pipeline:r-depot-visits`)).text);
    expect(linkOf(none, "Open in the pipeline editor")).toBeNull();
  });

  it("DM75: the map the editor comes back to shows the chosen pipeline's Detail, under #detail, from the address alone", async () => {
    const w = await make(actor());
    const html = (await w.get(`${MAP}&chosen=pipeline:r-depot-visits`)).text;
    expect(html).toMatch(/<aside class="dataset-map-panel" id="detail" tabindex="-1" aria-label="Depot visits">/);
    expect(textOf(panelOf(html))).toContain("Depot visits");
    expect(html).toContain("dataset-map-drawing__box--chosen");
    // The editor's own way back is this address (`pipelineEditor.ts` `mapBackOf`).
    const editor = (await w.get(`/studio/pipelines?dataset=${DATASET}&pipeline=r-depot-visits&view=edit&mode=expert`)).text;
    expect(editor).toContain(`href="/studio/dataset-map?dataset=${DATASET}&amp;chosen=pipeline%3Ar-depot-visits#detail"`);
  });

  it("DM76: a source's Detail links to its own page, a type's to the domain model", async () => {
    // The default fake Conduit answers the sources (the editor's does not).
    const w = await world(actor({ rights: ALL_RIGHTS, sources: [{ id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv" }] }), [], { tree: "govuk" });
    open.push(w);
    const source = panelOf((await w.get(`${MAP}&chosen=source:orders.csv`)).text);
    expect(linkOf(source, "Open the source")).toBe(`/studio/sources?dataset=${DATASET}&view=settings&source=src-orders`);
    const type = panelOf((await w.get(`${MAP}&chosen=type:Delivery`)).text);
    expect(linkOf(type, "Open the domain model")).toMatch(new RegExp(`^/studio/model\\?dataset=${DATASET}`));
  });

  it("DM77: Add a pipeline goes to the Connect form, where a pipeline is created (it needs a name, a kind and a marking, so there is no one-step draft)", async () => {
    const w = await make(actor());
    const html = (await w.get(MAP)).text;
    // No route makes a draft in one step (hand-off 080: none exists, `POST …/ingest/recipes` needs a label and a connector), so the link says what happens.
    const around = figureOf(html) + html.slice(html.indexOf("</figure>"));
    expect(linkOf(around, "Add a pipeline: start by connecting its source")).toBe(`/studio/connect?dataset=${DATASET}`);
    expect(linkOf(around, "Add a pipeline")).toBeNull();
    // The box in the drawing is named the same, and its box line stays short.
    expect(figureOf(html)).toContain('aria-label="Add a pipeline: start by connecting its source"');
  });
});

// ------------------------------------------------------------------------------------------------ hand-off 079 (DM79 to DM85)
// The dataset map's text reads cleanly (the owner's look at trial 97: "why are the fonts still misaligned?"). Which test fails if it is
// broken (rule 12): DM79 line 2 of a source, a pipeline or a type holding what the prototype's box holds (not the path); DM80 a type's
// name not first; DM81 line 2 drawn as a link (underlined); DM82 the text not set 8 px in from the box, or two baselines that differ
// box to box; DM83 the headings not centred over their columns; DM84 "Mapped so far" wrapping its labels mid-phrase; DM85 the intro
// not one short sentence. The browser half (no text outside its box at 1440 and 1024) is DM86 in `keyboard/studio-dataset-map.spec.ts`.
const boxOf = (html: string, key: string): string => new RegExp(`<a class="[^"]*" id="box-[^"]*" data-key="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[\\s\\S]*?</a>`).exec(figureOf(html))?.[0] ?? "";
const linesOf = (box: string): { cls: string; x: number; y: number; text: string }[] =>
  [...box.matchAll(/<text class="dataset-map-drawing__(name|kind)" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ cls: m[1] as string, x: Number(m[2]), y: Number(m[3]), text: m[4] as string }));
const rectOf = (box: string): { x: number; y: number; w: number; h: number } => {
  const m = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(box);
  return { x: Number(m?.[1]), y: Number(m?.[2]), w: Number(m?.[3]), h: Number(m?.[4]) };
};
const named = (cells: Partial<Person> = {}): Person =>
  actor({ rights: ALL_RIGHTS, sources: [{ id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv", handling: { classification: "OFFICIAL-SENSITIVE" }, legal_basis: null, version: 1 }], ...cells });
async function plain(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}

describe("the dataset map's text (hand-off 079)", () => {
  it("DM79: line 2 is the marking for a source, the status and the last run's day for a pipeline, and the class and whether it is mapped for a type; never a path", async () => {
    const w = await plain(named({ runs: { "r-supplier-orders": [{ run_id: "x", started_at: "2026-12-13T09:05:00Z", outcome: "succeeded" }] } }));
    const html = (await w.get(MAP)).text;
    const sub = (key: string): string => linesOf(boxOf(html, key)).find((l) => l.cls === "kind")?.text ?? "(none)";
    expect(sub("source:orders.csv")).toBe("OFFICIAL-SENSITIVE");
    expect(sub("pipeline:r-supplier-orders")).toBe("deployed · last run 13 Dec");
    expect(sub("pipeline:r-depot-visits")).toBe("draft · not run");
    expect(sub("type:Delivery")).toBe("event · mapped");
    expect(sub("type:Location")).toBe("location · mapped");
    expect(figureOf(html)).not.toMatch(/<text[^>]*>[^<]*\.csv<\/text>[\s\S]*<text[^>]*>[^<]*\.csv<\/text>[^<]*<\/a>/);
    expect(linesOf(boxOf(html, "source:orders.csv")).map((l) => l.text).join("|")).not.toMatch(/\//);
    // A failed run is said, shorter, with its day too; a run with no day is said without one.
    const failed = await plain(named({ runs: { "r-supplier-orders": [{ run_id: "y", started_at: "2026-12-02T09:05:00Z", outcome: "failed" }] } }));
    expect(linesOf(boxOf((await failed.get(MAP)).text, "pipeline:r-supplier-orders")).find((l) => l.cls === "kind")?.text).toBe("deployed · failed 2 Dec");
  });

  it("DM80: a type's name comes first, in the box's title line, and the class under it; a source's first line is its name; a pipeline's its name", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    for (const [key, title] of [["type:Delivery", "Delivery"], ["source:orders.csv", "Orders from suppliers"], ["pipeline:r-supplier-orders", "Supplier orders"]] as const) {
      const [first, second] = linesOf(boxOf(html, key));
      expect(first?.cls, key).toBe("name");
      expect(first?.text, key).toBe(title);
      expect(second?.cls, key).toBe("kind");
    }
  });

  it("DM81: the box is the link and the text is not underlined: line 2 is muted plain text, the title underlined only on hover and focus", () => {
    expect(css).toMatch(/a\.dataset-map-drawing__box[^{]*\{[^}]*text-decoration: none/);
    expect(css).toMatch(/a\.dataset-map-drawing__box:(?:hover|focus)[^{]*\.dataset-map-drawing__name[^{]*\{[^}]*text-decoration: underline/);
    expect(css).not.toMatch(/\.dataset-map-drawing__kind \{[^}]*underline/);
  });

  it("DM82: every box's text is set 8 px in from its edge, line 1 and line 2 on the same two baselines in every box, one weight and size for titles", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    const boxes = [...figureOf(html).matchAll(/<a class="[^"]*" id="box-[^"]*" data-key="[^"]+"[\s\S]*?<\/a>/g)].map((m) => m[0]);
    expect(boxes.length).toBeGreaterThan(5);
    const heights = new Set<number>();
    const base1 = new Set<number>();
    const base2 = new Set<number>();
    for (const b of boxes) {
      const r = rectOf(b);
      heights.add(r.h);
      for (const l of linesOf(b)) {
        expect(l.x - r.x, "text is 8 px in from the box's left edge").toBe(8);
        (l.cls === "name" ? base1 : base2).add(l.y - r.y);
      }
    }
    expect([...heights]).toHaveLength(1);
    expect([...base1], "one baseline for line 1").toHaveLength(1);
    expect([...base2], "one baseline for line 2").toHaveLength(1);
    expect(css).toMatch(/\.dataset-map-drawing__name \{[^}]*font-size: 13px[^}]*font-weight: 600|\.dataset-map-drawing__name \{[^}]*font-weight: 600[^}]*font-size: 13px/);
    expect(css).toMatch(/\.dataset-map-drawing__kind \{[^}]*font-size: 12px/);
  });

  it("DM83: the column headings are centred over their boxes, the same size and weight, the same gap to the first box", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    const heads = [...figureOf(html).matchAll(/<text class="dataset-map-drawing__heading" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), t: m[3] as string }));
    expect(heads.map((h) => h.t)).toEqual(["Sources", "Pipelines", "Domain model"]);
    const firstBox = (prefix: string): number => rectOf(boxOf(html, [...figureOf(html).matchAll(/data-key="([^"]+)"/g)].map((m) => m[1] as string).find((k) => k.startsWith(prefix)) as string)).x;
    expect(heads[0]?.x).toBe(firstBox("source:") + 92);
    expect(heads[1]?.x).toBe(firstBox("pipeline:") + 92);
    expect(heads[2]?.x).toBe(firstBox("type:") + 92);
    expect(new Set(heads.map((h) => h.y)).size).toBe(1);
    expect(css).toMatch(/\.dataset-map-drawing__heading \{[^}]*text-anchor: middle/);
  });

  it("DM84: Mapped so far stacks each label above its number, so no label wraps mid-phrase at 280 px", () => {
    // The two rules are GOV.UK class rules, so they live in the theme (`test_theme_rules.py`; moved by the integrator for trial 99).
    const theme = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(theme).toMatch(/\.dataset-map-panel \.govuk-summary-list__row \{[^}]*display: block/);
    expect(theme).toMatch(/\.dataset-map-panel \.govuk-summary-list__key[^{]*\{[^}]*width: 100%/);
  });

  it("DM85: the intro above the map is one sentence at body size; the rest is the Detail panel's own text", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    expect(textOf(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/.exec(figureOf(html))?.[1] ?? "")).toBe("Sources on the left, the domain model on the right; pipelines join them. Select anything to see it here.");
    expect(figureOf(html)).toMatch(/<figcaption class="govuk-body-s"/);
    const hint = /<aside class="dataset-map-panel dataset-map-panel--hint"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
    expect(textOf(hint)).toContain("Select a source, a pipeline or a type to see it here.");
    expect(textOf(hint)).toContain("Each box opens its detail here. The table below says the same.");
  });
});
