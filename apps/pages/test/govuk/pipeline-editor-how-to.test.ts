/**
 * The Pipeline editor's "How to build a pipeline" (dfl 001, p49 to p52; the prototype's s:mappings:4 shows it beside the canvas).
 * Its four steps name the editor's own controls, so each is a promise the page keeps:
 *  - the fold missing, or its steps not the prototype's four in order                           -> HB1
 *  - a step naming a control the editor does not draw (What to add, its groups, Join two boxes) -> HB2
 *  - the fold drawn for someone who may not edit (a deployed pipeline has no editor)            -> HB3
 *  - a step offered in words only the dragging canvas keeps (Drag, a dot) with scripts off      -> HB4
 */
import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, editor, editorConduit } from "../support/pipelineEditorConduit.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(): Promise<World> {
  const w = await world(editor(), [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`;
const EDIT = `${PAGE}&view=edit`;
const foldOf = (html: string): string => /<details[^>]*id="pipeline-how-to"[\s\S]*?<\/details>/.exec(html)?.[0] ?? "";
const stepsOf = (fold: string): string[] => [...fold.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => textOf(m[1] ?? ""));

describe("the Pipeline editor's How to build a pipeline", () => {
  it("HB1: the editor folds How to build a pipeline, its four steps in the prototype's order: source, transformations, targets, join", async () => {
    const html = (await (await make()).get(EDIT)).text;
    const fold = foldOf(html);
    expect(fold, "the fold is drawn").not.toBe("");
    expect(textOf(/<summary[\s\S]*?<\/summary>/.exec(fold)?.[0] ?? "")).toBe("How to build a pipeline");
    const steps = stepsOf(fold);
    expect(steps).toHaveLength(4);
    expect(steps[0]).toMatch(/^Add a source/);
    expect(steps[1]).toMatch(/^Add transformations for cleaning or calculating/);
    expect(steps[2]).toMatch(/^Add the targets: the items and links this pipeline makes/);
    expect(steps[3]).toMatch(/^Join them/);
    expect(html.indexOf(fold), "it comes before the form it explains").toBeLessThan(html.indexOf('id="add-what"'));
  });

  it("HB2: each control a step names is one the editor draws", async () => {
    const html = (await (await make()).get(EDIT)).text;
    const steps = stepsOf(foldOf(html)).join(" ");
    for (const control of ["What to add", "Sources", "Transformations", "A link between two items", "Join two boxes"]) {
      expect(steps, control).toContain(control);
    }
    expect(html).toMatch(/<label class="govuk-label" for="add-what">What to add<\/label>/);
    expect(html).toContain('<optgroup label="Sources">');
    expect(html).toContain('<optgroup label="Transformations">');
    expect(html).toContain('<option value="link">A link between two items</option>');
    expect(html).toMatch(/<legend[^>]*>Join two boxes<\/legend>/);
  });

  it("HB3: the pipeline's own page, with no editor open, draws no How to build", async () => {
    const w = await make();
    expect(foldOf((await w.get(EDIT)).text), "drawn in the editor").not.toBe("");
    const html = (await w.get(PAGE)).text;
    expect(foldOf(html)).toBe("");
  });

  it("HB4: the steps name forms, not the canvas's dragging, so they hold with scripts off", async () => {
    const listed = stepsOf(foldOf((await (await make()).get(EDIT)).text));
    expect(listed, "the steps are drawn").toHaveLength(4);
    const steps = listed.join(" ");
    expect(steps).not.toMatch(/\bdrag|\bdot\b/i);
  });
});
