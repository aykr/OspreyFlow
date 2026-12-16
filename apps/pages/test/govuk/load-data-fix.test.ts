/**
 * Hand-off 002 (the owner's look at `sweep`, 13 December 2026): the Load data fixes that are the server's.
 *
 *  - Load data opening on a dataset the person did not choose: the last one they used, else the demo's Prison Intelligence Dataset where
 *    the unit has it, else the first; never the alphabetically first                                          -> LF1, LF2
 *  - the Domain model page's heading said twice ("Domain model" over "Domain model for ‹dataset›")             -> LF3
 *  - a merged link's names (the picture says "DEPICTS ×3") reachable by keyboard: one visible "Links as a list"
 *    under the diagram, a details element with every pair and its links, and one stop for the page       -> LF4
 * Each is shown red first (rule 15): the planted fault is the page as the route draws it with one thing changed.
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { DATASET, DATASET_NAME, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(...args: Parameters<typeof world>): Promise<World> {
  const w = await world(args[0], args[1], { tree: "govuk", ...(args[2] ?? {}) });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PID = { id: "prison-intelligence", name: "Prison Intelligence Dataset (synthetic demo)" };
const GAZETTEER = { id: "gazetteer-osm-berkshire", name: "Gazetteer: OpenStreetMap (berkshire)" };
const doc = (html: string): Document => new JSDOM(html).window.document;
const barName = (html: string): string => textOf(doc(html).querySelector(".app-dataset-bar__one")?.innerHTML ?? "");

describe("Load data's fixes (hand-off 002)", () => {
  it("LF1: with no dataset chosen and none used before, Load data opens on the demo's Prison Intelligence Dataset, not the first of the list", async () => {
    // The list as the Conduit gives it: the gazetteer first, the prison dataset after it.
    const w = await make(person({ cases: [], unitDatasets: [GAZETTEER, { id: DATASET, name: DATASET_NAME }, PID] }));
    const bare = await w.get("/studio/model");
    expect(barName(bare.text)).toContain(PID.name);
    expect(barName(bare.text)).not.toContain(GAZETTEER.name);
  });

  it("LF2: without the demo's dataset in the unit the first opens, and a dataset named in the address is the one that opens", async () => {
    const w = await make(person({ cases: [], unitDatasets: [GAZETTEER, { id: DATASET, name: DATASET_NAME }] }));
    expect(barName((await w.get("/studio/model")).text)).toContain(GAZETTEER.name);
    const withPid = await make(person({ cases: [], unitDatasets: [GAZETTEER, PID] }));
    expect(barName((await withPid.get("/studio/model?dataset=" + GAZETTEER.id)).text)).toContain(GAZETTEER.name);
  });

  it("LF3: the Domain model page has one heading for itself, 'Domain model for ‹dataset›', as its h1", async () => {
    const w = await make(person({ cases: [], unitDatasets: [{ id: DATASET, name: DATASET_NAME }] }));
    const html = (await w.get("/studio/model?dataset=" + DATASET)).text;
    const heads = [...doc(html).querySelectorAll("main h1, main h2")].map((h) => h.tagName.toLowerCase() + ": " + textOf(h.innerHTML));
    expect(heads.filter((h) => /Domain model/.test(h))).toEqual(["h1: Domain model for " + DATASET_NAME]);
    expect(doc(html).querySelectorAll("main h1")).toHaveLength(1);
  });

  it("LF4: under the diagram there is one 'Links as a list' (a details element): each pair of types with every link name, and no label is a stop of its own", async () => {
    const w = await make(person({ cases: [], unitDatasets: [{ id: DATASET, name: DATASET_NAME }] }));
    // The deployment's ontology with links, two of them between one pair of types, as the prison model has (planted at the route the page reads).
    const ent = (name: string, pole: string) => ({ name, pole_class: pole, channel: "indigo", shape: "circle", identifiers: [], properties: [] });
    const link = (name: string, from: string, to: string) => ({ name, from: [from], to: [to], directed: true, temporal: false, system: false, basis: "direct" });
    w.conduit.planted.set("/v1/ontology", {
      status: 200,
      body: { version: 1, entity_types: [ent("Person", "person"), ent("Location", "location")], packs: {}, type_packs: {},
        edge_types: [link("VISITED", "Person", "Location"), link("LIVES_AT", "Person", "Location"), link("KNOWS", "Person", "Person")] },
    });
    const html = (await w.get("/studio/model?dataset=" + DATASET)).text;
    const d = doc(html);
    const lists = [...d.querySelectorAll("#model-diagram details")].filter((x) => /Links as a list/.test(x.querySelector("summary")?.textContent ?? ""));
    expect(lists).toHaveLength(1);
    const items = [...(lists[0] as Element).querySelectorAll("li")].map((li) => textOf(li.innerHTML));
    const drawn = [...d.querySelectorAll("#model-diagram-svg .model-diagram__label")].length;
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeGreaterThanOrEqual(drawn > 0 ? 1 : 0);
    // Every line the picture draws is named in the list, by its whole text (the hover title).
    const titles = [...d.querySelectorAll("#model-diagram-svg title")].map((t) => textOf(t.innerHTML)).filter((t) => t.length > 0);
    for (const t of titles) expect(items.some((i) => i.includes(t))).toBe(true);
    expect(d.querySelectorAll("#model-diagram-svg [tabindex]")).toHaveLength(0);
  });

  it("LF5: with no draft open the page still draws 'Inspect the changes in the diagram', a real button that goes to the diagram and says there is nothing to mark (hand-off 009)", async () => {
    const w = await make(person({ cases: [], unitDatasets: [{ id: DATASET, name: DATASET_NAME }] }));
    const html = (await w.get("/studio/model?dataset=" + DATASET)).text;
    const d = doc(html);
    const buttons = [...d.querySelectorAll("button")].filter((b) => /Inspect the changes in the diagram/.test(b.textContent ?? ""));
    expect(buttons, "the control is drawn once").toHaveLength(1);
    expect(buttons[0]?.hasAttribute("disabled")).toBe(false);
    const asked = (await w.get("/studio/model?dataset=" + DATASET + "&inspect=1")).text;
    expect(textOf(doc(asked).querySelector("#model-diagram")?.innerHTML ?? "")).toContain("no changes in the draft to mark");
  });
});
