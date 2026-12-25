/**
 * The GOV.UK Home at the service's own `/` (slice HM1; through the pack's tiles and table since 0.7.5, slice H2; FUNCTIONS row `top-bar-home`; scenario HO, HO1 to HO9): a card for each place the
 * person's rights open with its figures, read through the shared `loadHome` with this service's own Conduit call, a 403 leaving a
 * figure out, and the recent cases.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a card for a place the rights do not open, or none for one they do             -> HO1
 *  - a 403 drawn as "could not be read" or as zero                                  -> HO2 (access control)
 *  - a card on no right                                                              -> HO3 (access control)
 *  - the page served before the session                                              -> HO4 (access control)
 *  - one failed figure turning the whole page into an error                          -> HO5
 *  - a case id in the visible text, or a case not a link                             -> HO6
 *  - a read made per card, or twice                                                  -> HO7
 *  - the GOV.UK handler run for the Default tree                                     -> HO8
 *  - a card needing a script                                                         -> HO9 (and `keyboard/home.spec.ts`)
 *
 * The fixture Conduit models the routes `loadHome` reads, as the real ones answer them: each route is a 404 when it is not one of
 * these, and a bearer it does not know is a 401; a route named in `refuse` answers 403 for that case, as the real gate does for a
 * reader whose level there does not reach it, and one named in `fail` answers 500.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type * as Real from "@ospreyflow/glass-shared";

import { createApp } from "../../server/app.js";
import { HOME_WORDS } from "../../server/home.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import type * as Stub from "../../server/types/glassShared.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { loadConfig } from "../../server/config.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

type Conforms<R, S> = R extends S ? true : never;
export const HM1_STUB_CONFORMS: [Conforms<typeof Real.HOME_CARD_WORDS, typeof Stub.HOME_CARD_WORDS>, Conforms<typeof Real.whenLabel, typeof Stub.whenLabel>] = [true, true];

interface Fixture {
  url: string;
  calls: string[];
  stop(): Promise<void>;
}

const CASES = [
  { id: "c-quay-0001", name: "Quay watch", level: "editor", created_at: "2026-11-20T09:00:00Z", created_by: "acct-1", dataset_ids: ["d-quay"] },
  { id: "c-ferry-0002", name: "Ferry routes", level: "viewer", created_at: "2026-11-25T09:00:00Z", created_by: "acct-2", dataset_ids: ["d-ferry"] },
];

async function homeConduit(token: string, rights: string[], options: { refuse?: string[]; fail?: string[] } = {}): Promise<Fixture> {
  const calls: string[] = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://fixture").pathname;
    calls.push(`${req.method} ${path}`);
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { detail: "Not authenticated" });
    const tail = path.replace(/^\/v1\/investigations\/[^/]+/, "");
    if (options.fail?.some((f) => path.endsWith(f))) return send(500, { detail: "boom" });
    if (options.refuse?.some((f) => path.endsWith(f))) return send(403, { detail: { error: "right_required" } });
    if (path === "/v1/me") return send(200, { id: "sub-home-synthetic", clearance: "OFFICIAL", org_unit: "unit-1", roles: [], receivable_handling_codes: [] });
    if (path === "/v1/me/rights") return send(200, { rights: [...rights].sort() });
    if (path === "/v1/handling-scheme") return send(200, { name: "synthetic", classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"] });
    if (path === "/v1/investigations") return send(200, CASES);
    if (tail === "/alert-queue") return send(200, []);
    if (tail === "/alert-queue/counts") return send(200, { open: 0, claimed: 0, closing: 0 });
    // Held rows are the dataset's, read through the dataset's own route (WP-DS item 3).
    if (/^\/v1\/datasets\/[^/]+\/held-rows$/.test(path)) return send(200, []);
    // A case's pipelines are its dataset's, read through the dataset (ADR-140 Amendment 25).
    if (/^\/v1\/datasets\/[^/]+\/ingest\/recipes$/.test(path)) return send(200, []);
    if (tail === "/explore/counts") return send(200, { nodes: { Person: 3, Vessel: 2 } });
    if (path === "/v1/admin/system") return send(200, { components: [{ name: "Graph store", ok: true }] });
    send(404, { detail: "Not Found" });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls, stop: () => new Promise((resolve) => server.close(() => resolve())) };
}

const fixtures: Fixture[] = [];
afterEach(async () => {
  while (fixtures.length > 0) await fixtures.pop()?.stop();
});

interface World {
  app: Express;
  cookie: string;
  conduit: Fixture;
}

async function world(rights: string[], options: { refuse?: string[]; fail?: string[]; tree?: "govuk" } = {}): Promise<World> {
  const token = bearer();
  const conduit = await homeConduit(token, rights, options);
  fixtures.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: options.tree ?? "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  conduit.calls.splice(0);
  return { app, cookie, conduit };
}

/** The calls a page made: the sign-in's own report (`POST /v1/session-events`, SE8c's, sent in the background) is not a page's. */
const pageCalls = (w: World): string[] => w.conduit.calls.filter((c) => c !== "POST /v1/session-events");
const home = (w: World) => request(w.app).get("/").set("Cookie", w.cookie);
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
/** The places' cards (Needs you, a card of its own since R79 ruling 6, is `home-needs-you.test.ts`'s); each figure read with its words,
 * as a screen reader hears it, the figure drawn for the eye left out. */
