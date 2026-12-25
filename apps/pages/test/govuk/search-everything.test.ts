/**
 * Search results' "Everything you can open" (W15, hand-off 024; scenario SP19 to SP25): the case's search page with the `everything`
 * scope, which needs no case, wired to `POST /v1/search` (0.7.6 item S.1), and Home's search box sending its words there. Drawn as the
 * frozen 0.7.6 prototype draws Search results opened from Home: "Results for “…” in every case you can open.", Show and Probable matches
 * on the left, each result its kind, its name as a heading link and one line ending "· in <case> and <case>", a person's records grouped
 * as "N records, probably the same person" with See why, and a case "You are the Author · reads …".
 *
 * The real service started for the GOV.UK tree, the real page list, and a fixture Conduit (`everythingConduit.ts`) that refuses what
 * the real route refuses and builds each reader's answer from the cases they may open alone.
 *
 * Which test fails if it is broken (rule 12):
 *  - the tab or the search asking anything but one `POST /v1/search`, as the person, or another body                     -> SP19
 *  - a result drawn out of the route's order, without its kind, its link, its cases or its grouping; a case without its line -> SP20
 *  - Show or Probable matches not a plain GET form, a choice not sent or not kept                                         -> SP21
 *  - a case the reader may not open found, named or counted; the page adding, cutting or sorting what the route sent        -> SP22
 *  - a refusal or a failure said as no results, or a Conduit word shown                                                    -> SP23
 *  - Home's box not a GET to the everything search, or the frame's search outside a case moved with it                    -> SP24
 *  - a control needing a script, an inline style or script, a field unlabelled                                             -> SP25
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { pageRuleProblems } from "../kit/pageRules.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { everythingConduit, everythingFor } from "./everythingConduit.js";
import type { EverythingCase, EverythingConduit, EverythingConduitOptions, EverythingHit, EverythingReader } from "./everythingConduit.js";

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIT = "w15-unit";

const FENWICK: EverythingCase = { id: "c-fenwick", name: "Fenwick Moor throw-overs", owning_unit: UNIT, datasets: [{ id: "ds-prison", name: "Prison records" }] };
const VISITS: EverythingCase = {
  id: "c-visits",
  name: "Vance family visits",
  owning_unit: UNIT,
  datasets: [
    { id: "ds-property", name: "Property seizures" },
    { id: "ds-phones", name: "Phone subscriber records" },
  ],
};
/** Of the reader's own unit, and they hold no level on it: never opened, so never found, named or counted. */
const CLOSED: EverythingCase = { id: "c-closed", name: "Vance covert inquiry", owning_unit: UNIT, datasets: [{ id: "ds-covert", name: "Covert sources" }] };
/** Of another unit, with a level the reader would hold were it theirs. */
const OTHER: EverythingCase = { id: "c-harbour", name: "Vance harbour watch", owning_unit: "other-unit", datasets: [{ id: "ds-harbour", name: "Harbour sightings" }] };

const RYAN: EverythingHit = {
  records: [
    { id: "n-ryan-1", type: "Person", properties: { family_name: "Vance", given_names: "Ryan" } },
    { id: "n-ryan-2", type: "Person", properties: { name: "R Vance" } },
    { id: "n-ryan-3", type: "Person", properties: { family_name: "VANCE", given_names: "Ryan" } },
  ],
  type: "Person",
  why: "Every word of the name",
  datasets: ["ds-prison", "ds-phones"],
  clearance: 1,
  terms: ["vance", "ryan"],
  strict: 2,
};
const CALLUM: EverythingHit = { records: [{ id: "n-callum", type: "Person", properties: { family_name: "Vance", given_names: "Callum" } }], type: "Person", why: "Every word of the name", datasets: ["ds-prison"], clearance: 1, terms: ["vance", "callum"] };
const PHONE: EverythingHit = { records: [{ id: "n-phone", type: "Phone", properties: { e164: "+447700900418" } }], type: "Phone", why: "Subscriber's name", datasets: ["ds-phones"], clearance: 1, terms: ["vance", "07700"] };
/** In the closed case's dataset alone; in the other unit's; and above the reader's clearance in their own case. */
const HIDDEN: EverythingHit[] = [
  { records: [{ id: "n-hidden-covert", type: "Person", properties: { family_name: "Vance", given_names: "Covert" } }], type: "Person", why: "Every word of the name", datasets: ["ds-covert"], clearance: 1, terms: ["vance"] },
  { records: [{ id: "n-hidden-harbour", type: "Vehicle", properties: { registration: "VAN 0001" } }], type: "Vehicle", why: "Keeper's name", datasets: ["ds-harbour"], clearance: 1, terms: ["vance"] },
  { records: [{ id: "n-hidden-secret", type: "Person", properties: { family_name: "Vance", given_names: "Secret" } }], type: "Person", why: "Every word of the name", datasets: ["ds-prison"], clearance: 2, terms: ["vance"] },
];
const HIDDEN_WORDS = ["Vance covert inquiry", "Covert sources", "Vance harbour watch", "Harbour sightings", "Covert", "Secret", "VAN 0001", "Vehicle", "c-closed", "c-harbour", "n-hidden"];

