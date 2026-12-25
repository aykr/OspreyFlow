/**
 * ET-S (0.7.7, seat 4 004 part 2; D-259; the prototype v1.5's sketch, `reference/prototype_board_077.html`): a node drawn under a type that
 * is not on the list proposes it, with what kind of thing it is and why a new type is needed, for a holder of `propose_types`. Through
 * the real app and the boards' fake Conduit (`./boardsConduit.ts`), which proposes as `declare_drawn_item` does and refuses what it
 * refuses (rule 15: the right first, then the proposal service's own words).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - another type offered to a person without `propose_types`, or the way to ask a Data Engineer lost             -> NT1
 *  - a new type's form without its two questions, each in the prototype's words, or offered without the right      -> NT2
 *  - a listed type typed in another letter case taken as a new one                                                 -> NT3
 *  - a new type sent with no kind of thing or no reason, or the two said as one error                              -> NT4
 *  - a new type sent as anything but the item and `new_type` (its name, class and why)                             -> NT5
 *  - the proposal service's refusal of a name not said at the name                                                -> NT6
 *  - the fixture granting a new type the route refuses: no right, a listed name, no reason, a sixth class (rule 15) -> NT7
 *  - an item of a new type drawn as any other: not said to be new, nor its class, nor who it waits for                -> NT8
 *  - a new type posted by someone without `propose_types` sent and taken, or its refusal not said in words          -> NT9
 *  - *Another type* empty, blank or holding "/" answered as a page nothing serves, not at its field (GOV.UK)        -> NT10
 *  - a type named like an object's key ("constructor") read as a proposed type                                      -> NT11
 */
import { afterEach, describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

import { closeAll, openPage } from "../kit/page.js";
import type { OpenedPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { csrfFromPage, request } from "../support/http.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, BoardsConduitOptions, Item } from "./boardsConduit.js";

const CASE = "c-harbour";
const UNIT = "harbour-unit";
const ALEX = "acct-alex";
const LIST = `/cases/boards?case=${CASE}`;
const BOARD = `${LIST}&board=b-quay`;
const DRAWS = ["investigate", "submit_data"];
const PROPOSES = [...DRAWS, "propose_types"];

const ITEMS: Item[] = [{
  id: "d-tall", type: "Person", properties: {}, marking: "OFFICIAL",
  drawn: { label: "Tall man", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "Seen from the wall", source_document: null, asserted_by: ALEX, item_id: "i-tall", board_id: "b-quay" },
}];
const BOARDS: Board[] = [{ id: "b-quay", case_id: CASE, name: "Quay sketch", created_by: ALEX, created_at: "2026-11-10T09:30:00Z", shared: false, references: [], drawn: ["d-tall"] }];

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  await closeAll();
  while (conduits.length > 0) await conduits.pop()?.stop();
});

let lastToken = "";
async function open(path: string, rights: string[], more: Partial<BoardsConduitOptions> = {}): Promise<OpenedPage> {
  const token = bearer();
  lastToken = token;
  const conduit = await boardsConduit({
    ...more,
    readers: [{ token, id: ALEX, unit: UNIT, rights, cases: [CASE], viewerCases: [], clearance: "OFFICIAL-SENSITIVE" }],
    cases: [{ id: CASE, owning_unit: UNIT }],
    boards: BOARDS.map((b) => ({ ...b, drawn: [...b.drawn, ...(more.items ?? []).map((i) => i.id)] })),
    items: [...ITEMS, ...(more.items ?? [])].map((i) => ({ ...i })),
    links: [],
  });
  conduits.push(conduit);
  return openPage(path, {
    recording: { answers: [] },
    app: { identityProvider: providerFor(token), forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 1024, uploadMaxBytes: 1024 * 1024, upstreamTimeoutSeconds: 2 } },
  });
}

