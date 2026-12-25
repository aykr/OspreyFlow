/**
 * *Bring into this case* on the person page (W2 follow-up; hand-off 018, D-436; ADR-143 Amendment 14):
 *
 *   GET  /cases/person?case=<case>&node=<anchor>&bring=<record>   the form: which of your sketches, the grade, and what the copy means
 *   POST /cases/person?case=<case>&node=<anchor>&bring=<record>   one `POST /v1/investigations/{case}/people/{record}/bring`, then a 303
 *                                                                 back to the person page, which says what was done once
 *
 * Against the fixture Conduit (`personConduit.ts`), which refuses in the route's own order (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Bring offered to someone the route would refuse (no submit_data, a Viewer), or on a record already in this case           -> PB1
 *  - the copy sent before the page says this case's readers will see it                                                      -> PB2
 *  - a refusal said in other words than its own, or as a page nothing serves when it is not one                             -> PB3
 *  - more or less than one POST, a body with other fields, the anti-forgery token sent on, another person's bearer;
 *    no 303, the banner not said, or said twice                                                                               -> PB4
 *  - a form problem (no sketch, no grade) sent to the route, or not said beside its field                                    -> PB5
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { checkPage } from "../kit/pageRules.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { BROUGHT_ALREADY, RYAN_CAPS, THIS_CASE, UNIT, WORLD, levelsOf, personConduit } from "./personConduit.js";
import type { Canned, Level, PersonConduit, PersonReader, PersonWorld } from "./personConduit.js";

const conduits: PersonConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const PAGE = `/cases/person?case=${THIS_CASE}&node=p-ryan`;
const FORM = `${PAGE}&bring=p-ryancaps`;
const BRING = `POST /v1/investigations/${THIS_CASE}/people/p-ryancaps/bring`;
const NOWHERE = "/nothing-is-served-here";
const SAYS_READERS = "This case's readers will see the copy, whether or not they can open the case it came from. The copy does not name that case.";
const GOOD = { board: "b-mine", "grade.source": "B", "grade.intelligence": "2", "grade.handling": "P", scheme: "3x5x2" };

interface Opened {
  status: number;
  html: string;
  text: string;
  location: string | undefined;
}

interface Session {
  get(path: string): Promise<Opened>;
  post(path: string, fields: Record<string, string>, token?: string): Promise<Opened>;
  csrf(path?: string): Promise<string>;
}

interface World extends Session {
  conduit: PersonConduit;
  reader: PersonReader;
  brought: unknown[];
  /** 020: the same reader in a session of their own (a new app, a new sign-in) against the same Conduit: nothing of this session's. */
  another(): Promise<Session>;
}

interface WorldOptions {
  rights?: string[];
  levels?: Record<string, Level | undefined>;
  bring_answer?: Canned;
  bring_no_answer?: boolean;
  unknownBearer?: boolean;
  /** The world in place of `WORLD`. */
  world?: PersonWorld;
  /** The reader's account id: the boards they made are theirs. */
  id?: string;
}

/** A signed-in session of the pages service, as `token`, against `conduit`. */
async function sessionOf(conduit: PersonConduit, token: string): Promise<Session> {
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 1024, uploadMaxBytes: 1024 * 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const opened = (res: { status: number; text: string; headers: Record<string, string> }): Opened => ({ status: res.status, html: res.text, text: textOf(res.text), location: res.headers["location"] });
  const s: Session = {
    async get(path) {
      return opened(await request(app).get(path).set("Cookie", cookie));
    },
    async csrf(path = "/") {
      return csrfFromPage((await request(app).get(path).set("Cookie", cookie)).text);
    },
    async post(path, fields, given) {
      const body = new URLSearchParams({ _csrf: given ?? (await s.csrf()), ...fields }).toString();
      return opened(await request(app).post(path).set("Cookie", cookie).type("form").send(body));
    },
  };
  return s;
}