const conduits: EverythingConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  cookie: string;
  conduit: EverythingConduit;
}

async function world(options: Partial<EverythingConduitOptions> = {}, rights: string[] = ["search_records", "work_graph"], hidden = true): Promise<World> {
  const token = bearer();
  const reader: EverythingReader = { token, unit: UNIT, rights, levels: { "c-fenwick": "author", "c-visits": "viewer", "c-harbour": "author" }, clearance: 1 };
  const conduit = await everythingConduit({
    readers: [reader],
    cases: hidden ? [FENWICK, VISITS, CLOSED, OTHER] : [FENWICK, VISITS],
    hits: hidden ? [RYAN, CALLUM, PHONE, ...HIDDEN] : [RYAN, CALLUM, PHONE],
    ...options,
  });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  return { app, cookie: cookieFrom(res), conduit };
}

const get = async (w: World, path: string): Promise<{ status: number; text: string }> => {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  return { status: res.status, text: res.text };
};
const docOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const mainOf = (html: string): Element => docOf(html).querySelector("main") as Element;
const searches = (w: World): { method: string; url: string; body: string; headers: Record<string, unknown> }[] =>
  w.conduit.calls.filter((c) => c.url.split("?")[0] === "/v1/search").map((c) => ({ method: c.method, url: c.url, body: c.body, headers: c.headers as Record<string, unknown> }));
/** Every call the page made that is not the frame's own (the frame reads the person's rights and the scheme for every page) or the
 * sign-in's (which records an event of its own). */
const pageCalls = (w: World): string[] =>
  w.conduit.calls.map((c) => `${c.method} ${c.url.split("?")[0] ?? ""}`).filter((c) => !/^(GET \/v1\/(me|me\/rights|handling-scheme|investigations)|POST \/v1\/session-events)$/.test(c));
const results = (main: Element): { kind: string; name: string; href: string | null; line: string; tag: string; seeWhy: string | null }[] =>
  Array.from(main.querySelectorAll("[data-everything-result]")).map((r) => ({
    kind: words(r.querySelector("[data-everything-kind]")),
    name: words(r.querySelector("h2")),
    href: r.querySelector("h2 a")?.getAttribute("href") ?? null,
    line: words(r.querySelector("[data-everything-line]")),
    tag: words(r.querySelector("strong")),
    seeWhy: Array.from(r.querySelectorAll("a")).find((a) => words(a) === "See why")?.getAttribute("href") ?? null,
  }));

/** The frame's search bar in the row under the navigation: where it sends, what it sends with the words, its label and its words. */
function barOf(html: string): { action: string | null; hidden: string[][]; label: string; value: string | null } | null {
  const d = docOf(html);
  const form = d.querySelector(".app-context-bar form[role='search']");
  if (!form) return null;
  const box = form.querySelector<HTMLInputElement>("input[name='q']:not([type='hidden'])");
  return {
    action: form.getAttribute("action"),
    hidden: Array.from(form.querySelectorAll<HTMLInputElement>("input[type='hidden']")).map((i) => [i.name, i.value]),
    label: words(d.querySelector(`label[for='${box?.id ?? ""}']`)),
    value: box?.value ?? null,
  };
}

const EVERYTHING = "/cases/search?scope=everything&q=Vance";
const FROM_CASE = `${EVERYTHING}&case=c-fenwick`;

