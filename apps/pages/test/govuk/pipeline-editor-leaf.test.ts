/**
 * The Pipeline editor leaf opens on the editing canvas (dfl 006; the owner, 15 December 2026: the editor is critical to the product's
 * usability). The canvas is the Expert mode's (0.7.5 group 1: Guided is "the numbered steps beside a picture with nothing to press", which
 * this keeps); the leaf names Expert without it counting as the person's own choice, so a kept Guided preference is not overwritten.
 *  - the leaf landing anywhere but the editing canvas, for a person the Conduit would let save                         -> EL1
 *  - Guided's picture given the canvas's editing (the 0.7.5 group 1 switch undone)                                     -> EL2
 *  - a pipeline that is not a draft opened in the editor, or its page saying nothing of why it is read-only            -> EL3
 *  - a person without the right to edit pipelines shown the editor, or anything written for them (rule 4)              -> EL4
 *  - an empty canvas where no pipeline exists, instead of the prototype's sentence and its way to the dataset map      -> EL5
 *  - the prototype's Finish and return missing, or its readiness line not the canvas's own count                       -> EL6, EL8
 *  - Finish writing anything but what Save writes, or not returning to the dataset map with this pipeline chosen       -> EL7
 */
import { afterEach, describe, expect, it } from "vitest";

