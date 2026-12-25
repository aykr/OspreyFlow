/**
 * Start a drawing, New case's second page (0.7.5 group 7; the final prototype's "New case, Start a drawing"; R87: no drawn datasets): scenario
 * ND of `spec/08_ACCEPTANCE_SCENARIOS.md`. A drawing is a case called "Drawing: <what is drawn>" on one dataset of the person's unit, with the
 * person as its Author, and that case's board; the page makes the case (`POST /v1/investigations`), then the board (`POST …/boards`, a blank
 * one named for what is drawn), and opens the board. No new read and no new route: both writes exist and are refused as the fixture refuses them
 * (`casesConduit.ts` models the board's write with its two rights, the Editor level and the body's shape).
 *
 *  - the form: pager, title, the unit's datasets, no script                                           -> ND1
 *  - a post: the case, then the board, then the board's page                                           -> ND2
 *  - nothing drawn, no dataset, a name too long: said, nothing sent                                    -> ND3
 *  - the dataset refused: said against the choice, the words kept                                      -> ND4
 *  - a person who may not make cases is told so, and no form is drawn                                  -> ND5
 *  - the board not made: the case stays made and the person lands at its boards                        -> ND6
 *  - any other shape of post, or another `drawing` value, is a page that is not there                  -> ND7
 */
import { JSDOM } from "jsdom";
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { DRAWING_WORDS } from "../../server/views/casesWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { byRole, casesConduit } from "./casesConduit.js";
import type { Case, CasesConduit, Reader, UnitDataset } from "./casesConduit.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

const UNIT = "harbour-unit";
const QUAY = "ds-01HQUAY7";
const DATASETS: UnitDataset[] = [
  { id: QUAY, name: "Quay ledger", owning_unit: UNIT },
  { id: "ds-01HOTHER8", name: "Another unit's extract", owning_unit: "other-unit" },
];
const CASES: Case[] = [];
const MAKER = ["create_case", ...INVESTIGATE_PARTS, "submit_data"];

const conduits: CasesConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: CasesConduit;
  cookie: string;
  csrf: string;
}

async function world(rights: string[] = MAKER, answers: Record<string, unknown> = {}): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, unit: UNIT, rights, levels: {}, hidden: [] };
  const conduit = await casesConduit(byRole({ ...answers, readers: [reader], cases: CASES, datasets: DATASETS }));
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    sessionEvents: { report: async () => undefined, settled: async () => undefined, misses: 0 },
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const FORM = "/cases?new=1&drawing=1";
const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const postAs = (w: World, path: string, pairs: [string, string][]) =>
  request(w.app).post(path).set("Cookie", w.cookie).type("form").send(new URLSearchParams([["_csrf", w.csrf], ...pairs]).toString());
const calls = (c: CasesConduit): string[] => c.calls.map((call) => `${call.method} ${call.url}`);
const said = (html: string): string => textOf(html).replace(/\s+/g, " ").trim();

