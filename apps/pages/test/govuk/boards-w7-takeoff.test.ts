/**
 * 0.7.7 W7 (seat 2 030; the owner's yes of 23 December; one route approved under D-379): *Take off this sketch*, and *Take these off
 * again* after *Show what is linked to it*. `POST …/boards/{b}/references/take-off`, asked as the person; the item comes off this sketch
 * alone, the dataset, the case and other sketches keep it. Links drawn to it on this sketch go only once the person has been told how many.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - not offered on each loaded item to the creator at Editor level holding both rights, or offered on a drawn item          -> TO1
 *  - offered to a person the route would refuse (no right, a Viewer, not the creator), or asked for one who may not draw     -> TO2
 *  - one post not one call, links let go unasked, or not said; or the item not off this sketch alone                         -> TO3
 *  - links that would go not counted (the route's count) and asked once before; the confirm step's button not letting them go -> TO4
 *  - a refusal of the route not said in its own words (404, 409 each, 403 each, 401, 5xx)                                    -> TO5
 *  - an item the sketch does not show from the dataset (a drawn one, a stale id, no id) asked of the route                   -> TO6
 *  - Take these off again not offered after a press that placed items, or not for exactly what it placed                     -> TO7
 *  - Take these off again still offered (or acted on) once the sketch has changed since                                       -> TO8
 *  - the panel's control heading larger than the panel's other headings; its take-off form not hidden until chosen           -> TO9
 *  - a yes not bound to the count it was given, or links drawn since the confirm step withdrawn untold (`links_changed`)      -> TO10
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Assertion, Board, BoardsConduit, BoardsConduitOptions, Item, Link, Reader } from "./boardsConduit.js";

const CASE = "c-harbour";
const UNIT = "harbour-unit";
const ALEX = "acct-alex";
const BLAKE = "acct-blake";
const BOARD = `/cases/boards?case=${CASE}&board=b-quay`;
const TAKE_OFF = `/v1/investigations/${CASE}/boards/b-quay/references/take-off`;
const EXPAND = `/v1/investigations/${CASE}/boards/b-quay/references/n-vessel/expand`;

const drawn = (itemId: string, label: string, board = "b-quay"): Assertion => ({ label, grading: null, source_note: "Quay log", source_document: null, asserted_by: ALEX, item_id: itemId, board_id: board });
const ITEMS: Item[] = [
  { id: "n-vessel", type: "Vessel", properties: { name: "Morning Star" }, marking: "OFFICIAL" },
  { id: "n-berth", type: "Location", properties: { name: "Berth 4" }, marking: "OFFICIAL" },
  { id: "n-owner", type: "Person", properties: { family_name: "Okafor" }, marking: "OFFICIAL" },
  { id: "n-secret", type: "Person", properties: { family_name: "Hidden" }, marking: "SECRET" },
  { id: "n-other", type: "Location", properties: { name: "Berth 9" }, marking: "OFFICIAL" },
  { id: "d-tall", type: "Person", properties: { family_name: "Tall" }, marking: "OFFICIAL", drawn: drawn("i-tall", "Tall man") },
];
const LINKS = (): Link[] => [
  { id: "l-tall-vessel", type: "ASSOCIATE_OF", source: "d-tall", target: "n-vessel", marking: "OFFICIAL", drawn: drawn("i-link", "seen aboard") },
  { id: "l-tall-berth", type: "ASSOCIATE_OF", source: "d-tall", target: "n-berth", marking: "OFFICIAL", drawn: drawn("i-link-2", "seen at") },
];
const boards = (): Board[] => [
  { id: "b-quay", case_id: CASE, name: "Quay sketch", created_by: ALEX, created_at: "2026-11-10T09:30:00Z", shared: true, references: ["n-vessel", "n-berth"], drawn: ["d-tall"] },
  { id: "b-shift", case_id: CASE, name: "Night shift", created_by: BLAKE, created_at: "2026-10-21T22:15:00Z", shared: true, references: ["n-vessel"], drawn: [] },
];

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: BoardsConduit;
  options: BoardsConduitOptions;
  cookie: string;
  csrf: string;
}

async function world(more: Partial<BoardsConduitOptions> & { rights?: string[]; as?: string; viewer?: boolean } = {}): Promise<World> {
  const token = bearer();
  const { rights, as, viewer, ...rest } = more;
  const reader: Reader = { token, id: as ?? ALEX, unit: UNIT, rights: rights ?? ["work_boards", "work_graph", "submit_data"], cases: [CASE], viewerCases: viewer === true ? [CASE] : [], clearance: "OFFICIAL-SENSITIVE" };
  const options: BoardsConduitOptions = { readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards: boards(), items: ITEMS, links: [], expand: { neighbours: { "n-vessel": ["n-owner", "n-secret", "n-other", "n-berth"] } }, ...rest };
  const conduit = await boardsConduit(options);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, options, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const postAs = (w: World, path: string, fields: Record<string, string>) => request(w.app).post(path).set("Cookie", w.cookie).type("form").send(new URLSearchParams({ _csrf: w.csrf, ...fields }).toString());
const writes = (calls: readonly { method: string; url: string }[]): string[] => calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.url}`);
const bodies = (w: World): unknown[] => w.conduit.calls.filter((c) => c.method === "POST" && c.url === TAKE_OFF).map((c) => JSON.parse(c.body) as unknown);
const mainOf = (html: string): Document => new JSDOM(withoutCaseBar(html)).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const formsFor = (d: Document, action: string): HTMLFormElement[] => Array.from(d.querySelectorAll<HTMLFormElement>("main form")).filter((f) => f.querySelector<HTMLInputElement>("input[name='action']")?.value === action);
const banner = async (w: World): Promise<string> => words(mainOf((await getAs(w, BOARD)).text).querySelector(".govuk-notification-banner"));
const takeOff = async (w: World, node = "n-vessel", more: Record<string, string> = {}) => postAs(w, BOARD, { action: "take-off", node, ...more });
const quay = (w: World): Board => w.options.boards[0] as Board;

describe("Take off this sketch (0.7.7 W7, seat 2 030)", () => {
  it("TO1: the creator is offered it on each item from the dataset in Loaded items on this sketch, named by the item, never on a drawn one", async () => {
    const w = await world();
    const page = await getAs(w, BOARD);
    expect(page.status).toBe(200);
    const d = mainOf(page.text);
    const rows = formsFor(d, "take-off").filter((f) => f.closest("table") !== null);
    expect(rows.map((f) => f.querySelector<HTMLInputElement>("input[name='node']")?.value)).toEqual(["n-vessel", "n-berth"]);
    for (const f of rows) {
      expect(f.getAttribute("method")).toBe("post");
      expect(f.getAttribute("action")).toBe(BOARD);
      expect(Array.from(f.querySelectorAll("input")).map((i) => i.getAttribute("name")).sort()).toEqual(["_csrf", "action", "node"]);
    }
    expect(rows.map((f) => words(f.querySelector("button")))).toEqual(["Take off this sketch Morning Star", "Take off this sketch Berth 4"]);
    // The drawn item keeps Withdraw, and is never offered this.
    expect(words(d.querySelector("main"))).toContain("Withdraw Tall man");
    expect(formsFor(d, "take-off").some((f) => f.querySelector<HTMLInputElement>("input[name='node']")?.value === "d-tall")).toBe(false);
  });

  it("TO2: it is drawn for no one the route would refuse, and the page asks nothing for one who may not draw", async () => {
    const refused: { rights?: string[]; viewer?: boolean; as?: string }[] = [{ rights: ["work_boards"] }, { viewer: true }, { as: BLAKE }];
    for (const more of refused) {
      const w = await world(more);
      const page = await getAs(w, BOARD);
      expect(page.status).toBe(200);
      expect(formsFor(mainOf(page.text), "take-off"), JSON.stringify(more)).toEqual([]);
      const sent = await takeOff(w);
      // A Viewer who made the sketch is the route's own 403, said in words (the board read alone does not hold the level).
      expect(sent.status, JSON.stringify(more)).toBe("viewer" in more ? 403 : 404);
      expect(writes(w.conduit.calls), JSON.stringify(more)).toEqual("viewer" in more ? [`POST ${TAKE_OFF}`] : []);
    }
  });

  it("TO11: the sketch is opened only with work_boards (the route's own), so no one holding submit_data without it is drawn the page, let alone take-off; work_boards without submit_data is drawn none", async () => {
    // INT's read of W7, point 4: the route takes `submit_data` and `work_boards`; opening the sketch takes `work_boards`, so the person
    // the point names meets the route's 403 on the page itself and is offered nothing to press.
    const without = await world({ rights: ["submit_data"] });
    const page = await getAs(without, BOARD);
    expect(page.status).toBe(403);
    expect(page.text).not.toContain("Take off this sketch");
    expect(writes(without.conduit.calls)).toEqual([]);
    const readOnly = await world({ rights: ["work_boards"] });
    const view = await getAs(readOnly, BOARD);
    expect(view.status).toBe(200);
    expect(formsFor(mainOf(view.text), "take-off")).toEqual([]);
    const both = await world({ rights: ["submit_data", "work_boards"] });
    expect(formsFor(mainOf((await getAs(both, BOARD)).text), "take-off").length, "both rights").toBeGreaterThan(0);
  });

  it("TO3: one post is one call that lets no link go, then a 303 to the sketch, which says it came off this sketch alone", async () => {
    const w = await world();
    const res = await takeOff(w, "n-berth");
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(BOARD);
    expect(writes(w.conduit.calls)).toEqual([`POST ${TAKE_OFF}`]);
    expect(bodies(w)).toEqual([{ node_ids: ["n-berth"], links_go: false, links_expected: 0 }]);
    expect(await banner(w)).toContain("Berth 4 is taken off this sketch. The dataset and the case keep it.");
    expect(quay(w).references).toEqual(["n-vessel"]);
    expect((w.options.boards[1] as Board).references).toEqual(["n-vessel"]);
  });

  it("TO4: links drawn to it on this sketch are counted by the route and asked about once; only that page's button lets them go", async () => {
    const w = await world({ links: LINKS() });
    const asked = await takeOff(w);
    expect(asked.status).toBe(200);
    const d = mainOf(asked.text);
    expect(words(d.querySelector("h1"))).toBe("Take Morning Star off this sketch?");
    expect(words(d.querySelector("main"))).toContain("1 link you drew to it on this sketch will be withdrawn with it.");
    expect(quay(w).references).toEqual(["n-vessel", "n-berth"]);
    expect(w.options.links.every((l) => l.withdrawn !== true)).toBe(true);
    const [confirm] = formsFor(d, "take-off");
    expect(confirm).toBeDefined();
    const fields = Object.fromEntries(Array.from((confirm as HTMLFormElement).querySelectorAll<HTMLInputElement>("input")).map((i) => [i.name, i.value]));
    expect(fields).toMatchObject({ action: "take-off", node: "n-vessel", links_go: "yes", links_expected: "1" });
    expect(words((confirm as HTMLFormElement).querySelector("button"))).toBe("Take it off and withdraw the link");
    const cancel = Array.from(d.querySelectorAll("main a")).find((a) => words(a) === "Cancel and go back to the sketch");
    expect(cancel?.getAttribute("href")).toBe(BOARD);
    const done = await takeOff(w, "n-vessel", { links_go: "yes", links_expected: "1" });
    expect(done.status).toBe(303);
    expect(bodies(w)).toEqual([{ node_ids: ["n-vessel"], links_go: false, links_expected: 0 }, { node_ids: ["n-vessel"], links_go: true, links_expected: 1 }]);
    expect(await banner(w)).toContain("Morning Star is taken off this sketch. 1 link drawn to it was withdrawn with it.");
    expect(quay(w).references).toEqual(["n-berth"]);
    expect(w.options.links.map((l) => [l.id, l.withdrawn === true])).toEqual([["l-tall-vessel", true], ["l-tall-berth", false]]);
  });

  it("TO5: each refusal the route can give is said in its own words", async () => {
    const canned = async (status: number, body: unknown) => world({ takeOff: { answer: { status, body } } });
    const gone = await canned(404, { error: "not_a_placed_reference", detail: "x" });
    expect((await takeOff(gone)).status).toBe(303);
    expect(await banner(gone)).toContain("Nothing was taken off That item is no longer on this sketch as an item from the dataset, or you may not see it.");
    const asDrawn = await canned(409, { error: "drawn_item", detail: "x" });
    await takeOff(asDrawn);
    expect(await banner(asDrawn)).toContain("That item was drawn on this sketch: use Withdraw to take it off.");
    const promoted = await canned(409, { error: "promoted", detail: "x" });
    await takeOff(promoted);
    expect(await banner(promoted)).toContain("revert that promotion first");
    const verified = await canned(409, { error: "sent_back_first", detail: "x" });
    await takeOff(verified);
    expect(await banner(verified)).toContain("ask for it to be sent back first");
    // Item 0.28: a link going with it that a judgement or a dossier uses stops the whole take-off, said, not "could not be read".
    const inUse = await canned(409, { error: "in_use", detail: "This item can't be withdrawn. A judgement or a dossier uses it." });
    expect((await takeOff(inUse)).status).toBe(303);
    expect(await banner(inUse)).toContain("A link drawn to it on this sketch can't be withdrawn: a judgement or a dossier uses it. Nothing was taken off.");
    const right = await canned(403, { detail: { error: "right_required", right: "submit_data" } });
    const a = await takeOff(right);
    expect(a.status).toBe(403);
    expect(words(mainOf(a.text).querySelector("main"))).toContain("You cannot take items off this sketch");
    expect(words(mainOf(a.text).querySelector("main"))).toContain("Ask an administrator");
    const level = await canned(403, { detail: "editor access is needed on this case; this account has viewer" });
    expect(words(mainOf((await takeOff(level)).text).querySelector("main"))).toContain("Editor");
    const notCreator = await canned(403, { error: "not_the_boards_creator", detail: "x" });
    expect((await takeOff(notCreator)).status).toBe(404);
    const boardGone = await canned(404, { error: "board_not_found" });
    expect((await takeOff(boardGone)).status).toBe(404);
    const broken = await canned(500, { detail: "boom" });
    const b = await takeOff(broken);
    expect(b.status).toBe(502);
    expect(words(mainOf(b.text).querySelector("main"))).not.toContain("taken off this sketch.");
    const ended = await canned(401, { detail: "Not authenticated" });
    expect((await takeOff(ended)).status).toBe(401);
    // A yes already given, and the route still counting links: never asked a second time, never said as done.
    const again = await canned(409, { detail: { error: "links_would_go", links: 2, items: 1, message: "x" } });
    expect((await takeOff(again, "n-vessel", { links_go: "yes", links_expected: "2" })).status).toBe(502);
  });

  it("TO6: an item the sketch does not show from the dataset is said in words and the route is not asked; no plain id is the missing page", async () => {
    const w = await world();
    for (const node of ["d-tall", "n-other"]) {
      expect((await takeOff(w, node)).status, node).toBe(303);
      expect(await banner(w), node).toContain("Nothing was taken off");
    }
    for (const node of ["", "..", "a/b"]) expect((await takeOff(w, node)).status, node).toBe(404);
    expect((await takeOff(w, "n-vessel", { links_go: "maybe" })).status).toBe(404);
    // A yes is always given with the count the person was shown, a plain number; anything else is no form of this page.
    for (const count of [undefined, "", "-1", "1.5", "x"]) expect((await takeOff(w, "n-vessel", count === undefined ? { links_go: "yes" } : { links_go: "yes", links_expected: count })).status, String(count)).toBe(404);
    expect(writes(w.conduit.calls)).toEqual([]);
    expect(quay(w).references).toEqual(["n-vessel", "n-berth"]);
  });

  it("TO7: after Show what is linked to it, the banner offers to take exactly what that press placed off again, in one call", async () => {
    const w = await world();
    expect((await postAs(w, BOARD, { action: "expand", node: "n-vessel" })).status).toBe(303);
    const first = mainOf((await getAs(w, BOARD)).text);
    expect(words(first.querySelector(".govuk-notification-banner"))).toContain("2 linked items placed on this sketch.");
    const [offer] = formsFor(first, "take-off-again");
    expect(offer?.closest(".govuk-notification-banner")).not.toBeNull();
    expect(words(offer?.querySelector("button"))).toBe("Take these 2 off again");
    // Its items are the session's, never the page's.
    expect(Array.from(offer?.querySelectorAll("input") ?? []).map((i) => i.getAttribute("name")).sort()).toEqual(["_csrf", "action"]);
    // Still offered on a view of the unchanged sketch.
    expect(formsFor(mainOf((await getAs(w, BOARD)).text), "take-off-again").length).toBe(1);
    w.conduit.calls.splice(0);
    const res = await postAs(w, BOARD, { action: "take-off-again" });
    expect(res.status).toBe(303);
    expect(bodies(w)).toEqual([{ node_ids: ["n-owner", "n-other"], links_go: false, links_expected: 0 }]);
    expect(quay(w).references).toEqual(["n-vessel", "n-berth"]);
    const after = mainOf((await getAs(w, BOARD)).text);
    expect(words(after.querySelector(".govuk-notification-banner"))).toContain("2 items are taken off this sketch again.");
    expect(formsFor(after, "take-off-again")).toEqual([]);
    // Done once: a second post finds no offer, says so, and asks nothing.
    w.conduit.calls.splice(0);
    await postAs(w, BOARD, { action: "take-off-again" });
    expect(writes(w.conduit.calls)).toEqual([]);
  });

  it("TO8: once the sketch has changed since that press, the offer goes, and a post of it asks nothing", async () => {
    const w = await world();
    await postAs(w, BOARD, { action: "expand", node: "n-vessel" });
    expect(formsFor(mainOf((await getAs(w, BOARD)).text), "take-off-again").length).toBe(1);
    // Something else changes the sketch (here, another tab takes Berth 4 off).
    expect((await takeOff(w, "n-berth")).status).toBe(303);
    const changed = mainOf((await getAs(w, BOARD)).text);
    expect(formsFor(changed, "take-off-again")).toEqual([]);
    w.conduit.calls.splice(0);
    const stale = await postAs(w, BOARD, { action: "take-off-again" });
    expect(stale.status).toBe(303);
    expect(writes(w.conduit.calls)).toEqual([]);
    expect(await banner(w)).toContain("The sketch has changed since those items were placed, so they were not taken off.");
    expect(quay(w).references).toEqual(["n-vessel", "n-owner", "n-other"]);
    // A change made outside this page (an item placed from the graph) ends it too: the sketch's own items and links are compared.
    await postAs(w, BOARD, { action: "expand", node: "n-vessel" });
    await getAs(w, BOARD);
    quay(w).references = quay(w).references.filter((id) => id !== "n-owner");
    expect(formsFor(mainOf((await getAs(w, BOARD)).text), "take-off-again")).toEqual([]);
    // And a press that placed nothing offers nothing.
    const none = await world({ expand: { neighbours: { "n-vessel": ["n-berth"] } } });
    await postAs(none, BOARD, { action: "expand", node: "n-vessel" });
    expect(formsFor(mainOf((await getAs(none, BOARD)).text), "take-off-again")).toEqual([]);
    expect(writes(none.conduit.calls)).toEqual([`POST ${EXPAND}`]);
  });

  it("TO10: a link drawn after the confirm step was shown is never withdrawn untold: the route refuses, nothing is written, and the page asks again with the new count", async () => {
    const w = await world({ links: LINKS() });
    const asked = mainOf((await takeOff(w)).text);
    expect(words(asked.querySelector("main"))).toContain("1 link you drew to it on this sketch will be withdrawn with it.");
    // Meanwhile (another tab), a second link is drawn to Morning Star on this sketch.
    w.options.links.push({ id: "l-tall-vessel-2", type: "OWNS", source: "d-tall", target: "n-vessel", marking: "OFFICIAL", drawn: drawn("i-link-3", "owns") });
    const stale = await takeOff(w, "n-vessel", { links_go: "yes", links_expected: "1" });
    expect(stale.status).toBe(200);
    expect(bodies(w).at(-1)).toEqual({ node_ids: ["n-vessel"], links_go: true, links_expected: 1 });
    expect(quay(w).references).toEqual(["n-vessel", "n-berth"]);
    expect(w.options.links.every((l) => l.withdrawn !== true)).toBe(true);
    const again = mainOf(stale.text);
    expect(words(again.querySelector("main"))).toContain("The links drawn to it on this sketch have changed since you were asked.");
    expect(words(again.querySelector("main"))).toContain("2 links you drew to it on this sketch will be withdrawn with it.");
    const [confirm] = formsFor(again, "take-off");
    const fields = Object.fromEntries(Array.from((confirm as HTMLFormElement).querySelectorAll<HTMLInputElement>("input")).map((i) => [i.name, i.value]));
    expect(fields).toMatchObject({ node: "n-vessel", links_go: "yes", links_expected: "2" });
    expect((await takeOff(w, "n-vessel", { links_go: "yes", links_expected: "2" })).status).toBe(303);
    expect(await banner(w)).toContain("Morning Star is taken off this sketch. 2 links drawn to it were withdrawn with it.");
    expect(w.options.links.filter((l) => l.withdrawn === true).map((l) => l.id).sort()).toEqual(["l-tall-vessel", "l-tall-vessel-2"]);
  });

  it("TO9: in the panel, Show what is linked to it is headed at the panel's heading size, and Take off this sketch waits, hidden, for a chosen item", async () => {
    const w = await world();
    const d = mainOf((await getAs(w, BOARD)).text);
    const legend = d.querySelector("#board-expand fieldset > legend");
    expect(legend?.className).toContain("govuk-fieldset__legend--s");
    expect(legend?.className).not.toContain("govuk-fieldset__legend--m");
    // With no script the control is shown, with its own choice of item.
    expect(d.querySelector("#board-expand")?.hasAttribute("hidden")).toBe(false);
    const panelForm = d.querySelector<HTMLFormElement>("aside.board-panel #board-takeoff");
    expect(panelForm).not.toBeNull();
    expect(panelForm?.hasAttribute("hidden")).toBe(true);
    expect(panelForm?.querySelector<HTMLInputElement>("input[name='node']")?.value).toBe("");
    expect(words(panelForm?.querySelector("button"))).toBe("Take off this sketch");
  });
});
