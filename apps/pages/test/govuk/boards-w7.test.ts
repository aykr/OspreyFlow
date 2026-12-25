/**
 * 0.7.7 W7 (hand-off 010, control 5): *Show what is linked to it*, on the sketch's item panel and in its tables. `POST …/boards/{b}/
 * references/{n}/expand`, asked as the person; nothing is added to the data. The route is unchanged.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the control not drawn for a creator at Editor level holding both rights                          -> W7-1
 *  - the control drawn for a person the route would refuse (no right, a Viewer, not the creator)      -> W7-2
 *  - one post not one call, or not said as placed, or not a 303 to the sketch                          -> W7-3
 *  - more than the limit placed or said without its count and the limit                               -> W7-4
 *  - a refusal of the route not said in its own words (401, 403 each, 404, 409, 5xx)                   -> W7-5
 *  - an item that is not on the sketch asked of the route                                             -> W7-6
 *  - nothing more linked said as a failure, or as placed                                              -> W7-7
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
import type { Board, BoardsConduit, BoardsConduitOptions, Item, Reader } from "./boardsConduit.js";

const CASE = "c-harbour";
const UNIT = "harbour-unit";
const ALEX = "acct-alex";
const BLAKE = "acct-blake";
const BOARD = `/cases/boards?case=${CASE}&board=b-quay`;
const EXPAND = `/v1/investigations/${CASE}/boards/b-quay/references/n-vessel/expand`;

const ITEMS: Item[] = [
  { id: "n-vessel", type: "Vessel", properties: { name: "Morning Star" }, marking: "OFFICIAL" },
  { id: "n-berth", type: "Location", properties: { name: "Berth 4" }, marking: "OFFICIAL" },
  { id: "n-owner", type: "Person", properties: { family_name: "Okafor" }, marking: "OFFICIAL" },
  { id: "n-secret", type: "Person", properties: { family_name: "Hidden" }, marking: "SECRET" },
  { id: "n-other", type: "Location", properties: { name: "Berth 9" }, marking: "OFFICIAL" },
];
const boards = (): Board[] => [
  { id: "b-quay", case_id: CASE, name: "Quay sketch", created_by: ALEX, created_at: "2026-11-10T09:30:00Z", shared: true, references: ["n-vessel", "n-berth"], drawn: [] },
  { id: "b-shift", case_id: CASE, name: "Night shift", created_by: BLAKE, created_at: "2026-10-21T22:15:00Z", shared: true, references: ["n-other"], drawn: [] },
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
  const options: BoardsConduitOptions = { readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards: boards(), items: ITEMS, links: [], expand: { neighbours: { "n-vessel": ["n-owner", "n-secret", "n-berth"] } }, ...rest };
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
const mainOf = (html: string): Document => new JSDOM(withoutCaseBar(html)).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const expandForms = (d: Document): HTMLFormElement[] => Array.from(d.querySelectorAll<HTMLFormElement>("main form")).filter((f) => f.querySelector<HTMLInputElement>("input[name='action']")?.value === "expand");
const said = async (w: World): Promise<string> => words(mainOf((await getAs(w, BOARD)).text).querySelector(".govuk-notification-banner"));
const expandNode = async (w: World, node = "n-vessel") => postAs(w, BOARD, { action: "expand", node });

describe("Show what is linked to it, on the sketch (0.7.7 W7)", () => {
  it("W7-1: the creator is offered it once, in the sketch's panel: its items by name, one button, and an item named by its id, never by its place", async () => {
    const w = await world();
    const page = await getAs(w, BOARD);
    expect(page.status).toBe(200);
    const forms = expandForms(mainOf(page.text));
    expect(forms.length).toBe(1);
    const f = forms[0] as HTMLFormElement;
    expect(f.getAttribute("method")).toBe("post");
    expect(f.getAttribute("action")).toBe(BOARD);
    expect(Array.from(f.querySelectorAll("input[type='hidden']")).map((i) => i.getAttribute("name")).sort()).toEqual(["_csrf", "action"]);
    // REQ-006: a short choice is radios, in a group named for what it is.
    expect(words(f.querySelector("fieldset > legend"))).toBe("Show what is linked to");
    const radios = Array.from(f.querySelectorAll<HTMLInputElement>("input[type='radio'][name='node']"));
    expect(radios.map((r) => [r.value, words(f.querySelector(`label[for='${r.id}']`))])).toEqual([["n-vessel", "Morning Star"], ["n-berth", "Berth 4"]]);
    expect(words(f.querySelector("button"))).toBe("Show what is linked to it");
    expect(words(mainOf(page.text).querySelector("main"))).toContain("Places its linked items on this sketch. Nothing is added to the dataset.");
    expect(words(mainOf(page.text).querySelector("main"))).not.toMatch(/n-vessel|n-berth/);
  });

  it("W7-2: it is drawn for no one the route would refuse: without the rights, a Viewer, or another person's sketch", async () => {
    for (const more of [{ rights: ["work_boards"] }, { viewer: true }, { as: BLAKE }]) {
      const w = await world(more);
      const page = await getAs(w, BOARD);
      expect(page.status).toBe(200);
      expect(expandForms(mainOf(page.text)), JSON.stringify(more)).toEqual([]);
      // The page asks nothing for one who may not draw (a 404); a Viewer who made the sketch is the route's own 403, said in words.
      const sent = await expandNode(w);
      expect(sent.status, JSON.stringify(more)).toBe("viewer" in more ? 403 : 404);
      expect(writes(w.conduit.calls), JSON.stringify(more)).toEqual("viewer" in more ? [`POST ${EXPAND}`] : []);
    }
  });

  it("W7-3: one post is one call to the route, then a 303 to the sketch, which says how many it placed", async () => {
    const w = await world();
    const res = await expandNode(w);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(BOARD);
    expect(writes(w.conduit.calls)).toEqual([`POST ${EXPAND}`]);
    // The secret item is never placed or counted (rule 3); the berth was on the sketch already.
    expect(await said(w)).toContain("1 linked item placed");
    expect(w.options.boards[0]?.references).toEqual(["n-vessel", "n-berth", "n-owner"]);
    // 0.7.7 W7 (seat 2 030): said again only with its offer to take it off again, while the sketch is unchanged since (boards-w7-takeoff.test.ts
    // TO7, TO8); a press that placed nothing is said once.
    expect(await said(w)).toContain("Take this off again");
  });

  it("W7-4: more than the limit places nothing and says how many are linked, the limit, and what to do instead", async () => {
    const w = await world({ expand: { neighbours: { "n-vessel": ["n-owner", "n-berth", "n-other"] }, limit: 2 } });
    const res = await expandNode(w);
    expect(res.status).toBe(303);
    expect(await said(w)).toContain("3 items are linked to it, more than the 2 one expand places. Search the case and place the ones you want instead.");
    expect(w.options.boards[0]?.references).toEqual(["n-vessel", "n-berth"]);
  });

  it("W7-5: each refusal the route can give is said in its own words", async () => {
    const none = await world({ expand: { neighbours: {}, answer: { status: 403, body: { detail: { error: "right_required", right: "submit_data" } } } } });
    const a = await expandNode(none);
    expect(a.status).toBe(403);
    expect(words(mainOf(a.text).querySelector("main"))).toContain("Ask an administrator");
    const level = await world({ expand: { neighbours: {}, answer: { status: 403, body: { detail: "editor access is needed on this case; this account has viewer" } } } });
    const b = await expandNode(level);
    expect(b.status).toBe(403);
    expect(words(mainOf(b.text).querySelector("main"))).toContain("Editor");
    const gone = await world({ expand: { neighbours: {}, answer: { status: 404, body: { error: "item_not_found" } } } });
    expect((await expandNode(gone)).status).toBe(303);
    expect(await said(gone)).toContain("no longer on this sketch, or you may not see it");
    const broken = await world({ expand: { neighbours: {}, answer: { status: 500, body: { detail: "boom" } } } });
    const c = await expandNode(broken);
    expect(c.status).toBe(502);
    expect(words(mainOf(c.text).querySelector("main"))).not.toContain("placed");
    const ended = await world({ expand: { neighbours: {}, answer: { status: 401, body: { detail: "Not authenticated" } } } });
    expect((await expandNode(ended)).status).toBe(401);
  });

  it("W7-6: a value that is no item's id is the page of a path nothing serves; the route is not asked", async () => {
    const w = await world();
    for (const node of ["", "..", "a/b"]) expect((await expandNode(w, node)).status, node).toBe(404);
    expect(writes(w.conduit.calls)).toEqual([]);
  });

  it("W7-8: a stale page naming an item no longer on the sketch says so in words, asks nothing, and never acts on a different item", async () => {
    const w = await world();
    // The page is drawn with Berth 4 second; then Berth 4 leaves the sketch, so the place it had now holds nothing, and Morning Star moves up.
    const stale = await getAs(w, BOARD);
    const ids = Array.from(mainOf(stale.text).querySelectorAll<HTMLInputElement>("input[type='radio'][name='node']")).map((r) => r.value);
    expect(ids).toEqual(["n-vessel", "n-berth"]);
    (w.options.boards[0] as Board).references = ["n-vessel"];
    const sent = await expandNode(w, "n-berth");
    expect(sent.status).toBe(303);
    expect(await said(w)).toContain("That item is no longer on this sketch, or you may not see it. Nothing was placed.");
    expect(writes(w.conduit.calls)).toEqual([]);
    expect(w.options.boards[0]?.references).toEqual(["n-vessel"]);
    // And an item that moved to another place in the picture is still the one asked: the route is asked for it by its id.
    (w.options.boards[0] as Board).references = ["n-berth", "n-vessel"];
    await expandNode(w, "n-vessel");
    expect(writes(w.conduit.calls)).toEqual([`POST ${EXPAND}`]);
  });

  it("W7-7: when nothing more is linked, it says so and does not say it placed anything", async () => {
    const w = await world({ expand: { neighbours: { "n-vessel": ["n-berth"] } } });
    expect((await expandNode(w)).status).toBe(303);
    const says = await said(w);
    expect(says).toContain("Nothing more is linked to it that you may see");
    expect(says).not.toMatch(/\d+ linked items? placed/);
  });
});
