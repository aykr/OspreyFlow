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

import { JSDOM } from "jsdom";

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
  it("DM70: the map's three columns are v9.1's (230, 250 and 230 px at least, 28 px apart) and scroll in their own frame, never past it", () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    expect(css).toMatch(/\.dataset-map-cols \{[^}]*grid-template-columns: minmax\(230px, 1fr\) minmax\(250px, 1\.1fr\) minmax\(230px, 1fr\)[^}]*gap: 28px[^}]*min-width: 780px/);
    expect(css).toMatch(/\.dataset-map-drawing__scroll \{[^}]*overflow-x: auto/);
  });
  it("DM71: a box's words are never clipped: a long name wraps in its box, whole, and stays in its tooltip", async () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    const long = recipe("r-long", "Number-plate reads from the roadside cameras, one row per pass", "draft", [{ id: "cam", label: "Cameras", file: "pid_anpr_cameras_with_a_long_name.csv" }], { entities: [], edges: [] });
    const w = await make(actor({ rights: ALL_RIGHTS, pipelines: [SUPPLIER_ORDERS, DEPOT_VISITS, long] }));
    const html = figureOf((await w.get(MAP)).text);
    const box = /<a class="[^"]*" id="box-pipeline-r-long"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";
    expect(box).toContain('title="Pipeline: Number-plate reads from the roadside cameras, one row per pass');
    expect(textOf(box)).toContain("Number-plate reads from the roadside cameras, one row per pass");
    expect(textOf(html)).toContain("pid_anpr_cameras_with_a_long_name.csv");
    expect(html).not.toContain("…");
  });
  it("DM72: the drawing scrolls in a named frame that is one tab stop, as the tables do", async () => {
    const w = await make(actor());
    const html = (await w.get(MAP)).text;
    expect(html).toMatch(/<div class="dataset-map-drawing__scroll" role="group" tabindex="0" aria-label="The dataset map, scrolling">/);
  });

  it("DM73: the Detail panel is v9.1's 300 px column right of the run order, at 1024 too, and one column on a phone", () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    // Hand-off 088 item 4: v9.1's `.below` is `1fr 300px` at every width, so no narrower column from 1024 down.
    expect(css).toMatch(/\.dataset-map-below \{[^}]*grid-template-columns: minmax\(0, 1fr\) 300px/);
    expect(css).not.toMatch(/\.dataset-map-below \{ grid-template-columns: minmax\(0, 1fr\) \d+px; \}/);
    expect(css).toMatch(/@media \(max-width: 40em\) \{ \.dataset-map-below \{ grid-template-columns: minmax\(0, 1fr\); \}/);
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
    // The box in the drawing says the same in its tooltip, and its own words stay short.
    expect(figureOf(html)).toContain('title="Add a pipeline: start by connecting its source"');
  });
});

