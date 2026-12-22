/// <reference lib="dom" />
/**
 * UX06, the Pipeline editor tidied to v9's (0.7.6; hand-off 018 item 3). Which test fails if the invariant is broken (rule 12):
 *  - the name field's refusal not said at the field (only in the summary), or its link not going to the field         -> UX1
 *  - Edit as SQL missing for a holder, offered to anyone else, or acting on a box that is not a step                  -> UX2
 *  - "Use the suggested mapping" not in the bar, changing anything when pressed, or its Accept not the one change   -> UX3
 *  - the form disclosure closed with scripts off, split in two, or missing what it keeps (grid, Test and deploy ...)   -> UX4
 *  - the disclosure not closed when the canvas script runs, or closed over the Map step or a person's own opening      -> UX5
 *  - a target box named by the dataset's (cut-off) name and not by what it writes                                      -> UX6
 * Synthetic throughout (rule 9). The fake Conduit refuses the rename as the real one does (409 for a pipeline that is not a draft).
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";
import { PIPELINE_ID, editor, editorConduit } from "../support/pipelineEditorConduit.js";
import { mapper } from "../support/mapStepFixture.js";

const ASSETS = { dir: mkdtempSync(join(tmpdir(), "ospreyflow-pages-ux06-")), manifest: { "pages.css": "pages-0123abcd.css", "modules/pipeline-canvas.ts": "pipeline-canvas-0123abcd.js" } };
const open: World[] = [];
async function make(me: Person = editor()): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit, assets: ASSETS });
  open.push(w);
  return w;
}
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.resetModules();
  while (open.length > 0) await open.pop()?.stop();
});

const BASE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit`;
const EXPERT = `${BASE}&mode=expert`;
const GUIDED = `${BASE}&mode=guided`;
const HOLDER = [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"];
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const barOf = (html: string): string => /<div class="pipeline-editor-block__bar">[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
const hidden = (html: string, field: string): string => decode(new RegExp(`<input type="hidden" name="${field}" value="([^"]*)">`).exec(barOf(html))?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({ dataset: DATASET, pipeline: PIPELINE_ID, mode: hidden(html, "mode"), working: hidden(html, "working"), base: hidden(html, "base"), changes: hidden(html, "changes") });
const draft = (rights?: string[]): Person => editor({ ...(rights ? { rights } : {}), pipelines: [{ ...(editor().pipelines?.[0] ?? {}), status: "draft" }] });
const renames = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path.endsWith("/label"));

describe("UX1: the name field says its refusal at the field", () => {
  it("a name over 200 characters: the sentence is at the field, linked from the summary, and nothing is sent", async () => {
    const w = await make(draft());
    const page = (await w.get(EXPERT)).text;
    const res = await w.post("/studio/pipelines", { ...carried(page), action: "rename", label: "x".repeat(201) });
    const bar = barOf(res.text);
    expect(textOf(bar)).toContain("Give the pipeline a name of one line, up to 200 characters.");
    expect(bar).toContain('id="pipeline-name-error"');
    expect(bar).toContain('aria-describedby="pipeline-name-error"');
    expect(res.text).toMatch(/<a href="#pipeline-name">Give the pipeline a name of one line, up to 200 characters\.<\/a>/);
    expect(renames(w)).toEqual([]);
  });

  it("a pipeline that is not a draft: the route's 409 is said at the field in the page's own words", async () => {
    const me = draft();
    const w = await make(me);
    const page = (await w.get(EXPERT)).text;
    // The pipeline is deployed by someone else after the page was drawn: the route's own 409.
    (me.pipelines?.[0] as Record<string, unknown>)["status"] = "published";
    const res = await w.post("/studio/pipelines", { ...carried(page), action: "rename", label: "A new name" });
    expect(textOf(barOf(res.text))).toContain("Only a draft is renamed. Reopen this pipeline for editing, then rename it.");
    expect(renames(w)).toHaveLength(1);
  });

  it("a good rename draws no error at the field (8.21 refuses no name as taken, so none is invented)", async () => {
    const w = await make(draft());
    const page = (await w.get(EXPERT)).text;
    const res = await w.post("/studio/pipelines", { ...carried(page), action: "rename", label: "Orders from suppliers" });
    expect(barOf(res.text)).not.toContain("govuk-error-message");
  });
});

describe("UX2: Edit as SQL is a button in the bar, for a holder of the right", () => {
  it("a holder in Expert is offered it; it posts the existing sql: action on a step, which opens the SQL step", async () => {
    const w = await make(draft(HOLDER));
    const page = (await w.get(EXPERT)).text;
    const found = /name="action" value="(sql:[^"]+)">Edit as SQL<\/button>/.exec(barOf(page));
    expect(found).not.toBeNull();
    const action = found?.[1] as string;
    expect(action).not.toMatch(/^sql:(load|map|domain)/);
    const res = await w.post("/studio/pipelines", { ...carried(page), action });
    expect(res.status).toBe(200);
    expect(res.text).toContain('name="s_select"');
  });

  it("a person without the right, and Guided, are not offered it", async () => {
    const w = await make(draft());
    expect(barOf((await w.get(EXPERT)).text)).not.toContain("Edit as SQL");
    const h = await make(draft(HOLDER));
    expect(barOf((await h.get(GUIDED)).text)).not.toContain("Edit as SQL");
  });
});

describe("UX3: \"Use the suggested mapping\" shows the suggestion beside the pipeline, and nothing changes until Accept (D-205; ADR-140 Amendment 23b)", () => {
  it("in the bar; pressed, the before and after are drawn with each change in words, and nothing is changed or sent; Accept is one change", async () => {
    const me = mapper({ person: { rights: HOLDER } });
    const w = await make(me);
    const page = (await w.get(EXPERT)).text;
    const button = /<form method="post" action="\/studio\/pipelines"[^>]*>(?:(?!<\/form>)[\s\S])*?name="action" value="suggest">Use the suggested mapping<\/button><\/form>/.exec(barOf(page))?.[0] ?? "";
    expect(button).not.toBe("");
    expect(button).toContain('name="_csrf"');
    const before = carried(page);
    const shown = await w.post("/studio/pipelines", { ...before, template: hidden(page, "template"), baseTemplate: hidden(page, "baseTemplate"), unmapped: hidden(page, "unmapped"), action: "suggest" });
    expect(shown.status).toBe(200);
    const compared = /<section class="pipeline-suggestion"[\s\S]*?<\/section>/.exec(shown.text)?.[0] ?? "";
    expect(compared).not.toBe("");
    // Before and after, beside each other, each change said in words.
    expect(textOf(compared)).toContain("Now");
    expect(textOf(compared)).toContain("Suggested");
    expect(textOf(compared)).toContain("Changed");
    expect(textOf(compared)).toContain("Unchanged");
    expect(textOf(compared)).toContain("msisdn: contact_number through msisdn (98%)");
    // Nothing changed: the same working copy, template and count, and nothing sent to the Conduit.
    expect(carried(shown.text)).toEqual(before);
    expect(hidden(shown.text, "template")).toBe(hidden(page, "template"));
    expect(w.conduit.calls.filter((c) => c.method === "PUT")).toEqual([]);
    // Accept: the suggestion is one change of the working copy, still not sent until Save.
    const accept = /<form method="post" action="\/studio\/pipelines"[^>]*>((?:(?!<\/form>)[\s\S])*?)name="action" value="suggest-accept">Accept<\/button>/.exec(compared)?.[1] ?? "";
    const fields = Object.fromEntries([...accept.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map((m) => [m[1] as string, decode(m[2] as string)]));
    expect(fields["_csrf"]).toBeTruthy();
    const { _csrf: _token, ...posted } = fields;
    const accepted = await w.post("/studio/pipelines", { ...posted, action: "suggest-accept" });
    expect(accepted.status).toBe(200);
    expect(hidden(accepted.text, "changes")).toBe(String(Number(before.changes) + 1));
    expect(JSON.parse(hidden(accepted.text, "template")).entities[0].properties).toEqual({ delivered_at: { field: "delivered_at", transform: "datetime" }, msisdn: { field: "contact_number", transform: "msisdn" } });
    expect(w.conduit.calls.filter((c) => c.method === "PUT")).toEqual([]);
  });
});

describe("UX4: one \"Change the pipeline by form\" disclosure, whole, open with scripts off", () => {
  it("drawn open, once, holding the grid, what it makes, Test and deploy and the save gate", async () => {
    const w = await make(draft());
    const html = (await w.get(EXPERT)).text;
    const at = html.indexOf('<details class="govuk-details pipeline-editor__forms"');
    const fold = html.slice(at, html.indexOf("All pipelines of this dataset", at));
    expect(at).toBeGreaterThan(0);
    expect(fold).toMatch(/^<details[^>]* id="pipeline-forms" open[ >]/);
    expect(fold).toContain(">Change the pipeline by form</span>");
    for (const inside of ['class="pipeline-flow', "What this pipeline makes", "Test and deploy", "What the save gate refuses", 'name="action" value="add"']) expect(fold).toContain(inside);
    expect(html.split('id="pipeline-forms"').length - 1).toBe(1);
    // A native details: opened by Enter or Space on its summary, with no script.
    expect(fold).toContain('<summary class="govuk-details__summary">');
  });
});

/** The page in a window of its own, with the canvas module run on it (as `pipeline-canvas-edit.test.ts` does). */
async function run(html: string, kept?: string): Promise<Document> {
  const { JSDOM } = (await import("jsdom")) as unknown as { JSDOM: new (page: string, options: object) => { window: Window & typeof globalThis } };
  const dom = new JSDOM(html.replace(/<script\b[^>]*\bsrc="[^"]*"[^>]*><\/script>/g, ""), { url: "https://pages.example.org/studio/pipelines" });
  const win = dom.window;
  if (kept !== undefined) win.sessionStorage.setItem("pipeline-forms", kept);
  const names = ["window", "document", "navigator", "Node", "Element", "HTMLElement", "SVGElement", "HTMLFormElement", "HTMLButtonElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLOptGroupElement", "Event", "KeyboardEvent", "FocusEvent", "MouseEvent"];
  for (const n of names) vi.stubGlobal(n, n === "window" ? win : (win as unknown as Record<string, unknown>)[n]);
  vi.resetModules();
  await import("../../modules/pipeline-canvas.js");
  return win.document;
}

describe("UX5: with the canvas script running, the disclosure is closed; a person's opening is kept; the Map step keeps it open", () => {
  it("closed on load; a native details still, with its summary", async () => {
    const w = await make(draft());
    const doc = await run((await w.get(EXPERT)).text);
    const fold = doc.getElementById("pipeline-forms") as HTMLDetailsElement;
    expect(fold.tagName).toBe("DETAILS");
    expect(fold.open).toBe(false);
    expect(fold.querySelector("summary")).not.toBeNull();
  });
  it("left open when this tab's person opened it, and when the page says something in it", async () => {
    const w = await make(draft());
    const html = (await w.get(EXPERT)).text;
    expect(((await run(html, "open")).getElementById("pipeline-forms") as HTMLDetailsElement).open).toBe(true);
    vi.unstubAllGlobals();
    const attended = html.replace('id="pipeline-forms" open', 'id="pipeline-forms" open data-attention');
    expect(((await run(attended)).getElementById("pipeline-forms") as HTMLDetailsElement).open).toBe(true);
  });
});

describe("UX6: each target box names what it writes", () => {
  it("the end box reads the entity and link types it loads, the dataset only in its tooltip", async () => {
    const w = await make(draft());
    const html = (await w.get(EXPERT)).text;
    const end = /<a class="[^"]*pipeline-canvas__box--end[^"]*"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";
    expect(end).not.toBe("");
    expect(textOf(end)).toContain("Loads Organisation, Depot, SUPPLIES");
    expect(end).toMatch(/<title>Load: Loads Organisation, Depot, SUPPLIES into [^<]+<\/title>/);
    expect(/<text class="pipeline-canvas__title"[\s\S]*?<\/text>/.exec(end)?.[0] ?? "").not.toContain("Loads into");
  });
});
