/**
 * Removing an entity type or a link type from the draft on the Domain model page (hand-off 079; the owner's p44 of 20 December 2026).
 * A Remove action on each type the draft adds (one already live is retired, never removed: ADR-140 decision 4), shown only where Add is
 * shown (the draft's holder) and hidden elsewhere; a confirm step that says what depends on the type (the dataset's pipelines that
 * write it, as the registry gives them to the person, and the draft's link types that use it) and offers no Remove while anything
 * does; the removal sent as the draft saved without the type, with the version and revision the copy was read at; the Conduit's
 * refusal drawn with its reasons. Plain links and forms: complete with no script. v9 draws no remove action: its words are additions.
 *
 * Which test fails if it is broken (rule 12):
 *  - Remove offered on a live or core type, or not on a type the draft adds                       -> RT1
 *  - Remove shown to someone who does not hold the draft, or with no draft                         -> RT2
 *  - the confirm step sending anything, or missing its words, fields or button                     -> RT3
 *  - the confirm step not naming a dependant, or offering Remove while one depends on the type     -> RT4
 *  - the type not removed from what is sent, or the rest of the draft dropped                       -> RT5
 *  - the Conduit's refusal lost, or drawn without its reasons                                       -> RT6
 *  - the action or its confirm needing a script                                                     -> RT7
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";
import { worldPage } from "../support/worldPage.js";
import { announced, checkPage } from "../kit/pageRules.js";
import { follow, submit } from "../kit/scriptsOff.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PATH = `/studio/model?dataset=${DATASET}`;
const ME = "alice-1";
const REV = "rev-seed";

function ext(over: Record<string, unknown>): Record<string, unknown> {
  return { name: "Thing", kind: "entity_type", on_type: null, added_in: 2, retired_in: null, pole_class: null, identifiers: [], matching: null, value_type: null, indexed: false, ...over };
}
/** Live since version 1. */
const BERTH = ext({ name: "Berth", added_in: 1, pole_class: "location" });
/** New in the draft. */
const DRONE = ext({ name: "Drone", pole_class: "object" });
const CRATE = ext({ name: "Crate", pole_class: "object" });
const FLOWN = ext({ name: "FLOWN_BY", kind: "link_type", from_type: "Drone", to_type: "Person" });

function draft(over: Partial<FakeModel> = {}): FakeModel {
  return {
    dataset_id: DATASET, version: 2, state: "draft", packs: {}, extensions: [BERTH, DRONE, CRATE, FLOWN], reference_lists: [], created_at: "2026-11-20T09:30:00Z",
    created_by: ME, made_live_at: null, made_live_by: null, reverted_from: null, revision: REV, ...over,
  };
}
const live = (): FakeModel => draft({ version: 1, state: "live", extensions: [BERTH], made_live_at: "2026-11-01T10:00:00Z", made_live_by: "sys-1", revision: "rev-live" });

/** A pipeline of the dataset, as the registry gives it, writing `types`. */
function pipeline(label: string, entities: string[], edges: string[] = [], status = "published"): Record<string, unknown> {
  return {
    recipe_id: `r-${label.toLowerCase().replace(/\W+/g, "-")}`, version: 1, status, label, dataset_id: DATASET, owning_unit: "unit-1", created_by: "analyst-1",
    created_at: "2026-11-02T10:00:00Z", source_location: "drones.csv",
    row_template: { entities: entities.map((type) => ({ type, pole_class: "object", properties: {} })), edges: edges.map((type) => ({ type, from: "a", to: "b", properties: {} })) },
  };
}