const cardsOf = (html: string): { name: string; href: string | undefined; facts: string[] }[] =>
  [...mainOf(html).replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, "").matchAll(/<li class="app-tile">([\s\S]*?)<\/section><\/li>/g)].map((m) => {
    const card = m[1] as string;
    const heading = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(card)?.[1] ?? "";
    // The heading's name is its link's (Admin's label sits beside it, ruling R18); the figures are the summary's lines.
    const link = /<a [^>]*>([\s\S]*?)<\/a>/.exec(heading)?.[1];
    return {
      name: textOf(link ?? heading.replace(/<strong[\s\S]*<\/strong>/, "")),
      href: /href="([^"]*)"/.exec(heading)?.[1],
      facts: [...card.matchAll(/<p class="govuk-body[^"]*"( data-part="line")?>([\s\S]*?)<\/p>/g)].filter((f) => /data-part="line"/.test(f[0])).map((f) => textOf(f[2] as string)),
    };
  }).filter((c) => c.name !== "Needs you");

describe("the GOV.UK Home", () => {
  it("HO1: a holder of investigate and manage_people sees the Glass's and Admin's cards with their figures, and no other", async () => {
    const w = await world([...INVESTIGATE_PARTS, "manage_people"]);
    const res = await home(w);
    expect(res.status).toBe(200);
    const cards = cardsOf(res.text);
    expect(cards.map((c) => [c.name, c.href])).toEqual([
      ["Analyse networks", "/cases"],
      ["Admin", "/admin"],
    ]);
    expect(cards[0]?.facts).toEqual(["2 cases open to you"]);
    // v9 (adviser 045 item 3): who is signed in is the account page's, not Home's.
    expect(textOf(mainOf(res.text))).not.toContain("Signed in as");
  });

  it("HO2: access control: a 403 on a figure's read leaves that figure out, and the rest is drawn", async () => {
    const w = await world([...INVESTIGATE_PARTS, "read_alert_queue", "triage_alerts"], { refuse: ["/alert-queue", "/alert-queue/counts"] });
    const res = await home(w);
    expect(res.status).toBe(200);
    const rules = cardsOf(res.text).find((c) => c.name === "Rules and alerts");
    expect(rules).toBeDefined();
    expect(rules?.facts.join(" ")).not.toMatch(/could not be read|\b0 alerts?\b/);
    expect(cardsOf(res.text).find((c) => c.name === "Analyse networks")?.facts).toEqual(["2 cases open to you"]);
  });

  it("HO3: access control: with no rights there is no card; the identity line and the recent cases as the cases list allows", async () => {
    const w = await world([]);
    const res = await home(w);
    expect(res.status).toBe(200);
    expect(cardsOf(res.text)).toEqual([]);
    expect(textOf(mainOf(res.text))).toContain(HOME_WORDS.noPlace);
    expect(textOf(mainOf(res.text))).toContain("Recent: Ferry routes · Quay watch");
    expect(w.conduit.calls).not.toContain("GET /v1/investigations/c-quay-0001/alert-queue");
  });

  it("HO4: access control: unsigned, / sends the request to sign-in and asks nothing", async () => {
    const w = await world([...INVESTIGATE_PARTS]);
    const res = await request(w.app).get("/");
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/session/sign-in");
    expect(pageCalls(w)).toEqual([]);
  });

  it("HO5: a figure's read that fails says could not be read on its card alone; the page is drawn", async () => {
    // Since ruling R18 Load data summarises its held rows alone, so the held rows' read is the one that fails.
    const w = await world([...INVESTIGATE_PARTS, "edit_pipelines", "read_held_rows"], { fail: ["/held-rows"] });
    const res = await home(w);
    expect(res.status).toBe(200);
    const cards = cardsOf(res.text);
    expect(cards.find((c) => c.name === "Analyse networks")?.facts).toEqual(["2 cases open to you"]);
    expect(cards.find((c) => c.name === "Load data")?.facts.join(" ")).toMatch(/could not be read/);
    expect(res.text).not.toContain("boom");
  });

  it("HO6: the recent cases, v9's one Recent line, are links to each case's graph (R54), newest first as the shared summary orders them, with no id in the visible text", async () => {
    const w = await world([...INVESTIGATE_PARTS]);
    const main = mainOf((await home(w)).text);
    const line = /<p[^>]*data-part="recent"[^>]*>([\s\S]*?)<\/p>/.exec(main)?.[1] ?? "";
    expect(main).not.toMatch(/<table/);
    const rows = [...line.matchAll(/<a href="([^"]*)">([\s\S]*?)<\/a>/g)].map((m) => [m[1], textOf(m[2] as string)]);
    expect(rows).toEqual([
      ["/cases/graph?case=c-ferry-0002", "Ferry routes"],
      ["/cases/graph?case=c-quay-0001", "Quay watch"],
    ]);
    expect(textOf(main)).not.toMatch(/c-quay-0001|c-ferry-0002/);
  });

  it("HO7: one render reads each route once overall, once per case, and a case's pipelines once through its dataset, as the person", async () => {
    const w = await world([...INVESTIGATE_PARTS, "read_alert_queue", "triage_alerts", "edit_pipelines"]);
    await home(w);
    const counts = new Map<string, number>();
    for (const call of w.conduit.calls) counts.set(call, (counts.get(call) ?? 0) + 1);
    // The page's own reads, each once; the frame's two reads after (the places' rights, HM2, and the scheme, SB2).
    expect(counts.get("GET /v1/me")).toBe(1);
    expect(counts.get("GET /v1/me/rights")).toBe(2);
    expect(counts.get("GET /v1/handling-scheme")).toBe(1);
    expect(counts.get("GET /v1/investigations")).toBe(1);
    for (const c of CASES) {
      for (const tail of ["/alert-queue", "/explore/counts"]) expect(counts.get(`GET /v1/investigations/${c.id}${tail}`), tail).toBe(1);
      expect(counts.get(`GET /v1/datasets/${c.dataset_ids[0]}/ingest/recipes`), c.id).toBe(1);
      expect(counts.has(`GET /v1/investigations/${c.id}/ingest/recipes`), c.id).toBe(false);
    }
    expect([...counts.values()].every((n) => n <= 2)).toBe(true);
  });

  it("HO9: every card's way in is a plain link; the page needs no script, and its one form is the frame's search, a GET", async () => {
    const w = await world([...INVESTIGATE_PARTS, "manage_people"]);
    const main = mainOf((await home(w)).text);
    expect(main).not.toMatch(/<script|\son[a-z]+=/i);
    // W15 (hand-off 024): Home's search is the everything search's GET (`/cases/search` with the `everything` scope), no longer the case list's.
    expect([...main.matchAll(/<form\b[^>]*>/g)].map((m) => m[0])).toEqual([expect.stringMatching(/method="get" action="\/cases\/search" role="search"/)]);
    expect([...main.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => textOf(m[1] as string))).toEqual(["Search"]);
    const cards = cardsOf(`<main>${main}</main>`);
    expect(cards.length).toBe(2);
    expect(cards.every((c) => c.href !== undefined)).toBe(true);
  });
});