/** A holder of both rights at Editor of this case, unless told otherwise. */
async function world(options: WorldOptions = {}): Promise<World> {
  const token = bearer();
  const brought: unknown[] = [];
  const reader: PersonReader = { token, id: options.id ?? "acct-reader", unit: UNIT, rights: options.rights ?? ["investigate", "submit_data"], levels: levelsOf({ [THIS_CASE]: "editor", ...options.levels }) };
  const conduit = await personConduit({
    readers: options.unknownBearer === true ? [] : [reader],
    world: options.world ?? WORLD,
    brought,
    ...(options.bring_answer ? { bring_answer: options.bring_answer } : {}),
    ...(options.bring_no_answer ? { bring_no_answer: true } : {}),
  });
  conduits.push(conduit);
  const first = await sessionOf(conduit, token);
  conduit.calls.splice(0);
  return { ...first, conduit, reader, brought, another: () => sessionOf(conduit, token) };
}

const doc = (html: string): Document => new JSDOM(html).window.document;
const said = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const mainOf = (html: string): Element => doc(html).querySelector("main") as Element;
const bringLinks = (html: string): [string, string, string][] =>
  Array.from(mainOf(html).querySelectorAll("a")).filter((a) => said(a) === "Bring into this case").map((a) => [said(a), a.getAttribute("href") ?? "", a.getAttribute("aria-label") ?? ""]);
const posts = (c: PersonConduit): string[] => c.calls.filter((call) => call.method !== "GET" && call.url !== "/v1/session-events").map((call) => `${call.method} ${call.url}`);
const errorsOf = (html: string): string[] => Array.from(doc(html).querySelectorAll(".govuk-error-summary li")).map((li) => said(li));

