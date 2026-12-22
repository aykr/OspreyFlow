/**
 * The sketch's side panels (D-322, the owner's review of p32 on 21 December 2026; hand-off 107): on the left, *Add to this sketch*, a
 * search of the case's own items with *Place on the sketch* on each, then *Suggested from documents*; on the right, v9's *Your sketch*:
 * its line, a rule, *Added on this sketch* with the counts sentence, and *Open Submitted data* as the green button. *About this sketch*,
 * Share, Delete and *The sketch in tables* are below the canvas, never in the panel.
 *
 * The search is the case's own (`POST /v1/investigations/{id}/search`, `search_route`; the one the frame's *Search this case* sends,
 * `server/search.ts`), asked as the person, scoped by the route to the case and the reader's rights and clearance (rules 3 and 4): the page
 * filters and counts nothing of its own. Placing a result is FC9's *Add to the board* (`POST …/boards/{board}/references`,
 * `place_on_board`; `server/boardsFromGraph.ts`'s `chooserPost`), the call the graph's and the map's *Add to the board* make today.
 * With scripts off the search is a `GET` of the sketch's own address and each result a `POST` form.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the left panel without its labelled box and Search, the search not a GET of the sketch, or Suggested not below it        -> SKP1
 *  - the search not the case's own route, asked more than once, or a result without its POST form of FC9's place              -> SKP2
 *  - a result's Place on the sketch not placing that item on this sketch, or not saying so once                                -> SKP3
 *  - an item above the reader's clearance listed, counted or hinted at (two readers, rules 3 and 4)                           -> SKP4
 *  - the search offered, or asked, for a reader who may not place on this sketch (hidden, not disabled: D-225)               -> SKP5
 *  - a search that failed drawn as no results, words not asked for sent, or the rest of the results cut silently (rule 2)     -> SKP6
 *  - Your sketch not v9's: its line, the rule, the counts, Open Submitted data as the green button; About, Share, Delete or
 *    the tables in the panel, or About above the canvas                                                                        -> SKP7
 */
import { afterEach, describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

import { closeAll, openPage } from "../kit/page.js";
import type { OpenedPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { csrfFromPage, request } from "../support/http.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, BoardsConduitOptions, Item, Marking } from "./boardsConduit.js";

const CASE = "c-wing";
const UNIT = "wing-unit";
const PRIYA = "acct-priya";
const LIST = `/cases/boards?case=${CASE}`;
const SKETCH = `${LIST}&board=b-phones`;
const GRADE = { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" } as const;
const DRAWS = ["investigate", "submit_data"];

const items = (): Item[] => [
  { id: "n-vance", type: "Person", properties: { name: "Callum Vance" }, marking: "OFFICIAL" },
  { id: "n-vance-van", type: "Vehicle", properties: { name: "Vance's van" }, marking: "OFFICIAL" },
  { id: "n-vance-secret", type: "Person", properties: { name: "Vance the informant" }, marking: "SECRET" },
  { id: "n-cell", type: "Location", properties: { name: "Cell 14, Wing F" }, marking: "OFFICIAL" },
  {
    id: "n-drawn", type: "Phone number", properties: {}, marking: "OFFICIAL",
    drawn: { label: "07700 900481", grading: GRADE, source_note: "Seen", source_document: null, asserted_by: PRIYA, item_id: "i-n-drawn", board_id: "b-phones" },
  },
];  // prettier-ignore
const boards = (): Board[] => [
  { id: "b-phones", case_id: CASE, name: "Wing F phones", created_by: PRIYA, created_at: "2026-12-19T09:30:00Z", shared: false, references: ["n-cell"], drawn: ["n-drawn"], layout: {} },
  { id: "b-theirs", case_id: CASE, name: "Their sketch", created_by: "acct-sam", created_at: "2026-12-18T09:30:00Z", shared: true, references: ["n-cell"], drawn: [] },
];

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  await closeAll();
  while (conduits.length > 0) await conduits.pop()?.stop();
});

async function open(path: string, rights: string[] = DRAWS, clearance: Marking = "OFFICIAL", over: Partial<BoardsConduitOptions> = {}): Promise<OpenedPage> {
  const token = bearer();
  const conduit = await boardsConduit({
    readers: [{ token, id: PRIYA, unit: UNIT, rights, cases: [CASE], viewerCases: [], clearance }],
    cases: [{ id: CASE, owning_unit: UNIT }],
    boards: boards(),
    items: items(),
    links: [],
    ...over,
  });
  conduits.push(conduit);
  return openPage(path, {
    recording: { answers: [] },
    app: { identityProvider: providerFor(token), forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 1024, uploadMaxBytes: 1024 * 1024, upstreamTimeoutSeconds: 2 } },
  });
}

