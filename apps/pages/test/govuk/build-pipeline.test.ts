/**
 * Step 3 of Load data's guide, *Build the next pipeline for me* (hand-off 020; ADR-140 Amendment 23a; scenario LG10 to LG20):
 *
 *   POST /studio/step-guide   step=map   one source's pipeline, made from the suggested mapping and tested, never loaded
 *
 * Which test fails if the invariant is broken (rule 12; the amendment's own list):
 *  - the button applies a suggestion below the profile's own 0.6 (planted at 0.59)                          -> BP4
 *  - the action writes for two sources                                                                       -> BP3
 *  - the save names no action, or the person does not hold the bindings (the bearer is theirs)               -> BP2
 *  - the action runs Load or Deploy                                                                          -> BP2
 *  - a person without the rights presses it (403, nothing written)                                           -> BP5
 *  - a dataset whose sources all hold a pipeline (409, nothing written)                                      -> BP6
 *  - nothing suggested: no draft made for nothing                                                            -> BP7
 *  - another page or route offers a batch apply of suggestions                                               -> BP9
 * Each case posts a real form of the page the service drew, as a browser would, against `buildConduit` (the editor's fake, refusing what
 * the real routes refuse). The data is synthetic (rule 9).
 */
import { afterEach, describe, expect, it } from "vitest";

import { HANDLING, LEGAL_BASIS, buildConduit, sourceRow } from "../support/buildPipelineConduit.js";
import { editor, supplierOrders } from "../support/pipelineEditorConduit.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import type { Person } from "../support/fakeConduit.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const MAP = `/studio/dataset-map?dataset=${DATASET}`;
const GUIDE_MAP = "Step 3 and step 5. The dataset map: sources on the left, the domain model on the right. Pipelines fill the middle as you build them. Select anything to see its detail on the right.";
const BUTTON = "Build the next pipeline for me";

const deliveries = (over: Record<string, unknown> = {}) => sourceRow("src-deliveries", "Deliveries", "deliveries.csv", { dataset_id: DATASET, ...over });
const unrecognised = () => sourceRow("src-unrecognised", "Unrecognised", "unrecognised.csv", { dataset_id: DATASET });
const under = () => sourceRow("src-under", "Just under", "under.csv", { dataset_id: DATASET });

/** A fresh dataset: the sources given, and no pipeline at all (never the demo's). */
async function make(sources: Record<string, unknown>[], over: Partial<Person> = {}): Promise<World> {
  const me = editor({ pipelines: [], sources, ...over });
  const w = await world(me, [], { tree: "govuk", conduit: buildConduit });
  open.push(w);
  return w;
}

const guideOf = (html: string): string => /<section class="app-step-guide"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const writes = (w: World) => w.conduit.calls.filter((c) => ["POST", "PUT", "DELETE"].includes(c.method));
const press = (w: World, fields: Record<string, string> = {}, csrf?: string | false) => w.post("/studio/step-guide", { dataset: DATASET, step: "map", ...fields }, csrf);
const bodyOf = (c: { body: string }): Record<string, unknown> => JSON.parse(c.body) as Record<string, unknown>;