const mainOf = (html: string): Element => new JSDOM(html).window.document.querySelector("main") as Element;
const mainText = (html: string): string => (mainOf(html).textContent ?? "").replace(/\s+/g, " ").trim();
const postAs = async (page: OpenedPage, fields: Record<string, string>): Promise<{ status: number; text: string; location?: string }> => {
  const res = await request(page.app).post(BOARD).set("Cookie", page.cookie).type("form").send(new URLSearchParams({ _csrf: csrfFromPage(page.html), ...fields }).toString());
  return { status: res.status, text: res.text, location: res.headers["location"] as string | undefined };
};
const itemCalls = (): unknown[] => (conduits.at(-1)?.calls ?? []).filter((c) => c.method === "POST" && c.url.endsWith("/items")).map((c) => JSON.parse(c.body) as unknown);
const itemFields = (extra: Record<string, string>): Record<string, string> => ({
  action: "add-item", type: "Drone", x: "0.4", y: "0.4", scheme: "5x5x5", required: "", new_type: "1", new_type_name: "Drone",
  label: "Grey quadcopter", marking: "OFFICIAL", "grade.source": "B", "grade.intelligence": "2", "grade.handling": "1", source_note: "Wing officer report",
  ...extra,
});
const KINDS = [
  "Person: a person", "Object: a thing, such as a device or a vehicle", "Location: a place", "Event: something that happened", "Organisation: a company or a group",
];

