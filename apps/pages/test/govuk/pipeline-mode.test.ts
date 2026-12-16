/**
 * The Pipeline editor's Guided/Expert switch (0.7.5 group 1; `spec/09_INGEST_STUDIO.md` §1.5, "Guided and expert mode"; the plan's
 * group 1 row). Guided is every person's default: the steps as a numbered list, each opening its form, beside a picture of the pipeline
 * with nothing to press. Expert is the canvas as the editor. The mode is layout only: it adds no read, and what may be edited is still
 * the Conduit's rule and the person's right's.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the editor opening in expert mode by default, or the switch missing                                  -> GM1
 *  - expert mode drawing no canvas editor, or the open mode a link rather than marked                      -> GM2
 *  - a mode the address forged taking effect, or being echoed                                              -> GM3
 *  - the switch drawn for a pipeline that cannot be edited (the read-only page, a deployed pipeline)       -> GM4
 *  - a form that drops the mode, so that a save returns the person to the other mode                       -> GM5
 *  - the switch adding a read the page did not make                                                        -> GM6
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, editor, editorConduit, supplierOrders } from "../support/pipelineEditorConduit.js";
import { DATASET, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const MODULE_FILE = "pipeline-canvas-0123abcd.js"; // the fake build's name for the canvas module, as pipeline-canvas-edit.test.ts has it
const ASSETS = { dir: mkdtempSync(join(tmpdir(), "ospreyflow-pages-mode-")), manifest: { "pages.css": "pages-0123abcd.css", "modules/pipeline-canvas.ts": MODULE_FILE } };

const open: World[] = [];
async function make(me: Person = editor()): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit, assets: ASSETS });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PIPELINE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`;
const EDIT = `${PIPELINE}&view=edit`;
const switchOf = (html: string): string => /<nav class="pipeline-mode"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
const linksOf = (html: string): { text: string; href: string }[] =>
  [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ text: (m[2] as string).replace(/<[^>]*>/g, "").trim(), href: (m[1] as string).replace(/&amp;/g, "&") }));
const currentOf = (html: string): string[] => [...html.matchAll(/<strong class="pipeline-mode__current"[^>]*>([^<]*)<\/strong>/g)].map((m) => (m[1] as string).trim());

describe("the Pipeline editor's Guided/Expert switch (0.7.5 group 1)", () => {
  it("GM1: the editor opens in Guided, with the switch drawn and Expert one link away, and the picture has nothing to press", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    expect(currentOf(switchOf(html))).toEqual(["Guided"]);
    expect(linksOf(switchOf(html))).toEqual([{ text: "Expert", href: `${PIPELINE}&view=edit&mode=expert#editor` }]);
    expect(html).toContain('class="pipeline-canvas"');
    expect(html).not.toContain("data-editing");
    expect(html).not.toContain(MODULE_FILE);
  });

  it("GM2: Expert is the canvas as the editor, and Guided is the one link back", async () => {
    const w = await make();
    const html = (await w.get(`${EDIT}&mode=expert`)).text;
    expect(currentOf(switchOf(html))).toEqual(["Expert"]);
    expect(linksOf(switchOf(html))).toEqual([{ text: "Guided", href: `${PIPELINE}&view=edit&mode=guided#editor` }]);
    expect(html).toContain("data-editing");
    expect(html).toContain(MODULE_FILE);
  });

  it("GM3: a mode the address forged is Guided, and is not echoed", async () => {
    const w = await make();
    const html = (await w.get(`${EDIT}&mode=%22%3E%3Cscript%3Ealert(1)%3C/script%3E`)).text;
    expect(currentOf(switchOf(html))).toEqual(["Guided"]);
    expect(html).not.toContain("alert(1)");
    expect(html).not.toContain('value="&quot;');
  });

  it("GM4: no switch where nothing can be edited: the read-only page, and a deployed pipeline", async () => {
    const w = await make();
    expect(switchOf((await w.get(PIPELINE)).text)).toBe("");
    const viewer = await make(editor({ pipelines: [supplierOrders({ status: "published" })] }));
    expect(switchOf((await viewer.get(EDIT)).text)).toBe("");
  });

  it("GM5: every form of the editor carries the mode, so a save returns the person to the mode they were in", async () => {
    const w = await make();
    for (const mode of ["guided", "expert"]) {
      const html = (await w.get(`${EDIT}&mode=${mode}`)).text;
      const forms = [...html.matchAll(/<form [^>]*method="post"[\s\S]*?<\/form>/g)].map((m) => m[0]).filter((f) => f.includes('name="working"'));
      expect(forms.length).toBeGreaterThan(0);
      for (const f of forms) expect(f).toContain(`<input type="hidden" name="mode" value="${mode}">`);
    }
  });

  it("GM6: the switch is made from the reads the editor already makes: Guided and Expert ask the Conduit for the same things", async () => {
    const w = await make();
    const reads = async (path: string): Promise<string[]> => {
      const before = w.conduit.calls.length;
      await w.get(path);
      return w.conduit.calls.slice(before).map((c) => `${c.method} ${c.path}`).sort();
    };
    const guided = await reads(EDIT);
    const expert = await reads(`${EDIT}&mode=expert`);
    expect(expert).toEqual(guided);
    expect(guided.length).toBeGreaterThan(0);
  });

  it("GM9: the page offers the browser the mode to keep and the address to restore, on a plain GET alone", async () => {
    const w = await make();
    const nav = async (path: string): Promise<string> => switchOf((await w.get(path)).text).split(">")[0] ?? "";
    // Named: kept by the browser, nothing to restore (the address decides).
    for (const mode of ["guided", "expert"]) {
      const named = await nav(`${EDIT}&mode=${mode}`);
      expect(named).toContain("data-chosen");
      expect(named).not.toContain("data-restore");
    }
    // Plain: nothing to keep, and Expert's own address to go to if the browser kept it.
    const plain = await nav(EDIT);
    expect(plain).not.toContain("data-chosen");
    expect(plain).toContain(`data-restore="${PIPELINE.replace(/&/g, "&amp;")}&amp;view=edit&amp;mode=expert#editor"`);
    // Forged: not a named mode, so as plain; the forgery is not echoed.
    expect(await nav(`${EDIT}&mode=zz`)).not.toContain("data-chosen");
  });
});
