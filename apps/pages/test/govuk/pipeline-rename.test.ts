/**
 * Rename a pipeline in the editor's bar (0.7.6 item 8.21p; hand-off 022 item 4; v8's Pipeline editor draws the name as a field): 8.21's
 * `PUT /v1/datasets/{d}/ingest/recipes/{id}/label`, as the person, from the editor's own form, so the unsaved working pipeline is carried
 * through and never saved by a rename. Which test fails if the invariant is broken (rule 12):
 *  - Rename not offered to a holder of Edit pipelines, or offered to anyone else                                  -> RE1
 *  - a rename that loses the unsaved changes, saves them, or does not show the new name                           -> RE2
 *  - a refusal that draws the route's words, or a name that is not one line sent at all                           -> RE3
 * Synthetic throughout (rule 9). The fake Conduit refuses the route as the real one does.
 */
import { afterEach, describe, expect, it } from "vitest";

import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";
import { PIPELINE_ID, editor, editorConduit } from "../support/pipelineEditorConduit.js";

const open: World[] = [];
async function make(me: Person = editor()): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const LABEL_PATH = `/v1/datasets/${DATASET}/ingest/recipes/${PIPELINE_ID}/label`;
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const barOf = (html: string): string => /<div class="pipeline-editor-block__bar">[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
const hidden = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(barOf(html))?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({ dataset: DATASET, pipeline: PIPELINE_ID, mode: hidden(html, "mode"), working: hidden(html, "working"), base: hidden(html, "base"), changes: hidden(html, "changes") });
const renames = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path === LABEL_PATH);
const saves = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path.endsWith("/pipeline"));
const draft = (): Person => editor({ pipelines: [{ ...(editor().pipelines?.[0] ?? {}), status: "draft" }] });

describe("Rename a pipeline in the editor (0.7.6 item 8.21p; Scenario RE)", () => {
  it("RE1: the name is v8's field with Rename for a holder of Edit pipelines; anyone else reads it as text", async () => {
    const w = await make(draft());
    const bar = barOf((await w.get(EDIT)).text);
    expect(bar).toContain('id="pipeline-name" name="label"');
    expect(bar).toMatch(/name="action" value="rename">Rename<\/button>/);
    const without = await make(editor({ ...draft(), rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") }));
    const theirs = barOf((await without.get(EDIT)).text);
    expect(theirs).not.toContain('name="label"');
  });

  it("RE2: a rename stores the name as the person, shows it, keeps the unsaved changes carried and saves nothing", async () => {
    const w = await make(draft());
    const page = (await w.get(EDIT)).text;
    const before = carried(page);
    const res = await w.post("/studio/pipelines", { ...before, changes: "3", action: "rename", label: "  Orders from suppliers, daily  " });
    expect(res.status).toBe(200);
    expect(renames(w)).toHaveLength(1);
    expect(JSON.parse(String(renames(w)[0]?.body))).toEqual({ label: "Orders from suppliers, daily" });
    expect(saves(w)).toEqual([]);
    expect(textOf(res.text)).toContain("Renamed: this pipeline is now called Orders from suppliers, daily. Your unsaved changes are kept.");
    expect(barOf(res.text)).toContain('value="Orders from suppliers, daily"');
    // The working pipeline and its count of changes are carried on, as they came.
    expect(hidden(res.text, "working")).toBe(before.working);
    expect(hidden(res.text, "changes")).toBe("3");
  });

  it("RE3: a name that is blank, longer than 200 characters or more than one line is refused in the page's words, and nothing is sent", async () => {
    const w = await make(draft());
    const page = (await w.get(EDIT)).text;
    for (const label of ["   ", "x".repeat(201), "two\nlines"]) {
      const res = await w.post("/studio/pipelines", { ...carried(page), action: "rename", label });
      expect(textOf(res.text), JSON.stringify(label)).toContain("Give the pipeline a name of one line, up to 200 characters.");
    }
    expect(renames(w)).toEqual([]);
    // The working pipeline survives a refusal too.
    const refused = await w.post("/studio/pipelines", { ...carried(page), action: "rename", label: "   " });
    expect(hidden(refused.text, "working")).toBe(carried(page).working);
  });
});