describe("a new type proposed on the sketch (ET-S; D-259)", { timeout: 60_000 }, () => {
  it("NT1: the choice of type offers another type to a holder of propose_types, and the way to ask a Data Engineer to anyone else", async () => {
    const proposer = await open(`${BOARD}&add=item`, PROPOSES);
    expect(proposer.status).toBe(200);
    const field = mainOf(proposer.html).querySelector("form[method=get] input[name=type]");
    expect(field).not.toBeNull();
    expect(mainText(proposer.html)).toContain("Not on the list? Type it here. A type not on the list is proposed as a new type.");
    expect(mainText(proposer.html)).not.toContain("Ask a Data Engineer");
    await checkPage(proposer);
    const other = await open(`${BOARD}&add=item`, DRAWS);
    expect(mainOf(other.html).querySelector("form[method=get] input[name=type]")).toBeNull();
    expect(mainText(other.html)).toContain("Ask a Data Engineer on your team to add the type you need.");
  });

  it("NT2: a type not on the list asks what kind of thing it is and why a new type is needed; without the right it is no page", async () => {
    const page = await open(`${BOARD}&add=item&type=Drone`, PROPOSES);
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    expect(mainText(page.html)).toContain("Drone is a new type. Only this case shows it until another analyst has checked it and a data engineer has added it.");
    expect(main.querySelector("legend")?.textContent).toContain("What kind of thing is it?");
    const kinds = Array.from(main.querySelectorAll("input[type=radio][name=new_type_class]")).map((i) => (main.querySelector(`label[for="${i.id}"]`)?.textContent ?? "").trim());
    expect(kinds).toEqual(KINDS);
    expect(main.querySelector("label[for=item-new_type_reason]")?.textContent?.trim()).toBe("Why is a new type needed?");
    expect((main.querySelector("input[name=new_type_name]") as HTMLInputElement | null)?.value).toBe("Drone");
    await checkPage(page);
    const refused = await open(`${BOARD}&add=item&type=Drone`, DRAWS);
    expect(refused.status).toBe(404);
  });

  it("NT3: a listed type typed in another letter case is the listed one, with no new type's questions", async () => {
    const page = await open(`${BOARD}&add=item&type=vessel`, PROPOSES);
    expect(page.status).toBe(200);
    expect(mainOf(page.html).querySelector("h1")?.textContent).toBe("New Vessel");
    expect(mainOf(page.html).querySelector("input[name=new_type_class]")).toBeNull();
    expect(mainOf(page.html).querySelector("input[name=type]")?.getAttribute("value")).toBe("Vessel");
  });

  it("NT4: no kind of thing and no reason are each said at their own field, and nothing is sent", async () => {
    const page = await open(`${BOARD}&add=item&type=Drone`, PROPOSES);
    const said = await postAs(page, itemFields({ new_type_reason: "  " }));
    expect(said.status).toBe(422);
    const main = mainOf(said.text);
    expect(main.querySelector("#item-new_type_class-error, [id$=new_type_class-error]")?.textContent).toContain("Choose what kind of thing it is");
    expect(main.querySelector("[id$=new_type_reason-error]")?.textContent).toContain("Say why a new type is needed");
    const summary = Array.from(main.querySelectorAll(".govuk-error-summary a")).map((a) => a.textContent?.trim());
    expect(summary).toEqual(expect.arrayContaining(["Choose what kind of thing it is", "Say why a new type is needed"]));
    expect(itemCalls()).toEqual([]);
  });

  it("NT5: a new type sends one POST of the item under its name, with new_type's name, class and why, then 303 to the sketch", async () => {
    const page = await open(`${BOARD}&add=item&type=Drone`, PROPOSES);
    const sent = await postAs(page, itemFields({ new_type_class: "object", new_type_reason: "Seen over the wall twice." }));
    expect(sent.status).toBe(303);
    expect(itemCalls()).toEqual([{
      new_type: { name: "Drone", pole_class: "object", reason: "Seen over the wall twice." },
      type: "Drone", label: "Grey quadcopter", marking: "OFFICIAL", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" },
      source_note: "Wing officer report", properties: {}, x: 0.4, y: 0.4,
    }]);
    expect(conduits.at(-1)?.audits.map((a) => a.action)).toEqual(["entity_type_propose", "draw_item"]);
  });

  it("NT6: the proposal service's refusal of the name is said at the name, in its words", async () => {
    const page = await open(`${BOARD}&add=item&type=Drone`, PROPOSES);
    const refused = await postAs(page, itemFields({ new_type_name: "drone two", new_type_class: "object", new_type_reason: "Why." }));
    expect(refused.status).toBe(422);
    expect(mainOf(refused.text).querySelector("[id$=new_type_name-error]")?.textContent).toContain("A type name is a capital letter, then letters and digits");
  });

  it("NT7: the fixture refuses a new type as the route does: the right, a listed name, no reason, a sixth class", async () => {
    const ask = async (rights: string[], newType: Record<string, string>): Promise<[number, unknown]> => {
      await open(BOARD, rights);
      const body = { type: newType["name"], label: "x", marking: "OFFICIAL", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "n", properties: {}, x: 0.4, y: 0.4, new_type: newType };
      const res = await fetch(`${conduits.at(-1)?.url ?? ""}/v1/investigations/${CASE}/boards/b-quay/items`, { method: "POST", headers: { Authorization: `Bearer ${lastToken}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return [res.status, await res.json()];
    };
    const drone = { name: "Drone", pole_class: "object", reason: "r" };
    expect(await ask(DRAWS, drone)).toEqual([403, { detail: { error: "right_required", right: "propose_types" } }]);
    for (const wrong of [{ ...drone, name: "person" }, { ...drone, reason: " " }, { ...drone, pole_class: "vehicle" }]) {
      const [status, body] = await ask(PROPOSES, wrong);
      expect([status, (body as { error?: string }).error]).toEqual([422, "proposal_refused"]);
    }
    expect((await ask(PROPOSES, drone))[0]).toBe(201);
    expect(conduits.at(-1)?.audits.map((a) => a.action)).toEqual(["entity_type_propose", "draw_item"]);
  });

  it("NT9: a new type posted by hand by someone without propose_types is refused by the Conduit, and the page says the right it needs", async () => {
    // The form is not drawn for them (NT2); a post made anyway is the Conduit's to refuse (the route's right), and the page says so.
    const page = await open(`${BOARD}&add=item`, DRAWS);
    const refused = await postAs(page, itemFields({ new_type_class: "object", new_type_reason: "Seen over the wall twice." }));
    expect(refused.status).toBe(403);
    expect(mainText(refused.text)).toMatch(/propose (new )?types|Propose types/i);
    expect(conduits.at(-1)?.audits.map((a) => a.action)).toEqual([]);
  });

  it("NT10: Another type sent empty, blank or holding a slash is the choice of type again, said at the field; without the right it is no page", async () => {
    for (const [typed, said] of [["", "Enter the name of the type"], ["   ", "Enter the name of the type"], ["Drone/Kite", "A type's name cannot contain “/” or be only full stops"]] as const) {
      const page = await open(`${BOARD}&add=item&type=${encodeURIComponent(typed)}`, PROPOSES);
      expect(page.status, JSON.stringify(typed)).toBe(422);
      const main = mainOf(page.html);
      expect(main.querySelector("#another-type-error")?.textContent).toContain(said);
      expect(Array.from(main.querySelectorAll(".govuk-error-summary a")).map((a) => [a.getAttribute("href"), a.textContent?.trim()])).toEqual([["#another-type", said]]);
      expect((main.querySelector("#another-type") as HTMLInputElement | null)?.value).toBe(typed);
      expect(main.querySelector("h1")?.textContent).toBe("Add an item to this sketch");
    }
    expect((await open(`${BOARD}&add=item&type=`, DRAWS)).status).toBe(404);
  });

  it("NT11: a type named like an object's key is not read as a proposed type", async () => {
    const odd: Item = {
      id: "d-odd", type: "constructor", properties: {}, marking: "OFFICIAL",
      drawn: { label: "Odd one", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "n", source_document: null, asserted_by: ALEX, item_id: "i-odd", board_id: "b-quay" },
    };
    const page = await open(BOARD, PROPOSES, { items: [odd], proposedTypes: {}, stands: { "i-tall": "verified", "i-odd": "added" } });
    expect(page.status).toBe(200);
    const lines = Array.from(mainOf(page.html).querySelectorAll("text.board-picture__type")).map((t) => t.textContent ?? "");
    expect(lines).toContain("constructor · added");
    expect(mainText(page.html)).not.toContain("new type");
  });

  it("NT8: an item of a new type says it, with its class, and who it waits for: another analyst, then a data engineer", async () => {
    const drone: Item = {
      id: "d-drone", type: "Drone", properties: {}, marking: "OFFICIAL",
      drawn: { label: "Grey quadcopter", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, source_note: "Wing officer report", source_document: null, asserted_by: ALEX, item_id: "i-drone", board_id: "b-quay" },
    };
    const lines = (html: string): string[] => Array.from(mainOf(html).querySelectorAll("text.board-picture__type")).map((t) => t.textContent ?? "");
    // The panel's line in full, from the module's data (`#page-data`, `items[].said`): the picture itself holds no data attribute.
    const saidOf = (html: string): (string | undefined)[] =>
      (JSON.parse(new JSDOM(html).window.document.getElementById("page-data")?.textContent ?? "{}") as { items?: { said?: string }[] }).items?.map((i) => i.said) ?? [];
    const typeCells = (html: string): string[] => Array.from(mainOf(html).querySelectorAll("table tbody tr")).map((r) => (r.querySelectorAll("td")[0]?.textContent ?? "").trim());
    for (const [stand, waits] of [["added", "added, waits for another analyst to check it"], ["verified", "verified, waits for a data engineer to add its type"]] as const) {
      const page = await open(BOARD, PROPOSES, { items: [drone], proposedTypes: { Drone: "object" }, stands: { "i-tall": "verified", "i-drone": stand } });
      expect(page.status).toBe(200);
      const full = `Drone, a new type under Object · ${waits}`;
      // The box holds 20 characters: it says the type is new; the panel's line and the board's table say it in full.
      expect(lines(page.html)).toEqual(expect.arrayContaining([`Drone, new type · ${stand}`, "Person · verified"]));
      expect(saidOf(page.html)).toEqual(expect.arrayContaining([full, undefined]));
      expect(typeCells(page.html)).toContain(full);
    }
  });
});