describe("Start a drawing on the GOV.UK tree (scenario ND)", () => {
  it("ND1: the form names what is drawn, offers the unit's datasets alone and posts to its own address", async () => {
    const w = await world();
    const page = await getAs(w, FORM);
    expect(page.status).toBe(200);
    const text = said(page.text);
    expect(text).toContain(DRAWING_WORDS.title);
    expect(text).toContain(DRAWING_WORDS.lede);
    expect(text).toContain("Quay ledger");
    expect(text).not.toContain("Another unit's extract");
    expect(page.text).toContain('action="/cases?new=1&amp;drawing=1"');
    expect(page.text).toContain('href="/cases?new=1"');
    // No script of the page's own: the only script elements are data (the frame's JSON), never code.
    for (const m of page.text.matchAll(/<script\b([^>]*)>/g)) expect(m[1]).toContain("application/json");
    expect(page.text).toContain('name="title"');
    // The page asks the rights, then the datasets, and writes nothing (the frame reads after them are the layout's).
    expect(calls(w.conduit).slice(0, 2)).toEqual(["GET /v1/me/rights", "GET /v1/datasets"]);
    expect(calls(w.conduit).filter((c) => c.startsWith("POST"))).toEqual([]);
  });

  it("ND1b: New case links to Start a drawing, and the drawing's page links back", async () => {
    const w = await world();
    const form = await getAs(w, "/cases?new=1");
    expect(form.text).toContain('href="/cases?new=1&amp;drawing=1"');
    const back = await getAs(w, FORM);
    expect(back.text).toContain('href="/cases?new=1"');
  });

  it("ND1c (izi 018, p11): Your cases offers Start a drawing as a secondary button beside New case, where New case is offered", async () => {
    const w = await world();
    const list = await getAs(w, "/cases");
    expect(list.status).toBe(200);
    const d = new JSDOM(list.text).window.document;
    const group = d.querySelector(".app-actions");
    expect(group, "a button group holding the two").not.toBeNull();
    const links = Array.from((group as Element).querySelectorAll("a")).map((a) => [a.textContent?.trim(), a.getAttribute("href"), a.classList.contains("govuk-button--secondary")]);
    expect(links).toEqual([["New case", "/cases?new=1", false], ["Start a drawing", "/cases?new=1&drawing=1", true]]);
  });

  it("ND1d (izi 018, p12): New case points at the analyst's section of How this works, a section that exists on that page", async () => {
    const w = await world();
    const form = await getAs(w, "/cases?new=1");
    const d = new JSDOM(form.text).window.document;
    const link = Array.from(d.querySelectorAll("main a")).find((a) => a.textContent?.trim() === "How cases and data work");
    expect(link, "the link").toBeDefined();
    const href = link?.getAttribute("href") ?? "";
    expect(href).toBe("/how-this-works#analyst");
    const target = await getAs(w, "/how-this-works");
    expect(target.status).toBe(200);
    expect(new JSDOM(target.text).window.document.getElementById("analyst"), "the section the link names").not.toBeNull();
  });

  it("ND2: a post makes the case called for the drawing, then its blank board, and opens the board", async () => {
    const w = await world();
    const res = await postAs(w, FORM, [["title", "  Wing F phone ring "], ["dataset_id", QUAY]]);
    expect(res.status).toBe(303);
    expect(calls(w.conduit)).toEqual(["POST /v1/investigations", `POST /v1/investigations/c-made-1/boards`]);
    expect(w.conduit.cases[0]?.name).toBe("Drawing: Wing F phone ring");
    expect(w.conduit.boards).toEqual([{ case_id: "c-made-1", name: "Wing F phone ring" }]);
    expect(String(res.headers["location"])).toBe("/cases/boards?case=c-made-1&board=b-made-1");
  });

  it("ND3: nothing drawn, no dataset or a name too long is said, the words kept, and nothing is sent", async () => {
    const w = await world();
    const none = await postAs(w, FORM, [["title", ""], ["dataset_id", QUAY]]);
    expect(none.status).toBe(422);
    expect(said(none.text)).toContain(DRAWING_WORDS.titleError);
    const noData = await postAs(w, FORM, [["title", "Wing F"]]);
    expect(noData.status).toBe(422);
    expect(said(noData.text)).toContain("Choose the dataset this case reads");
    expect(noData.text).toContain('value="Wing F"');
    const long = await postAs(w, FORM, [["title", "x".repeat(181)], ["dataset_id", QUAY]]);
    expect(long.status).toBe(422);
    expect(said(long.text)).toContain(DRAWING_WORDS.tooLong);
    expect(calls(w.conduit).filter((c) => c.startsWith("POST"))).toEqual([]);
  });

  it("ND4: a dataset the route refuses is said against the choice and no board is made", async () => {
    const w = await world();
    const res = await postAs(w, FORM, [["title", "Wing F"], ["dataset_id", "ds-01HOTHER8"]]);
    expect(res.status).toBe(422);
    expect(said(res.text)).toContain("That dataset cannot be used for a new case");
    expect(w.conduit.boards).toEqual([]);
  });

  it("ND5: someone who may not make cases is told so, and is offered no form", async () => {
    const w = await world([...INVESTIGATE_PARTS]);
    const page = await getAs(w, FORM);
    expect(said(page.text)).toContain("You cannot make cases");
    expect(page.text).not.toContain('name="title"');
    const posted = await postAs(w, FORM, [["title", "Wing F"], ["dataset_id", QUAY]]);
    expect(posted.status).toBe(403);
    expect(w.conduit.boards).toEqual([]);
  });

  it("ND6: a case made whose board is refused stays made, and the person is taken to its boards", async () => {
    // Without submit_data the real route refuses the board (403), after the case was made: the page does not undo the case.
    const w = await world(["create_case", ...INVESTIGATE_PARTS]);
    const res = await postAs(w, FORM, [["title", "Wing F"], ["dataset_id", QUAY]]);
    expect(res.status).toBe(303);
    expect(String(res.headers["location"])).toBe("/cases/boards?case=c-made-1");
    expect(w.conduit.cases.map((c) => c.name)).toContain("Drawing: Wing F");
    expect(w.conduit.boards).toEqual([]);
  });

  it("ND7: another `drawing` value, or a field no post of the form sends, is a page that is not there", async () => {
    const w = await world();
    expect((await getAs(w, "/cases?new=1&drawing=2")).status).toBe(404);
    expect((await postAs(w, "/cases?new=1&drawing=2", [["title", "x"]])).status).toBe(404);
    expect((await postAs(w, FORM, [["title", "x"], ["dataset_id", QUAY], ["name", "y"]])).status).toBe(404);
    expect(calls(w.conduit).filter((c) => c.startsWith("POST"))).toEqual([]);
  });
});