async function make(over: { id?: string; d?: FakeModel | null; pipelines?: Record<string, unknown>[]; typeItems?: string[] } = {}): Promise<World> {
  const w = await world(person({ id: over.id ?? ME, pipelines: over.pipelines ?? [], ...(over.typeItems ? { typeItems: over.typeItems } : {}) }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.models.set(DATASET, { live: live(), draft: over.d === undefined ? draft() : over.d });
  return w;
}

const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The Remove links, by their words (the type's name is said to a screen reader in the link). */
const removeLinks = (html: string): { words: string; href: string }[] =>
  Array.from(doc(html).querySelectorAll("main a")).filter((a) => words(a).startsWith("Remove ")).map((a) => ({ words: words(a), href: a.getAttribute("href") ?? "" }));
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path === `/v1/datasets/${DATASET}/model/draft`).map((c) => JSON.parse(c.body ?? "{}") as Record<string, unknown>);
const confirmBox = (html: string): Element | null => doc(html).querySelector("#remove-type");

describe("removing a type from the draft (hand-off 079)", () => {
  it("RT1: the draft's holder has Remove on each type of the draft, live ones too since 080, in its box, and on no core type", async () => {
    const w = await make();
    const res = await w.get(PATH);
    expect(res.status).toBe(200);
    expect(removeLinks(res.text)).toEqual([
      { words: "Remove Crate", href: `/studio/model?dataset=${DATASET}&remove=Crate#remove-type` },
      { words: "Remove Drone", href: `/studio/model?dataset=${DATASET}&remove=Drone#remove-type` },
      // 080: the live Berth too (a Location, so in the Location box after the Objects).
      { words: "Remove Berth", href: `/studio/model?dataset=${DATASET}&remove=Berth#remove-type` },
      { words: "Remove FLOWN_BY", href: `/studio/model?dataset=${DATASET}&remove=FLOWN_BY#remove-type` },
    ]);
    const page = doc(res.text);
    // Each in its own box: the entity types' box holds Crate's and Drone's, the link types' box FLOWN_BY's.
    const box = (heading: string) => Array.from(page.querySelectorAll(".studio-model-panels > section")).find((s) => words(s.querySelector("h2")) === heading);
    expect(Array.from(box("Entity types")?.querySelectorAll("a") ?? []).map(words).filter((t) => t.startsWith("Remove"))).toEqual(["Remove Crate", "Remove Drone", "Remove Berth"]);
    expect(Array.from(box("Link types")?.querySelectorAll("a") ?? []).map(words).filter((t) => t.startsWith("Remove"))).toEqual(["Remove FLOWN_BY"]);
    expect(confirmBox(res.text)).toBeNull();
    await checkPage({ html: res.text, url: PATH });
  });

  it("RT2: no Remove for a person who does not hold the draft, nor with no draft open; the confirm step is not drawn for them either", async () => {
    const other = await make({ id: "bob-2" });
    expect(removeLinks((await other.get(PATH)).text)).toEqual([]);
    expect(confirmBox((await other.get(`${PATH}&remove=Drone`)).text)).toBeNull();
    const none = await make({ d: null });
    expect(removeLinks((await none.get(PATH)).text)).toEqual([]);
  });

  it("RT3: the confirm step for a type nothing uses says so, sends nothing, and offers Remove with the copy's version and revision", async () => {
    const w = await make();
    const res = await w.get(`${PATH}&remove=Crate`);
    expect(res.status).toBe(200);
    expect(puts(w)).toEqual([]);
    const box = confirmBox(res.text);
    expect(words(box?.querySelector("h2"))).toBe("Remove Crate from the draft?");
    expect(words(box)).toContain("Nothing depends on Crate: no pipeline of this dataset writes it and no link type uses it.");
    expect(words(box)).toContain("This changes only the draft, version 2. The next version made live will not have Crate.");
    const form = box?.querySelector("form");
    const hidden = Object.fromEntries(Array.from(form?.querySelectorAll("input[type='hidden']") ?? []).map((i) => [i.getAttribute("name"), i.getAttribute("value")]));
    expect(hidden).toMatchObject({ dataset: DATASET, action: "remove-type", type_name: "Crate", expected_version: "2", expected_revision: REV });
    expect(Array.from(form?.querySelectorAll("button") ?? []).map(words)).toEqual(["Remove Crate"]);
    expect(Array.from(box?.querySelectorAll("a") ?? []).map((a) => [words(a), a.getAttribute("href")])).toEqual([["Cancel", PATH]]);
    await checkPage({ html: res.text, url: `${PATH}&remove=Crate` });
  });

  it("RT4: the confirm step names every dependant, the same reasons the Conduit gives, and offers no Remove while any depends on the type", async () => {
    const w = await make({ pipelines: [pipeline("Drone sightings", ["Drone", "Person"]), pipeline("Flights", ["Drone"], ["FLOWN_BY"], "draft"), pipeline("Old flights", ["Drone"], [], "superseded")] });
    const res = await w.get(`${PATH}&remove=Drone`);
    const box = confirmBox(res.text);
    expect(words(box?.querySelector("h2"))).toBe("Remove Drone from the draft?");
    expect(words(box)).toContain("Drone cannot be removed while anything depends on it:");
    expect(Array.from(box?.querySelectorAll("li") ?? []).map(words)).toEqual([
      'The pipeline "Drone sightings" writes Drone.',
      'The pipeline "Flights" writes Drone.',
      "The link type FLOWN_BY goes from Drone.",
    ]);
    expect(words(box)).toContain("Remove or change those first.");
    expect(box?.querySelector("form")).toBeNull();
    const link = await w.get(`${PATH}&remove=FLOWN_BY`);
    expect(Array.from(confirmBox(link.text)?.querySelectorAll("li") ?? []).map(words)).toEqual(['The pipeline "Flights" writes FLOWN_BY.']);
    expect(puts(w)).toEqual([]);
  });

  it("RT5: Remove sends the draft without the type, the rest kept, with the copy's version and revision, and says it was removed", async () => {
    const w = await make();
    const res = await w.post("/studio/model", { dataset: DATASET, action: "remove-type", type_name: "Crate", expected_version: "2", expected_revision: REV });
    expect(res.status).toBe(200);
    expect(puts(w)).toEqual([{ packs: {}, extensions: [BERTH, DRONE, FLOWN], reference_lists: [], expected_version: 2, expected_revision: REV }]);
    expect(announced(res.text)).toContain("Crate is removed from the draft, version 2. Nothing that runs changes until the draft is made live.");
    expect(removeLinks(res.text).map((l) => l.words)).toEqual(["Remove Drone", "Remove Berth", "Remove FLOWN_BY"]);
  });

  it("RT6: the Conduit's refusal is drawn with its reasons, and the draft keeps the type", async () => {
    // The page would offer no Remove here (RT4); a request made anyway is refused by the Conduit, whose rule it is.
    const w = await make({ pipelines: [pipeline("Drone sightings", ["Drone"])] });
    const res = await w.post("/studio/model", { dataset: DATASET, action: "remove-type", type_name: "Drone", expected_version: "2", expected_revision: REV });
    expect(res.status).toBe(409);
    const summary = doc(res.text).querySelector(".govuk-error-summary");
    expect(words(summary)).toContain("Drone cannot be removed while anything depends on it.");
    expect(Array.from(summary?.querySelectorAll("li") ?? []).map(words)).toEqual(['The pipeline "Drone sightings" writes Drone.', "The link type FLOWN_BY goes from Drone."]);
    expect((w.conduit.models.get(DATASET)?.draft?.extensions ?? []).map((e) => e["name"])).toEqual(["Berth", "Drone", "Crate", "FLOWN_BY"]);
    await checkPage({ html: res.text, url: PATH });
  });

  // 080 (the owner's p44): a live type is removed by retiring it in the draft (ADR-140 decision 4: never deleted), on the same terms as
  // a type the draft adds, and not while the dataset holds items of it: the Conduit's rule, which the confirm step says it will apply.
  it("RT8 (080): the confirm step for a live type says it is retired in the draft, its items kept, and the items' rule", async () => {
    const w = await make();
    const box = confirmBox((await w.get(`${PATH}&remove=Berth`)).text);
    expect(words(box?.querySelector("h2"))).toBe("Remove Berth from the draft?");
    expect(words(box)).toContain("Berth is live, so it is retired in the draft, version 2: the next version made live will not have it. Items already loaded are not deleted.");
    expect(words(box)).toContain("It cannot be retired while this dataset holds items of it: if it does, the removal is refused when it is sent.");
    expect(Array.from(box?.querySelectorAll("form button") ?? []).map(words)).toEqual(["Remove Berth"]);
    expect(puts(w)).toEqual([]);
  });

  it("RT9 (080): Remove on a live type sends the draft with the type retired in its version, nothing dropped, and says so", async () => {
    const w = await make();
    const res = await w.post("/studio/model", { dataset: DATASET, action: "remove-type", type_name: "Berth", expected_version: "2", expected_revision: REV });
    expect(res.status).toBe(200);
    expect(puts(w)).toEqual([{ packs: {}, extensions: [{ ...BERTH, retired_in: 2 }, DRONE, CRATE, FLOWN], reference_lists: [], expected_version: 2, expected_revision: REV }]);
    expect(announced(res.text)).toContain("Berth is retired in the draft, version 2. Nothing that runs changes until the draft is made live.");
  });

  it("RT10 (080): the dataset's items of a live type stop its removal: the Conduit's reason drawn, and the draft keeps the type in force", async () => {
    const w = await make({ typeItems: ["Berth"] });
    const res = await w.post("/studio/model", { dataset: DATASET, action: "remove-type", type_name: "Berth", expected_version: "2", expected_revision: REV });
    expect(res.status).toBe(409);
    const summary = doc(res.text).querySelector(".govuk-error-summary");
    expect(words(summary)).toContain("Berth cannot be removed while anything depends on it.");
    expect(Array.from(summary?.querySelectorAll("li") ?? []).map(words)).toEqual(["This dataset holds items of Berth."]);
    expect((w.conduit.models.get(DATASET)?.draft?.extensions ?? []).find((e) => e["name"] === "Berth")?.["retired_in"]).toBeNull();
  });

  it("RT7: with scripts off, the Remove link opens the confirm step and its button removes the type", async () => {
    const w = await make();
    const page = await worldPage(w, PATH);
    const confirm = await follow(page, "Remove Crate");
    expect(confirm.status).toBe(200);
    expect(textOf(confirm.html)).toContain("Remove Crate from the draft?");
    const after = await submit(confirm, { button: "Remove Crate" }, {});
    expect(after.status).toBe(200);
    expect(puts(w)).toHaveLength(1);
    expect(announced(after.html)).toContain("Crate is removed from the draft");
  });
});
