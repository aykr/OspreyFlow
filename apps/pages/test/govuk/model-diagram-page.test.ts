/**
 * The Domain model page's diagram, the changes line and Organise (0.7.5; ADR-140 Amendment 29 decision 2; the owner's additions of
 * 13 December 2026). Each check below fails if the page is wrong in the way its name says (rule 12):
 *
 *  - the changes line missing while the draft changes the model, or drawn when it changes nothing           -> DP1
 *  - the diagram not naming every entity type of the model and the draft, or the draft's not dashed          -> DP2
 *  - Organise and Back to columns by kind not a button that toggles, or not working with no script          -> DP3
 *  - Inspect not marking the changed types (and only them), or marking when nothing changed                  -> DP4
 *  - the diagram drawn from a types read that failed, as if the model were empty                             -> DP5
 *  - link types without their From and To                                                                    -> DP6
 *  - a link to itself drawn as a loop, the types with no link not one labelled group, a line over a box (UX05) -> DP7
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/model?dataset=${DATASET}`;
const ME = "alice-1";
const REV = "rev-seed";

function ext(over: Record<string, unknown>): Record<string, unknown> {
  return { name: "Thing", kind: "entity_type", on_type: null, added_in: 1, retired_in: null, pole_class: null, identifiers: [], matching: null, value_type: null, indexed: false, ...over };
}
const BERTH = ext({ name: "Berth", pole_class: "location", identifiers: ["berth_code"] });
const VESSEL = ext({ name: "Vessel", added_in: 2, pole_class: "object", identifiers: ["imo_number"] });
const MOORED = ext({ name: "MOORED_AT", kind: "link_type", added_in: 2, from_type: "Vessel", to_type: "Berth" });

/** The deployment's ontology: the core's types, a NIEM type and a FIBO type, each pack at its own version. */
const ONTOLOGY = {
  version: 4,
  entity_types: [
    { name: "Person", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: [] },
    { name: "Vehicle", pole_class: "object", channel: "jade", shape: "triangle", identifiers: [], properties: [] },
    { name: "Location", pole_class: "location", channel: "ochre", shape: "pin", identifiers: [], properties: [] },
    { name: "Incident", pole_class: "event", channel: "plum", shape: "square", identifiers: [], properties: [] },
    { name: "Offence", pole_class: "event", channel: "plum", shape: "square", identifiers: [], properties: [] },
    { name: "Account", pole_class: "object", channel: "jade", shape: "triangle", identifiers: [], properties: [] },
  ],
  edge_types: [
    { name: "VISITED", from: ["Person"], to: ["Location"], directed: true, temporal: false, system: false, basis: "direct" },
    { name: "CHARGED_WITH", from: ["Person"], to: ["Offence"], directed: true, temporal: false, system: false, basis: "direct" },
    { name: "SAME_AS", from: ["Person"], to: ["Person"], directed: false, temporal: false, system: true, basis: "probabilistic" },
  ],
  packs: { niem: 3, fibo: 2 },
  type_packs: { Offence: "niem", CHARGED_WITH: "niem", Account: "fibo" },
};

function draft(over: Partial<FakeModel> = {}): FakeModel {
  return {
    dataset_id: DATASET, version: 2, state: "draft", packs: { niem: 1 }, extensions: [BERTH, VESSEL, MOORED], reference_lists: ["Watched berths"], created_at: "2026-11-20T09:30:00Z",
    created_by: ME, made_live_at: null, made_live_by: null, reverted_from: null, revision: REV, ...over,
  };
}
const live = (): FakeModel =>
  draft({ version: 1, state: "live", packs: { niem: 1 }, extensions: [ext({ ...BERTH })], reference_lists: [], made_live_at: "2026-11-01T10:00:00Z", made_live_by: "sys-1", revision: "rev-live" });