describe("Search results' Everything you can open (W15, hand-off 024)", () => {
  it("SP19: the tab and Home's box come to one page, which asks exactly one POST /v1/search as the person, with the words, the first page of 20, and Balanced", async () => {
    const w = await world();
    const res = await get(w, FROM_CASE);
    expect(res.status).toBe(200);
    // One search, the route's; the page reads nothing else of its own (the frame's reads are the frame's).
    expect(pageCalls(w)).toEqual(["POST /v1/search"]);
    const [call] = searches(w);
    expect(JSON.parse(call?.body ?? "null")).toEqual({ query: "Vance", page: 1, page_size: 20, strictness: "balanced" });
    expect(String(call?.headers["authorization"] ?? "")).toMatch(/^Bearer /);
    expect(call?.headers["cookie"]).toBeUndefined();
    // v9's two tabs: Everything you can open is the current one; In this case goes back to the case's own search for the same words.
    const main = mainOf(res.text);
    const tabs = main.querySelector("[data-search-tabs]") as Element;
    expect(Array.from(tabs.querySelectorAll("li")).map(words)).toEqual(["In this case", "Everything you can open"]);
    expect(tabs.querySelector("a")?.getAttribute("href")).toBe("/cases/search?case=c-fenwick&q=Vance");
    expect(words(tabs.querySelector("[aria-current='page']"))).toBe("Everything you can open");
    // Hand-off 032 (answer 7): on this page the frame's search bar searches everything again, as v9's sentence promises, the words in it.
    expect(barOf(res.text)).toEqual({ action: "/cases/search", hidden: [["scope", "everything"], ["case", "c-fenwick"]], label: "Search everything you can open", value: "Vance" });
    expect(words(main.querySelector("[data-search-again]"))).toBe("For “Vance”. To search again, use the search bar at the top of the page.");
    // From Home there is no case: no tab goes to one, and the search is the same.
    const home = await world();
    const fromHome = mainOf((await get(home, EVERYTHING)).text);
    expect(fromHome.querySelector("[data-search-tabs]")).toBeNull();
    expect(JSON.parse(searches(home)[0]?.body ?? "null")).toEqual({ query: "Vance", page: 1, page_size: 20, strictness: "balanced" });
    expect(words(fromHome.querySelector("h1"))).toBe("Search results");
    expect(barOf((await get(home, EVERYTHING)).text)).toEqual({ action: "/cases/search", hidden: [["scope", "everything"]], label: "Search everything you can open", value: "Vance" });
  });

  it("SP20: the results as v9 draws them from Home: the kind, the name a heading link, one line ending · in its cases, the grouped person, then the cases", async () => {
    const main = mainOf((await get(await world(), EVERYTHING)).text);
    expect(words(main.querySelector("[data-everything-summary]"))).toBe("Results for “Vance” in every case you can open.");
    expect(results(main)).toEqual([
      {
        kind: "Person",
        name: "Vance, Ryan",
        href: "/cases/person?case=c-fenwick&node=n-ryan-1",
        line: "Every word of the name · Prison records, Phone subscriber records · in Fenwick Moor throw-overs and Vance family visits",
        tag: "3 records, probably the same person",
        seeWhy: "/cases/person?case=c-fenwick&node=n-ryan-1",
      },
      { kind: "Person", name: "Vance, Callum", href: "/cases/person?case=c-fenwick&node=n-callum", line: "Every word of the name · Prison records · in Fenwick Moor throw-overs", tag: "", seeWhy: null },
      { kind: "Phone", name: "+447700900418", href: "/cases/graph?case=c-visits&node=n-phone", line: "Subscriber's name · Phone subscriber records · in Vance family visits", tag: "", seeWhy: null },
      { kind: "Case", name: "Vance family visits", href: "/cases/graph?case=c-visits", line: "You are the Viewer · reads Property seizures and Phone subscriber records", tag: "", seeWhy: null },
    ]);
    // Each case a record is in is a link to that case.
    const first = main.querySelector("[data-everything-result] [data-everything-line]") as Element;
    expect(Array.from(first.querySelectorAll("a")).map((a) => [words(a), a.getAttribute("href")])).toEqual([
      ["Fenwick Moor throw-overs", "/cases/graph?case=c-fenwick"],
      ["Vance family visits", "/cases/graph?case=c-visits"],
    ]);
    // No record's identifier in the words of the page.
    expect(words(main)).not.toMatch(/n-ryan|n-callum|n-phone|c-fenwick|c-visits|ds-/);
    // None found: v9's words, and no result.
    const none = mainOf((await get(await world(), "/cases/search?scope=everything&q=zzzz")).text);
    expect(words(none)).toContain("No people, phones, vehicles, places or cases match “zzzz” in the cases you can open.");
    expect(none.querySelectorAll("[data-everything-result]")).toHaveLength(0);
  });

  it("SP21: Show and Probable matches are a plain GET form beside the results, every choice sent to the route and kept", async () => {
    const w = await world();
    const main = mainOf((await get(w, FROM_CASE)).text);
    const form = main.querySelector("form[data-everything-filters]") as HTMLFormElement;
    expect([form.getAttribute("method"), form.getAttribute("action")]).toEqual(["get", "/cases/search"]);
    expect(Array.from(form.querySelectorAll<HTMLInputElement>("input[type='hidden']")).map((i) => [i.name, i.value])).toEqual([
      ["scope", "everything"],
      ["q", "Vance"],
      ["case", "c-fenwick"],
    ]);
    const show = form.querySelector("input[name='type']")?.closest("fieldset") as Element;
    expect(words(show.querySelector("legend"))).toBe("Show");
    const label = (input: Element): string => words(form.querySelector(`label[for='${input.id}']`));
    expect(Array.from(show.querySelectorAll<HTMLInputElement>("input[type='checkbox']")).map((b) => [b.value, b.checked, label(b)])).toEqual([
      ["Person", true, "People"],
      ["Phone", true, "Phones"],
      ["cases", true, "Cases"],
    ]);
    const grouping = form.querySelector("input[name='strictness']")?.closest("fieldset") as Element;
    expect(words(grouping.querySelector("legend"))).toBe("Probable matches");
    expect(Array.from(grouping.querySelectorAll<HTMLInputElement>("input[type='radio']")).map((r) => [r.value, r.checked, label(r)])).toEqual([
      ["balanced", true, "Group at Balanced"],
      ["strict", false, "Group at Strict"],
      ["none", false, "Don't group"],
    ]);
    expect(Array.from(form.querySelectorAll("button")).map((b) => [words(b), b.getAttribute("type") ?? "submit"])).toEqual([["Filter", "submit"]]);

    // Strict: sent, kept, and the route's grouping drawn as it came.
    const strict = await world();
    const s = mainOf((await get(strict, `${EVERYTHING}&strictness=strict`)).text);
    expect(JSON.parse(searches(strict)[0]?.body ?? "null")).toEqual({ query: "Vance", page: 1, page_size: 20, strictness: "strict" });
    expect(s.querySelector<HTMLInputElement>("input[name='strictness'][value='strict']")?.checked).toBe(true);
    expect(results(s).map((r) => [r.name, r.tag])).toEqual([
      ["Vance, Ryan", "2 records, probably the same person"],
      ["VANCE, Ryan", ""],
      ["Vance, Callum", ""],
      ["+447700900418", ""],
      ["Vance family visits", ""],
    ]);
    // Don't group: no record is grouped.
    const apart = await world();
    const n = mainOf((await get(apart, `${EVERYTHING}&strictness=none`)).text);
    expect(results(n).filter((r) => r.tag !== "")).toEqual([]);
    expect(results(n).map((r) => r.name)).toEqual(["Vance, Ryan", "R Vance", "VANCE, Ryan", "Vance, Callum", "+447700900418", "Vance family visits"]);

    // Phones alone: the route is asked for that type; the cases are not drawn; the boxes say what is ticked.
    const phones = await world();
    const p = mainOf((await get(phones, `${EVERYTHING}&type=Phone`)).text);
    expect(JSON.parse(searches(phones)[0]?.body ?? "null")).toEqual({ query: "Vance", page: 1, page_size: 20, strictness: "balanced", groups: ["Phone"] });
    expect(results(p).map((r) => r.name)).toEqual(["+447700900418"]);
    expect(Array.from(p.querySelectorAll<HTMLInputElement>("input[name='type']")).map((b) => [b.value, b.checked])).toEqual([
      ["Person", false],
      ["Phone", true],
      ["cases", false],
    ]);
    // Cases alone: the records are not drawn; the route is asked as for every kind (it has no kind for cases).
    const cases = await world();
    const c = mainOf((await get(cases, `${EVERYTHING}&type=cases`)).text);
    expect(JSON.parse(searches(cases)[0]?.body ?? "null")).toEqual({ query: "Vance", page: 1, page_size: 20, strictness: "balanced" });
    expect(results(c).map((r) => r.kind)).toEqual(["Case"]);

    // A grouping that is none of the three is an address nothing writes: the page of a path nothing serves, and nothing is asked.
    const odd = await world();
    expect((await get(odd, `${EVERYTHING}&strictness=loose`)).status).toBe(404);
    expect(searches(odd)).toEqual([]);
  });

  it("SP22: a case the reader may not open is neither found, named nor counted, and the page draws what the route sent and nothing else", async () => {
    // The world with the closed case, the other unit's case and a record above the reader's clearance, and the world without them: the
    // same page.
    const withHidden = mainOf((await get(await world(), FROM_CASE)).text);
    const without = mainOf((await get(await world({}, ["search_records", "work_graph"], false), FROM_CASE)).text);
    expect(withHidden.innerHTML).toBe(without.innerHTML);
    for (const hidden of HIDDEN_WORDS) expect(withHidden.innerHTML).not.toContain(hidden);
    // Nor any number of cases searched, which the route sends and v9 does not draw.
    expect(words(withHidden)).not.toMatch(/\b2 cases\b|cases searched/);

    // A planted answer: one case and one record, though the reader holds two cases. The page draws exactly what it was sent: no other
    // case, no record, no count, no name of its own.
    const token = bearer();
    const reader: EverythingReader = { token, unit: UNIT, rights: ["search_records"], levels: { "c-fenwick": "author", "c-visits": "viewer" }, clearance: 1 };
    const real = everythingFor({ readers: [reader], cases: [FENWICK, VISITS], hits: [CALLUM] }, reader, { query: "Vance", groups: null, page: 1, size: 20, strictness: "balanced" });
    const planted = { ...real, cases_searched: 7, cases: [{ id: "c-visits", name: "Vance family visits", level: "author", reads: ["Planted dataset"] }] };
    const w = await world({ answer: { status: 200, body: planted } });
    const main = mainOf((await get(w, EVERYTHING)).text);
    expect(results(main).map((r) => [r.kind, r.name, r.line])).toEqual([
      ["Person", "Vance, Callum", "Every word of the name · Prison records · in Fenwick Moor throw-overs"],
      ["Case", "Vance family visits", "You are the Author · reads Planted dataset"],
    ]);
    expect(words(main)).not.toMatch(/\b7\b/);
    expect(pageCalls(w)).toEqual(["POST /v1/search"]);

    // The page's own code chooses nothing: no sort, filter, slice or cut of what it was sent.
    const CHOOSING = /\.(?:filter|slice|splice|sort|toSorted|reverse|toReversed|shift|pop)\s*\(|\b(?:continue|break)\s*;|\|\s*(?:sort|reverse|first|last|batch|slice|reject|select|selectattr|rejectattr|truncate)\b/;
    const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$|\{#[\s\S]*?#\}/gm, "");
    for (const name of ["server/searchEverything.ts", "server/views/everythingWords.ts", "views/search-everything.njk"]) {
      expect(CHOOSING.exec(withoutComments(readFileSync(join(PAGES_DIR, name), "utf8")))?.[0] ?? null, name).toBeNull();
    }
    // INT's read of W15 (low 3; R54): the graph and the person page ask `work_graph`. A reader who holds `search_records` but not it is
    // offered no link that would refuse them: each name is said in words, and each case named with no link to its graph.
    const noGraph = mainOf((await get(await world({}, ["search_records"]), EVERYTHING)).text);
    expect(noGraph.querySelectorAll("a[href^='/cases/graph'], a[href^='/cases/person']")).toHaveLength(0);
    expect(words(noGraph)).toContain("Vance, Ryan");
  });

  it("SP23: a refusal is said, never drawn as none found: the right named, the words refused, an ended session, and an answer that cannot be read", async () => {
    // The right (the route's 403 right_required): which, and whom to ask.
    const noRight = await world({}, ["read_reports"]);
    const r = await get(noRight, EVERYTHING);
    expect(r.status).toBe(403);
    expect(words(mainOf(r.text))).toContain("Searching everything you can open needs the right to search records, which your account does not hold.");
    expect(words(mainOf(r.text))).toContain("Ask an administrator to give you the right to search records.");
    // INT's read of W15 (low 2): a reader the route has just refused is not offered the everything search again in the bar: the frame's
    // own search of their cases stands there, as it does on Home for a reader without the right.
    expect(barOf(r.text)?.hidden ?? []).not.toContainEqual(["scope", "everything"]);
    expect(barOf(r.text)?.label).not.toBe("Search everything you can open");
    // The words refused by the route's model: said in the page's words, as an error, with no result.
    for (const [path, said] of [
      ["/cases/search?scope=everything&q=", "Enter the words to search for"],
      [`/cases/search?scope=everything&q=${"v".repeat(201)}`, "The words to search for must be 200 characters or fewer"],
      [`${EVERYTHING}&page=0`, "That page of results cannot be asked for"],
      [`${EVERYTHING}&page=51`, "Results are listed 1000 deep at most; narrow the search to see further"],
    ] as const) {
      const w = await world();
      const res = await get(w, path);
      expect(res.status, path).toBe(422);
      expect(docOf(res.text).title, path).toMatch(/^Error: Search results/);
      expect(words(mainOf(res.text)), path).toContain(said);
      expect(mainOf(res.text).querySelectorAll("[data-everything-result]"), path).toHaveLength(0);
      expect(words(mainOf(res.text)), path).not.toMatch(/No people, phones|string_too|greater_than/);
      // Hand-off 032 (answers 7 and 12): the error summary's line links to the frame's bar, which keeps the words and says the error.
      const d = docOf(res.text);
      const link = d.querySelector("main .govuk-error-summary a");
      expect([words(link), link?.getAttribute("href")], path).toEqual([said, "#everything-q"]);
      const box = d.getElementById("everything-q") as HTMLInputElement | null;
      expect(box?.closest(".app-context-bar"), path).not.toBeNull();
      expect(box?.value, path).toBe(new URL(path, "https://osprey.test").searchParams.get("q"));
      expect(words(d.getElementById(box?.getAttribute("aria-describedby")?.split(" ").find((id) => id.endsWith("error")) ?? "")), path).toContain(said);
    }
    // No answer, a failure, and an answer that is not the route's: could not be read (a 502), never none found.
    const token = bearer();
    const reader: EverythingReader = { token, unit: UNIT, rights: ["search_records"], levels: { "c-fenwick": "author" }, clearance: 1 };
    const good = everythingFor({ readers: [reader], cases: [FENWICK], hits: [CALLUM] }, reader, { query: "Vance", groups: null, page: 1, size: 20, strictness: "balanced" }) as Record<string, unknown>;
    const records = good["records"] as Record<string, unknown>;
    const broken: [string, Partial<EverythingConduitOptions>][] = [
      ["no answer", { no_answer: true }],
      ["a 500", { answer: { status: 500, body: { detail: "boom" } } }],
      ["no record_cases", { answer: { status: 200, body: { ...good, record_cases: undefined } } }],
      ["a case it cannot read", { answer: { status: 200, body: { ...good, cases: [{ id: "c-x", name: 3 }] } } }],
      ["a record's cases for a record not sent", { answer: { status: 200, body: { ...good, record_cases: { "n-elsewhere": [{ id: "c-fenwick", name: "Fenwick Moor throw-overs", level: null, reads: [] }] } } } }],
      ["records without their total", { answer: { status: 200, body: { ...good, records: { ...records, total: undefined } } } }],
      ["no cases_searched", { answer: { status: 200, body: { ...good, cases_searched: undefined } } }],
      ["a strictness of its own", { answer: { status: 200, body: { ...good, strictness: "loose" } } }],
    ];
    for (const [label, options] of broken) {
      const w = await world(options);
      const res = await get(w, EVERYTHING);
      expect(res.status, label).toBe(502);
      expect(words(mainOf(res.text)), label).toContain("The search's results could not be read just now.");
      expect(words(mainOf(res.text)), label).not.toContain("No people, phones");
    }
    // An address nothing writes: no words at all, a case that is not a plain value, a field given twice. The page of a path nothing
    // serves, and nothing asked.
    for (const path of ["/cases/search?scope=everything", "/cases/search?scope=everything&q=Vance&case=a%2Fb", "/cases/search?scope=everything&q=Vance&q=Ryan", "/cases/search?scope=everything&scope=everything&q=Vance", "/cases/search?scope=elsewhere&q=Vance"]) {
      const w = await world();
      expect((await get(w, path)).status, path).toBe(404);
      expect(searches(w), path).toEqual([]);
    }
  });

  it("SP24: Home's box is the everything search for a holder of search_records, read from their rights; for anyone else, or rights unread, today's search of case names", async () => {
    // Hand-off 032 (answer 1): nobody loses what they had. Home decides from `GET /v1/me/rights`, which it already reads, never by guessing.
    const holder = await world();
    const home = docOf((await get(holder, "/")).text);
    const form = home.querySelector("main form[role='search']") as HTMLFormElement;
    expect([form.getAttribute("method"), form.getAttribute("action")]).toEqual(["get", "/cases/search"]);
    expect(Array.from(form.querySelectorAll<HTMLInputElement>("input[type='hidden']")).map((i) => [i.name, i.value])).toEqual([["scope", "everything"]]);
    const box = form.querySelector<HTMLInputElement>("input[name='q']:not([type='hidden'])") as HTMLInputElement;
    expect(words(home.querySelector(`label[for='${box.id}']`))).toBe("Search everything you can open");
    expect(box.getAttribute("placeholder")).toBe("A name, number, registration, place, case or help topic");
    expect(words(home.querySelector("main h1"))).toBe("Find anyone or anything in your cases");
    expect(words(home.querySelector("main h1 + p"))).toBe("Search finds things by their words: a name, a number, a place or a help topic.");

    // A reader without the right (a Reports viewer's): the case list's search of names, with its words, as before W15.
    const without = await world({}, ["read_reports"]);
    const named = docOf((await get(without, "/")).text);
    const theirs = named.querySelector("main form[role='search']") as HTMLFormElement;
    expect([theirs.getAttribute("method"), theirs.getAttribute("action")]).toEqual(["get", "/cases"]);
    expect(theirs.querySelectorAll("input[type='hidden']")).toHaveLength(0);
    const theirBox = theirs.querySelector<HTMLInputElement>("input[name='q']") as HTMLInputElement;
    expect(words(named.querySelector(`label[for='${theirBox.id}']`))).toBe("Search your cases");
    expect(theirBox.getAttribute("placeholder")).toBe("A case's name or a help topic");
    expect(words(named.querySelector("main h1"))).toBe("Search your cases");
    expect(words(named.querySelector("main h1 + p"))).toBe("Search finds your cases by their names, and the help guides by their words.");
    expect(searches(without)).toEqual([]);

    // Rights that cannot be read: nothing is guessed, and the search everyone had is offered.
    const unread = await world({ rights_answer: { status: 500, body: { detail: "boom" } } });
    const u = docOf((await get(unread, "/")).text);
    expect(u.querySelector("main form[role='search']")?.getAttribute("action")).toBe("/cases");

    // The owner's ruling (a) of 5 December 2026: the frame's search outside a case, on any other page, stays a search of the cases' names.
    expect(barOf((await get(holder, "/help")).text)?.action).toBe("/cases");
  });

  it("SP25: every control is a plain GET form or a link, with no script, no inline style, every field labelled, one heading of the first level", async () => {
    const res = await get(await world(), FROM_CASE);
    const main = mainOf(res.text);
    expect(main.innerHTML).not.toMatch(/<script|\son[a-z]+=|\sstyle=/i);
    expect(main.querySelectorAll("h1")).toHaveLength(1);
    for (const form of Array.from(main.querySelectorAll("form"))) expect(form.getAttribute("method")).toBe("get");
    for (const input of Array.from(main.querySelectorAll<HTMLInputElement>("input:not([type='hidden'])"))) {
      expect(main.querySelector(`label[for='${input.id}']`), input.name).not.toBeNull();
    }
    expect(pageRuleProblems(res.text)).toEqual([]);
  });
});
