/**
 * Two controls on the case's Dossiers page (0.7.7 W4, the adviser's 010 controls 1 and 2; the owner's drawings of 22 December 2026,
 * `prototype_controls_077.html`, sections 1 and 2):
 *
 *   GET  /cases/dossiers?case=<id>&dossier=<d>&comment=<entry>   "Your comment on <name>": the form that changes one entry's comment
 *   POST /cases/dossiers (action dossier-comment)                `PUT …/dossiers/{d}/entries/{e}/comment`, as the person, `comment` alone
 *   GET  /cases/dossiers?case=<id>&result=<result>               one saved result: its question, what was asked, what was found, who saved it
 *   POST /cases/dossiers (action result-cite)                    `POST …/dossiers/{d}/results`, the result cited in a dossier chosen there
 *
 * Its Conduit is `dossiersConduit.ts`, which refuses what the real routes refuse, in their order (rule 15): for the comment, the route's
 * right, the case's level, the entry shown to the reader, the dossier open, the words clean; for the result, the route's right and then
 * one 404 for a result not in the case and one the reader may not read.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Change comment drawn to a reader the route would refuse (a Viewer, a closed dossier, an old version), or not drawn to one it would answer  -> DC1
 *  - the form not a plain page and POST with the token and the entry's own id (so not usable by keyboard with scripts off)                    -> DC2
 *  - the post sending anything but `comment`, or the saved comment not drawn back with its new version                                       -> DC2
 *  - an empty comment, or one over 2,000 characters, sent to the route instead of being said                                                  -> DC3
 *  - a refusal of the route (the right, the level, the entry, a closed dossier, a hidden dossier) not said in its own words                   -> DC4
 *  - a form drawn on a page for one who may not use it, or on a closed dossier, whatever the address                                          -> DC5
 *  - a saved result in the list not opening its own page, or the page not saying what was asked, what was found and who saved it, and when   -> SR1
 *  - a result the reader may not read drawn, or named, or its refusal not said in words; a reader without `investigate` shown anything        -> SR2
 *  - Cite it in a dossier drawn to a reader the route would refuse, or not citing by form alone, or a refusal not said                         -> SR3
 *  - a query or a trend saved result drawn as if it were a pair of items                                                                       -> SR4
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ALL_PAGES } from "../../server/allPages.js";
import { createApp } from "../../server/app.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import type { OpenedPage, RecordedConduit } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { follow, submit } from "../kit/scriptsOff.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { CASE, PEOPLE, dossiersConduit, dossiersWorld } from "./dossiersConduit.js";
import type { DossiersConduit, World } from "./dossiersConduit.js";

const PATH = `/cases/dossiers?case=${CASE}`;
const HANDSET = `${PATH}&dossier=d-handset`;
const conduits: DossiersConduit[] = [];
const taken: (() => void)[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
  while (taken.length > 0) taken.pop()?.();
});

interface Signed {
  app: Express;
  cookie: string;
  conduit: DossiersConduit;
}

async function signedIn(as = "alex", world?: World): Promise<Signed> {
  const token = bearer();
  const conduit = await dossiersConduit([{ token, key: as }], world);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 64, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie, conduit };
}

async function open(w: Signed, path: string): Promise<OpenedPage> {
  w.conduit.calls.splice(0);
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  const stub = { url: "", calls: [], unrecorded: [], sent: [], close: async () => undefined } as unknown as RecordedConduit;
  return { url: path, status: res.status, html: res.text, text: textOf(res.text), res, app: w.app, cookie: w.cookie, calls: [], unrecorded: [], conduit: stub };
}

const mainOf = (html: string): Element => new JSDOM(withoutCaseBar(html)).window.document.querySelector("main") as Element;
const textIn = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const linksOf = (main: Element, words: string): Element[] => Array.from(main.querySelectorAll("a")).filter((a) => textIn(a).startsWith(words));
const caseCalls = (w: Signed) => w.conduit.calls.filter((c) => c.url.startsWith("/v1/investigations"));
const writes = (w: Signed): string[] => caseCalls(w).filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.url}`);
const writtenBodies = (w: Signed): unknown[] => caseCalls(w).filter((c) => c.method !== "GET").map((c) => c.body);
const dossier = (w: Signed, id: string) => w.conduit.world.dossiers.find((d) => d.id === id)!;
const nowOf = (w: Signed, id: string) => dossier(w, id).versions[dossier(w, id).versions.length - 1]!;

/** Takes a right or the level away from a world person after their page was drawn, so a form the page offered is posted to a route that refuses it. */
function revoke(key: string, change: { level?: "viewer" | "editor" | "author" | undefined; rights?: string[] }): void {
  const person = PEOPLE[key]!;
  const before = { level: person.level, rights: person.rights };
  if ("level" in change) person.level = change.level;
  if (change.rights !== undefined) person.rights = change.rights;
  taken.push(() => Object.assign(person, before));
}

