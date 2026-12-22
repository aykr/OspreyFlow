/**
 * izi 074 (p44; the owner, to the frozen v9 prototype's Domain model screen): each types box draws v9's one-line add ("New entity type",
 * "Sits under", Add; "New link type", "From", "To", Add) and the entity box folds its full form (class, identifiers, matching) behind
 * its "Add an entity type" summary, a details element that works with scripts off, closed at rest and open when a post gave an error.
 * "Built on:" is v9's row of tick boxes (the core checked and disabled, then the packs) with its Save, in place of the Starting point box.
 *
 * Which test fails if it is broken (rule 12): the full form drawn open at rest, or not folded in a details -> FD1; the form not
 * open after an error -> FD2; the one-line add missing or not posting a type with a name and a class -> FD3; the link line missing
 * or not posting -> FD4; "Built on" not one row of tick boxes with the core checked and disabled, or still a box -> FD5; someone
 * not the holder offered the row or the adds -> FD6.
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { worldPage } from "../support/worldPage.js";
import { checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/model?dataset=${DATASET}`;
const ME = "alice-1";
const REV = "rev-seed";
const ext = (over: Record<string, unknown>): Record<string, unknown> => ({ name: "Thing", kind: "entity_type", on_type: null, added_in: 1, retired_in: null, pole_class: null, identifiers: [], matching: null, value_type: null, indexed: false, ...over });
const VESSEL = ext({ name: "Vessel", added_in: 2, pole_class: "object", identifiers: ["imo_number"] });
const ONTOLOGY = {
  version: 4,
  entity_types: ["Person", "Location"].map((name) => ({ name, pole_class: name.toLowerCase(), channel: "indigo", shape: "circle", identifiers: [], properties: [] })),
  edge_types: [],
  packs: { niem: 3, fibo: 2 },
  type_packs: {},
};
const draft = (): FakeModel => ({ dataset_id: DATASET, version: 2, state: "draft", packs: { niem: 1 }, extensions: [VESSEL], reference_lists: [], created_at: "2026-11-20T09:30:00Z", created_by: ME, made_live_at: null, made_live_by: null, reverted_from: null, revision: REV }) as FakeModel;
const live = (): FakeModel => ({ ...draft(), version: 1, state: "live", extensions: [], made_live_at: "2026-11-01T10:00:00Z", made_live_by: "sys-1", revision: "rev-live" }) as FakeModel;

async function make(id = ME): Promise<World> {
  const w = await world(person({ id }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.models.set(DATASET, { live: live(), draft: draft() });
  w.conduit.planted.set("/v1/ontology", { status: 200, body: ONTOLOGY });
  return w;
}
const doc = (html: string): Document => new JSDOM(html).window.document;
const box = (d: Document, name: string): Element | undefined => Array.from(d.querySelectorAll(".studio-model-panels > section")).find((s) => textOf(s.querySelector("h2")?.innerHTML ?? "") === name);
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path === `/v1/datasets/${DATASET}/model/draft`);

describe("the Domain model's one-line adds, folded full form and Built on row (izi 074, p44)", () => {
  it("FD1: Entity types has v9's line (New entity type, Sits under, Add) and its full form folded in a details closed at rest", async () => {
    const w = await make();
    const entity = box(doc((await w.get(PATH)).text), "Entity types");
    const labels = Array.from(entity?.querySelectorAll("label") ?? []).map((l) => textOf(l.innerHTML));
    expect(labels).toContain("New entity type");
    expect(labels).toContain("Sits under");
    const details = entity?.querySelector("details");
    expect(details).not.toBeNull();
    expect(details?.hasAttribute("open")).toBe(false);
    expect(textOf(details?.querySelector("summary")?.innerHTML ?? "")).toBe("Add an entity type");
    expect(details?.querySelector("input[name='identifiers']")).not.toBeNull();
    expect(details?.querySelector("input[name='match_on']")).not.toBeNull();
    // The full form is only inside the fold: nothing of it drawn outside it.
    const outside = Array.from(entity?.querySelectorAll("input[name='identifiers'], input[name='match_on']") ?? []).filter((e) => !details?.contains(e));
    expect(outside).toHaveLength(0);
  });

  it("FD2: after a post with an error the full form is open, so the error is seen", async () => {
    const w = await make();
    const res = await w.post("/studio/model", { dataset: DATASET, action: "add-entity-type", type_name: "", pole_class: "", expected_version: "2", expected_revision: REV });
    expect(res.status).toBe(422);
    const details = box(doc(res.text), "Entity types")?.querySelector("details");
    expect(details?.hasAttribute("open")).toBe(true);
    expect(textOf(details?.innerHTML ?? "")).toContain("Enter the name of the entity type");
  });

  it("FD3: the one-line add, with scripts off, adds a type from a name and a class", async () => {
    const w = await make();
    const page = await worldPage(w, PATH);
    const after = await submit(page, { button: "Add entity type" }, { type_name: "Contraband", pole_class: "object" });
    expect(after.status).toBe(200);
    const sent = JSON.parse(puts(w)[0]?.body ?? "{}");
    expect(sent.extensions).toContainEqual(expect.objectContaining({ name: "Contraband", kind: "entity_type", pole_class: "object", identifiers: [], matching: null }));
  });

  it("FD4: Link types has v9's line (New link type, From, To, Add) and it posts", async () => {
    const w = await make();
    const page = await worldPage(w, PATH);
    const link = box(doc(page.html), "Link types");
    expect(Array.from(link?.querySelectorAll("label") ?? []).map((l) => textOf(l.innerHTML))).toEqual(expect.arrayContaining(["New link type", "From", "To"]));
    expect(link?.querySelectorAll("select")).toHaveLength(2);
    const after = await submit(page, { button: "Add link type" }, { link_name: "Paid", from_type: "Person", to_type: "Vessel" });
    expect(after.status).toBe(200);
    expect(JSON.parse(puts(w)[0]?.body ?? "{}").extensions).toContainEqual(expect.objectContaining({ name: "PAID", kind: "link_type", from_type: "Person", to_type: "Vessel" }));
  });

  it("FD5: Built on is one form drawn as a row: the core checked and disabled, then the packs, then Save; no Starting point box", async () => {
    const w = await make();
    const d = doc((await w.get(PATH)).text);
    expect(Array.from(d.querySelectorAll("section.studio-model-box > h2")).map((h) => textOf(h.innerHTML))).not.toContain("Starting point");
    const form = d.querySelector("form.studio-model-built-on");
    expect(form).not.toBeNull();
    expect(textOf(form?.innerHTML ?? "")).toMatch(/^Built on:/);
    const boxes = Array.from(form?.querySelectorAll<HTMLInputElement>("input[type='checkbox']") ?? []);
    expect(boxes.map((b) => [b.value, b.checked, b.disabled])).toEqual([["core", true, true], ["fibo", false, false], ["niem", true, false], ["stix", false, false]]);
    expect(textOf(form?.innerHTML ?? "")).toContain("Core, always on");
    expect(textOf(form?.innerHTML ?? "")).toContain("Packs add types. They never remove or rename a core type.");
    expect(form?.querySelector("button")?.textContent?.trim()).toBe("Save the starting point");
    expect(new Set(boxes.map((b) => b.closest(".studio-model-built-on__row"))).size).toBe(1);
    await checkPage(await worldPage(w, PATH));
  });

  it("FD6: someone who is not the draft's holder sees Built on in words, and no add", async () => {
    const w = await make("bob-2");
    const d = doc((await w.get(PATH)).text);
    expect(d.querySelector("form.studio-model-built-on")).toBeNull();
    expect(textOf(d.querySelector("main")?.innerHTML ?? "")).toContain("Built on: ");
    expect(box(d, "Entity types")?.querySelector("form, details")).toBeNull();
    expect(box(d, "Link types")?.querySelector("form, details")).toBeNull();
  });
});
