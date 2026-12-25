/**
 * The person page (W2, 0.7.7; hand-off 014; the owner's "wire to a page" of 22 December 2026 for 0.7.6 item S.3's read):
 *
 *   GET /cases/person?case=<case id>&node=<record id>    one read: `GET /v1/investigations/{case}/people/{node}`, as the person
 *
 * The screen is `prototype_person_077.html`'s "A person". The proof is the real page list and app against a fixture Conduit that refuses
 * what the real route refuses and reads each reader's records only from the cases they may open before it counts them
 * (`personConduit.ts`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a record, a case, a link or a count the read did not give (a record of a case the reader cannot open, "N hidden", the possible
 *    records counted in with the person's)                                                                                   -> PP1, PP2
 *  - what the records say not drawn from the records, or a store's reference drawn                                          -> PP3
 *  - a record's From, How sure or Where not the read's; Bring into this case offered to a reader the route would refuse (a Viewer without submit_data; hand-off 018, `person-bring.test.ts`); Show on the
 *    graph or See why not linking the existing graph page                                                                    -> PP4
 *  - In your cases or Linked to not the read's                                                                               -> PP5
 *  - the read's limit not said (rule 2)                                                                                      -> PP6
 *  - a refusal told apart from a path nothing serves (no level, another unit's case, a missing person); a missing right said as
 *    not found; an ended session or a failed read drawn as a page                                                            -> PP7
 *  - more than the one read, another route asked (Bring among them), or a read for a malformed address                       -> PP8
 *  - a person result of the search not linking here                                                                          -> PP9
 *  - an action that needs a script; a form on the page                                                                      -> PP10
 *  - an id drawn as text (rule 7)                                                                                            -> PP11
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { checkPage } from "../kit/pageRules.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { CASE_FRAME_PATHS } from "../support/frameRead.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { THIS_CASE, UNIT, WORLD, levelsOf, personConduit } from "./personConduit.js";
import type { Canned, Level, PersonConduit, PersonReader } from "./personConduit.js";

const conduits: PersonConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const PATH = `/cases/person?case=${THIS_CASE}&node=p-ryan`;
const READ = `GET /v1/investigations/${THIS_CASE}/people/p-ryan`;
const NOWHERE = "/nothing-is-served-here";

interface World {
  get(path: string): Promise<{ status: number; html: string; text: string; url: string }>;
  conduit: PersonConduit;
  reader: PersonReader;
}

interface WorldOptions {
  rights?: string[];
  levels?: Record<string, Level | undefined>;
  answer?: Canned;
  no_answer?: boolean;
  unknownBearer?: boolean;
}

async function world(options: WorldOptions = {}): Promise<World> {
  const token = bearer();
  const reader: PersonReader = { token, unit: UNIT, rights: options.rights ?? ["investigate"], levels: levelsOf(options.levels) };
  const conduit = await personConduit({ readers: options.unknownBearer === true ? [] : [reader], world: WORLD, ...(options.answer ? { answer: options.answer } : {}), ...(options.no_answer ? { no_answer: true } : {}) });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024 * 1024, uploadMaxBytes: 1024 * 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  conduit.calls.splice(0);
  return {
    conduit,
    reader,
    async get(path: string) {
      const res = await request(app).get(path).set("Cookie", cookie);
      return { status: res.status, html: res.text, text: textOf(res.text), url: path };
    },
  };
}

const doc = (html: string): Document => new JSDOM(html).window.document;
const mainOf = (html: string): Element => doc(html).querySelector("main") as Element;
/** The page's own part of `main` (`data-person-page`): the case bar and the case's navigation are the frame's. */
const ownOf = (html: string): Element => (mainOf(html).querySelector("[data-person-page]") ?? mainOf(html)) as Element;
const said = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const ownText = (html: string): string => said(ownOf(html));
const pageCalls = (c: PersonConduit): string[] =>
  c.calls
    .map((call) => `${call.method} ${call.url}`)
    // The frame's own reads, and the sign-in's own report (sent in the background), are not the page's.
    .filter((line) => line !== "POST /v1/session-events" && !(CASE_FRAME_PATHS as readonly string[]).some((p) => line === `GET ${p}`));