describe("Bring into this case on the person page (hand-off 018)", () => {
  it("PB1: offered only to a holder of submit_data at Editor of this case, and only on a record that is not in this case", async () => {
    const holder = await (await world()).get(PAGE);
    expect(holder.status).toBe(200);
    // Ryan VANCE is in Vance family visits alone; the two records this case reads are offered none.
    expect(bringLinks(holder.html)).toEqual([["Bring into this case", FORM, "Bring Ryan VANCE into this case"]]);
    await checkPage({ html: holder.html, url: PAGE });
    for (const [why, options] of [
      ["no submit_data", { rights: ["investigate"] }],
      ["a Viewer of this case", { levels: { [THIS_CASE]: "viewer" } }],
    ] as [string, WorldOptions][]) {
      const page = await (await world(options)).get(PAGE);
      expect(page.status, why).toBe(200);
      expect(bringLinks(page.html), why).toEqual([]);
      expect(page.text, why).not.toContain("Bring into this case");
    }
    // A record of this case has no form: the address made by hand says so in the route's words (039 (e): after its gates, as the
    // route asks). A record the read does not give, or an address of no plain record, is the page of a path nothing serves.
    const w = await world();
    for (const here of [`${PAGE}&bring=p-rvance`, `${PAGE}&bring=p-ryan`]) {
      const page = await w.get(here);
      expect(page.status, here).toBe(409);
      expect(page.text, here).toContain("This record is in this case already: place it on your sketch.");
    }
    const nowhere = await w.get(NOWHERE);
    for (const bad of [`${PAGE}&bring=p-hidden`, `${PAGE}&bring=..`, `${PAGE}&bring=a&bring=b`]) {
      const page = await w.get(bad);
      expect(page.status, bad).toBe(404);
      expect(page.text, bad).toBe(nowhere.text);
    }
    // A hand-made form address for a reader the route would refuse says why, before anything is sent.
    const viewer = await (await world({ levels: { [THIS_CASE]: "viewer" } })).get(FORM);
    expect(viewer.status).toBe(403);
    expect(viewer.text).toContain("You need to be this case's Editor to bring a record into this case.");
    const noRight = await (await world({ rights: ["investigate"] })).get(FORM);
    expect(noRight.status).toBe(403);
    expect(noRight.text).toContain("You need the right to submit data to bring a record into this case.");
  });

  it("PB2: the form says, before anything is sent, that this case's readers will see the copy; it sends nothing itself", async () => {
    const w = await world();
    const form = await w.get(FORM);
    expect(form.status).toBe(200);
    const main = mainOf(form.html);
    expect(said(main.querySelector("h1"))).toBe("Bring Ryan VANCE into this case");
    const formEl = main.querySelector("form") as Element;
    expect(formEl.getAttribute("method")).toBe("post");
    expect(formEl.getAttribute("action")).toBe(FORM);
    // The sentence stands in the form, before its button.
    const text = said(formEl);
    expect(text).toContain(SAYS_READERS);
    expect(text.indexOf(SAYS_READERS)).toBeLessThan(text.indexOf("Bring into this case"));
    // The person's own sketches only (never one shared by someone else, never another's private one), and the grade's three parts.
    expect(Array.from(formEl.querySelectorAll('input[name="board"]')).map((i) => [i.getAttribute("value"), said(doc(form.html).querySelector(`label[for="${i.id}"]`))])).toEqual([
      ["b-mine", "Vance associates"],
      ["b-second", "Throw-over routes"],
    ]);
    expect(said(formEl.querySelector("fieldset legend"))).toContain("Which of your sketches");
    expect(text).toContain("Grading (3x5x2)");
    for (const part of ["source", "intelligence", "handling"]) expect(formEl.querySelectorAll(`input[name="grade.${part}"]`).length, part).toBeGreaterThan(0);
    expect(formEl.querySelector('input[name="_csrf"]')).not.toBeNull();
    expect(posts(w.conduit)).toEqual([]);
    await checkPage({ html: form.html, url: FORM });
  });

  it("PB3: each refusal is said in its own words", async () => {
    const cases: [string, WorldOptions, Record<string, string>, number, string][] = [
      ["no submit_data", { rights: ["investigate"] }, GOOD, 403, "You need the right to submit data to bring a record into this case."],
      // The person read asks the graph's part first (`CASE_GRAPH_READS` as `work_graph`): its refusal, naming the part as Admin does, comes
      // before the form is posted.
      ["no work_graph", { rights: ["submit_data"] }, GOOD, 403, "You need the right “Work graph” to see a person's records."],
      ["a Viewer", { levels: { [THIS_CASE]: "viewer" } }, GOOD, 403, "You need to be this case's Editor to bring a record into this case."],
      ["a sketch shared by someone else", {}, { ...GOOD, board: "b-theirs" }, 403, "Only the person who made a sketch draws on it. Choose one of your own sketches."],
      ["a sketch not seen", {}, { ...GOOD, board: "b-private" }, 404, "That sketch could not be found. Choose one of your own sketches."],
      ["a grade of another scheme", {}, { ...GOOD, scheme: "5x5x5", "grade.handling": "1" }, 422, "Grade it in this deployment's grading scheme"],
      ["not in the model", { bring_answer: { status: 422, body: { error: "not_in_the_model", detail: "Person is not a type of this case's model: ask a data engineer to add it" } } }, GOOD, 422, "This case's model has no type for this record, so it cannot be copied here. Ask a data engineer to add it."],
      ["above the ceiling", { bring_answer: { status: 409, body: { error: "above_the_ceiling", detail: "SECRET is above this case's ceiling" } } }, GOOD, 409, "This record is marked higher than this case may hold, so it cannot be copied here."],
      ["above the deployment", { bring_answer: { status: 422, body: { error: "above_the_deployments_highest_marking", detail: "x", problems: ["x"] } } }, GOOD, 422, "This record is marked above the highest marking this deployment holds."],
    ];
    for (const [why, options, fields, status, words] of cases) {
      const w = await world(options);
      const page = await w.post(FORM, fields);
      expect(page.status, why).toBe(status);
      expect(page.text, why).toContain(words);
      expect(page.text, why).not.toContain("Page not found");
      expect(w.brought, why).toEqual([]);
    }
    // Already in this case: the route's 409, in its words (039 (b): the page sends the post; the route refuses it).
    const w = await world();
    const already = await w.post(`${PAGE}&bring=p-rvance`, GOOD);
    expect(already.status).toBe(409);
    expect(already.text).toContain("This record is in this case already: place it on your sketch.");
    expect(w.conduit.calls.filter((c) => c.url.endsWith("/bring")).map((c) => c.method)).toEqual(["POST"]);
    // 024: the route's own refusal of a second Bring (brought after the page read the person), in the route's words.
    const twice = await (await world({ bring_answer: { status: 409, body: BROUGHT_ALREADY } })).post(FORM, GOOD);
    expect(twice.status).toBe(409);
    expect(twice.text).toContain("This record has already been brought into this case.");
    const raced = await (await world({ bring_answer: { status: 409, body: { detail: { error: "already_in_this_case", message: "This record is in this case already: place it on your sketch." } } } })).post(FORM, GOOD);
    expect(raced.status).toBe(409);
    expect(raced.text).toContain("This record is in this case already: place it on your sketch.");
    // The record or the one it is matched to no longer seen (the route's 404 `item_not_found`), said on the form.
    const gone = await (await world({ bring_answer: { status: 404, body: { error: "item_not_found" } } })).post(FORM, GOOD);
    expect(gone.status).toBe(404);
    expect(gone.text).toContain("This record, or the record it is matched to, can no longer be seen. Nothing was brought.");
    // A record the read does not give (one of a case the reader cannot open): the page of a path nothing serves, nothing sent.
    const hidden = await w.post(`${PAGE}&bring=p-hidden`, GOOD);
    expect(hidden.status).toBe(404);
    expect(w.brought).toEqual([]);
    // No level, another unit's case, no such case: the page of a path nothing serves.
    const nowhere = await w.get(NOWHERE);
    for (const path of ["/cases/person?case=c-wingc&node=p-hidden&bring=p-ryancaps", "/cases/person?case=c-none&node=p-ryan&bring=p-ryancaps"]) {
      const page = await w.post(path, GOOD);
      expect(page.status, path).toBe(404);
      expect(page.text, path).toBe(nowhere.text);
    }
    // A session the provider ended, a fault, no answer: said, never as done.
    const ended = await (await world({ unknownBearer: true })).post(FORM, GOOD);
    expect(ended.status).toBe(401);
    expect(ended.text).toMatch(/sign in again/i);
    for (const options of [{ bring_answer: { status: 500, body: { detail: "boom" } } }, { bring_no_answer: true }, { bring_answer: { status: 201, body: { nonsense: true } } }] as WorldOptions[]) {
      const page = await (await world(options)).post(FORM, GOOD);
      expect(page.status).toBe(502);
      expect(page.text).toContain("It is not known whether the record was brought: look at your sketch before you try again.");
      expect(page.text).not.toContain("boom");
    }
  });

  it("PB4: exactly one POST, with exactly the body's fields, as the person; then a 303 back and the banner said once", async () => {
    const w = await world();
    const done = await w.post(FORM, GOOD);
    expect(done.status).toBe(303);
    expect(done.location).toBe(PAGE);
    expect(posts(w.conduit)).toEqual([BRING]);
    const call = w.conduit.calls.find((c) => `${c.method} ${c.url}` === BRING);
    expect(call?.headers["authorization"]).toBe(`Bearer ${w.reader.token}`);
    expect(call?.headers["cookie"]).toBeUndefined();
    expect(JSON.parse(call?.body ?? "null")).toEqual({ anchor_id: "p-ryan", board_id: "b-mine", grading: { scheme: "3x5x2", source: "B", intelligence: "2", handling: "P" } });
    expect(w.brought).toHaveLength(1);
    const after = await w.get(PAGE);
    expect(after.status).toBe(200);
    expect(after.text).toContain("Ryan VANCE brought into this case: a copy is on your sketch as Added. Another analyst verifies it.");
    await checkPage({ html: after.html, url: PAGE });
    const again = await w.get(PAGE);
    expect(again.text).not.toContain("brought into this case: a copy");
  });

  it("PB5: a form with no sketch or no grade is said beside its field and sent nowhere; a person with no sketch of their own is told to make one", async () => {
    const w = await world();
    const page = await w.post(FORM, { scheme: "3x5x2" });
    expect(page.status).toBe(422);
    expect(errorsOf(page.html)).toEqual(["Choose one of your sketches", "Choose a grade for each of source, intelligence and handling"]);
    expect(posts(w.conduit).filter((p) => p.endsWith("/bring"))).toEqual([]);
    // The anti-forgery token is the app's: a post without it changes nothing and asks nothing.
    const forged = await w.post(FORM, GOOD, "not-the-token");
    expect(forged.status).toBe(403);
    expect(w.brought).toEqual([]);
    // No sketch of one's own in the case (the shared one is someone else's): no form, and the way to make one.
    const newcomer = await world({ id: "acct-newcomer" });
    const none = await newcomer.get(FORM);
    expect(none.status).toBe(200);
    expect(mainOf(none.html).querySelector("form")).toBeNull();
    expect(none.text).toContain("You have no sketch of your own in this case. Make one, then bring the record onto it.");
    expect(Array.from(mainOf(none.html).querySelectorAll("a")).map((a) => [said(a), a.getAttribute("href")])).toContainEqual(["Make a sketch", `/cases/boards?case=${THIS_CASE}`]);
    await checkPage({ html: none.html, url: FORM });
  });

  it("PB6 (020): once brought, the record's row says Brought in, as Added and offers no Bring, after a reload and in another session; a second try is refused in words and sends nothing", async () => {
    const w = await world();
    expect((await w.post(FORM, GOOD)).status).toBe(303);
    expect(w.brought).toHaveLength(1);
    const rowOf = (html: string, name: string): Element | undefined =>
      Array.from(mainOf(html).querySelectorAll("[data-person-records] tbody tr")).find((tr) => said(tr.firstElementChild) === name && said(tr).includes("Property seizures"));
    // The banner's page, then a reload (the banner gone), then the same reader in a session of their own: each reads it from the case.
    const banner = await w.get(PAGE);
    const reload = await w.get(PAGE);
    const elsewhere = await (await w.another()).get(PAGE);
    expect(reload.text).not.toContain("brought into this case: a copy");
    for (const [when, page] of [["after the banner", banner], ["after a reload", reload], ["in another session", elsewhere]] as const) {
      const row = rowOf(page.html, "Ryan VANCE");
      expect(row, when).toBeDefined();
      expect(said(row?.lastElementChild), when).toBe("Brought in, as Added");
      expect(row?.querySelector(".govuk-tag--green"), when).not.toBeNull();
      expect(bringLinks(page.html), when).toEqual([]);
    }
    // The copy is the case's own record now: listed, in this case, as the read gives it.
    expect(said(mainOf(reload.html).querySelector("[data-person-count]"))).toContain("4 records, probably the same person");
    // A second try: the form's address offers no form (the route's `brought_here`); its post reaches the route, whose claim refuses
    // it in its words (024), and nothing more is brought.
    const form = await w.get(FORM);
    expect(form.status).toBe(409);
    expect(form.text).toContain("Ryan VANCE has already been brought into this case.");
    const again = await w.post(FORM, GOOD);
    expect(again.status).toBe(409);
    expect(again.text).toContain("This record has already been brought into this case.");
    expect(w.conduit.calls.filter((c) => c.method === "POST" && c.url.endsWith("/bring"))).toHaveLength(2);
    expect(w.brought).toHaveLength(1);
  });

  it("PB7 (020): a refusal keeps the form's page and its frame: the case's bar, its name in Where you are and its tabs", async () => {
    const frameOf = (html: string): { bar: boolean; named: boolean; tabs: boolean } => {
      const d = doc(html);
      return {
        bar: d.querySelector("[data-case-bar]") !== null,
        named: said(d.body).includes("Fenwick Moor throw-overs"),
        tabs: Array.from(d.querySelectorAll("a")).some((a) => said(a) === "Graph" && a.getAttribute("href") === `/cases/graph?case=${THIS_CASE}`),
      };
    };
    const whole = { bar: true, named: true, tabs: true };
    const shown = await (await world()).get(FORM);
    expect(frameOf(shown.html)).toEqual(whole);
    const refusals: [string, Promise<Opened>, number][] = [
      ["the form's own problems", (await world()).post(FORM, { scheme: "3x5x2" }), 422],
      ["a sketch someone else made", (await world()).post(FORM, { ...GOOD, board: "b-theirs" }), 403],
      ["a grade of another scheme", (await world()).post(FORM, { ...GOOD, scheme: "5x5x5", "grade.handling": "1" }), 422],
      ["the drawing refused", (await world({ bring_answer: { status: 409, body: { error: "above_the_ceiling", detail: "x" } } })).post(FORM, GOOD), 409],
      ["a Viewer", (await world({ levels: { [THIS_CASE]: "viewer" } })).post(FORM, GOOD), 403],
      ["a fault", (await world({ bring_answer: { status: 500, body: {} } })).post(FORM, GOOD), 502],
    ];
    for (const [why, opening, status] of refusals) {
      const page = await opening;
      expect(page.status, why).toBe(status);
      expect(frameOf(page.html), why).toEqual(whole);
      await checkPage({ html: page.html, url: FORM });
    }
    // A route refusal of a field is said on the form itself, in its error summary, linked to the field.
    const board = await (await world()).post(FORM, { ...GOOD, board: "b-theirs" });
    expect(mainOf(board.html).querySelector("form#bring-form")).not.toBeNull();
    expect(Array.from(doc(board.html).querySelectorAll(".govuk-error-summary a")).map((a) => [said(a), a.getAttribute("href")])).toEqual([
      ["Only the person who made a sketch draws on it. Choose one of your own sketches.", "#bring-board"],
    ]);
  });

  it("PB8 (024): the route's brought_here decides, never a likeness: a record of another case like one of this case's is still offered Bring", async () => {
    // A record of this case with Ryan VANCE's type and properties, linked to the anchor, that no Bring made.
    const twin = { ...RYAN_CAPS, id: "p-twin", datasets: ["ds-prison"], came_from: "Prison records" };
    const look = { ...WORLD, records: [...WORLD.records, twin], sameAs: [...WORLD.sameAs, { id: "l-twin", a: "p-ryan", b: "p-twin", score: 0.98 }] };
    const w = await world({ world: look });
    const page = await w.get(PAGE);
    expect(page.status).toBe(200);
    expect(bringLinks(page.html)).toEqual([["Bring into this case", FORM, "Bring Ryan VANCE into this case"]]);
    expect(page.text).not.toContain("Brought in, as Added");
    // And the form is offered for it, not refused as brought.
    expect((await w.get(FORM)).status).toBe(200);
  });

  it("PB9 (039 b): a Viewer's post, and one without submit_data, reach the route and are refused there, in its words", async () => {
    for (const [why, options, words] of [
      ["a Viewer", { levels: { [THIS_CASE]: "viewer" } }, "You need to be this case's Editor to bring a record into this case."],
      ["no submit_data", { rights: ["investigate"] }, "You need the right to submit data to bring a record into this case."],
    ] as [string, WorldOptions, string][]) {
      const w = await world(options);
      const page = await w.post(FORM, GOOD);
      expect(page.status, why).toBe(403);
      expect(page.text, why).toContain(words);
      // The page did not stop it: the post was made, and the route refused it.
      expect(w.conduit.calls.filter((c) => c.url.endsWith("/bring")).map((c) => c.method), why).toEqual(["POST"]);
      expect(w.brought, why).toEqual([]);
    }
  });

  it("PB10 (039 e): the form's page asks in the route's order: a Viewer is told the level first, even of a record already brought", async () => {
    const pre = { ...WORLD, brought: [`${THIS_CASE}\np-ryancaps`] };
    const viewer = await (await world({ world: pre, levels: { [THIS_CASE]: "viewer" } })).get(FORM);
    expect(viewer.status).toBe(403);
    expect(viewer.text).toContain("You need to be this case's Editor to bring a record into this case.");
    expect(viewer.text).not.toContain("already been brought into this case");
    const noRight = await (await world({ world: pre, rights: ["investigate"] })).get(FORM);
    expect(noRight.status).toBe(403);
    expect(noRight.text).toContain("You need the right to submit data to bring a record into this case.");
    // A holder is told it is brought.
    const holder = await (await world({ world: pre })).get(FORM);
    expect(holder.status).toBe(409);
    expect(holder.text).toContain("Ryan VANCE has already been brought into this case");
  });

  it("PB11 (026): a reader of this case who cannot open the record's case sees the copy and nothing of where it came from", async () => {
    // Brought already: the copy in this case's layer, linked to the anchor at 1.0, and the claim.
    const copy = { ...RYAN_CAPS, id: "p-copy-1", datasets: ["ds-layer-throw"], came_from: "Added in Fenwick Moor throw-overs" };
    const pre = { ...WORLD, records: [...WORLD.records, copy], sameAs: [...WORLD.sameAs, { id: "l-copy", a: "p-copy-1", b: "p-ryan", score: 1 }], brought: [`${THIS_CASE}\np-ryancaps`] };
    const reader = await world({ world: pre, rights: ["investigate"], levels: { [THIS_CASE]: "viewer", "c-visits": undefined } });
    for (const path of [PAGE, `/cases/person?case=${THIS_CASE}&node=p-copy-1`]) {
      const page = await reader.get(path);
      expect(page.status, path).toBe(200);
      expect(page.text, path).toContain("Added in Fenwick Moor throw-overs");
      for (const word of ["Vance family visits", "Property seizures", "Brought in, as Added", "p-ryancaps", "c-visits"]) expect(page.html, `${path}: ${word}`).not.toContain(word);
    }
  });
});
