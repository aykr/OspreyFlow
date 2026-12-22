/**
 * "Use the suggested mapping" in the Pipeline editor, as a before and after the person accepts (D-205, the owner's ruling on
 * hand-off 019; ADR-140 Amendment 23b, the second narrow exception to Amendment 23 point 7's "no accept all"). Pressing the button
 * changes nothing: the page draws the pipeline now and as the suggestion would make it, beside each other, each step, item and link
 * marked Added, Changed, Removed or Unchanged in words. Accept puts all of it into the working copy as one change, undone by Discard
 * changes like any other edit, and Save the pipeline sends it with `applied_via`, which the Conduit writes in the same audit entry a
 * binding by hand writes. Not now leaves the pipeline as it was. Built from the per-field suggestions only (MF10 to MF12 stand).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the comparison changing the working copy, or anything sent to the Conduit before Save                            -> SM1, UX3
 *  - a change said by colour alone, or an item, a step or a link left out of the comparison                         -> SM1
 *  - Not now changing anything                                                                                     -> SM2
 *  - Accept not one change, its save not naming the action, or a later save by hand naming it                       -> SM3
 *  - the accepted suggestion not undone by Discard changes, or written before Save                                  -> SM4
 *  - Accept taken without the page's anti-forgery token, or a suggestion the page did not work out applied          -> SM5
 *  - a refused or failed read drawn as a suggestion, or a column's name drawn after a refusal                       -> SM6
 *  - a pipeline with no item not offered the item the suggestions fit best (buildPipeline's rule)                   -> SM7
 *  - the Conduit's refusal of the save swallowed                                                                    -> SM8
 *  - Removed not said in words                                                                                     -> SM9
 * Synthetic throughout (rule 9): deliveries, suppliers and depots.
 */
import { afterEach, describe, expect, it } from "vitest";