// ------------------------------------------------------------------------------------------------ hand-off 079 (DM79 to DM85)
// The dataset map's text reads cleanly (the owner's look at trial 97: "why are the fonts still misaligned?"). Which test fails if it is
// broken (rule 12): DM79 line 2 of a source, a pipeline or a type holding what the prototype's box holds (not the path); DM80 a type's
// name not first; DM81 line 2 drawn as a link (underlined); DM82 the text not set 8 px in from the box, or two baselines that differ
// box to box; DM83 the headings not centred over their columns; DM84 "Mapped so far" wrapping its labels mid-phrase; DM85 the intro
// not one short sentence. The browser half (no text outside its box at 1440 and 1024) is DM86 in `keyboard/studio-dataset-map.spec.ts`.
const boxOf = (html: string, key: string): string => new RegExp(`<a class="[^"]*" id="box-[^"]*" data-key="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[\\s\\S]*?</a>`).exec(figureOf(html))?.[0] ?? "";
/** A box's two lines (draft v9.1, hand-off 080): its name and its second line, each a span, in the order drawn. */
const linesOf = (box: string): { cls: string; text: string }[] =>
  [...box.matchAll(/<span class="dataset-map-drawing__(name|kind)">([^<]*)<\/span>/g)].map((m) => ({ cls: m[1] as string, text: (m[2] as string).replace(/&#39;/g, "'") }));
const named = (cells: Partial<Person> = {}): Person =>
  actor({ rights: ALL_RIGHTS, sources: [{ id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv", handling: { classification: "OFFICIAL-SENSITIVE" }, legal_basis: null, version: 1 }], ...cells });
async function plain(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk" });
  open.push(w);
  return w;
}

describe("the dataset map's text (hand-off 079)", () => {
  it("DM79: line 2 is v9.1's: how many pipelines a source feeds, what a pipeline writes and its last run's day, a type's kind and whether it is mapped; never a path", async () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    const w = await plain(named({ runs: { "r-supplier-orders": [{ run_id: "x", started_at: "2026-12-13T09:05:00Z", outcome: "succeeded" }] } }));
    const html = (await w.get(MAP)).text;
    const sub = (key: string): string => linesOf(boxOf(html, key)).find((l) => l.cls === "kind")?.text ?? "(none)";
    expect(sub("source:orders.csv")).toBe("feeds 1 pipeline");
    expect(sub("pipeline:r-supplier-orders")).toBe("writes Organisation, Delivery, SUPPLIED_BY · last run 13 Dec");
    expect(sub("pipeline:r-depot-visits")).toBe("draft, not run · writes Location, Delivery, AT");
    expect(sub("type:Delivery")).toBe("event · mapped");
    expect(sub("type:Location")).toBe("item · mapped");
    expect(sub("type:Vehicle")).toBe("item · not mapped yet");
    expect(sub("link:AT")).toBe("link · mapped");
    expect(linesOf(boxOf(html, "source:orders.csv")).map((l) => l.text).join("|")).not.toMatch(/\//);
    // A failed run is said with its day too; one deployed and never run is "not run yet".
    const failed = await plain(named({ runs: { "r-supplier-orders": [{ run_id: "y", started_at: "2026-12-02T09:05:00Z", outcome: "failed" }] } }));
    expect(linesOf(boxOf((await failed.get(MAP)).text, "pipeline:r-supplier-orders")).find((l) => l.cls === "kind")?.text).toBe("writes Organisation, Delivery, SUPPLIED_BY · failed 2 Dec");
    const never = await plain(named());
    expect(linesOf(boxOf((await never.get(MAP)).text, "pipeline:r-supplier-orders")).find((l) => l.cls === "kind")?.text).toBe("writes Organisation, Delivery, SUPPLIED_BY · not run yet");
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

  it("DM82: every box's text is set 8 px in from its edge (v9.1's 6 px by 8 px), its name at the box's size and its second line smaller", () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    expect(css).toMatch(/a\.dataset-map-drawing__box \{[^}]*padding: 6px 8px[^}]*font-size: 14px/);
    expect(css).toMatch(/\.dataset-map-drawing__kind \{[^}]*display: block[^}]*font-size: 12px/);
    expect(css).toMatch(/a\.dataset-map-drawing__box--pipeline \.dataset-map-drawing__name \{[^}]*font-weight: 700/);
  });
  it("DM83: each column has its heading and its count over it, v9.1's words, the same size and weight", async () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    const heads = [...figureOf(html).matchAll(/<p class="dataset-map-col__head">([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1] as string));
    expect(heads.map((h) => h.replace(/ \d+( types?)?$/, ""))).toEqual(["Sources", "Pipelines, in run order", "Domain model"]);
    expect(css).toMatch(/\.dataset-map-col__head \{[^}]*font-size: 15px[^}]*font-weight: 700/);
  });
  it("DM84: Mapped so far stacks each label above its number, so no label wraps mid-phrase at 280 px", () => {
    // The two rules are GOV.UK class rules, so they live in the theme (`test_theme_rules.py`; moved by the integrator for trial 99).
    const theme = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(theme).toMatch(/\.dataset-map-panel \.govuk-summary-list__row \{[^}]*display: block/);
    expect(theme).toMatch(/\.dataset-map-panel \.govuk-summary-list__key[^{]*\{[^}]*width: 100%/);
  });

  it("DM85: the sentence over the map is v9.1's, at body size, with the count; the Detail panel says the rest", async () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    expect(textOf(/<p class="govuk-body dataset-map-lede">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "")).toBe("Sources on the left, the domain model on the right. Pipelines sit in the middle, in the order they run. 1 of 3 types are mapped. 2 not mapped yet");
    expect(textOf(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/.exec(figureOf(html))?.[1] ?? "")).toBe("The dataset map. The same content is in the run order and the tables below.");
    const hint = /<aside class="dataset-map-panel dataset-map-panel--hint"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
    expect(textOf(hint)).toBe("Detail Select a source, a pipeline, a type or a run-order row to see it here. Its links on the map light up and the rest fade.");
  });
});

// ------------------------------------------------------------------------------------------------ 0.7.6 item 8.19p (v8's source boxes)
// v8's dataset map gives each source box "5 columns · OFFICIAL": the source's column count (8.19's `column_count`, recorded when it is
// profiled) before its marking, read from the one sources read the frame already makes. A source not profiled yet keeps its marking
// alone (DM79), never "0 columns" (rule 2). Which test fails if it is broken: DM8.19p.
describe("the source boxes' columns (0.7.6 item 8.19p)", () => {
  const withColumns = (n: number | null, marking = "OFFICIAL"): Person =>
    actor({ rights: ALL_RIGHTS, sources: [{ id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv", handling: { classification: marking }, legal_basis: null, version: 1, column_count: n }] });
  const sub = (html: string): string => linesOf(boxOf(html, "source:orders.csv")).find((l) => l.cls === "kind")?.text ?? "(none)";

  it("DM8.19p: a source's box says, as v9.1's, how many pipelines it feeds; its columns and its marking are its Detail's and its source's, never a guess", async () => {
    // Draft v9.1 (hand-off 080; the owner's D-263) replaces the SVG drawing this row was written for: the duty, held to v9.1's map.
    expect(sub((await (await plain(withColumns(5))).get(MAP)).text)).toBe("feeds 1 pipeline");
    expect(sub((await (await plain(withColumns(null))).get(MAP)).text)).toBe("feeds 1 pipeline");
    // Never "0 columns" (rule 2), and no column count or marking is drawn in the box.
    expect(boxOf((await (await plain(withColumns(5))).get(MAP)).text, "source:orders.csv")).not.toMatch(/columns?|OFFICIAL/);
  });
});


// ------------------------------------------------------------------------------------------------ 0.7.6 item 8.20p (v8's Add a pipeline)
// v8's source Detail: "Add a pipeline from this source", which makes the draft and opens it in the editor. Here it is 8.20's route, as
// the person: offered to a holder of Edit pipelines on a registered source; a draft made opens the editor; each refusal is the page's
// own sentence, nothing made, nothing of the route's words drawn. Which test fails if it is broken: DM8.20p-1 to -3.
describe("Add a pipeline from a source (0.7.6 item 8.20p)", () => {
  const profiled = (over: Record<string, unknown> = {}, cells: Partial<Person> = {}): Person =>
    actor({ rights: ALL_RIGHTS, sources: [{ id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv", handling: { classification: "OFFICIAL" }, legal_basis: null, version: 1, column_count: 5, profiled_at: "2026-12-18T09:00:00Z", ...over }], ...cells });
  const add = (w: World, source = "src-orders") => w.post("/studio/dataset-map", { dataset: DATASET, chosen: "source:orders.csv", action: "add-pipeline", source });
  const adds = (w: World) => w.conduit.calls.filter((c) => c.method === "POST" && /\/sources\/[^/]+\/pipelines$/.test(c.path));

  it("DM8.20p-1: a registered source's panel offers the action; the draft made opens in the editor, made once, as the person", async () => {
    const w = await plain(profiled());
    expect(buttonsOf((await w.get(`${MAP}&chosen=source:orders.csv`)).text)).toEqual(["add-pipeline"]);
    const res = await add(w);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`/studio/pipelines?dataset=${DATASET}&pipeline=r-added&view=edit`);
    expect(adds(w).map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/sources/src-orders/pipelines`]);
  });

  it("DM8.20p-2: a source not profiled, a source no longer the person's, and a failing Conduit are each one sentence, and nothing opens", async () => {
    const raw = await plain(profiled({ profiled_at: null }));
    // A source not profiled is offered Connect (which profiles it on the way), not the one-step action; a post made anyway is refused.
    const rawPanel = (await raw.get(`${MAP}&chosen=source:orders.csv`)).text;
    expect(buttonsOf(rawPanel)).toEqual([]);
    expect(textOf(panelOf(rawPanel))).toContain("Add a pipeline from this source");
    const one = await add(raw);
    expect(one.status).toBe(409);
    expect(textOf(one.text)).toContain("Open the source and read its profile, then add a pipeline from it.");
    const gone = await plain(profiled());
    const two = await add(gone, "src-someone-elses");
    expect(two.status).toBe(404);
    expect(textOf(two.text)).toContain("That source is no longer in this dataset for you, so no pipeline was added.");
    expect(two.text).not.toContain("not_found");
    const failing = await plain(profiled());
    failing.conduit.failing.add("/sources/src-orders/pipelines");
    const three = await add(failing);
    expect(three.status).toBe(502);
    expect(textOf(three.text)).toContain("The pipeline could not be added just now. Nothing was made.");
  });

  it("DM8.20p-3: without Edit pipelines no action is offered and a post made anyway sends nothing; a forged source id is never sent", async () => {
    // The frame refuses the map itself to a reader without Edit pipelines (its pipelines read is refused), before any action is read.
    const without = await plain(profiled({}, { rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") }));
    expect(buttonsOf((await without.get(`${MAP}&chosen=source:orders.csv`)).text)).toEqual([]);
    expect((await add(without)).status).not.toBe(303);
    expect(adds(without)).toEqual([]);
    const w = await plain(profiled());
    const forged = await w.post("/studio/dataset-map", { dataset: DATASET, chosen: "source:orders.csv", action: "add-pipeline", source: "../x" });
    expect(forged.status).toBe(400);
    expect(adds(w)).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ hand-offs 071 item 4 and 072 (DM87 to DM94)
// The owner's review of p59 (D-255). Part 1: the canvas no longer runs past its frame (DM87, in a browser: `keyboard/studio-dataset-map.spec.ts`);
// the sources column grouped by source type and the domain model column by entity kind (DM88, DM89). Part 2: the map's text version in one
// "The map in tables" details, closed, straight under the map (DM90), one table in place of the sentences (DM91), each pipeline's note in the
// Detail panel and as hint text in its table row (DM92), the types not mapped yet listed apart, with an "N not mapped" link above the map that
// lands on the list (DM93); with scripts off, everything still there and the link still landing (DM94, `scripts-off/studio-dataset-map.spec.ts`).
// Which test fails if it is broken (rule 12): a source drawn under another type's heading, or the headings out of order -> DM88; a type
// under another kind's heading, or a link among the items -> DM89; the text version open, missing, not straight under the map, or the
// sentences still drawn -> DM90; the table's columns or a row wrong -> DM91; the note left in the name, missing from the panel or the row -> DM92;
// the count not the list's, the link not landing inside the section, or the list outside it -> DM93.
const NOTED = recipe("r-codef", "Co-defendants (court case extract). Partial: a missing link here does not mean no link.", "published", [{ id: "codef", label: "Co-defendants", file: "codefendants.csv" }], {
  entities: [{ ref: "a", type: "Person", pole_class: "person", match_on: null, on_match: "create", properties: {} }],
  edges: [],
});
const KINDS_SOURCES = [
  { id: "src-orders", dataset_id: DATASET, name: "Orders from suppliers", location: "orders.csv", connector_profile: "csv", handling: { classification: "OFFICIAL" }, legal_basis: null, version: 1 },
  { id: "src-bookings", dataset_id: DATASET, name: "Visit bookings", location: "visit_bookings", connector_profile: "csv", handling: { classification: "OFFICIAL" }, legal_basis: null, version: 1, read: { kind: "sql", table: "visits.bookings", columns: [] } },
  { id: "src-anpr", dataset_id: DATASET, name: "Number-plate reads", location: "anpr_reads", connector_profile: "csv", handling: { classification: "OFFICIAL" }, legal_basis: null, version: 1, read: { kind: "s3", folder: "anpr/", format: "csv" } },
];
/** Draft v9.1 (hand-off 080): a column's groups, each a details with its name and count, and the boxes in it. */
const columnOf = (html: string, col: string): string => {
  const figure = figureOf(html);
  const at = figure.indexOf(`data-col="${col}"`);
  const next = ["sources", "pipelines", "model"].map((c) => figure.indexOf(`data-col="${c}"`)).filter((i) => i > at).sort((a, b) => a - b)[0];
  return at < 0 ? "" : figure.slice(at, next);
};
const groupsIn = (column: string): { name: string; keys: string[] }[] =>
  // Prototype v9.2 (hand-off 097): a group is a box whose title is its fold; its boxes follow until the next group.
  column
    .split(/<div class="dataset-map-group(?=[ "])/)
    .slice(1)
    .map((part) => ({ name: /<span class="dataset-map-group__name">([^<]*)<\/span>/.exec(part)?.[1] ?? "", keys: [...part.matchAll(/data-key="([^"]+)"/g)].map((k) => k[1] as string) }));
/** The group a box sits in. */
const headingOver = (html: string, key: string): string => {
  for (const col of ["sources", "model"]) for (const g of groupsIn(columnOf(html, col))) if (g.keys.includes(key)) return g.name;
  return "(none)";
};
const tablesOf = (html: string): string => /<details[^>]*id="dataset-map-tables"[\s\S]*?<\/details>/.exec(html)?.[0] ?? "";

describe("the dataset map, the owner's review of p59 (hand-offs 071 item 4 and 072; D-255)", () => {
  it("DM88: the sources column is grouped by source type: Files, then Databases, then Cloud services, each source in its own", async () => {
    const w = await plain(actor({ rights: ALL_RIGHTS, sources: KINDS_SOURCES }));
    const html = (await w.get(MAP)).text;
    // Draft v9.1: "Files (CSV)" where every file is a CSV.
    expect(groupsIn(columnOf(html, "sources")).map((g) => g.name)).toEqual(["Files (CSV)", "Databases", "Cloud services"]);
    for (const [key, group] of [["source:orders.csv", "Files (CSV)"], ["source:suppliers.csv", "Files (CSV)"], ["source:visits.csv", "Files (CSV)"], ["source:visit_bookings", "Databases"], ["source:anpr_reads", "Cloud services"]] as const) {
      expect(headingOver(html, key), key).toBe(group);
    }
    // A reader who may not read the sources is told nothing of their types: no group over the sources.
    const without = await plain(actor());
    const bare = (await without.get(MAP)).text;
    expect(groupsIn(columnOf(bare, "sources"))).toEqual([]);
    expect(columnOf(bare, "sources")).toContain('data-key="source:orders.csv"');
  });
  it("DM89: the domain model column is grouped by kind, v9.1's (people and groups, places, objects, events), and the links last under Links", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    expect(groupsIn(columnOf(html, "model")).map((g) => g.name)).toEqual(["People and groups", "Places", "Objects", "Events", "Links"]);
    for (const [key, group] of [["type:Delivery", "Events"], ["type:Location", "Places"], ["type:Vehicle", "Objects"], ["type:Organisation", "People and groups"], ["type:Person", "People and groups"], ["link:SUPPLIED_BY", "Links"], ["link:AT", "Links"]] as const) {
      expect(headingOver(html, key), key).toBe(group);
    }
    // A heading is never a box: it is not inside a box's link.
    // (v9.2, hand-off 097: the group's own title is its fold link, which is not a box.)
    for (const box of figureOf(html).matchAll(/<a class="dataset-map-drawing__box[\s\S]*?<\/a>/g)) expect(box[0]).not.toContain("dataset-map-group__name");
  });
  it("DM90: the map's text version is one details, \"The map in tables\", closed, straight under the map; the sentences are gone", async () => {
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    const doc = new JSDOM(html).window.document;
    // Draft v9.1 (hand-off 080 item 5): under the run order, after "Not mapped yet (N)", the last of the two closed sections.
    const after = doc.querySelector("#dataset-map-unmapped")?.nextElementSibling;
    expect(after?.tagName).toBe("DETAILS");
    expect(after?.id).toBe("dataset-map-tables");
    expect(after?.classList.contains("govuk-details")).toBe(true);
    expect(after?.hasAttribute("open")).toBe(false);
    expect(textOf(after?.querySelector("summary")?.innerHTML ?? "")).toBe("The map in tables");
    expect(html).not.toContain("dataset-map-drawing__said");
    expect(html).not.toContain("What each line joins");
    expect(textOf(html)).not.toContain("Supplier orders reads orders.csv.");
  });

  it("DM91: one table in it, Pipeline | Reads | Writes | State | Last run, one row a pipeline, in a list table's frame with a kept name", async () => {
    const w = await plain(named({ runs: { "r-supplier-orders": [{ run_id: "x", started_at: "2026-12-13T09:05:00Z", outcome: "succeeded" }] } }));
    const doc = new JSDOM(tablesOf((await w.get(MAP)).text)).window.document;
    const tables = doc.querySelectorAll("table");
    expect(tables).toHaveLength(1);
    const table = tables[0] as HTMLTableElement;
    expect(table.closest(".app-list-table")?.getAttribute("data-keep")).toBe("dataset-map-tables");
    expect(textOf(table.querySelector("caption")?.innerHTML ?? "")).toBe("What each pipeline reads and writes");
    expect([...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim())).toEqual(["Pipeline", "Reads", "Writes", "State", "Last run"]);
    const rows = [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("th, td")].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()));
    expect(rows).toEqual([
      ["Depot visits", "visits.csv", "Location, Delivery, AT", "draft", "Not run"],
      ["Supplier orders", "orders.csv, suppliers.csv", "Organisation, Delivery, SUPPLIED_BY", "deployed", "13 Dec"],
    ]);
  });

  it("DM92: a pipeline's note is in the Detail panel when it is chosen, and stays as hint text in its row's Pipeline cell; its name is the name alone", async () => {
    const w = await plain(named({ pipelines: [SUPPLIER_ORDERS, DEPOT_VISITS, NOTED] }));
    const NOTE = "Partial: a missing link here does not mean no link.";
    const html = (await w.get(MAP)).text;
    const hint = new JSDOM(tablesOf(html)).window.document.querySelector('tbody th[scope="row"] .govuk-hint');
    expect(hint?.textContent?.trim()).toBe(NOTE);
    expect(hint?.parentElement?.firstChild?.textContent?.trim()).toBe("Co-defendants (court case extract)");
    // Not said beside the map with nothing chosen: the hint panel is the map's own.
    expect(textOf(/<aside class="dataset-map-panel dataset-map-panel--hint"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "")).not.toContain(NOTE);
    expect(boxOf(html, "pipeline:r-codef")).toContain('title="Pipeline: Co-defendants (court case extract) (deployed)');
    expect(linesOf(boxOf(html, "pipeline:r-codef"))[0]?.text).toBe("Co-defendants (court case extract)");
    const panel = panelOf((await w.get(`${MAP}&chosen=pipeline:r-codef`)).text);
    expect(/<h3 class="govuk-summary-card__title">([^<]*)<\/h3>/.exec(panel)?.[1]).toBe("Co-defendants (court case extract)");
    expect(panel).toContain(`<p class="govuk-body dataset-map-panel__note">${NOTE}</p>`);
    // A pipeline with no note has none in its panel.
    expect(panelOf((await w.get(`${MAP}&chosen=pipeline:r-supplier-orders`)).text)).not.toContain("dataset-map-panel__note");
  });

  it("DM93: the types not mapped yet are a short list in their own closed section, \"Not mapped yet (N)\", and \"N not mapped yet\" above the map lands on it", async () => {
    // Draft v9.1 (hand-off 080 item 5, D-255): the list has its own section, closed, before "The map in tables".
    const w = await plain(named());
    const html = (await w.get(MAP)).text;
    const doc = new JSDOM(html).window.document;
    const section = doc.querySelector("details#dataset-map-unmapped") as HTMLDetailsElement | null;
    expect(section?.hasAttribute("open")).toBe(false);
    expect(textOf(section?.querySelector("summary")?.innerHTML ?? "")).toBe("Not mapped yet (2)");
    const list = doc.querySelector("#dataset-map-unmapped #dataset-map-not-mapped");
    expect(list, "the list is inside the section").not.toBeNull();
    expect(list?.textContent?.trim()).toBe("Vehicle, Person");
    const link = [...doc.querySelectorAll("a")].find((a) => a.getAttribute("href") === "#dataset-map-not-mapped");
    expect(link?.textContent?.trim()).toBe("2 not mapped yet");
    // Above the map: before its figure in the page's order.
    const figure = doc.querySelector("figure.dataset-map-drawing") as Element;
    expect(link !== undefined && (link.compareDocumentPosition(figure) & 4) === 4).toBe(true);
    // Every type mapped: no link and no list.
    const every = recipe("r-all", "All", "draft", [{ id: "a", label: "A", file: "a.csv" }], { entities: [{ ref: "p", type: "Person", pole_class: "person" }, { ref: "v", type: "Vehicle", pole_class: "object" }], edges: [] });
    const all = await plain(named({ pipelines: [SUPPLIER_ORDERS, DEPOT_VISITS, every] }));
    const full = (await all.get(MAP)).text;
    expect(full).not.toContain('href="#dataset-map-not-mapped"');
    expect(full).not.toContain('id="dataset-map-not-mapped"');
  });
});
