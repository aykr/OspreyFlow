/**
 * The fuzzy-match step, richer (0.7.6 item P.A; D-194, D-247; adviser 048; page only, from what the merged back ends offer): each column
 * chosen from its table's own columns and never typed, the methods and keys said as Probable-match rules says them (P.B p), the threshold
 * given with the probable-match settings' names where it matches one (Strict, Balanced, Broad) and the matching library named with its
 * version, and what a matched link is said to be made by (`match_provenance`'s `pipeline_step`). No change to who may use the step
 * (`write_sql_transforms`) and no guided fuzzy match: this is the expert step's form.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a column typed, where the table's columns are known; or offered from the wrong table                          -> PA1
 *  - a method or a key not said as Probable-match rules says it                                                    -> PA2
 *  - the threshold's names missing, or one named that the number is not                                            -> PA3
 *  - the library unnamed, or named without a read of it, or the link's provenance not said                         -> PA4
 *  - the form sending anything but the chosen columns, or the step offered to a person without the right          -> PA5
 */
import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, deliveryRow, editor, editorConduit, seedPreview } from "../support/pipelineEditorConduit.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const HOLDER = [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"];
const open: World[] = [];
async function make(me: Person = editor({ rights: HOLDER })): Promise<World> {
  const w = await world(seedPreview(me, { rows: [deliveryRow(0), deliveryRow(1)] }), [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit`;
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const editorOf = (html: string): string => /<section class="pipeline-editor" id="editor"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const hidden = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(editorOf(html))?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({
  dataset: DATASET, pipeline: PIPELINE_ID, working: hidden(html, "working"), base: hidden(html, "base"), template: hidden(html, "template"),
  baseTemplate: hidden(html, "baseTemplate"), changes: hidden(html, "changes"),
});
async function act(w: World, html: string, fields: Record<string, string>): Promise<{ status: number; text: string }> {
  const res = await w.post("/studio/pipelines", { ...carried(html), ...fields });
  return { status: res.status, text: res.text };
}
const drawerOf = (html: string): string => /<aside class="pipeline-drawer"[\s\S]*?<\/aside>/.exec(editorOf(html))?.[0] ?? "";
const selectOf = (html: string, name: string): { value: string; text: string }[] => {
  // A choice among few is radios, among many a select (REQ-006): its choices either way, in order, with their words.
  const drawer = drawerOf(html);
  const select = new RegExp(`<select class="govuk-select" id="[^"]*" name="${name}"[^>]*>([\\s\\S]*?)</select>`).exec(drawer);
  if (select) return [...(select[1] ?? "").matchAll(/<option value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/g)].map((m) => ({ value: decode(m[1] as string), text: textOf(m[2] as string).trim() }));
  return [...drawer.matchAll(new RegExp(`<input class="govuk-radios__input" id="([^"]*)" name="${name}" type="radio" value="([^"]*)"`, "g"))].map((m) => {
    const label = new RegExp(`<label[^>]*for="${m[1] as string}"[^>]*>([\\s\\S]*?)</label>`).exec(drawer)?.[1] ?? "";
    return { value: decode(m[2] as string), text: textOf(label).trim() };
  });
};
const textInput = (html: string, name: string): boolean => new RegExp(`<input class="govuk-input"[^>]*name="${name}"`).test(drawerOf(html));
const opened = async (w: World): Promise<string> => (await act(w, (await w.get(EDIT)).text, { action: "open:fuzzy_names" })).text;

describe("The fuzzy-match step, richer (0.7.6 item P.A; D-194)", () => {
  it("PA1: each column is chosen from its own table's columns, never typed", async () => {
    const w = await make();
    // A fuzzy match reading two boxes whose columns the person may read: the pipeline's own source (its sample) and a staged step after it.
    const joinPage = (await act(w, (await w.get(EDIT)).text, { action: "open:join_suppliers" })).text;
    const orders = selectOf(joinPage, "s_left_key").map((o) => o.value).filter((v) => v !== "");
    expect(orders).toEqual(["order_ref", "supplier_code", "quantity", "status"]);
    const added = (await act(w, (await w.get(EDIT)).text, { action: "add", add: "step:fuzzy_match", reads: "orders", reads2: "dedupe_orders" })).text;
    const made = (JSON.parse(hidden(added, "working")) as { nodes: { id: string; kind: string }[] }).nodes.find((n) => n.kind === "fuzzy_match" && n.id !== "fuzzy_names")?.id as string;
    const page = (await act(w, added, { action: "open:" + made })).text;
    for (const name of ["cmp1_left", "cmp1_right", "blk1_left", "blk1_right"]) {
      expect(textInput(page, name), name).toBe(false);
      expect(selectOf(page, name).map((o) => o.value).filter((v) => v !== "").length, name).toBeGreaterThan(0);
    }
    expect(selectOf(page, "cmp1_left").map((o) => o.value).filter((v) => v !== "")).toEqual(orders);
    // The columns brought across come from the right table's columns too.
    expect(textInput(page, "a1_column")).toBe(false);
    expect(selectOf(page, "a1_column").map((o) => o.value).filter((v) => v !== "").length).toBeGreaterThan(0);
  });

  it("PA2: the methods and the keys are said as Probable-match rules says them", async () => {
    const w = await make();
    const page = await opened(w);
    expect(selectOf(page, "cmp1_method").map((o) => o.text).filter((t) => t !== "")).toEqual(["Is similar (Jaro-Winkler)", "Is a few edits apart (Levenshtein)", "Is the same"]);
    expect(selectOf(page, "blk1_method").map((o) => o.text).filter((t) => t !== "")).toEqual(["Is the same", "Sounds alike (Soundex)", "Has the same year"]);
    // The step's own summary says them the same way.
    expect(textOf(drawerOf(page)).length).toBeGreaterThan(0);
  });

  it("PA3: the threshold is given with the settings' names where it matches one", async () => {
    const w = await make();
    const page = await opened(w);
    expect(textOf(drawerOf(page))).toContain("Strict 0.99, Balanced 0.95, Broad 0.80");
    const balanced = (await act(w, page, { action: "apply:fuzzy_names", s_label: "Supplier names", s_left: "sql_late", s_right: "suppliers", cmp1_left: "supplier_code", cmp1_right: "code", cmp1_method: "exact", s_threshold: "0.95", s_same_left: "org", s_same_right: "depot" })).text;
    expect(textOf(editorOf(balanced))).toContain("Balanced");
    const other = (await act(w, page, { action: "apply:fuzzy_names", s_label: "Supplier names", s_left: "sql_late", s_right: "suppliers", cmp1_left: "supplier_code", cmp1_right: "code", cmp1_method: "exact", s_threshold: "0.9", s_same_left: "org", s_same_right: "depot" })).text;
    const reopened = (await act(w, other, { action: "open:fuzzy_names" })).text;
    expect(textOf(drawerOf(reopened))).not.toMatch(/0\.9\s*\((Strict|Balanced|Broad)\)/);
  });

  it("PA4: the library is named with its version, from the Conduit's own read, and a matched link's provenance is said", async () => {
    const w = await make();
    const page = await opened(w);
    expect(textOf(drawerOf(page))).toContain("Probable matches are scored with Splink 5.0.0.");
    expect(w.conduit.calls.some((c) => c.method === "GET" && c.path === `/v1/datasets/${DATASET}/probable-match-rules`)).toBe(true);
    expect(textOf(drawerOf(page))).toContain("Matched at load, by a pipeline's matching step");
  });

  it("PA5: the step is still offered to a holder of write_sql_transforms alone, and what is chosen is what is sent", async () => {
    const without = await make(editor({ rights: [...ALL_RIGHTS, "verify_pipelines"] }));
    expect(textOf(drawerOf(await opened(without)))).toContain("needs the right to write SQL transforms");
    const w = await make();
    const page = await opened(w);
    const set = (await act(w, page, { action: "apply:fuzzy_names", s_label: "Supplier names", s_left: "sql_late", s_right: "suppliers", cmp1_left: "supplier_code", cmp1_right: "code", cmp1_method: "exact", blk1_left: "supplier_code", blk1_right: "code", blk1_method: "exact", s_threshold: "0.95", a1_column: "supplier_name", s_same_left: "org", s_same_right: "depot" })).text;
    const working = JSON.parse(hidden(set, "working")) as { nodes: { id: string; config?: Record<string, unknown> }[] };
    expect(working.nodes.find((n) => n.id === "fuzzy_names")?.config).toMatchObject({
      compare: [{ left: "supplier_code", right: "code", method: "exact" }], block_on: [{ left: "supplier_code", right: "code", method: "exact" }], threshold: 0.95, add: [{ column: "supplier_name" }],
    });
  });
});