import { compareTemplates } from "../../server/suggestedPipeline.js";
import { TEMPLATE, mapper } from "../support/mapStepFixture.js";
import { PIPELINE_ID, editorConduit } from "../support/pipelineEditorConduit.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
async function make(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const EXPERT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const GUIDED = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=guided`;
const RECIPE = `/v1/datasets/${DATASET}/ingest/recipes/${PIPELINE_ID}`;
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The hidden fields of the form whose button is `value`, as a browser sends them (the anti-forgery token aside: `w.post` adds it). */
function formOf(html: string, value: string): Record<string, string> {
  const forms = html.match(/<form\b[\s\S]*?<\/form>/g) ?? [];
  const form = forms.find((f) => f.includes(`name="action" value="${value}"`));
  if (form === undefined) throw new Error(`no button ${value} on the page`);
  const out: Record<string, string> = {};
  for (const m of form.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)) out[m[1] as string] = decode(m[2] as string);
  return { ...out, action: value };
}
async function press(w: World, html: string, value: string, over: Record<string, string> = {}): Promise<{ status: number; text: string }> {
  const { _csrf: _token, ...fields } = formOf(html, value);
  const res = await w.post("/studio/pipelines", { ...fields, ...over });
  return { status: res.status, text: res.text };
}
const comparisonOf = (html: string): string => /<section class="pipeline-suggestion"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const hiddenOf = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "");
const templateOf = (html: string): { entities: { ref: string; type: string; properties: Record<string, unknown> }[]; edges: unknown[] } => JSON.parse(hiddenOf(html, "template"));
const writes = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" || (c.method === "POST" && c.path.startsWith(RECIPE) && !/(staging-preview|preview-graph|handling-preview|gate)$/.test(c.path)));
const rowsOf = (section: string, heading: string): string[] => {
  const table = new RegExp(`<caption[^>]*>${heading}</caption>[\\s\\S]*?</table>`).exec(section)?.[0] ?? "";
  return (table.match(/<tr class="govuk-table__row">[\s\S]*?<\/tr>/g) ?? []).slice(1).map(textOf);
};

describe("SM1: pressed, the suggestion is drawn beside the pipeline, every part marked in words, and nothing changes", () => {
  it("each step, item and link, now and suggested, with Added, Changed or Unchanged; nothing sent", async () => {
    const w = await make(mapper());
    const page = (await w.get(EXPERT)).text;
    const shown = await press(w, page, "suggest");
    expect(shown.status).toBe(200);
    const section = comparisonOf(shown.text);
    expect(section).toContain("The suggested mapping");
    expect(textOf(section)).toContain("Nothing has changed yet: nothing is changed until you press Accept.");
    // The items: the Delivery changed (its two suggested fields), the Organisation unchanged.
    const items = rowsOf(section, "Items");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/^Delivery delivery/);
    expect(items[0]).toContain("No field bound");
    expect(items[0]).toContain("delivered_at: delivered_at through datetime (100%)");
    expect(items[0]).toContain("msisdn: contact_number through msisdn (98%)");
    expect(items[0]).toMatch(/Changed binds delivered_at, msisdn$/);
    expect(items[1]).toMatch(/^Organisation org[\s\S]*Unchanged$/);
    // The links and the steps: each drawn, each unchanged, and why none is suggested, in words.
    expect(rowsOf(section, "Links")).toEqual([expect.stringMatching(/^SUPPLIED_BY: delivery to org[\s\S]*Unchanged$/)]);
    const steps = rowsOf(section, "Steps");
    expect(steps.length).toBeGreaterThan(0);
    for (const s of steps) expect(s).toMatch(/Unchanged$/);
    expect(textOf(section)).toContain("No step and no link is suggested");
    // The marks are words, each in its own tag, never a colour alone.
    for (const tag of section.match(/<strong class="govuk-tag[^"]*">[^<]*<\/strong>/g) ?? []) expect(textOf(tag)).toMatch(/^(Added|Changed|Removed|Unchanged)$/);
    // Nothing changed and nothing written.
    for (const name of ["working", "base", "changes", "template", "baseTemplate", "unmapped"]) expect(hiddenOf(shown.text, name)).toBe(hiddenOf(page, name));
    expect(writes(w)).toEqual([]);
    expect((w.me.pipelines ?? [])[0]?.["row_template"]).toEqual(TEMPLATE);
  });

  it("is offered in Guided too, by the same form", async () => {
    const w = await make(mapper());
    const page = (await w.get(GUIDED)).text;
    const shown = await press(w, page, "suggest");
    expect(comparisonOf(shown.text)).toContain("Accept");
  });
});

describe("SM2: Not now leaves the pipeline as it was", () => {
  it("the comparison closed, the working copy and its count unchanged, nothing sent", async () => {
    const w = await make(mapper());
    const page = (await w.get(EXPERT)).text;
    const shown = await press(w, page, "suggest");
    const closed = await press(w, comparisonOf(shown.text), "suggest-close");
    expect(closed.status).toBe(200);
    expect(comparisonOf(closed.text)).toBe("");
    for (const name of ["working", "changes", "template", "unmapped"]) expect(hiddenOf(closed.text, name)).toBe(hiddenOf(page, name));
    expect(writes(w)).toEqual([]);
  });
});

describe("SM3: Accept is one change, saved by Save the pipeline with the action named", () => {
  it("one change; the save sends the bindings with applied_via; a later save by hand sends none", async () => {
    const w = await make(mapper());
    const page = (await w.get(EXPERT)).text;
    const shown = await press(w, page, "suggest");
    const accepted = await press(w, comparisonOf(shown.text), "suggest-accept");
    expect(accepted.status).toBe(200);
    expect(textOf(accepted.text)).toContain("Not saved yet: 1 change");
    expect(textOf(accepted.text)).toContain("Applied the suggested mapping: 2 fields bound.");
    expect(templateOf(accepted.text).entities[0]?.properties).toEqual({ delivered_at: { field: "delivered_at", transform: "datetime" }, msisdn: { field: "contact_number", transform: "msisdn" } });
    expect(writes(w)).toEqual([]);
    const saved = await press(w, accepted.text, "save");
    expect(saved.status).toBe(303);
    const puts = w.conduit.calls.filter((c) => c.method === "PUT" && c.path === `${RECIPE}/row-template`);
    expect(puts).toHaveLength(1);
    const sent = JSON.parse(puts[0]?.body ?? "{}") as { applied_via?: string; row_template: { entities: { properties: Record<string, unknown> }[] } };
    expect(sent.applied_via).toBe("use_suggested_mapping");
    expect(sent.row_template.entities[0]?.properties["msisdn"]).toEqual({ field: "contact_number", transform: "msisdn" });
    // A later save by hand, from a fresh page, names no action.
    const again = (await w.get(`/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=map&item=delivery`)).text;
    const unbound = await press(w, again, "unbind:msisdn");
    expect((await press(w, unbound.text, "save")).status).toBe(303);
    const last = JSON.parse(w.conduit.calls.filter((c) => c.method === "PUT" && c.path === `${RECIPE}/row-template`).at(-1)?.body ?? "{}") as { applied_via?: string };
    expect(last.applied_via).toBeUndefined();
  });
});

describe("SM4: undone like any pipeline edit: Discard changes", () => {
  it("after Accept, Discard changes opens the pipeline as stored, and nothing was written", async () => {
    const w = await make(mapper());
    const page = (await w.get(EXPERT)).text;
    const accepted = await press(w, comparisonOf((await press(w, page, "suggest")).text), "suggest-accept");
    const discard = decode(/<a class="govuk-link" href="([^"]+)">Discard changes<\/a>/.exec(accepted.text)?.[1] ?? "");
    expect(discard).not.toBe("");
    const back = (await w.get(`${discard}&view=edit&mode=expert`)).text;
    expect(templateOf(back)).toEqual(TEMPLATE);
    expect(textOf(back)).toContain("No changes yet.");
    expect(writes(w)).toEqual([]);
  });
});

describe("SM5: Accept takes only the page's own token and the suggestion the page works out", () => {
  it("without the anti-forgery token: refused, nothing changed", async () => {
    const w = await make(mapper());
    const shown = await press(w, (await w.get(EXPERT)).text, "suggest");
    const { _csrf: _token, ...fields } = formOf(comparisonOf(shown.text), "suggest-accept");
    const res = await w.post("/studio/pipelines", fields, false);
    expect(res.status).toBe(403);
    expect(res.text).not.toContain('name="template"');
    expect(writes(w)).toEqual([]);
  });

  it("a suggestion other than the page's (forged, or since changed): refused in words, nothing changed", async () => {
    const w = await make(mapper());
    const page = (await w.get(EXPERT)).text;
    const shown = await press(w, page, "suggest");
    const forged = { entities: [{ ...TEMPLATE.entities[0], properties: { msisdn: { field: "notes" } } }, TEMPLATE.entities[1]], edges: TEMPLATE.edges };
    const res = await press(w, comparisonOf(shown.text), "suggest-accept", { suggested: JSON.stringify(forged) });
    expect(res.status).toBe(422);
    expect(textOf(res.text)).toContain("The suggested mapping is not the one shown, so nothing was changed. Look at it again below.");
    expect(hiddenOf(res.text, "template")).toBe(hiddenOf(page, "template"));
    expect(hiddenOf(res.text, "changes")).toBe("0");
    expect(writes(w)).toEqual([]);
  });
});

describe("SM6: a refused or failed read draws no suggestion and says no column", () => {
  it("the profile refused: one sentence, no Accept, no column named", async () => {
    const w = await make(mapper({ fail: { profile: { status: 403, body: { detail: { error: "right_required", right: "edit_pipelines" } } } } }));
    const shown = await press(w, (await w.get(EXPERT)).text, "suggest");
    const section = comparisonOf(shown.text);
    expect(textOf(section)).toContain("The suggested mapping cannot be shown to you here.");
    expect(section).not.toContain('value="suggest-accept"');
    for (const column of ["contact_number", "delivered_at", "msisdn"]) expect(section).not.toContain(column);
    expect(writes(w)).toEqual([]);
  });

  it("the profile failed: said in an alert, never an empty suggestion", async () => {
    const w = await make(mapper({ fail: { profile: { status: 500, body: { detail: "boom" } } } }));
    const shown = await press(w, (await w.get(EXPERT)).text, "suggest");
    const section = comparisonOf(shown.text);
    expect(section).toMatch(/role="alert"[^>]*>The suggested mapping could not be worked out just now\. Try again in a few minutes\./);
    expect(section).not.toContain('value="suggest-accept"');
  });

  it("the catalogue refused: no suggestion", async () => {
    const w = await make(mapper());
    w.conduit.planted.set("/v1/ingest/transforms", { status: 403, body: { detail: "Not authorised" } });
    const section = comparisonOf((await press(w, (await w.get(EXPERT)).text, "suggest")).text);
    expect(textOf(section)).toContain("The suggested mapping cannot be shown to you here.");
    expect(section).not.toContain('value="suggest-accept"');
  });
});

describe("SM7: a pipeline with no item is offered the item its suggestions fit best", () => {
  it("the Delivery Added, with its two fields; nothing chosen for the person on a match", async () => {
    const w = await make(mapper({ template: { entities: [], edges: [] } }));
    const page = (await w.get(EXPERT)).text;
    const shown = await press(w, page, "suggest");
    const items = rowsOf(comparisonOf(shown.text), "Items");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatch(/^Delivery delivery[\s\S]*None[\s\S]*Added binds delivered_at, msisdn$/);
    const accepted = await press(w, comparisonOf(shown.text), "suggest-accept");
    const added = templateOf(accepted.text).entities[0] as Record<string, unknown>;
    expect(added["type"]).toBe("Delivery");
    expect(["reference", "reference_only", "create"]).not.toContain(added["on_match"]);
  });
});

describe("SM8: the Conduit's refusal of the save is said in words", () => {
  it("a refused row-template save says the Conduit's words and saves nothing", async () => {
    const w = await make(mapper());
    const accepted = await press(w, comparisonOf((await press(w, (await w.get(EXPERT)).text, "suggest")).text), "suggest-accept");
    w.conduit.planted.set(`${RECIPE}/row-template`, { status: 422, body: { error: "recipe_rule", problems: ["item 'delivery': msisdn is not a property this item may be given"] } });
    const saved = await press(w, accepted.text, "save");
    expect(saved.status).toBe(422);
    expect(textOf(saved.text)).toContain("msisdn is not a property this item may be given");
    expect((w.me.pipelines ?? [])[0]?.["row_template"]).toEqual(TEMPLATE);
  });
});

describe("SM9: what a comparison removes is said as Removed", () => {
  it("an item and a field gone are each marked Removed in words", () => {
    const before = { entities: [{ ref: "a", type: "Delivery", properties: { msisdn: { field: "contact_number", transform: "msisdn" } } }, { ref: "b", type: "Depot", properties: {} }], edges: [{ type: "DELIVERED_TO", from: "a", to: "b" }] };
    const after = { entities: [{ ref: "a", type: "Delivery", properties: {} }], edges: [] };
    const c = compareTemplates(before, after, []);
    expect(c.items.map((r) => r.mark)).toEqual(["Changed", "Removed"]);
    expect(c.items[0]?.change).toBe("Changed: unbinds msisdn");
    expect(c.links.map((r) => r.mark)).toEqual(["Removed"]);
  });
});