async function make(d: FakeModel | null = draft(), ontology: unknown = ONTOLOGY): Promise<World> {
  const w = await world(person({ id: ME }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.models.set(DATASET, { live: live(), draft: d });
  if (ontology === "fails") w.conduit.planted.set("/v1/ontology", { status: 500, body: { detail: "boom" } });
  else w.conduit.planted.set("/v1/ontology", { status: 200, body: ontology });
  return w;
}

const doc = (html: string): Document => new JSDOM(html).window.document;
const names = (html: string): string[] => Array.from(doc(html).querySelectorAll(".model-diagram__node text")).map((t) => (t.textContent ?? "").trim());
const section = (html: string): Element | null => doc(html).getElementById("model-diagram");
const x = (html: string, name: string): number =>
  Number(
    Array.from(doc(html).querySelectorAll(".model-diagram__node"))
      .find((g) => textOf(g.querySelector("text")?.innerHTML ?? "").startsWith(name))
      ?.querySelector("rect.model-diagram__box")
      ?.getAttribute("x"),
  );

describe("the Domain model page's diagram", () => {
  it("DP1: while the draft changes the model a line under the actions names the changes and offers Inspect; with nothing changed there is none", async () => {
    const w = await make();
    const html = (await w.get(PATH)).text;
    const line = doc(html).querySelector(".studio-model-changes");
    expect(textOf(line?.querySelector("p")?.innerHTML ?? "")).toBe("Your draft changes the model: Vessel, MOORED_AT.");
    expect(textOf(line?.querySelector("button")?.innerHTML ?? "")).toBe("Inspect the changes in the diagram");
    // Under the actions: after them in the page, before the panels.
    expect(html.indexOf("studio-model-actions")).toBeLessThan(html.indexOf("studio-model-changes"));
    expect(html.indexOf("studio-model-changes")).toBeLessThan(html.indexOf("studio-model-panels"));
    const same = await make(draft({ extensions: [ext({ ...BERTH })], reference_lists: [] }));
    // Hand-off 009: the control is always drawn, but the line names no change when there is none.
    const unchanged = (...pages: string[]): void => pages.forEach((h) => expect(textOf(doc(h).querySelector(".studio-model-changes p")?.innerHTML ?? "")).toBe("No draft is open, or it changes nothing yet."));
    unchanged((await same.get(PATH)).text);
    const none = await make(null);
    unchanged((await none.get(PATH)).text);
  });

  it("DP2: the diagram names every entity type of the model and the draft, the draft's new ones dashed and said in words", async () => {
    const w = await make();
    const html = (await w.get(PATH)).text;
    expect(names(html).sort()).toEqual(["Berth", "Incident", "Location", "Offence", "Person", "Vehicle", "Vessel (draft)"].sort());
    const d = doc(html);
    expect(Array.from(d.querySelectorAll(".model-diagram__node.is-draft text")).map((t) => (t.textContent ?? "").trim()).sort()).toEqual(["Vessel (draft)"]);
    // The links: the core's by their From and To types, the draft's own dashed.
    const labels = Array.from(d.querySelectorAll(".model-diagram__label")).map((t) => (t.textContent ?? "").trim()).sort();
    expect(labels).toEqual(["CHARGED_WITH", "MOORED_AT", "VISITED"]);
    expect(d.querySelectorAll(".model-diagram__link.is-draft")).toHaveLength(1);
    expect(section(html)?.getAttribute("aria-labelledby")).toBe("model-diagram-heading");
    expect(d.querySelector("svg.model-diagram")?.getAttribute("aria-label")).toBe("The domain model as a diagram: 7 entity types and 3 link types");
  });

  it("DP3: Organise is a button of a GET form that toggles to Back to columns by kind; each is the page again, and neither needs a script", async () => {
    const w = await make();
    const plain = (await w.get(PATH)).text;
    const form = doc(plain).querySelector("#model-diagram form");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.querySelector("button")?.textContent?.trim()).toBe("Organise");
    expect(form?.querySelector("button")?.getAttribute("aria-pressed")).toBe("false");
    expect(textOf(section(plain)?.innerHTML ?? "")).toContain("Columns by kind: Object, Person, Location, Event.");
    expect(Array.from(doc(plain).querySelectorAll(".model-diagram__column")).map((t) => t.textContent)).toEqual(["OBJECT", "PERSON", "LOCATION", "EVENT"]);
    // Pressing it: the form's own fields are the address.
    expect(doc(plain).querySelector("#model-diagram form input[name='organise']")?.getAttribute("value")).toBe("1");
    expect(doc(plain).querySelector("#model-diagram form input[name='dataset']")?.getAttribute("value")).toBe(DATASET);
    expect(form?.getAttribute("action")).toBe("/studio/model#model-diagram");
    const organised = (await w.get(`${PATH}&organise=1`)).text;
    const back = doc(organised).querySelector("#model-diagram form button");
    expect(back?.textContent?.trim()).toBe("Back to columns by kind");
    expect(back?.getAttribute("aria-pressed")).toBe("true");
    expect(doc(organised).querySelector("#model-diagram form input[name='organise']")?.getAttribute("value")).toBe("0");
    expect(textOf(section(organised)?.innerHTML ?? "")).toContain("Organised: placed to keep linked types close and lines from crossing.");
    expect(doc(organised).querySelectorAll(".model-diagram__column")).toHaveLength(0);
    // The same types, in another arrangement.
    expect(names(organised).sort()).toEqual(names(plain).sort());
    expect(plain).not.toMatch(/<script(?![^>]*(?:application\/json|src=))/);
    // Organised, the most-linked type (Person: two links) is in the first layer, at the left, and what it links to are further right.
    expect(x(organised, "Person")).toBe(30);
    expect(x(organised, "Offence")).toBeGreaterThan(x(organised, "Person"));
    expect(x(organised, "Location")).toBeGreaterThan(x(organised, "Person"));
  });

  it("DP4: Inspect marks the draft's changed types, and only those; with nothing changed it marks nothing", async () => {
    const w = await make();
    const plain = (await w.get(PATH)).text;
    expect(doc(plain).querySelectorAll(".model-diagram__mark")).toHaveLength(0);
    expect(section(plain)?.hasAttribute("data-inspect")).toBe(false);
    const inspected = (await w.get(`${PATH}&inspect=1`)).text;
    expect(section(inspected)?.hasAttribute("data-inspect")).toBe(true);
    const marked = Array.from(doc(inspected).querySelectorAll(".model-diagram__node"))
      .filter((g) => g.querySelector(".model-diagram__mark"))
      .map((g) => textOf(g.querySelector("text")?.innerHTML ?? ""));
    expect(marked.sort()).toEqual(["Vessel (draft)"]);
    expect(textOf(section(inspected)?.innerHTML ?? "")).toContain("the draft's changes are dashed and marked in yellow");
    const same = await make(draft({ extensions: [ext({ ...BERTH })], reference_lists: [] }));
    expect(doc((await same.get(`${PATH}&inspect=1`)).text).querySelectorAll(".model-diagram__mark")).toHaveLength(0);
  });

  it("DP5: a types read that failed is said and no empty model is drawn; a model the person may not read has no diagram", async () => {
    const w = await make(draft(), "fails");
    const html = (await w.get(PATH)).text;
    expect(textOf(section(html)?.innerHTML ?? "")).toContain("The diagram could not be drawn: the types could not be read just now.");
    expect(names(html)).toEqual([]);
    const refused = await make();
    refused.conduit.planted.set(`/v1/datasets/${DATASET}/model`, { status: 403, body: { detail: "no" } });
    const res = await refused.get(PATH);
    expect(res.status).toBe(403);
    expect(res.text).not.toContain("model-diagram");
  });

  it("DP7 (UX-3, 0.7.6 UX05): a link to itself is a named row in its type's box, no loop; the types with no link are one labelled group; the boxes are drawn over the lines", async () => {
    const w = await make(null, {
      version: 1, packs: {}, type_packs: {},
      entity_types: [
        { name: "Person", pole_class: "person", channel: "indigo", shape: "circle", identifiers: [], properties: [] },
        { name: "Location", pole_class: "location", channel: "ochre", shape: "pin", identifiers: [], properties: [] },
        { name: "Alert", pole_class: "event", channel: "plum", shape: "square", identifiers: [], properties: [] },
        { name: "SimCard", pole_class: "object", channel: "jade", shape: "triangle", identifiers: [], properties: [] },
      ],
      edge_types: [
        { name: "VISITED", from: ["Person"], to: ["Location"], directed: true, temporal: false, system: false, basis: "direct" },
        { name: "KNOWS", from: ["Person"], to: ["Person"], directed: true, temporal: false, system: false, basis: "direct" },
      ],
    });
    for (const at of [PATH, `${PATH}&organise=1`]) {
      const html = (await w.get(at)).text;
      const d = doc(html);
      const svg = d.querySelector("svg.model-diagram") as Element;
      // No loop: no path is a link, and the link to itself is a row, its name in words, inside Person's box.
      expect(svg.querySelectorAll("path.model-diagram__link")).toHaveLength(0);
      const rows = Array.from(svg.querySelectorAll(".model-diagram__self"));
      expect(rows.map((r) => (r.querySelector("text")?.textContent ?? "").trim())).toEqual(["KNOWS"]);
      const person = Array.from(svg.querySelectorAll(".model-diagram__node")).find((g) => (g.querySelector("text")?.textContent ?? "").trim() === "Person");
      const box = person?.querySelector("rect.model-diagram__box");
      const [bx, by, bw, bh] = ["x", "y", "width", "height"].map((a) => Number(box?.getAttribute(a)));
      const rx = Number(rows[0]?.querySelector("text")?.getAttribute("x"));
      const ry = Number(rows[0]?.querySelector("text")?.getAttribute("y"));
      expect(rx > (bx as number) && rx < (bx as number) + (bw as number) && ry > (by as number) + 34 && ry <= (by as number) + (bh as number), "the row is in the box, under the name").toBe(true);
      // The group: its heading, and the types with no link in it (Alert, SimCard, and the live version's own Berth), nothing else.
      const group = svg.querySelector(".model-diagram__group");
      expect(textOf(group?.querySelector("text")?.innerHTML ?? "")).toBe("Not linked to anything yet");
      const frame = group?.querySelector("rect");
      const gy = Number(frame?.getAttribute("y"));
      const inGroup = Array.from(svg.querySelectorAll(".model-diagram__node")).filter((g) => Number(g.querySelector("rect.model-diagram__box")?.getAttribute("y")) > gy);
      expect(inGroup.map((g) => (g.querySelector("text")?.textContent ?? "").trim()).sort()).toEqual(["Alert", "Berth", "SimCard"]);
      // Every box after every line in the drawing (the box hides a line under it, so no line runs across a row or a name).
      const order = Array.from(svg.querySelectorAll(".model-diagram__link, .model-diagram__node"));
      const lastLine = order.map((el) => el.classList.contains("model-diagram__link")).lastIndexOf(true);
      const firstNode = order.findIndex((el) => el.classList.contains("model-diagram__node"));
      expect(lastLine).toBeLessThan(firstNode);
      // The hint line says what the rows are, once; the list still names the link to itself.
      expect(textOf(section(html)?.querySelector(".app-hint")?.innerHTML ?? "")).toContain("A type's links to itself are listed in its box.");
      expect(textOf(d.querySelector(".studio-model-diagram__list")?.innerHTML ?? "")).toContain("KNOWS (a link from the type to itself)");
    }
  });

  it("DP6: the link types are a table with the entity types each runs From and To; the model's own with theirs", async () => {
    const w = await make();
    const rows = Array.from(doc((await w.get(PATH)).text).querySelectorAll(".studio-model-links tbody tr")).map((tr) => Array.from(tr.children).map((c) => textOf(c.innerHTML)));
    // Hand-off 079: the draft's holder has a fourth column, Remove on the link type the draft adds (`model-remove-type.test.ts`).
    expect(rows).toEqual([
      ["CHARGED_WITH", "Person", "Offence", ""],
      ["MOORED_AT (new in draft)", "Vessel", "Berth", "Remove MOORED_AT"],
      ["VISITED", "Person", "Location", ""],
    ]);
  });
});