/** Home's `<main>` and its frame's row (the context bar), as a person's browser reads them. */
const domOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const ALL_PLACES = [...INVESTIGATE_PARTS, "read_alert_queue", "triage_alerts", "edit_pipelines", "read_held_rows", "administer_system"];

describe("Home as the frozen v9 prototype draws it (adviser 045 item 3, search first)", () => {
  it("HV1: the heading and its lead, then one search box with Search, in the page: a GET to the everything search with the words (W15)", async () => {
    const d = domOf((await home(await world([...INVESTIGATE_PARTS]))).text);
    const main = d.querySelector("main") as Element;
    expect(words(main.querySelector("h1"))).toBe(HOME_WORDS.heading);
    expect(words(main.querySelector("h1 + p"))).toBe(HOME_WORDS.leadSearch + " " + HOME_WORDS.leadRest);
    const searches = Array.from(d.querySelectorAll("[role=search]"));
    expect(searches.length).toBe(1);
    const form = searches[0] as HTMLFormElement;
    expect(main.contains(form)).toBe(true);
    expect(form.hasAttribute("data-frame-search")).toBe(true);
    // W15 (hand-off 024, 23 December 2026): was a GET to the case list (`/cases`, R93's search of case names); now the everything search,
    // `POST /v1/search` behind Search results' `everything` scope (`search-everything.test.ts` SP24).
    expect([form.getAttribute("method"), form.getAttribute("action"), form.getAttribute("aria-label")]).toEqual(["get", "/cases/search", HOME_WORDS.searchLandmark]);
    expect(Array.from(form.querySelectorAll<HTMLInputElement>("input[type=hidden]")).map((i) => [i.name, i.value])).toEqual([["scope", "everything"]]);
    const box = form.querySelector("input[name=q]:not([type=hidden])") as HTMLInputElement;
    expect(words(d.querySelector("label[for='" + box.id + "']"))).toBe(HOME_WORDS.searchLabel);
    expect(box.getAttribute("placeholder")).toBe(HOME_WORDS.searchPlaceholder);
    // The line under the box is shown, and is the box's description.
    const hint = d.getElementById(box.getAttribute("aria-describedby") ?? "");
    expect(words(hint)).toBe(HOME_WORDS.searchHint);
    expect(hint?.classList.contains("govuk-visually-hidden")).toBe(false);
    expect(Array.from(form.querySelectorAll("button")).map((b) => [words(b), b.getAttribute("type")])).toEqual([["Search", "submit"]]);
  });

  it("HV2: on Home the row under the navigation holds no Search (v9 draws the page's own instead), and no Ask AI is offered (Ask needs a case)", async () => {
    const d = domOf((await home(await world([...INVESTIGATE_PARTS]))).text);
    const row = d.querySelector(".app-context-bar") as Element;
    expect(row).not.toBeNull();
    expect(row.querySelector("form, input:not([type=hidden])")).toBeNull();
    expect(Array.from(d.querySelectorAll("a, button")).filter((a) => /Ask AI/.test(words(a)))).toEqual([]);
    // Every other page keeps the row's Search: the cases list, here, as the person.
    const w = await world([...INVESTIGATE_PARTS]);
    const cases = domOf((await request(w.app).get("/cases").set("Cookie", w.cookie)).text);
    expect(cases.querySelector(".app-context-bar [role=search]")).not.toBeNull();
  });

  it("HV3: the cards in v9's order, Rules and alerts second, each one way on (its \"How ...\" link, or Rules and alerts' guide), with v9's words", async () => {
    const d = domOf((await home(await world(ALL_PLACES))).text);
    const cards = Array.from(d.querySelectorAll("main section[aria-labelledby^='tile-']")).filter((s) => words(s.querySelector("h2")) !== HOME_WORDS.needsYou);
    expect(cards.map((s) => words(s.querySelector("h2 a")))).toEqual(["Analyse networks", "Rules and alerts", "Load data", "Admin"]);
    expect(cards.map((s) => words(s.querySelector("[data-part='text']")))).toEqual([
      "Work a case on the graph, map and timeline.",
      "Work the alerts that rules and watches raise, in one queue.",
      "Declare the domain model and sources, and build pipelines.",
      "People, roles, units and datasets.",
    ]);
    expect(cards.map((s) => Array.from(s.querySelectorAll("[data-part='how'] a, [data-part='guide'] a")).map(words))).toEqual([
      ["How cases and data work"],
      ["Read the user guide's chapter on alerts (PDF)"],
      ["How data reaches a dataset"],
      ["How access works"],
    ]);
    expect(words(cards[3]?.querySelector("[data-part='label']"))).toBe("administrators only");
    // Four to a row, as v9 draws them.
    expect(d.querySelector("main .app-tiles")?.classList.contains("app-tiles--quarters")).toBe(true);
  });

  it("HV4: access control: a persona's cards are only the places their rights open; one holding Rules and alerts alone sees no Load data or Admin card", async () => {
    const d = domOf((await home(await world(["read_alert_queue", "triage_alerts"]))).text);
    const names = Array.from(d.querySelectorAll("main section[aria-labelledby^='tile-'] h2")).map(words).filter((n) => n !== HOME_WORDS.needsYou);
    expect(names).toEqual(["Analyse networks", "Rules and alerts"]);
    expect(d.querySelector("main a[href='/admin'], main a[href^='/studio']")).toBeNull();
  });

  it("HV5: none of what v9 leaves out of Home: no purpose paragraph, no identity line, no Welcome line, no Recent cases table", async () => {
    const main = words(domOf((await home(await world([...INVESTIGATE_PARTS]))).text).querySelector("main"));
    expect(main).not.toMatch(/stitch intelligence|Signed in as|New here\?|Recent cases/);
  });
});

describe("one tree (0.7.5, slice D4)", () => {
  it("HO8: there is one tree: the Default tree is gone, and a service asked for it refuses to start, in words", () => {
    expect(() => loadConfig({ OSPREY_PAGES_SESSION_SECRET: generateSecret(48), OSPREY_PAGES_TREE: "default" })).toThrow(/the Default tree was removed in 0\.7\.5/);
    expect(loadConfig({ OSPREY_PAGES_SESSION_SECRET: generateSecret(48) }).tree).toBe("govuk");
  });
});