describe("Change your comment on a dossier entry (0.7.7 W4, control 1)", () => {
  it("DC1: Change comment beside each entry of Evidence for and against, to a reader who may change the dossier today; a Viewer, a closed dossier and an old version show none", async () => {
    const w = await signedIn("alex");
    const page = await open(w, HANDSET);
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    const links = linksOf(main, "Change comment");
    // Four items cited in Evidence for and against; the cited analysis is not evidence and has no such link.
    expect(links.map((a) => textIn(a))).toEqual([
      "Change comment on Vance, Ryan", "Change comment on Seized handset", "Change comment on 07700 900418", "Change comment on Fairlop, Dominic",
    ]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(
      ["e-1", "e-2", "e-3", "e-4"].map((e) => `${HANDSET}&comment=${e}`),
    );
    for (const side of ["evidence-for-table", "evidence-against-table"]) expect(linksOf(main.querySelector("#" + side)!, "Change comment").length, side).toBeGreaterThan(0);
    await checkPage(page);

    // The route would refuse each of these.
    for (const [who, path] of [
      ["olu", HANDSET], // a Viewer
      ["vic", HANDSET], // a Viewer who holds the right to record assessments: refused by level
      ["priya", `${PATH}&dossier=d-callum`], // closed
      ["alex", `${HANDSET}&version=2`], // an old version
    ] as const) {
      const refused = await open(await signedIn(who), path);
      expect(refused.status, `${who} ${path}`).toBe(200);
      expect(textIn(mainOf(refused.html)), `${who} ${path}`).not.toContain("Change comment");
    }
    // A closed dossier shows neither link: Take out is gone with Change comment.
    const closed = mainOf((await open(await signedIn("priya"), `${PATH}&dossier=d-callum`)).html);
    expect(textIn(closed)).not.toContain("Take out");
    // The Author may too.
    const priya = await open(await signedIn("priya"), HANDSET);
    expect(linksOf(mainOf(priya.html), "Change comment")).toHaveLength(4);
  });

  it("DC2: by links and forms alone, the comment is changed: the form as the drawing has it, one PUT with `comment` alone, a new version, the old comment in Versions", async () => {
    const w = await signedIn("alex");
    let page = await open(w, HANDSET);
    page = await follow(page, "Change comment on Seized handset");
    expect(page.url).toBe(`${HANDSET}&comment=e-2`);
    const main = mainOf(page.html);
    expect(textIn(main.querySelector("h1"))).toBe("Your comment on Seized handset");
    const field = main.querySelector("textarea#comment") as HTMLTextAreaElement;
    expect(field.value.trim()).toBe("Called 07700 900418 eleven times in March.");
    expect(textIn(main.querySelector("label[for=comment]"))).toBe("Your comment on Seized handset");
    expect(textIn(main)).toContain("Saved as a new version of the dossier. The old comment stays in Versions.");
    expect(Array.from(main.querySelectorAll("button")).map((b) => textIn(b))).toEqual(["Save the comment"]);
    expect(linksOf(main, "Cancel").map((a) => a.getAttribute("href"))).toEqual([HANDSET]);
    const form = main.querySelector("form[method=post]")!;
    expect(form.getAttribute("action")).toBe("/cases/dossiers");
    expect(Array.from(form.querySelectorAll("input[type=hidden]")).map((i) => i.getAttribute("name"))).toEqual(["_csrf", "action", "case", "dossier", "entry"]);
    await checkPage(page);

    page = await submit(page, { button: "Save the comment" }, { comment: "  Called 07700 900418 eleven times in March, always at night.  " });
    expect(page.status).toBe(200);
    expect(page.url).toBe(HANDSET);
    expect(page.text).toContain("The comment is saved.");
    expect(page.text).toContain("Called 07700 900418 eleven times in March, always at night.");
    expect(page.text).toContain("Dossier · version 4, Alex Morgan");
    expect(writes(w)).toEqual([`PUT /v1/investigations/${CASE}/dossiers/d-handset/entries/e-2/comment`]);
    expect(writtenBodies(w)).toEqual([{ comment: "Called 07700 900418 eleven times in March, always at night." }]);
    // The old comment stays in Versions: the old version still says it, and the new one says what changed.
    const old = await open(w, `${HANDSET}&version=3`);
    expect(old.text).toContain("Called 07700 900418 eleven times in March.");
    expect(old.text).not.toContain("always at night");
    const versions = await open(w, `${HANDSET}&versions=1`);
    expect(versions.text).toContain("Changed the comment on Seized handset");
  });

  it("DC3: an empty comment is said as Enter a comment and one over 2,000 characters as too long, each with nothing sent, and what was typed kept", async () => {
    const w = await signedIn("alex");
    const form = await open(w, `${HANDSET}&comment=e-2`);
    const empty = await submit(form, { button: "Save the comment" }, { comment: "   " });
    expect(empty.status).toBe(422);
    expect(textIn(mainOf(empty.html))).toContain("Enter a comment");
    expect(empty.html).toContain('href="#comment"');
    expect(mainOf(empty.html).querySelector("textarea#comment")).not.toBeNull();
    const long = "x".repeat(2001);
    const over = await submit(form, { button: "Save the comment" }, { comment: long });
    expect(over.status).toBe(422);
    expect(textIn(mainOf(over.html))).toContain("The comment can be at most 2000 characters.");
    expect((mainOf(over.html).querySelector("textarea#comment") as HTMLTextAreaElement).value).toBe(long);
    expect(writes(w)).toEqual([]);
    await checkPage(empty);
  });

  it("DC4: each refusal of the route is said in its own words, in its order: the right, the level, the case, the dossier, the entry, a closed dossier", async () => {
    const forced = async (as: string, change: Parameters<typeof revoke>[1] | undefined, fields: Record<string, string> = {}): Promise<{ w: Signed; res: OpenedPage }> => {
      const w = await signedIn(as);
      const form = await open(w, `${HANDSET}&comment=e-2`);
      if (change !== undefined) revoke(as, change);
      const res = await submit(form, { button: "Save the comment" }, { comment: "Changed.", ...fields });
      if (change !== undefined) taken.pop()?.();
      return { w, res };
    };
    // 1. The right: `record_assessment`, then `investigate`, each named.
    const noRecord = await forced("alex", { rights: ["investigate", "read_reports"] });
    expect(noRecord.res.status).toBe(403);
    expect(noRecord.res.text).toContain("You need the right to record assessments");
    const noInvestigate = await forced("alex", { rights: ["record_assessment", "read_reports"] });
    expect(noInvestigate.res.status).toBe(403);
    // S1 (0.7.7): `investigate` is answered as its parts; the dossiers route asks `work_dossiers`, and the page names that part.
    expect(noInvestigate.res.text).toContain("You need the right “Work dossiers”");
    // 2. The level: a Viewer holding both rights.
    const viewer = await forced("alex", { level: "viewer" });
    expect(viewer.res.status).toBe(403);
    expect(viewer.res.text).toContain("You cannot change this case's dossiers.");
    // 3. The case, gone from the person: the page of a path nothing serves.
    const gone = await forced("alex", { level: undefined });
    expect(gone.res.status).toBe(404);
    expect(gone.res.text).not.toContain("Seized handset");
    // 4. The dossier, not there for the reader.
    const nodossier = await forced("alex", undefined, { dossier: "d-secret" });
    expect(nodossier.res.status).toBe(404);
    expect(nodossier.res.text).not.toContain("Source 41");
    // 5. The entry, not cited in this dossier: said on the dossier's page, in the route's words.
    const noentry = await forced("alex", undefined, { entry: "e-nope" });
    expect(noentry.res.status).toBe(404);
    expect(textIn(mainOf(noentry.res.html))).toContain("That is not cited in this dossier.");
    expect(textIn(mainOf(noentry.res.html))).toContain("Ryan Vance runs the handset supply on Wing F");
    // 6. A closed dossier, which the page does not offer a link to but a form drawn earlier can still post to.
    const closed = await forced("alex", undefined, { dossier: "d-callum", entry: "e-5" });
    expect(closed.res.status).toBe(409);
    expect(textIn(mainOf(closed.res.html))).toContain("This dossier is closed, so it cannot be changed.");
    // Each reached the route (one write, as the person) and none changed a dossier.
    for (const one of [noRecord, noInvestigate, viewer, gone, nodossier, noentry, closed]) {
      expect(dossier(one.w, "d-handset").versions).toHaveLength(3);
      expect(dossier(one.w, "d-callum").versions).toHaveLength(2);
    }
    expect(writes(noentry.w)).toEqual([`PUT /v1/investigations/${CASE}/dossiers/d-handset/entries/e-nope/comment`]);
    expect(writes(closed.w)).toEqual([`PUT /v1/investigations/${CASE}/dossiers/d-callum/entries/e-5/comment`]);
  });

  it("DC5: the form is drawn only where the route would answer, whatever the address: a Viewer, a closed dossier and an entry that is not there are told in words", async () => {
    const viewer = await open(await signedIn("olu"), `${HANDSET}&comment=e-2`);
    expect(viewer.status).toBe(200);
    expect(mainOf(viewer.html).querySelectorAll("form")).toHaveLength(0);
    expect(viewer.text).toContain("You cannot change this case's dossiers.");
    const closed = await open(await signedIn("priya"), `${PATH}&dossier=d-callum&comment=e-5`);
    expect(mainOf(closed.html).querySelectorAll("form")).toHaveLength(0);
    expect(closed.text).toContain("This dossier is closed. It is read-only and stays in the case record.");
    const none = await open(await signedIn("alex"), `${HANDSET}&comment=e-nope`);
    expect(none.status).toBe(404);
    const malformed = await signedIn("alex");
    for (const path of [`${HANDSET}&comment=`, `${HANDSET}&comment=..`, `${HANDSET}&comment=a/b`, `${HANDSET}&comment=e-2&versions=1`]) {
      expect((await open(malformed, path)).status, path).toBe(404);
    }
    // A hidden dossier's entry is as one that is not there.
    const hidden = await open(await signedIn("alex"), `${PATH}&dossier=d-secret&comment=e-9`);
    expect(hidden.status).toBe(404);
    expect(hidden.text).not.toContain("Source 41");
  });
});

describe("Open a saved result (0.7.7 W4, control 2)", () => {
  const RESULT = `${PATH}&result=r-route`;

  it("SR1: each saved result in the list opens its own page: the question, what was asked, what was found, who saved it and when, and the words that it was found on that day", async () => {
    const w = await signedIn("alex");
    const list = await open(w, PATH);
    const link = linksOf(mainOf(list.html), "How are these connected? Vance, Ryan to Fairlop, Dominic").find((a) => a.closest("#results-table") !== null);
    expect(link?.getAttribute("href")).toBe(RESULT);
    const page = await follow(list, "How are these connected? Vance, Ryan to Fairlop, Dominic");
    expect(page.status).toBe(200);
    const main = mainOf(page.html);
    expect(textIn(main.querySelector(".app-case-caption, .app-dossier-line, p"))).toBe("Saved result");
    expect(textIn(main.querySelector("h1"))).toBe("How are these connected? Vance, Ryan to Fairlop, Dominic");
    const rows = Object.fromEntries(Array.from(main.querySelectorAll("dl.govuk-summary-list > div, dl > div")).map((r) => [textIn(r.querySelector("dt")), textIn(r.querySelector("dd"))]));
    expect(rows).toEqual({
      Asked: "From Vance, Ryan to Fairlop, Dominic, up to 6 steps",
      Found: "2 steps: Vance, Ryan → used → Seized handset → seen with → Fairlop, Dominic",
      "Saved by": "Priya Shah, 3 December, 10:00",
    });
    expect(textIn(main)).toContain("This is what was found on that day. The case may have changed since.");
    expect(linksOf(main, "Dossiers").map((a) => a.getAttribute("href"))).toContain(`/cases/dossiers?case=${CASE}`);
    // Run it again is the graph, where a saved question is run, as the list already says.
    expect(linksOf(main, "Run it again").map((a) => a.getAttribute("href"))).toEqual([`/cases/graph?case=${CASE}`]);
    await checkPage(page);
    // One read of the result, as the person, and nothing written.
    expect(caseCalls(w).filter((c) => c.url.includes("/results/r-route")).map((c) => `${c.method} ${c.url}`)).toEqual([`GET /v1/investigations/${CASE}/results/r-route`]);
    expect(writes(w)).toEqual([]);
  });

  it("SR2: a result the reader may not read is the one refusal in words, naming nothing of it; a reader without `investigate` is told which right", async () => {
    const alex = await signedIn("alex");
    const hidden = await open(alex, `${PATH}&result=r-source`);
    const absent = await open(alex, `${PATH}&result=r-nothing`);
    expect(hidden.status).toBe(404);
    expect(hidden.text).toBe(absent.text);
    expect(textIn(mainOf(hidden.html))).toContain("That saved result is not in this case.");
    expect(hidden.text).not.toContain("Source 41");
    expect(linksOf(mainOf(hidden.html), "Dossiers").map((a) => a.getAttribute("href"))).toContain(`/cases/dossiers?case=${CASE}`);
    // The one who may read it reads it.
    const priya = await open(await signedIn("priya"), `${PATH}&result=r-source`);
    expect(priya.status).toBe(200);
    expect(textIn(mainOf(priya.html).querySelector("h1"))).toBe("Drops named by Source 41");
    // The route's right comes first.
    const reports = await open(await signedIn("reports"), RESULT);
    expect(reports.status).toBe(403);
    // S1 (0.7.7): the results route asks `investigate`'s part `work_graph`, and the page names that part.
    expect(reports.text).toContain("You need the right “Work graph”");
    expect(reports.text).not.toContain("Vance");
    // A case the person is not in is a path nothing serves.
    expect((await open(await signedIn("stranger"), RESULT)).status).toBe(404);
    // An address that is none of the page's sends nothing.
    const malformed = await signedIn("alex");
    for (const path of [`${PATH}&result=`, `${PATH}&result=..`, `${PATH}&result=a/b`, `${PATH}&result=r-route&dossier=d-handset`]) {
      expect((await open(malformed, path)).status, path).toBe(404);
      expect(caseCalls(malformed), path).toEqual([]);
    }
  });

  it("SR3: Cite it in a dossier is drawn to one who may change dossiers, and cites by form alone; each refusal of the route is said", async () => {
    // Not drawn to a Viewer, who may read the result: the route would refuse the citing.
    const viewer = await open(await signedIn("olu"), RESULT);
    expect(viewer.status).toBe(200);
    expect(textIn(mainOf(viewer.html))).not.toContain("Cite it in a dossier");
    expect(mainOf(viewer.html).querySelectorAll("form")).toHaveLength(0);

    const w = await signedIn("alex");
    let page = await open(w, RESULT);
    const main = mainOf(page.html);
    // Only a dossier that is open can take a citation.
    expect(Array.from(main.querySelectorAll("input[name=dossier]")).map((i) => textIn(main.querySelector('label[for="' + i.id + '"]')))).toEqual([
      "Ryan Vance runs the handset supply on Wing F", "A family network on Wing F organises the throw-overs",
    ]);
    expect(Array.from(main.querySelectorAll("button")).map((b) => textIn(b))).toEqual(["Cite it in a dossier"]);
    await checkPage(page);
    const none = await submit(page, { button: "Cite it in a dossier" }, { side: "for" });
    expect(none.status).toBe(422);
    expect(textIn(mainOf(none.html))).toContain("Choose the dossier to cite it in.");
    const noSide = await submit(page, { button: "Cite it in a dossier" }, { dossier: "d-family" });
    expect(noSide.status).toBe(422);
    expect(textIn(mainOf(noSide.html))).toContain("Choose whether it bears for or against the hypothesis.");
    expect(writes(w)).toEqual([]);

    page = await submit(page, { button: "Cite it in a dossier" }, { dossier: "d-family", side: "against", comment: "Both are on Wing F." });
    expect(page.status).toBe(200);
    expect(page.url).toBe(`${PATH}&dossier=d-family`);
    expect(page.text).toContain("The saved result is cited.");
    expect(writes(w)).toEqual([`POST /v1/investigations/${CASE}/dossiers/d-family/results`]);
    expect(writtenBodies(w)).toEqual([{ result_id: "r-route", side: "against", comment: "Both are on Wing F." }]);
    // Citing it twice is the route's own refusal, in the route's words, on the page the form was on.
    const again = await open(w, RESULT);
    const twice = await submit(again, { button: "Cite it in a dossier" }, { dossier: "d-family", side: "for" });
    expect(twice.status).toBe(409);
    expect(textIn(mainOf(twice.html))).toContain("This dossier already cites that.");
    expect(textIn(mainOf(twice.html).querySelector("h1"))).toBe("How are these connected? Vance, Ryan to Fairlop, Dominic");
    // A closed dossier, drawn open to a form made earlier: the route's refusal.
    const closed = await submit(await open(w, RESULT), { button: "Cite it in a dossier" }, { dossier: "d-callum", side: "for" });
    expect(closed.status).toBe(409);
    expect(textIn(mainOf(closed.html))).toContain("This dossier is closed, so it cannot be changed.");
    // The right taken away after the page was drawn: said with its name.
    const late = await signedIn("alex");
    const form = await open(late, RESULT);
    revoke("alex", { rights: ["investigate", "read_reports"] });
    const refused = await submit(form, { button: "Cite it in a dossier" }, { dossier: "d-family", side: "for" });
    expect(refused.status).toBe(403);
    expect(refused.text).toContain("You need the right to record assessments");
  });

  it("SR4: a saved query and a saved trend say what they were from their own words, never as a pair of items", async () => {
    const world = dossiersWorld();
    world.results.push(
      { id: "r-query", kind: "query", title: "Keepers near the wall", summary: "3 items and 2 links matched", rests: ["n-vance"], saved_by: PEOPLE.alex!.id, saved_at: "2026-12-05T09:05:00Z",
        inputs: { nodes: [{ var: "a", entity_type: "Person" }, { var: "b", entity_type: "Device" }], edges: [{ edge_type: "USED", from_var: "a", to_var: "b" }], limit: 1000 }, found: { nodes: [], edges: [] } },
      { id: "r-trend", kind: "trend", title: "Calls to Wing F", summary: "412 events over 26 weeks", rests: [], saved_by: PEOPLE.alex!.id, saved_at: "2026-12-05T09:06:00Z",
        inputs: { trend_id: "t-1" }, found: {} },
    );
    const w = await signedIn("alex", world);
    const query = mainOf((await open(w, `${PATH}&result=r-query`)).html);
    expect(textIn(query)).toContain("A pattern of 2 items and 1 link");
    expect(textIn(query)).toContain("3 items and 2 links matched");
    expect(textIn(query)).toContain("Alex Morgan, 5 December, 09:05");
    expect(textIn(query)).not.toContain("up to");
    const trend = mainOf((await open(w, `${PATH}&result=r-trend`)).html);
    expect(textIn(trend)).toContain("A saved trend");
    expect(textIn(trend)).toContain("412 events over 26 weeks");
    // A connections result that found no route.
    world.results.push({ id: "r-none", title: "How are these connected? Vance, Ryan to Fairlop, Dominic", summary: "Not connected within 6 steps", rests: ["n-vance", "n-fairlop"],
      saved_by: PEOPLE.priya!.id, saved_at: "2026-12-05T09:07:00Z", inputs: { source: "n-vance", target: "n-fairlop", degree: 4 }, found: { degree: null, paths: [], searched_to: 4 } });
    const none = mainOf((await open(w, `${PATH}&result=r-none`)).html);
    expect(textIn(none)).toContain("Not connected within 4 steps");
    expect(textIn(none)).toContain("Asked");
  });
});