describe("Load data's step 3, Build the next pipeline for me", () => {
  it("BP1: a holder of the rights is offered the button on the dataset map; anyone else sees the sentence alone", async () => {
    const w = await make([deliveries()]);
    const html = guideOf((await w.get(MAP)).text);
    expect(textOf(html)).toContain(GUIDE_MAP);
    expect(textOf(html)).toContain(BUTTON);
    expect(html).toMatch(/<form method="post" action="\/studio\/step-guide"/);
    expect(html).toContain('<input type="hidden" name="step" value="map">');
    expect(html).toMatch(/<input type="hidden" name="_csrf" value="[^"]+">/);
    expect(html).not.toContain("<script");
    // No test right: no button. No pipeline right: no button.
    for (const rights of [["edit_pipelines", "add_ingest_files"], ["verify_pipelines", "add_ingest_files"]]) {
      const other = await make([deliveries()], { rights });
      const seen = guideOf((await other.get(MAP)).text);
      expect(textOf(seen)).toContain(GUIDE_MAP);
      expect(seen).not.toContain("<form");
      expect(textOf(seen)).not.toContain(BUTTON);
    }
  });

  it("BP2: one source's pipeline is made from the suggestions as the person, tested, never loaded or deployed, and the page says so", async () => {
    const w = await make([deliveries()]);
    const res = await press(w);
    expect(res.status).toBe(303);
    const made = writes(w);
    expect(made.map((c) => [c.method, c.path.replace(/r-built-\d+/, "R")])).toEqual([
      ["POST", `/v1/datasets/${DATASET}/ingest/recipes`],
      ["PUT", `/v1/datasets/${DATASET}/ingest/recipes/R/row-template`],
      ["POST", `/v1/datasets/${DATASET}/ingest/recipes/R/verify`],
    ]);
    // As the person: their bearer on every write.
    expect(made.every((c) => c.headers["authorization"] === `Bearer ${w.me.token}`)).toBe(true);
    // The pipeline is the source's own, with its marking and legal basis: nothing chosen for the person.
    expect(bodyOf(made[0] as { body: string })).toEqual({ label: "Deliveries", connector_profile: "csv", source_location: "deliveries.csv", handling: HANDLING, legal_basis: LEGAL_BASIS });
    // The bindings are exactly the suggestions at or above 0.6, each through its adapter, and the save names the action.
    const saved = bodyOf(made[1] as { body: string }) as { row_template: { entities: { type: string; pole_class: string; properties: Record<string, unknown> }[]; edges: unknown[] }; applied_via: string };
    expect(saved.applied_via).toBe("build_next_pipeline");
    expect(saved.row_template.entities).toHaveLength(1);
    expect(saved.row_template.entities[0]?.type).toBe("Delivery");
    expect(saved.row_template.entities[0]?.properties).toEqual({
      delivered_at: { field: "delivered_at", transform: "datetime" },
      msisdn: { field: "contact_number", transform: "msisdn" },
    });
    expect(saved.row_template.edges).toEqual([]);
    // Test, never Load or Deploy.
    expect(w.conduit.calls.some((c) => /\/(publish|run)$/.test(c.path))).toBe(false);
    // The person lands on the pipeline's page, which says what was done, once, and lists each binding as suggested and applied by them.
    const where = res.headers["location"] as string;
    expect(where).toMatch(new RegExp("^/studio/pipelines\\?dataset=" + DATASET + "&pipeline=r-built-\\d+$"));
    const page = textOf((await w.get(where)).text);
    expect(page).toContain("tested, not loaded");
    expect(page).toContain("Suggested, applied by you");
    expect(page).toContain("delivered_at");
    expect(page).toContain("contact_number");
    expect(textOf((await w.get(where)).text)).not.toContain("Suggested, applied by you");
  });

  it("BP3: one source a press: with two sources waiting, only the first gets a pipeline", async () => {
    const w = await make([deliveries(), sourceRow("src-suppliers", "Suppliers", "suppliers.csv", { dataset_id: DATASET })]);
    await press(w);
    expect(writes(w).filter((c) => c.method === "POST" && c.path.endsWith("/ingest/recipes"))).toHaveLength(1);
    expect(writes(w).some((c) => c.body.includes("suppliers.csv"))).toBe(false);
  });

  it("BP4: a suggestion below the profile's own threshold is never applied (0.59 left out, 0.6 applied)", async () => {
    const w = await make([under()]);
    const res = await press(w);
    expect(res.status).toBe(303);
    const saved = bodyOf(writes(w).find((c) => c.method === "PUT") as { body: string }) as { row_template: { entities: { properties: Record<string, unknown> }[] } };
    expect(saved.row_template.entities[0]?.properties).toEqual({ delivered_at: { field: "delivered_at", transform: "datetime" } });
  });

  it("BP5: a person without the rights is refused 403 and nothing is read or written for them", async () => {
    for (const rights of [["edit_pipelines", "add_ingest_files"], ["verify_pipelines", "add_ingest_files"]]) {
      const w = await make([deliveries()], { rights });
      const res = await press(w);
      expect(res.status).toBe(403);
      expect(writes(w)).toEqual([]);
    }
  });

  it("BP6: when every source already has a pipeline the route says so (409) and writes nothing; the guide says Done", async () => {
    const w = await make([deliveries()], { pipelines: [supplierOrders({ source_location: "deliveries.csv" })] });
    const html = guideOf((await w.get(MAP)).text);
    expect(textOf(html)).toContain("Done");
    expect(html).not.toContain("<form");
    const res = await press(w);
    expect(res.status).toBe(409);
    expect(writes(w)).toEqual([]);
  });

  it("BP7: nothing suggested for a source: no pipeline is made for nothing (409), and the person is told to map it themselves", async () => {
    const w = await make([unrecognised()]);
    const res = await press(w);
    expect(res.status).toBe(409);
    expect(writes(w)).toEqual([]);
    expect(textOf(res.text)).toContain("map it yourself");
  });

  it("BP8: a post without its token is refused, a dataset that is not the person's writes nothing, and any other step is not understood", async () => {
    const w = await make([deliveries()]);
    expect((await press(w, {}, false)).status).toBe(403);
    expect((await press(w, { dataset: "not-mine" })).status).toBe(404);
    expect((await press(w, { step: "everything" })).status).toBe(400);
    expect(writes(w)).toEqual([]);
  });

  it("BP9: no other page or route applies suggestions in a batch: the one form that does is the guide's, one per page", async () => {
    const w = await make([deliveries()]);
    const page = (await w.get(MAP)).text;
    expect(page.match(/name="step" value="map"/g)).toHaveLength(1);
    const pipe = await press(w);
    const where = pipe.headers["location"] as string;
    const editor = (await w.get(`${where}&view=map&item=${encodeURIComponent("delivery")}`)).text;
    expect(editor).not.toContain("/studio/step-guide");
    expect(textOf(editor).toLowerCase()).not.toContain("accept all");
  });

  it("BP10: a refused mapping save says what was made and what was not: the draft exists, its mapping does not, and nothing is tested", async () => {
    // A source whose marking is missing makes a draft that is not ready to map: the real Conduit refuses the save as this fake does.
    const w = await make([deliveries({ handling: {}, legal_basis: null })]);
    const res = await press(w);
    expect(res.status).toBe(409);
    expect(textOf(res.text)).toContain("was made but its mapping was not saved");
    expect(writes(w).some((c) => c.path.endsWith("/verify"))).toBe(false);
  });
});