const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const tray = (html: string): Element | null => doc(html).querySelector("main section.board-tray");
const panel = (html: string): Element | null => doc(html).querySelector("main aside.board-panel");
const searches = (): { url: string; body: string }[] =>
  (conduits.at(-1)?.calls ?? []).filter((c) => c.method === "POST" && c.url.split("?")[0]?.endsWith("/search")).map((c) => ({ url: c.url, body: c.body }));
const results = (html: string): { name: string; form: HTMLFormElement }[] =>
  Array.from(doc(html).querySelectorAll<HTMLLIElement>("main .board-find__results > li")).map((li) => ({ name: text(li.querySelector("strong")), form: li.querySelector("form") as HTMLFormElement }));
const postAs = async (page: OpenedPage, path: string, fields: Record<string, string>): Promise<{ status: number; location?: string }> => {
  const res = await request(page.app).post(path).set("Cookie", page.cookie).type("form").send(new URLSearchParams(fields).toString());
  return { status: res.status, location: res.headers["location"] as string | undefined };
};
const getAs = async (page: OpenedPage, path: string): Promise<{ status: number; text: string }> => {
  const res = await request(page.app).get(path).set("Cookie", page.cookie);
  return { status: res.status, text: res.text };
};

describe("the sketch's side panels (D-322; hand-off 107)", { timeout: 60_000 }, () => {
  it("SKP1: Add to this sketch is a labelled box and Search, a GET of the sketch itself, above Suggested from documents; nothing is searched yet", async () => {
    const page = await open(SKETCH, [...DRAWS, "extract_files"]);
    expect(page.status).toBe(200);
    const left = tray(page.html);
    expect(left).not.toBeNull();
    expect(text(left?.querySelector("h2"))).toBe("Add to this sketch");
    const form = left?.querySelector<HTMLFormElement>("form.board-find");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.getAttribute("action")).toBe("/cases/boards");
    const hidden = Object.fromEntries(Array.from(form?.querySelectorAll<HTMLInputElement>("input[type=hidden]") ?? []).map((i) => [i.name, i.value]));
    expect(hidden).toEqual({ case: CASE, board: "b-phones" });
    const box = form?.querySelector<HTMLInputElement>("input[name=find]");
    expect(box).not.toBeNull();
    expect(text(form?.querySelector(`label[for="${box?.id ?? "-"}"]`))).toBe("Find an item already in this case");
    expect(text(form?.querySelector("button"))).toBe("Search");
    // Suggested from documents follows the search, inside the same panel, as a part of it.
    const headings = Array.from(left?.querySelectorAll("h2, h3") ?? []).map(text);
    expect(headings.slice(0, 2)).toEqual(["Add to this sketch", "Suggested from documents"]);
    expect(searches()).toEqual([]);
    await checkPage(page);
  });

  it("SKP2: with scripts off, the search is one POST of the case's own search, and each result a POST form of FC9's place on this sketch", async () => {
    const page = await open(`${SKETCH}&find=Vance`);
    expect(page.status).toBe(200);
    const asked = searches();
    expect(asked.map((c) => c.url)).toEqual([`/v1/investigations/${CASE}/search`]);
    expect(JSON.parse(asked[0]?.body ?? "{}")).toMatchObject({ query: "Vance", page: 1, page_size: 5 });
    const found = results(page.html);
    expect(found.map((r) => r.name)).toEqual(["Callum Vance", "Vance's van"]);
    for (const [i, node] of ["n-vance", "n-vance-van"].entries()) {
      const form = found[i]?.form;
      expect(form?.getAttribute("method")).toBe("post");
      expect(form?.getAttribute("action")).toBe(`${LIST}&place=${node}`);
      const fields = Object.fromEntries(Array.from(form?.querySelectorAll<HTMLInputElement>("input[type=hidden]") ?? []).map((f) => [f.name, f.value]));
      expect(Object.keys(fields).sort()).toEqual(["_csrf", "action", "board"]);
      expect(fields["action"]).toBe("choose-board");
      expect(fields["board"]).toBe("b-phones");
      expect(text(form?.querySelector("button"))).toBe(`Place on the sketch ${found[i]?.name ?? ""}`);
    }
    // The words typed are kept in the box, and the count is the route's own.
    expect(doc(page.html).querySelector<HTMLInputElement>("main input[name=find]")?.value).toBe("Vance");
    expect(text(tray(page.html))).toContain("2 results for “Vance”");
    await checkPage(page);
  });

  it("SKP3: Place on the sketch places that item on this sketch, one call, then the sketch says so once", async () => {
    const page = await open(`${SKETCH}&find=Vance`);
    const form = results(page.html)[0]?.form;
    const fields = Object.fromEntries(Array.from(form?.querySelectorAll<HTMLInputElement>("input[type=hidden]") ?? []).map((f) => [f.name, f.value]));
    const sent = await postAs(page, form?.getAttribute("action") ?? "", { ...fields, _csrf: csrfFromPage(page.html) });
    expect(sent.status).toBe(303);
    expect(sent.location).toBe(SKETCH);
    const placed = (conduits.at(-1)?.calls ?? []).filter((c) => c.method === "POST" && /\/boards\/[^/]+\/references$/.test(c.url));
    expect(placed.map((c) => [c.url, JSON.parse(c.body) as unknown])).toEqual([[`/v1/investigations/${CASE}/boards/b-phones/references`, { node_id: "n-vance" }]]);
    const after = await getAs(page, SKETCH);
    expect(text(doc(after.text).querySelector("main"))).toContain("Callum Vance added to the board.");
  });

  it("SKP4: two readers of different clearance: an item above the reader's is never listed, counted or hinted at (rules 3 and 4)", async () => {
    const secret = await open(`${SKETCH}&find=Vance`, DRAWS, "SECRET");
    expect(results(secret.html).map((r) => r.name)).toEqual(["Callum Vance", "Vance the informant", "Vance's van"]);
    expect(text(tray(secret.html))).toContain("3 results for “Vance”");
    const official = await open(`${SKETCH}&find=Vance`, DRAWS, "OFFICIAL");
    expect(results(official.html).map((r) => r.name)).toEqual(["Callum Vance", "Vance's van"]);
    expect(text(tray(official.html))).toContain("2 results for “Vance”");
    expect(official.html).not.toContain("informant");
    expect(official.html).not.toContain("n-vance-secret");
    expect(text(tray(official.html))).not.toMatch(/withheld|hidden|cannot see|more than/i);
  });

  it("SKP5: a reader who may not place on this sketch is offered no search, and an address asking one asks nothing (hidden, not disabled)", async () => {
    // No right to draw: the sketch is read, the search neither drawn nor asked.
    const reader = await open(`${SKETCH}&find=Vance`, ["investigate"]);
    expect(reader.status).toBe(200);
    expect(doc(reader.html).querySelector("form.board-find")).toBeNull();
    expect(doc(reader.html).querySelector("input[name=find]")).toBeNull();
    expect(results(reader.html)).toEqual([]);
    expect(searches()).toEqual([]);
    expect(reader.html).not.toContain("Callum Vance");
    // Neither the right to draw nor to see findings (a document whose findings are refused): no left panel at all (no heading with
    // nothing under it).
    const bare = await open(SKETCH, ["investigate"], "OFFICIAL", { documents: [{ id: "d-1", title: "Wing F search note", added_at: "2026-12-19T09:00:00Z", findings: [] }] });
    expect(tray(bare.html) === null).toBe(true);
    // Someone else's shared sketch: only its creator places on it, so it offers no search either.
    const theirs = await open(`${LIST}&board=b-theirs&find=Vance`);
    expect(theirs.status).toBe(200);
    expect(doc(theirs.html).querySelector("form.board-find")).toBeNull();
    expect(searches()).toEqual([]);
  });

  it("SKP6: a search that fails is said, never drawn as none found; empty words ask nothing; more than shown is said with the way to the rest", async () => {
    for (const over of [{ search_answer: { status: 500, body: { detail: "boom" } } }, { search_answer: { status: 200, body: { not: "a search" } } }, { search_no_answer: true }] as Partial<BoardsConduitOptions>[]) {
      const page = await open(`${SKETCH}&find=Vance`, DRAWS, "OFFICIAL", over);
      expect(page.status, JSON.stringify(over)).toBe(200);
      expect(text(tray(page.html))).toContain("The search could not be made just now. Nothing has changed. Try again in a few minutes.");
      expect(text(tray(page.html))).not.toMatch(/No results|0 results/);
      expect(results(page.html)).toEqual([]);
    }
    const empty = await open(`${SKETCH}&find=%20%20`);
    expect(searches()).toEqual([]);
    expect(text(tray(empty.html))).toContain("Enter the words to search for");
    expect(doc(empty.html).querySelector(".govuk-error-message, .error-message, [id$='-error']")).not.toBeNull();
    const none = await open(`${SKETCH}&find=Nobody`);
    expect(results(none.html)).toEqual([]);
    expect(text(tray(none.html))).toContain("No results for “Nobody”");
    // Seven items named alike: five drawn, the rest said, with the case's own search for them all.
    const many = await open(`${SKETCH}&find=Twin`, DRAWS, "OFFICIAL", {
      items: [...items(), ...[1, 2, 3, 4, 5, 6, 7].map((n): Item => ({ id: `n-twin-${n}`, type: "Person", properties: { name: `Twin ${n}` }, marking: "OFFICIAL" }))],
    });
    expect(results(many.html)).toHaveLength(5);
    expect(text(tray(many.html))).toContain("7 results for “Twin”");
    const rest = doc(many.html).querySelector<HTMLAnchorElement>("main section.board-tray a.board-find__all");
    expect(rest?.getAttribute("href")).toBe(`/cases/search?case=${CASE}&q=Twin`);
    expect(text(rest)).toBe("See all 7 results in the case's search");
  });

  it("SKP8 (108, D-326): v9's Types line ends the left panel: the sketch's own node_types from the board read already made, no extra call", async () => {
    const page = await open(SKETCH, [...DRAWS, "extract_files"]);
    expect(page.status).toBe(200);
    const left = tray(page.html);
    const heads = Array.from(left?.querySelectorAll("h3") ?? []).map((h) => text(h));
    expect(heads[heads.length - 1]).toBe("Types");
    const types = left?.querySelector("#board-types-title")?.nextElementSibling;
    expect(text(types)).toBe("Person, Vessel, Organisation");
    // The owner's (a): no read of its own; nothing asks the dataset's ontology (edit_pipelines) or the deployment's.
    const asked = (conduits.at(-1)?.calls ?? []).map((c) => c.url.split("?")[0] ?? "");
    expect(asked.filter((u) => /\/ontology$/.test(u))).toEqual([]);
  });

  it("SKP7: Your sketch is v9's: its line, a rule, Added on this sketch with the counts, Open Submitted data as the green button; the rest below the canvas", async () => {
    const page = await open(SKETCH);
    const right = panel(page.html);
    expect(text(right?.querySelector("h2"))).toBe("Your sketch");
    expect(text(right?.querySelector("#board-choose"))).toBe("Choose an item to see its state and evidence, or double-click an empty space to add one.");
    const added = right?.querySelector(".board-panel__added");
    expect(added).not.toBeNull();
    expect(text(added?.querySelector("h3"))).toBe("Added on this sketch");
    expect(text(added)).toContain("1 added · 0 verified · 0 rejected · 0 merged");
    const open_ = added?.querySelector<HTMLAnchorElement>("a.govuk-button");
    expect(text(open_)).toBe("Open Submitted data");
    expect(open_?.getAttribute("href")).toBe(`/cases/submitted?case=${CASE}`);
    expect(open_?.className).not.toMatch(/secondary|warning/);
    // Nothing else is in the panel: About, Share, Delete and the tables are below the canvas.
    for (const words of ["About this sketch", "Share", "Delete", "The sketch in tables"]) expect(text(right), words).not.toContain(words);
    const html = page.html;
    const columnsEnd = html.indexOf("</aside>");
    expect(html.indexOf("About this sketch")).toBeGreaterThan(columnsEnd);
    expect(html.indexOf("The sketch in tables")).toBeGreaterThan(columnsEnd);
    expect(html.indexOf("Delete this sketch")).toBeGreaterThan(columnsEnd);
    await checkPage(page);
  });
});