import { readinessOf } from "../../server/views/pipelineCanvasWords.js";
import { PIPELINE_ID, editor, editorConduit, supplierOrders } from "../support/pipelineEditorConduit.js";
import type { Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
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

const LEAF = `/studio/pipelines?dataset=${DATASET}`;
const PAGE = `${LEAF}&pipeline=${PIPELINE_ID}`;
const FROM_MENU = `${PAGE}&view=edit&mode=expert&from=menu`;
const PUT_PATH = `/v1/datasets/${DATASET}/ingest/recipes/${PIPELINE_ID}/pipeline`;
const MAP_BACK = `/studio/dataset-map?dataset=${DATASET}&chosen=pipeline%3A${PIPELINE_ID}#detail`;

const figureOf = (html: string): string => /<figure class="pipeline-canvas"[^>]*>/.exec(html)?.[0] ?? "";
const modeNavOf = (html: string): string => /<nav class="pipeline-mode"[^>]*>/.exec(html)?.[0] ?? "";
// Finish under the canvas in the editor block (dfl 013), or at the foot of the forms where no block is drawn (dfl 006).
const finishOf = (html: string): string => /<div class="pipeline-(?:editor-block__)?finish"[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
const hidden = (html: string, name: string): string =>
  (new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const carried = (html: string): Record<string, string> => ({ dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", working: hidden(html, "working"), base: hidden(html, "base"), changes: hidden(html, "changes") });
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path === PUT_PATH);

describe("the Pipeline editor leaf", () => {
  it("EL1: the leaf opens the first pipeline in the editor with the canvas editing on, Expert named but not kept as the person's choice", async () => {
    const w = await make();
    const leaf = await w.get(LEAF).redirects(0);
    expect(leaf.status).toBe(303);
    expect(leaf.headers["location"], "at the page's top, the canvas ahead of the keyboard (PC22m)").toBe(FROM_MENU);
    const html = (await w.get(FROM_MENU)).text;
    expect(figureOf(html), "the canvas is the editor").toContain("data-editing");
    expect(modeNavOf(html)).toContain('data-mode="expert"');
    expect(modeNavOf(html), "the menu's Expert is not stored as the person's own choice").not.toContain("data-chosen");
    expect(modeNavOf(html), "nor does the page move itself").not.toContain("data-restore");
    expect(textOf(html)).toContain("Add to the pipeline");
  });

  it("EL2: Guided stays the picture with nothing to press (0.7.5 group 1)", async () => {
    const w = await make();
    expect(figureOf((await w.get(`${PAGE}&view=edit`)).text)).not.toContain("data-editing");
    expect(figureOf((await w.get(`${PAGE}&view=edit&mode=guided`)).text)).not.toContain("data-editing");
  });

  it("EL3: a first pipeline that is not a draft opens its read-only page, with one line saying why", async () => {
    const w = await make(editor({ pipelines: [supplierOrders({ status: "published" })] }));
    const leaf = await w.get(LEAF).redirects(0);
    expect(leaf.headers["location"]).toBe(PAGE);
    const html = (await w.get(PAGE)).text;
    expect(figureOf(html)).not.toContain("data-editing");
    expect(textOf(html)).toContain("Only a draft pipeline is edited here. This one is deployed, so it is shown as it stands.");
    // The menu's address asked of it opens no editor either.
    expect(figureOf((await w.get(FROM_MENU)).text)).not.toContain("data-editing");
  });

  it("EL4: a person without the right to edit pipelines is refused the leaf and the editor alike, and nothing is written", async () => {
    const w = await make(editor({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") }));
    expect((await w.get(LEAF).redirects(0)).status).toBe(404);
    const opened = await w.get(FROM_MENU);
    expect(opened.status).toBe(404);
    expect(figureOf(opened.text)).toBe("");
    expect((await w.post("/studio/pipelines", { dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", action: "finish", working: "{}", base: "{}", changes: "0" })).status).toBe(404);
    expect(puts(w)).toEqual([]);
  });

  it("EL5: with no pipeline yet the leaf says the prototype's sentence, with its way to the dataset map, and draws no canvas", async () => {
    const w = await make(editor({ pipelines: [] }));
    const res = await w.get(LEAF).redirects(0);
    expect(res.status).toBe(200);
    expect(textOf(res.text)).toContain("No pipeline is open. Go to the dataset map and choose Add a pipeline, or select a pipeline and open it.");
    expect(res.text).toMatch(new RegExp(`<a href="/studio/dataset-map\\?dataset=${DATASET}"[^>]*class="govuk-button"[^>]*>\\s*Go to the dataset map\\s*</a>`));
    expect(figureOf(res.text)).toBe("");
  });

  it("EL6: the editor ends in Finish and return to the dataset map, with the canvas's own readiness line", async () => {
    const w = await make();
    const html = (await w.get(FROM_MENU)).text;
    const finish = finishOf(html);
    expect(finish).toMatch(/<button[^>]*name="action" value="finish"[^>]*>\s*Finish and return to the dataset map\s*<\/button>/);
    // Supplier orders ends in two items, Organisation and Depot, each fed, and one link, SUPPLIES, joined from both.
    expect(textOf(finish)).toContain("Ready: ends in 2 items and 1 link.");
  });

  it("EL7: Finish writes what Save writes, once, and returns to the dataset map with this pipeline chosen", async () => {
    const w = await make();
    const html = (await w.get(FROM_MENU)).text;
    const done = await w.post("/studio/pipelines", { ...carried(html), action: "finish" });
    expect(done.status).toBe(303);
    expect(done.headers["location"]).toBe(MAP_BACK);
    expect(puts(w)).toHaveLength(1);
    expect(JSON.parse(puts(w)[0]?.body ?? "null")).toEqual(JSON.parse(hidden(html, "working")));
  });
});

describe("the readiness line (the prototype's, from the canvas drawn)", () => {
  const box = (key: string) => ({ key, slug: key, href: "#", title: key, lines: [], x: 0, y: 0, w: 1, h: 1, classes: "" });
  const line = (from: string, to: string) => ({ from, to, d: "", head: "", unline: null });

  it("EL8: no target is Not ready to end; a target with no line into it, or a link not joined at both ends, is counted; else Ready", () => {
    expect(readinessOf({ boxes: [box("step:a")], lines: [] })).toBe("Not ready: a pipeline must end in at least one target item or link.");
    expect(readinessOf({ boxes: [box("step:a"), box("item:org"), box("item:depot")], lines: [line("step:a", "item:org")] })).toBe("Not ready: 1 target is not joined yet.");
    expect(readinessOf({ boxes: [box("item:org"), box("link:s")], lines: [line("item:org", "link:s")] })).toBe("Not ready: 2 targets are not joined yet.");
    expect(readinessOf({ boxes: [box("step:a"), box("item:org"), box("item:d"), box("link:s")], lines: [line("step:a", "item:org"), line("step:a", "item:d"), line("item:org", "link:s"), line("item:d", "link:s")] })).toBe(
      "Ready: ends in 2 items and 1 link.",
    );
    expect(readinessOf({ boxes: [box("step:a"), box("item:org")], lines: [line("step:a", "item:org")] })).toBe("Ready: ends in 1 item and 0 links.");
  });
});
