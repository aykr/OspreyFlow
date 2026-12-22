/**
 * The Pipeline editor page below and around the canvas, one usability round (dfl 021; trial 97's editor, the owner's "font sizes,
 * text spilling over, boxes overlapping"):
 *  - a step named as its kind said twice ("Step 4 Map Map"), in the strip under the block or in the steps list           -> EU1
 *  - Expert's long form below the canvas left open on the page, or Guided's folded away                                   -> EU2
 *  - the save gate's refusals as a second block beside "There is a problem", or a refusal that links to nothing           -> EU3
 *  - "Not saved yet" as a yellow block apart from Finish                                                                  -> EU4
 *  - the box panel: Match on as six radios, the buttons in a stack, Remove a red block, the panel kept narrow when open    -> EU6
 *  - no intro above the tabs: the dataset's one-line state and the one sentence of what the page is for                   -> EU8
 */
import { afterEach, describe, expect, it } from "vitest";

import { ONTOLOGY, PIPELINE_ID, TEMPLATE, editor, editorConduit, supplierOrders } from "../support/pipelineEditorConduit.js";
import type { Person } from "../support/fakeConduit.js";
import { DATASET, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(me: Person = editor()): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`;
const EXPERT = `${PAGE}&view=edit&mode=expert`;
const GUIDED = `${PAGE}&view=edit&mode=guided`;
const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const block = (html: string): string => /<section class="pipeline-editor-block"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const strip = (html: string): string[] => [...html.matchAll(/<a class="pipeline-step"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => text(m[1] as string));
const stepButtons = (html: string): string[] =>
  [...(/<ol class="govuk-list pipeline-editor__steps">([\s\S]*?)<\/ol>/.exec(html)?.[1] ?? "").matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1] as string));

/** A draft the gate refuses twice: its Derive has nothing set, so the source is read by no step and the Derive's input is not set. */
const node = (id: string, kind: string, label: string, config: Record<string, unknown> = {}) => ({ id, kind, label, config });
const REFUSED = {
  nodes: [
    node("domain", "domain_model", "Domain model", { pack: "pole" }),
    node("reports", "source", "Intelligence reports", { connector_profile: "csv", source_location: "orders.csv" }),
    node("derive", "derive", "Derive"),
    node("map", "map", "Map"),
    node("load", "load", "Load"),
  ],
  edges: [
    { source: "domain", target: "reports" },
    { source: "derive", target: "map" },
    { source: "map", target: "load" },
  ],
};
const refused = (): Person => editor({ pipelines: [supplierOrders({ pipeline: REFUSED })] });

describe("EU1: a step's name is said once, its kind only when it differs", () => {
  it("the strip under the editor: Step, then the name; the kind, muted, only where it is not the name", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    const steps = strip(html);
    expect(steps).toContain("Step 1 Domain model");
    expect(steps).toContain("Step 2 Orders Source");
    expect(steps.find((s) => s.endsWith(" Map"))).toBe("Step 13 Map");
    expect(html).toMatch(/<span class="[^"]*pipeline-step__kind[^"]*">Source<\/span>/);
    expect(steps.some((s) => /\b(Domain model Domain model|Map Map|Load Load|Profile Profile)\b/.test(s))).toBe(false);
  });

  it("the steps list in the form: the same, with no name said twice", async () => {
    const w = await make();
    const buttons = stepButtons((await w.get(GUIDED)).text);
    expect(buttons).toContain("Step 1 Domain model");
    expect(buttons).toContain("Step 13 Map");
    expect(buttons).toContain("Step 2 Orders Source");
  });

  it("the read-only page's strip says the name once too, and keeps its drawn joins and its one row", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(strip(html)).toContain("Step 13 Map");
    expect(html).toContain('<svg class="pipeline-joins"');
    expect(html).not.toContain("pipeline-flow--wraps");
  });
});

describe("EU2: Expert's forms are folded into one \"Change the pipeline by form\" details, open until a script closes it; Guided's stay whole", () => {
  /** UX06: the fold runs from its details to the page's last link (it holds the steps' grid, what the pipeline makes, Test and deploy, the save gate and the forms). */
  const forms = (html: string): string => {
    const at = html.indexOf('<details class="govuk-details pipeline-editor__forms"');
    return at < 0 ? "" : html.slice(at, html.indexOf("All pipelines of this dataset", at));
  };
  it("Expert: the grid, What this pipeline makes, Test and deploy, the save gate, Steps, Add and Join are inside it; it is drawn open", async () => {
    const w = await make();
    const html = (await w.get(EXPERT)).text;
    const fold = forms(html);
    expect(fold).toMatch(/^<details class="govuk-details pipeline-editor__forms" id="pipeline-forms" open[ >]/);
    expect(fold).toContain(">Change the pipeline by form</span>");
    expect(fold).not.toContain("by form instead");
    for (const inside of ['class="pipeline-flow', "What this pipeline makes", "Test and deploy", "What the save gate refuses", 'class="govuk-list pipeline-editor__steps"', 'value="add"', 'value="line"', 'name="side"', "pipeline-editor__targets"]) expect(fold).toContain(inside);
    // Nothing of it is left outside, and there is one such disclosure.
    expect(html.split('value="add"').length - 1).toBe(1);
    expect(html.split('id="pipeline-forms"').length - 1).toBe(1);
    // The mode switch stays above it, in view.
    expect(html.indexOf('class="pipeline-mode"')).toBeLessThan(html.indexOf('id="pipeline-forms"'));
  });

  it("Guided: no fold; the forms are on the page as they were", async () => {
    const w = await make();
    const html = (await w.get(GUIDED)).text;
    expect(forms(html)).toBe("");
    expect(html).toContain('value="add"');
    expect(html).toContain('class="govuk-list pipeline-editor__steps"');
  });
});

describe("EU3: one error summary at the top of the editor, each refusal a link", () => {
  const summaries = (html: string): string[] =>
    [...html.matchAll(/<div class="govuk-error-summary"[\s\S]*?<\/ul><\/div><\/div>/g)].map((m) => m[0].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  it("Expert: the save gate's refusals are the one summary, above the block, each linking to its box; no second list", async () => {
    const w = await make(refused());
    const html = (await w.get(EXPERT)).text;
    const all = summaries(html);
    expect(all).toHaveLength(1);
    const summary = all[0] as string;
    expect(html.indexOf(summary)).toBeLessThan(html.indexOf('<section class="pipeline-editor-block"'));
    expect(summary).toContain("There is a problem");
    expect(summary).toMatch(/<a href="#box-step-reports">source 'Intelligence reports' is read by no step<\/a>/);
    expect(summary).toMatch(/<a href="#box-step-derive">step 'Derive': input is not set<\/a>/);
    expect(html).not.toContain("pipeline-editor__gate");
  });

  it("Guided: the same one summary at the top of the editor, its links to the step's entry in the list", async () => {
    const w = await make(refused());
    const html = (await w.get(GUIDED)).text;
    const all = summaries(html);
    expect(all).toHaveLength(1);
    expect(html.indexOf(all[0] as string)).toBeLessThan(html.indexOf('id="editor-heading"'));
    expect(all[0]).toMatch(/<a href="#edit-step-derive">step 'Derive': input is not set<\/a>/);
    expect(html).not.toContain("pipeline-editor__gate");
  });

  it("a refusal of a change and the gate's are in the same one summary, the change's first", async () => {
    const w = await make(refused());
    const page = (await w.get(EXPERT)).text;
    const hidden = (name: string): string => (new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(page)?.[1] ?? "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    const posted = await w.post("/studio/pipelines", {
      dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", working: hidden("working"), base: hidden("base"), changes: hidden("changes"),
      template: hidden("template"), baseTemplate: hidden("baseTemplate"), unmapped: hidden("unmapped"), action: "line", from: "step:map", to: "step:map",
    });
    const all = summaries(posted.text);
    expect(all).toHaveLength(1);
    const items = [...(all[0] as string).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => text(m[1] as string));
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items.slice(1)).toContain("step 'Derive': input is not set");
    expect(all[0]).not.toMatch(/<li>(?!<a )/);
  });
});

describe("EU4: Not saved yet sits beside Finish in the block's bar, as words, not a yellow block", () => {
  it("in the finish row, right after Finish, with no yellow tag in the block", async () => {
    const w = await make();
    const html = block((await w.get(EXPERT)).text);
    const finish = /<div class="pipeline-editor-block__finish">([\s\S]*?)<\/div>\n<\/section>/.exec(html)?.[1] ?? "";
    expect(finish).toMatch(/value="finish">[^<]*<\/button><\/form>\s*<p class="pipeline-editor-block__unsaved">(No changes yet\.|Not saved yet: \d+ changes?)<\/p>/);
    expect(html).not.toContain("govuk-tag--yellow");
  });
});

describe("EU6: the box panel beside the canvas: Match on a select past five, the buttons one row, Remove a red link, the panel widened", () => {
  // An Endpoint found five ways, as the demo's is (e164, handle, email, imsi, value_normalised): added to the fake's model for this
  // block alone.
  const ENDPOINT = { name: "Endpoint", pole_class: "object", channel: "c6", shape: "circle", identifiers: ["e164", "handle", "email", "imsi", "value_normalised"], properties: [] };
  const withEndpoint = async (run: () => Promise<void>): Promise<void> => {
    ONTOLOGY.entity_types.push(ENDPOINT);
    try {
      await run();
    } finally {
      ONTOLOGY.entity_types.splice(ONTOLOGY.entity_types.indexOf(ENDPOINT), 1);
    }
  };
  const template = { ...TEMPLATE, entities: [...TEMPLATE.entities, { ref: "endpoint", pole_class: "object", type: "Endpoint", match_on: null, on_match: "reference", properties: {} }] };
  const opened = async (ref: string): Promise<string> => {
    const w = await make(editor({ pipelines: [supplierOrders({ row_template: template })] }));
    const page = (await w.get(EXPERT)).text;
    const hidden = (name: string): string => (new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(page)?.[1] ?? "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    return (await w.post("/studio/pipelines", {
      dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", working: hidden("working"), base: hidden("base"), changes: hidden("changes"),
      template: hidden("template"), baseTemplate: hidden("baseTemplate"), unmapped: hidden("unmapped"), action: `open:item:${ref}`,
    })).text;
  };
  const drawer = (html: string): string => /<aside class="pipeline-drawer" id="drawer"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";

  it("six choices (None and five) are a select; three (None and two) stay radios", async () => {
    await withEndpoint(async () => {
      const endpoint = drawer(await opened("endpoint"));
      expect(endpoint).toMatch(/<select class="govuk-select" id="f-s_match_on" name="s_match_on"/);
      expect([...endpoint.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1])).toEqual(["", "e164", "handle", "email", "imsi", "value_normalised"]);
      const org = drawer(await opened("org"));
      expect(org).not.toContain('<select class="govuk-select" id="f-s_match_on"');
      expect(org).toContain('name="s_match_on" type="radio"');
    });
  });

  it("Apply, Map its fields, then Remove as a red link-button at the end of one row", async () => {
    await withEndpoint(async () => {
      const row = /<div class="govuk-button-group pipeline-drawer__buttons">([\s\S]*?)<\/div>/.exec(drawer(await opened("org")))?.[1] ?? "";
      const buttons = [...row.matchAll(/<button type="submit" class="([^"]*)"[^>]*value="([^"]*)"/g)].map((m) => [m[1], m[2]]);
      expect(buttons).toEqual([
        ["govuk-button", "apply-item:org"],
        ["govuk-button govuk-button--secondary", "map:item:org"],
        ["pipeline-drawer__remove", "remove-item:org"],
      ]);
    });
  });

  it("the workspace is widened for the panel while a box is open, and not when none is", async () => {
    const w = await make();
    expect((await w.get(EXPERT)).text).not.toContain("pipeline-workspace--open");
    await withEndpoint(async () => {
      expect(await opened("org")).toContain('<div class="pipeline-workspace pipeline-workspace--open">');
    });
  });
});

describe("EU8: the intro above the tabs, as the prototype's: the dataset's state in one line, then one sentence of what the page is for", () => {
  const between = (html: string): string => {
    const h1 = html.indexOf("<h1");
    const tabs = html.indexOf('aria-label="Data mappings"', h1);
    return h1 < 0 || tabs < 0 ? "" : html.slice(h1, tabs);
  };
  for (const [mode, path] of [["Expert", EXPERT], ["Guided", GUIDED]] as const) {
    it(`${mode}: under the h1 and above the tabs, the state line, muted, then the one-sentence box`, async () => {
      const w = await make();
      const top = between((await w.get(path)).text);
      const state = /<p class="govuk-hint pipeline-page__state">([^<]*)<\/p>/.exec(top)?.[1] ?? "";
      expect(state).toMatch(/^Domain model: [^·]+( · [^·]+)+$/);
      const box = /<div class="govuk-inset-text pipeline-page__explain"><p class="govuk-body">([^<]*)<\/p><\/div>/.exec(top)?.[1] ?? "";
      expect(box).not.toBe("");
      expect(box.split(/[.!?](\s|$)/).filter((x) => x !== undefined && x.trim() !== "").length, "one sentence").toBe(1);
      expect(top.indexOf("pipeline-page__state")).toBeLessThan(top.indexOf("pipeline-page__explain"));
    });
  }

  it("the read-only page has neither", async () => {
    const w = await make();
    const html = (await w.get(PAGE)).text;
    expect(html).not.toContain("pipeline-page__state");
    expect(html).not.toContain("pipeline-page__explain");
  });
});