/** The records table: each row's cells, as read. */
const rowsOf = (html: string): string[][] =>
  Array.from(ownOf(html).querySelectorAll("[data-person-records] table tbody tr")).map((tr) => Array.from(tr.children).map((cell) => said(cell)));
const linksIn = (el: Element): [string, string][] => Array.from(el.querySelectorAll("a")).map((a) => [said(a), a.getAttribute("href") ?? ""]);

/** The person's answer as the fixture reads it for this case's reader, changed by `change`. */
async function readAnswer(change: (body: Record<string, unknown>) => void): Promise<Canned> {
  const w = await world();
  const { personAnswer } = await import("./personConduit.js");
  const body = JSON.parse(JSON.stringify(personAnswer(WORLD, w.reader, THIS_CASE, "p-ryan", "balanced").body)) as Record<string, unknown>;
  change(body);
  return { status: 200, body };
}

describe("the person page (W2)", () => {
  it("PP1: only the records the read gave, in cases the reader may open, are listed and counted; nothing else is counted", async () => {
    const w = await world();
    const page = await w.get(PATH);
    expect(page.status).toBe(200);
    const own = ownOf(page.html);
    expect(said(own.querySelector("h1"))).toBe("Vance, Ryan");
    expect(ownText(page.html)).toContain("3 records, probably the same person");
    expect(ownText(page.html)).toContain("Grouped at Balanced. Nothing is merged.");
    expect(rowsOf(page.html).map((r) => r[0])).toEqual(["Vance, Ryan", "R Vance", "Ryan VANCE"]);
    expect(ownText(page.html)).toContain("Only records in cases you can open are listed or counted.");
    // A record in a case the reader holds no level on, or another unit's, is never named; the possible record (not grouped at
    // Balanced) is not drawn and not counted in.
    for (const word of ["Vance-Hidden", "Kestrel", "Vance-Elsewhere", "Bryan", "Wing C", "Another unit", "hidden", "more records", "4 records", "5 records", "6 records"]) {
      expect(page.text, word).not.toContain(word);
    }
    await checkPage(page);
  });

  it("PP2: a read that gives fewer records (a case the reader may no longer open) is said as exactly what it gave, never as some hidden", async () => {
    const w = await world({ levels: { "c-visits": undefined } });
    const page = await w.get(PATH);
    expect(page.status).toBe(200);
    expect(ownText(page.html)).toContain("2 records, probably the same person");
    expect(rowsOf(page.html).map((r) => r[0])).toEqual(["Vance, Ryan", "R Vance"]);
    for (const word of ["Ryan VANCE", "Vance family visits", "Property seizures", "Seized handset", "3 records", "hidden", "not shown"]) expect(page.text, word).not.toContain(word);
    // One record alone: said as one, with no "same person" claim.
    const one = await world({ answer: await readAnswer((b) => { b["records"] = (b["records"] as unknown[]).slice(0, 1); b["linked_to"] = []; }) });
    const alone = await one.get(PATH);
    expect(alone.status).toBe(200);
    expect(ownText(alone.html)).toContain("1 record");
    expect(ownText(alone.html)).not.toContain("records, probably");
    expect(rowsOf(alone.html)).toHaveLength(1);
  });

  it("PP3: what the records say: each fact, and which records say it, from the records' own properties; no store reference", async () => {
    const page = await (await world()).get(PATH);
    const facts = Array.from(ownOf(page.html).querySelectorAll("[data-person-facts] .govuk-summary-list__row")).map((row) => [said(row.querySelector("dt")), said(row.querySelector("dd"))]);
    expect(facts).toEqual([
      ["Date of birth", "1991-03-14 (all 3 records)"],
      ["Prisoner number", "ZZ4471 (Prison records)"],
      ["Held at", "Wing F, Fenwick Moor Prison (Prison records)"],
      ["Phone", "Subscriber of 07700 900418 (Phone subscriber records)"],
    ]);
    expect(page.text).not.toContain("pid:fm");
    expect(page.text).not.toContain("Site ref");
  });

  it("PP4: the records: record, from, how sure (Anchor or a percentage) and where; Show on the graph and See why link the case's graph; no Bring into this case for a Viewer without submit_data", async () => {
    const page = await (await world()).get(PATH);
    expect(Array.from(ownOf(page.html).querySelectorAll("[data-person-records] table thead th")).map((th) => said(th))).toEqual(["Record", "From", "How sure", "Where", "Actions"]);
    expect(rowsOf(page.html)).toEqual([
      ["Vance, Ryan", "Prison records", "Anchor", "Fenwick Moor throw-overs", "Show on the graph"],
      ["R Vance", "Phone subscriber records", "97%", "Fenwick Moor throw-overs", "Show on the graph See why"],
      ["Ryan VANCE", "Property seizures", "96%", "Vance family visits", ""],
    ]);
    const table = ownOf(page.html).querySelector("[data-person-records] table") as Element;
    expect(linksIn(table)).toEqual([
      ["Show on the graph", `/cases/graph?case=${THIS_CASE}&node=p-ryan`],
      ["Show on the graph", `/cases/graph?case=${THIS_CASE}&node=p-rvance`],
      ["See why", `/cases/graph?case=${THIS_CASE}&link=l-phone`],
    ]);
    // Each action named for its record to a screen reader.
    expect(Array.from(table.querySelectorAll("a")).map((a) => a.getAttribute("aria-label"))).toEqual(["Show Vance, Ryan on the graph", "Show R Vance on the graph", "See why R Vance is matched"]);
    expect(page.text).not.toMatch(/Bring into this case/i);
  });

  it("PP5: In your cases names the cases the records are in, each to its graph; Linked to is the read's other links", async () => {
    const page = await (await world()).get(PATH);
    const cases = ownOf(page.html).querySelector("[data-person-cases]") as Element;
    expect(linksIn(cases)).toEqual([
      ["Fenwick Moor throw-overs", `/cases/graph?case=${THIS_CASE}`],
      ["Vance family visits", "/cases/graph?case=c-visits"],
    ]);
    const linked = Array.from((ownOf(page.html).querySelector("[data-person-linked]") as Element).querySelectorAll("li")).map((li) => said(li));
    expect(linked).toEqual(["Vance, Callum (sibling of)", "Seized handset (used, suggested by a model)", "Wing F (held at)"]);
  });

  it("PP6: the read's limit is said (rule 2), in its own words", async () => {
    const reason = "This person has more linked records than one page shows (200); the first 200 found are listed.";
    const page = await (await world({ answer: await readAnswer((b) => { b["more"] = true; b["limited_reason"] = reason; }) })).get(PATH);
    expect(page.status).toBe(200);
    expect(ownText(page.html)).toContain(reason);
  });

  it("PP7: refusals: no level, another unit's case and a missing person are the page of a path nothing serves; a right, a session and a failed read are each said", async () => {
    const w = await world();
    const nowhere = await w.get(NOWHERE);
    expect(nowhere.status).toBe(404);
    for (const path of [
      "/cases/person?case=c-wingc&node=p-hidden", // no level on the case
      "/cases/person?case=c-other&node=p-elsewhere", // another unit's case
      "/cases/person?case=c-none&node=p-ryan", // no such case
      `/cases/person?case=${THIS_CASE}&node=p-nobody`, // no such person
      `/cases/person?case=${THIS_CASE}&node=p-ryancaps`, // a record this case does not read
    ]) {
      const page = await w.get(path);
      expect(page.status, path).toBe(404);
      expect(page.text, path).toBe(nowhere.text);
    }

    const right = await (await world({ rights: [] })).get(PATH);
    expect(right.status).toBe(403);
    // S1-P: the read asks the graph's part, which the refusal names as Admin does.
    expect(right.text).toContain("You need the right “Work graph” to see a person's records.");
    expect(right.text).not.toContain("Page not found");

    const ended = await (await world({ unknownBearer: true })).get(PATH);
    expect(ended.status).toBe(401);
    expect(ended.text).toMatch(/sign in again/i);

    for (const failed of [{ answer: { status: 500, body: { detail: "boom" } } }, { answer: { status: 200, body: { records: "nonsense" } } }, { no_answer: true }]) {
      const page = await (await world(failed)).get(PATH);
      expect(page.status).toBe(502);
      expect(page.text).toContain("The person's records could not be read just now.");
      expect(page.text).not.toContain("boom");
      expect(page.text).not.toContain("Vance");
      await checkPage(page);
    }
    // A body missing a field the route always sends is not a page (never drawn as empty).
    const missing = await (await world({ answer: await readAnswer((b) => { delete b["linked_to"]; }) })).get(PATH);
    expect(missing.status).toBe(502);
  });

  it("PP8: one render asks the one read, as the person, then only the gate reads Bring needs and the frame's; a render posts nothing; a malformed address asks nothing", async () => {
    const w = await world();
    await w.get(PATH);
    expect(pageCalls(w.conduit)).toEqual([READ]);
    // 039 (c): every call one render makes, the page's own and the frame's, each accounted for (the sign-in's own report aside):
    // the read; then, as a record of another case is listed, the page's two gate reads for Bring (018), sent together, the
    // person's own rights and their own case list; then the frame's rights and the handling scheme (the frame takes the page's
    // case list, `requestReads.ts`). No other route, and no write.
    const all = w.conduit.calls.map((call) => `${call.method} ${call.url}`).filter((line) => line !== "POST /v1/session-events");
    expect(all[0]).toBe(READ);
    expect([...all.slice(1, 3)].sort()).toEqual(["GET /v1/investigations", "GET /v1/me/rights"]);
    expect(all.slice(3)).toEqual(["GET /v1/me/rights", "GET /v1/handling-scheme"]);
    const read = w.conduit.calls.find((c) => `${c.method} ${c.url}` === READ);
    expect(read?.headers["authorization"]).toBe(`Bearer ${w.reader.token}`);
    expect(read?.headers["cookie"]).toBeUndefined();
    expect(pageCalls(w.conduit).some((line) => line.includes("/bring") || !line.startsWith("GET "))).toBe(false);
    const nowhere = await w.get(NOWHERE);
    for (const bad of ["/cases/person", `/cases/person?case=${THIS_CASE}`, "/cases/person?node=p-ryan", `/cases/person?case=${THIS_CASE}&node=..`, `/cases/person?case=${THIS_CASE}&node=a&node=b`, "/cases/person?case=&node=p-ryan", "/cases/person?case=..&node=p-ryan"]) {
      w.conduit.calls.splice(0);
      const page = await w.get(bad);
      expect(page.status, bad).toBe(404);
      expect(page.text, bad).toBe(nowhere.text);
      expect(w.conduit.calls.filter((c) => c.url.includes("/investigations/")), bad).toEqual([]);
    }
  });

  it("PP9: a search result that is a person links to the person page; a result of another type does not", async () => {
    const w = await world();
    const results = await w.get(`/cases/search?case=${THIS_CASE}&q=vance`);
    expect(results.status).toBe(200);
    const links = linksIn(mainOf(results.html)).filter(([, href]) => href.startsWith("/cases/person"));
    expect(links).toEqual([["Records of this person", `/cases/person?case=${THIS_CASE}&node=p-ryan`]]);
    const named = Array.from(mainOf(results.html).querySelectorAll('a[href^="/cases/person"]')).map((a) => a.getAttribute("aria-label"));
    expect(named).toEqual(["Records of Vance, Ryan"]);
    const opened = await w.get(links[0]?.[1] as string);
    expect(opened.status).toBe(200);
    expect(said(ownOf(opened.html).querySelector("h1"))).toBe("Vance, Ryan");
  });

  it("PP10: the page needs no script: no form, no button, no script of its own; every way on is a link to a page", async () => {
    const page = await (await world()).get(PATH);
    const own = ownOf(page.html);
    expect(own.querySelectorAll("form, button, input, select, textarea")).toHaveLength(0);
    for (const [words, href] of linksIn(own)) expect(href, words).toMatch(/^\/(?!#)/);
    expect(Array.from(doc(page.html).querySelectorAll("script[src]")).map((s) => s.getAttribute("src")).filter((src) => (src ?? "").includes("person"))).toEqual([]);
  });

  it("PP11: no record's, link's, dataset's or case's id is drawn as text (rule 7)", async () => {
    const page = await (await world()).get(PATH);
    for (const id of ["p-ryan", "p-rvance", "p-ryancaps", "l-phone", "l-seizure", "ds-prison", "ds-phone", "c-throw", "c-visits", "n-callum", "SIBLING_OF"]) expect(ownText(page.html), id).not.toContain(id);
  });
});
