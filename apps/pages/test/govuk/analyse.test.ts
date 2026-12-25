/**
 * FC2 (R96, R97; the governing prototype's `graph` screen, its Analyse panel): one panel in the graph's side column, where Find
 * connections stood (R96: "How are these two connected? (paths and connections merged), Query, Metrics"), drawn by the server and
 * complete with no script: three tabs, each a link on the graph's own address (`&analyse=…`), and How are these connected? a GET form.
 *
 * - **How are these connected?** From and To, each one of the items on the case's graph (its working set as this reader may see it,
 *   by name; an id only in an option's value; the fields `source` and `target`, as the paths route names them, since `from` and `to`
 *   are the graph's timeline dates), and Up to 3, 4, 5, 6 or 8 steps (6 at first; 8 is the paths route's ceiling,
 *   `PathRequest.max_hops`, ADR-033). One `POST …/paths` (`k` 1): the steps in order, said as the prototype says them, "N steps, shown
 *   on the graph", each item named, the link's type before it; the route's items handed to the module to light (`analyseLit`), never
 *   written as text; an item the route found that the graph does not hold is counted, never named by id. No route: said in words.
 * - **Query** opens the query builder; **Metrics** names the most connected items on the case's graph, counted from what it holds
 *   ("Counts only what is in this case").
 * - A choice the form does not offer (an item not on the graph, the same item twice, a step count not offered) is said in words, and
 *   nothing is asked. Without the right to investigate, which the paths and members routes both take, the panel says which right,
 *   and offers none.
 *
 * Which test fails if it is broken (rule 12):
 *  - the panel missing, not where Find connections stood, its tabs not the prototype's, a tab not a plain link       -> AN1
 *  - From or To not the graph's items by name, an id written as text, the steps not the route's choices              -> AN1
 *  - more than one call, the wrong body, the steps not in the route's order, an id written as text                   -> AN2
 *  - an item off the graph named, or not counted                                                                      -> AN2
 *  - no route said as an empty answer, or not said                                                                   -> AN3
 *  - a choice the form does not offer asked of the route                                                              -> AN4
 *  - the panel offered to a reader the route refuses (read_cases alone, a Reports viewer: the review's M2)              -> AN5
 *  - the graph's items past the cap or unread said as an empty graph (M3)                                            -> AN8
 *  - rights not read said as a missing right (S1)                                                                     -> AN9
 *  - a refusal of the paths route said as a passing fault (S2)                                                        -> AN10
 *  - the 25 ceiling removed, or one item asked (M5)                                                                   -> AN7b
 *  - items with no links said as an empty graph on Metrics (S4)                                                       -> AN6
 *  - Metrics not counted from the case's graph (ties by name), Query not reaching the query builder                  -> AN6
 *  - FC1 (R96, C-0154): Add them to the case not offered under a route with items off the graph, offered to a Viewer or
 *    on a route wholly on the graph, or an id in its form                                                            -> AN16
 *  - the add not asked as the person, of exactly the route's items, or not said once on the way back                  -> AN17
 *  - a refusal of the add (the level, the cap, a failure) said as a success, or a form not the panel's asked, or an
 *    end not on the case's graph asked (the review's S3)                                                            -> AN18
 *  - a route other than the one shown added (the review's M1: the shown route's check, bound to the reader)          -> AN19
 *  - a link the add could not keep left out of what is said (S2)                                                     -> AN20
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { noSessionEvents } from "../support/noSessionEvents.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { byRole, casesConduit } from "./casesConduit.js";
import type { Case, CasesConduit, CasesConduitOptions, Reader } from "./casesConduit.js";
import { capOf } from "../../server/views/batchWords.js";
import { TAB_RIGHTS, analysePanel, routeCheck } from "../../server/analyse.js";
import { attachAnalyse } from "../../modules/graph/liveAnalyse.js";

/** The Reports viewer role's own rights, as `packages/schemas/rights.py`'s `REPORTS_VIEWER` gives them (R121's RV tests' list). */
const REPORTS_VIEWER_RIGHTS = ["read_cases", "read_alert_queue", "read_reports", "read_report_feed", "read_data_feeds"];

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASE = "c-harbour";
const UNIT = "harbour-unit";
const GRAPH = `/cases/graph?case=${CASE}`;
const MODULE_KEY = "modules/graph/live-graph.page.ts";
const CASES = [
  { id: CASE, name: "Harbour watch", created_at: "2026-10-02T09:05:00Z", created_by: "acct-reader", owning_unit: UNIT, domains: [], datasets: [], brief: { priority: "", requirements: [] } },
] as Case[];

const handling = { classification: "OFFICIAL", handling_code: null, caveats: [] };
const node = (id: string, name: string, type = "Person") => ({ id, type, properties: { name }, handling, datasets: ["ds-a"] });
const edge = (id: string, type: string, source: string, target: string) => ({ id, type, source, target, properties: {}, handling, datasets: ["ds-a"] });
const RYAN = node("n-ryan", "Vance, Ryan");
const CALLUM = node("n-callum", "Vance, Callum");
const HANDSET = node("n-handset", "Seized handset", "Device");
const PHONE = node("n-phone", "07700 900418", "Endpoint");
const OFF_GRAPH = node("n-kestrel", "Kestrel Holdings", "Organisation");
const MEMBERS = {
  nodes: [RYAN, CALLUM, HANDSET, PHONE],
  edges: [edge("e-1", "USES", "n-ryan", "n-handset"), edge("e-2", "CALLED", "n-handset", "n-phone"), edge("e-3", "FAMILY_OF", "n-ryan", "n-callum")],
};
const PATH_RYAN_PHONE = { nodes: [RYAN, HANDSET, PHONE], edges: [edge("e-1", "USES", "n-ryan", "n-handset"), edge("e-2", "CALLED", "n-handset", "n-phone")], length: 2 };
const PATH_CALLUM_PHONE = {
  nodes: [CALLUM, OFF_GRAPH, PHONE],
  edges: [edge("e-9", "DIRECTOR_OF", "n-callum", "n-kestrel"), edge("e-10", "PAID_BY", "n-kestrel", "n-phone")],
  length: 2,
};

const conduits: CasesConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: CasesConduit;
  cookie: string;
  paths: string[];
  adds: unknown[];
}

async function world(rights: string[] = ["investigate"], level: "viewer" | "editor" = "viewer", more: Partial<CasesConduitOptions> = {}): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, unit: UNIT, rights, levels: { [CASE]: level } };
  const paths: string[] = [];
  const adds: unknown[] = [];
  const conduit = await casesConduit(
    byRole({ readers: [reader], cases: CASES, members: { [CASE]: MEMBERS }, paths: { "n-ryan>n-phone": [PATH_RYAN_PHONE], "n-callum>n-phone": [PATH_CALLUM_PHONE] }, paths_calls: paths, add_calls: adds, ...more }),
  );
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    sessionEvents: noSessionEvents,
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    assets: { dir: PAGES_DIR, manifest: { [MODULE_KEY]: "live-graph.page-ABCD1234.js" } },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  conduit.calls.splice(0);
  return { app, conduit, cookie, paths, adds };
}

const open = async (w: World, path: string): Promise<{ status: number; d: Document; html: string }> => {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  return { status: res.status, d: new JSDOM(res.text, { url: "https://pages.test/" } as never).window.document, html: res.text };
};
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const panelOf = (d: Document): Element | null => d.querySelector("[data-panel-slot='connections']");
const dataOf = (d: Document): Record<string, unknown> => JSON.parse(d.getElementById("page-data")?.textContent ?? "{}") as Record<string, unknown>;
const pathCalls = (w: World): string[] => w.conduit.calls.filter((c) => c.url.endsWith("/paths")).map((c) => `${c.method} ${c.url}`);
const TABS = ["How are these connected?", "Query", "Metrics"];

describe("the Analyse panel (FC2; R96, R97)", () => {
  it("AN1: where Find connections stood, titled Analyse, its three tabs links on the graph's address, How are these connected? a GET form of the graph's items", async () => {
    const w = await world();
    const { status, d } = await open(w, GRAPH);
    expect(status).toBe(200);
    const panel = panelOf(d);
    expect(words(panel?.querySelector("[data-panel-header='connections']"))).toContain("Analyse");
    const tabs = Array.from(panel?.querySelectorAll("nav[aria-label='Analyse'] li") ?? []);
    expect(tabs.map(words)).toEqual(TABS);
    expect(tabs[0]?.querySelector("[aria-current='page']")).not.toBeNull();
    expect(tabs.slice(1).map((t) => t.querySelector("a")?.getAttribute("href"))).toEqual([`${GRAPH}&analyse=query#analyse`, `${GRAPH}&analyse=metrics#analyse`]);
    const form = panel?.querySelector("form#analyse-connected");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.getAttribute("action")).toBe("/cases/graph");
    expect(form?.querySelector<HTMLInputElement>("input[type='hidden'][name='case']")?.value).toBe(CASE);
    expect(form?.querySelector<HTMLInputElement>("input[type='hidden'][name='analyse']")?.value).toBe("connected");
    // 082 (v9's `graph.html`, D-302): From, To and Up to are drop-downs, however few the items: read each one's options, value and words.
    const options = (name: string): string[][] => {
      const select = form?.querySelector(`select[name='${name}']`);
      if (select) return Array.from(select.querySelectorAll<HTMLOptionElement>("option")).map((o) => [o.value, words(o)]);
      return Array.from(form?.querySelectorAll<HTMLInputElement>(`input[type='radio'][name='${name}']`) ?? []).map((r) => [r.value, words(form?.querySelector(`label[for='${r.id}']`))]);
    };
    const items = [["n-phone", "07700 900418"], ["n-handset", "Seized handset"], ["n-callum", "Vance, Callum"], ["n-ryan", "Vance, Ryan"]];
    const chooseOne = ["", "Choose an item"]; // 082: nothing is picked for the person
    expect(options("source")).toEqual([chooseOne, ...items]);
    expect(options("target")).toEqual([chooseOne, ...items]);
    expect(options("steps")).toEqual([["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["8", "8"]]);
    expect(form?.querySelector<HTMLSelectElement>("select[name='steps']")?.value).toBe("6");
    // each select has its own label, in the order From, To, Up to, then the button; none is radios
    expect(Array.from(form?.querySelectorAll("label") ?? []).map(words)).toEqual(["From", "To", "Up to"]);
    expect(form?.querySelectorAll("input[type='radio'], fieldset, legend")).toHaveLength(0);
    expect(Array.from(form?.querySelectorAll("select") ?? []).map((x) => x.getAttribute("name"))).toEqual(["source", "target", "steps"]);
    expect(words(form?.querySelector("#analyse-steps-word"))).toBe("steps");
    expect(form?.querySelector("select[name='steps']")?.getAttribute("aria-describedby")).toBe("analyse-steps-word");
    expect(Array.from(form?.querySelectorAll("button") ?? []).map(words)).toEqual(["Find the connection"]);
    expect(words(panel)).toContain("steps");
    // No id as text: an id is only an option's value.
    for (const id of ["n-ryan", "n-callum", "n-handset", "n-phone"]) expect(words(panel), id).not.toContain(id);
    expect(pathCalls(w)).toEqual([]);
  });

  it("AN2: one paths call; the steps in order, named, each link's type before its item, lit on the graph; an item off the graph counted, not named by id", async () => {
    const w = await world();
    const { d } = await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=5`);
    expect(pathCalls(w)).toEqual([`POST /v1/investigations/${CASE}/paths`]);
    expect(w.paths.map((b) => JSON.parse(b) as unknown)).toEqual([{ source: "n-ryan", target: "n-phone", max_hops: 5, k: 1 }]);
    const panel = panelOf(d);
    expect(words(panel?.querySelector("[data-analyse-said]"))).toBe("2 steps, shown on the graph:");
    expect(Array.from(panel?.querySelectorAll("ol[data-analyse-steps] li") ?? []).map(words)).toEqual(["Vance, Ryan", "USES → Seized handset", "CALLED → 07700 900418"]);
    expect(dataOf(d)["analyseLit"]).toEqual({ nodes: ["n-ryan", "n-handset", "n-phone"], edges: ["e-1", "e-2"] });
    // The form keeps what was asked.
    expect(panel?.querySelector<HTMLSelectElement>("select[name='source']")?.value).toBe("n-ryan");
    expect(panel?.querySelector<HTMLSelectElement>("select[name='target']")?.value).toBe("n-phone");
    expect(panel?.querySelector<HTMLSelectElement>("select[name='steps']")?.value).toBe("5");
    const off = await open(w, `${GRAPH}&analyse=connected&source=n-callum&target=n-phone&steps=6`);
    const said = words(panelOf(off.d));
    expect(said).toContain("Kestrel Holdings");
    expect(said).toContain("1 of these isn't on the case's graph yet.");
    expect(said).not.toContain("n-kestrel");
  });

  it("AN3: no route within the steps is said in words, and nothing is lit", async () => {
    const w = await world();
    const { d } = await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-callum&steps=3`);
    expect(pathCalls(w)).toHaveLength(1);
    expect(words(panelOf(d)?.querySelector("[data-analyse-said]"))).toBe("No connection within 3 steps between Vance, Ryan and Vance, Callum.");
    expect(dataOf(d)["analyseLit"]).toBeUndefined();
  });

  it("AN4: a choice the form does not offer is said in words, and nothing is asked", async () => {
    const w = await world();
    for (const [query, said] of [
      ["&source=n-ryan&target=n-ryan&steps=6", "Choose two different items."],
      ["&source=n-kestrel&target=n-phone&steps=6", "Choose items on the case's graph."],
      ["&source=n-ryan&target=n-phone&steps=10", "Choose up to 3, 4, 5, 6 or 8 steps."],
      ["&source=n-ryan&target=n-phone&steps=x", "Choose up to 3, 4, 5, 6 or 8 steps."],
      ["&source=n-ryan&steps=6", "Choose two different items."],
    ] as const) {
      const { status, d } = await open(w, `${GRAPH}&analyse=connected${query}`);
      expect(status, query).toBe(200);
      expect(words(panelOf(d)?.querySelector("[data-analyse-problem]")), query).toBe(said);
    }
    expect(pathCalls(w)).toEqual([]);
    expect((await open(w, `${GRAPH}&analyse=elsewhere`)).status).toBe(404);
  });

  it("AN5: a reader without the right to investigate, the paths route's only right, is given the case's 404 page (R151); no form, nothing asked", async () => {
    // The review of FC2, M2: the paths route declares `require_right(Right.INVESTIGATE)` alone (`app.py`), and the members route
    // `CASE_GRAPH_READS` (investigate, R103). An Editor by their role holding no right; a Viewer holding `read_cases` alone; and a
    // Reports viewer with the role's own rights (R100, R103, R121): each is refused by both routes, so each is told the right.
    for (const [rights, level] of [[[], "editor"], [["read_cases"], "viewer"], [REPORTS_VIEWER_RIGHTS, "viewer"]] as const) {
      const w = await world([...rights], level);
      // R151 (superseding R103 here): the graph itself is the case's 404 page for them (its rights read), with no word of the right;
      // the panel is never drawn, and nothing of the graph is asked.
      const { status, d } = await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`);
      expect(status, rights.join(",")).toBe(404);
      expect(words(d.querySelector("main")), rights.join(",")).toContain("If you typed the web address, check it is correct.");
      expect(words(d.querySelector("main")), rights.join(",")).not.toMatch(/investigate|right/i);
      expect(d.querySelector("form#analyse-connected"), rights.join(",")).toBeNull();
      expect(pathCalls(w), rights.join(",")).toEqual([]);
      const metrics = await open(w, `${GRAPH}&analyse=metrics`);
      expect(metrics.status, rights.join(",")).toBe(404);
      expect(metrics.d.querySelector("[data-analyse-most]"), rights.join(",")).toBeNull();
    }
  });

  // AN8, AN10 and AN7b each open several worlds (up to eight): on a loaded machine past vitest's 5-second default, so each has its own
  // limit.
  it("AN8: the graph's items past the cap, or not read, are said so, never as an empty graph; an empty graph is said as one", { timeout: 30_000 }, async () => {
    // The review of FC2, M3 (rules 2 and 3): the members route's typed 409 is the cap's refusal, in its own words; any other failure
    // is unread; only a 200 with no items is an empty graph. On How are these connected? and on Metrics alike.
    const cap = { error: "limit_exceeded", cap_kind: "working_set", cap: 500, would_be: 612, options: ["narrow", "page", "raise"] };
    const capWords = capOf(cap) as string;
    expect(capWords).toBeTruthy();
    const EMPTY = "Nothing is on this case's graph yet, so there is nothing to analyse.";
    for (const tab of ["connected", "metrics"]) {
      const over = await world(["investigate"], "viewer", { members_answer: { status: 409, body: cap } });
      const o = words(panelOf((await open(over, `${GRAPH}&analyse=${tab}`)).d));
      expect(o, tab).toContain(capWords);
      expect(o, tab).toContain("so it cannot be analysed here");
      expect(o, tab).not.toContain(EMPTY);
      const unread = await world(["investigate"], "viewer", { members_answer: { status: 500, body: { detail: "boom" } } });
      const u = words(panelOf((await open(unread, `${GRAPH}&analyse=${tab}`)).d));
      expect(u, tab).toContain("The items on this case's graph could not be read just now, so there is nothing to analyse. Try again in a moment.");
      expect(u, tab).not.toContain(EMPTY);
      const empty = await world(["investigate"], "viewer", { members: { [CASE]: { nodes: [], edges: [] } } });
      expect(words(panelOf((await open(empty, `${GRAPH}&analyse=${tab}`)).d)), tab).toContain(EMPTY);
      for (const w of [over, unread, empty]) expect(pathCalls(w)).toEqual([]);
    }
  });

  it("AN9: rights that could not be read are said so, not as a missing right; no form, nothing asked", async () => {
    // The review of FC2, S1: as the page's own tools say it (`LIVE_WORDS.toolsUnread`), apart from a right not held (R121).
    const w = await world(["investigate"], "viewer", { rights_answer: { status: 500, body: { detail: "boom" } } });
    const panel = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`)).d);
    expect(words(panel)).toContain("Whether you may analyse this graph could not be read just now. Try again in a moment.");
    expect(words(panel)).not.toContain("You need the right");
    expect(panel?.querySelector("form#analyse-connected")).toBeNull();
    expect(pathCalls(w)).toEqual([]);
  });

  it("AN10: each refusal of the paths route is said for what it is, not as a passing fault", { timeout: 30_000 }, async () => {
    // The review of FC2, S2: as `paths.ts` tells them apart: the right (403), the case (404), a request the route could not take (422);
    // anything else is the passing fault. For two ends and for the chosen alike.
    for (const [status, body, said] of [
      // S1-P: the paths route refuses in its part (`work_graph`), and the panel names it.
      [403, { detail: { error: "right_required", right: "work_graph" } }, "You need the right “Work graph” to analyse this graph."],
      [404, { detail: "Investigation not found" }, "This case could not be found, or you cannot open it, so nothing was found."],
      [422, { detail: [{ type: "less_than_equal", loc: ["body", "max_hops"], msg: "x" }] }, "The connection could not be asked as chosen. Choose the items and steps again."],
      [500, { detail: "boom" }, "The connection could not be found just now. Try again in a moment."],
    ] as const) {
      for (const query of ["&source=n-ryan&target=n-phone&steps=6", "&choose=n-ryan&choose=n-phone&steps=6"]) {
        const w = await world(["investigate"], "viewer", { paths_answer: { status, body } });
        const panel = panelOf((await open(w, `${GRAPH}&analyse=connected${query}`)).d);
        expect(words(panel?.querySelector("[data-analyse-problem]")), `${status} ${query}`).toBe(said);
      }
    }
  });

  // The prototype's other way in (R97: "Analyse on 2 to 25 selected items"): the items chosen by Shift-click on the graph or on the
  // case's search arrive as `choose=`. No route connects a set (the paths route takes two ends), so the panel asks one paths call from
  // the first to each of the others, at most 24, and says how many links join how many of them, naming those not joined.
  it("AN7: 2 to 25 chosen: one paths call from the first to each other; the links that join them lit and counted; those not joined named", async () => {
    const w = await world();
    const { d } = await open(w, `${GRAPH}&analyse=connected&choose=n-ryan&choose=n-phone&choose=n-callum&steps=6`);
    expect(w.paths.map((b) => JSON.parse(b) as unknown)).toEqual([
      { source: "n-ryan", target: "n-phone", max_hops: 6, k: 1 },
      { source: "n-ryan", target: "n-callum", max_hops: 6, k: 1 },
    ]);
    const panel = panelOf(d);
    expect(words(panel?.querySelector("[data-analyse-said]"))).toBe("3 items selected (Shift-click on the graph, up to 25). 2 links join 2 of them, shown on the graph.");
    expect(words(panel?.querySelector("[data-analyse-unjoined]"))).toBe("Not connected within 6 steps: Vance, Callum.");
    expect(dataOf(d)["analyseLit"]).toEqual({ nodes: ["n-ryan", "n-handset", "n-phone"], edges: ["e-1", "e-2"] });
    // One chosen, or an item off the graph: said, nothing asked.
    w.paths.splice(0);
    const one = await open(w, `${GRAPH}&analyse=connected&choose=n-ryan&choose=n-ryan`);
    expect(words(panelOf(one.d)?.querySelector("[data-analyse-problem]"))).toBe("Choose 2 to 25 items on the case's graph.");
    const off = await open(w, `${GRAPH}&analyse=connected&choose=n-ryan&choose=n-kestrel`);
    expect(words(panelOf(off.d)?.querySelector("[data-analyse-problem]"))).toBe("Choose items on the case's graph.");
    expect(w.paths).toEqual([]);
  });

  it("AN7b: the 25 ceiling: one chosen, or 26 chosen all on the graph, said in words and nothing asked; 25 asked", { timeout: 30_000 }, async () => {
    // The review of FC2, M5 (rules 2 and 12): 26 items on the graph, so with the ceiling removed 26 would ask 25 paths calls.
    const many = Array.from({ length: 26 }, (_, i) => node(`n-${String(i).padStart(2, "0")}`, `Item ${String(i).padStart(2, "0")}`));
    const w = await world(["investigate"], "viewer", { members: { [CASE]: { nodes: many, edges: [] } } });
    const chooseOf = (n: number): string => many.slice(0, n).map((m) => `&choose=${m.id}`).join("");
    for (const n of [1, 26]) {
      const { d } = await open(w, `${GRAPH}&analyse=connected${chooseOf(n)}`);
      expect(words(panelOf(d)?.querySelector("[data-analyse-problem]")), String(n)).toBe("Choose 2 to 25 items on the case's graph.");
      expect(w.paths, String(n)).toEqual([]);
    }
    const { d } = await open(w, `${GRAPH}&analyse=connected${chooseOf(25)}`);
    expect(panelOf(d)?.querySelector("[data-analyse-problem]")).toBeNull();
    expect(w.paths).toHaveLength(24);
  });

  it("AN11: the graph toolbar's Tools marks Analyse as where the reader is on the panel's address, and on no other", async () => {
    // The review of FC2, S6: Analyse current on `&analyse=…`, still a link (to its panel's place), said with `aria-current`; the Graph tab
    // stays the page's own current. P3 (R225): Analyse is under the toolbar's Tools now, not the case's row.
    const w = await world();
    const analyseLink = (d: Document): Element | undefined =>
      Array.from(d.querySelectorAll(".live-graph__toolbar details a")).find((a) => words(a) === "Analyse");
    for (const tab of ["connected", "query", "metrics"]) {
      const link = analyseLink((await open(w, `${GRAPH}&analyse=${tab}`)).d);
      expect(link?.getAttribute("aria-current"), tab).toBe("true");
      expect(link?.getAttribute("href"), tab).toBe(`${GRAPH}&analyse=connected#analyse`);
    }
    const plain = (await open(w, GRAPH)).d;
    expect(analyseLink(plain)?.hasAttribute("aria-current")).toBe(false);
    // In the case's own header, only the Graph tab is current on the plain address.
    expect(Array.from(plain.querySelectorAll(".app-case-header [aria-current]")).map(words)).toEqual(["Graph"]);
  });

  it("AN6: Metrics names the most connected items on the case's graph, counted from what it holds; Query opens the query builder", async () => {
    const w = await world();
    const metrics = panelOf((await open(w, `${GRAPH}&analyse=metrics`)).d);
    expect(Array.from(metrics?.querySelectorAll("ol[data-analyse-most] li") ?? []).map(words)).toEqual(["Seized handset (2 links)", "Vance, Ryan (2 links)", "07700 900418 (1 link)"]);
    expect(words(metrics)).toContain("Counts only what is in this case. A missing record changes the answer.");
    // The review of FC2, S4: items with no link between them are not an empty graph.
    const unlinked = await world(["investigate"], "viewer", { members: { [CASE]: { nodes: MEMBERS.nodes, edges: [] } } });
    const none = panelOf((await open(unlinked, `${GRAPH}&analyse=metrics`)).d);
    expect(words(none)).toContain("No item on this case's graph is linked to another yet.");
    expect(words(none)).not.toContain("Nothing is on this case's graph yet");
    const query = panelOf((await open(w, `${GRAPH}&analyse=query`)).d);
    expect(query?.querySelector("a[href='/cases/patterns?case=c-harbour']")).not.toBeNull();
    expect(pathCalls(w)).toEqual([]);
  });

  // FC3 (R97; the conductor's C-2108): Ask AI's Try link opens this panel with `&via=ai`, and the tool's answer is labelled for where the
  // question came from. `via=ai` changes only the label: never the cap, the steps or a check.
  const VIA_LABEL = "Asked through AI. AI named these two items; the route below is worked out by the tool, not the model.";
  // The FC3 review, S2: the label is true only for a pair among the latest answer's own Try pairs for this reader and case. This answer
  // cites Ryan, the phone and Callum: its pairs are Ryan to the phone, Ryan to Callum, the phone to Callum.
  const answerCiting = (ids: string[][]) => ({
    id: "q-cites", author: "acct-reader", author_name: null, question: "Who called the phone?", answer: "Named [G-1].", citations: [], candidates: [], unplaced: 0,
    created_at: "2026-11-05T09:00:00Z", graph_citations: ids.map((node_ids, i) => ({ number: i + 1, label: `[G-${i + 1}]`, node_ids, link_ids: [], about: "named", classification: null })),
    engine: "local", model: "m", read: null, search_citations: [], in_dataset: [], conversation_id: "q-cites", carried: 0, revision_of: null, version: 1, revision: null, flagged: [], sentences: [], trace: null, help_citations: [], marked_wrong: false, read_names: null,
  });
  const ASKED = { questions: { [CASE]: [answerCiting([["n-ryan", "n-phone"], ["n-callum"]])] } };
  it("AN12: with via=ai the tool's answer is labelled Asked through AI, above it; the same address without it has no label; the call is the same", async () => {
    const w = await world(["investigate"], "viewer", ASKED);
    const via = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6&via=ai`)).d);
    expect(words(via?.querySelector("[data-analyse-via]"))).toBe(VIA_LABEL);
    const label = via?.querySelector("[data-analyse-via]");
    const said = via?.querySelector("[data-analyse-said]");
    expect(label && said ? label.compareDocumentPosition(said) & 4 : 0, "the label above the answer").toBe(4);
    expect(words(said)).toBe("2 steps, shown on the graph:");
    // No route within the steps is still the tool's own answer, labelled the same.
    const none = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-callum&steps=3&via=ai`)).d);
    expect(words(none?.querySelector("[data-analyse-via]"))).toBe(VIA_LABEL);
    const plain = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`)).d);
    expect(plain?.querySelector("[data-analyse-via]")).toBeNull();
    expect(words(plain)).not.toContain("Asked through AI");
    // The form the reader sends again is their own question: it carries no via.
    expect(via?.querySelector("input[name='via']")).toBeNull();
    expect(w.paths.map((b) => JSON.parse(b) as unknown)).toEqual([
      { source: "n-ryan", target: "n-phone", max_hops: 6, k: 1 },
      { source: "n-ryan", target: "n-callum", max_hops: 3, k: 1 },
      { source: "n-ryan", target: "n-phone", max_hops: 6, k: 1 },
    ]);
  });

  it("AN13: with via=ai, a pair the reader cannot read, a step not offered or a refusal of the paths route gets the tool's own words, never the label", { timeout: 30_000 }, async () => {
    const w = await world(["investigate"], "viewer", ASKED);
    // An item not among the graph's members as this reader is sent them: the panel's own check, nothing asked.
    const unread = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-kestrel&steps=6&via=ai`)).d);
    expect(words(unread?.querySelector("[data-analyse-problem]"))).not.toBe("");
    expect(unread?.querySelector("[data-analyse-via]")).toBeNull();
    const steps = panelOf((await open(w, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=7&via=ai`)).d);
    expect(steps?.querySelector("[data-analyse-via]")).toBeNull();
    expect(pathCalls(w)).toEqual([]);
    // The route's own refusal (the reader without the right at the route, or the case gone): said as the tool says it, unlabelled.
    for (const status of [403, 404]) {
      const refused = await world(["investigate"], "viewer", { ...ASKED, paths_answer: { status, body: { detail: "refused" } } });
      const panel = panelOf((await open(refused, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6&via=ai`)).d);
      expect(words(panel?.querySelector("[data-analyse-problem]")), String(status)).not.toBe("");
      expect(panel?.querySelector("[data-analyse-via]"), String(status)).toBeNull();
    }
    // A reader without investigate is given the case's 404 page, as without via (R151).
    const viewer = await open(await world(["read_cases"]), `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6&via=ai`);
    expect(viewer.status).toBe(404);
    expect(viewer.d.querySelector("[data-analyse-via]")).toBeNull();
  });

  // The FC3 review's S2, each way a hand-made `via=ai` address could claim the label, its own case and its own plant (the review of S2).
  const unlabelled = async (w: World, pair: string): Promise<void> => {
    const res = await open(w, `${GRAPH}&analyse=connected&${pair}&steps=6&via=ai`);
    expect(res.status, pair).toBe(200);
    const panel = panelOf(res.d);
    expect(words(panel?.querySelector("[data-analyse-said]")), pair).not.toBe("");
    expect(panel?.querySelector("[data-analyse-via]") === null, pair).toBe(true);
  };
  it("AN14a: an item the latest answer did not cite: the tool's answer unlabelled (planted red: the label taken from the address)", async () => {
    await unlabelled(await world(["investigate"], "viewer", ASKED), "source=n-handset&target=n-phone");
  });
  it("AN14b: the answer's pair the other way round: unlabelled (planted red: the pair compared unordered)", async () => {
    await unlabelled(await world(["investigate"], "viewer", ASKED), "source=n-phone&target=n-ryan");
  });
  it("AN14c: an older answer's pair, not the latest's: unlabelled (planted red: the first answer read in place of the latest)", async () => {
    const older = await world(["investigate"], "viewer", { questions: { [CASE]: [answerCiting([["n-ryan", "n-phone"]]), answerCiting([["n-callum", "n-handset"]])] } });
    await unlabelled(older, "source=n-ryan&target=n-phone");
  });
  it("AN14d: no conversation at all: unlabelled (planted red: an empty conversation taken as a match)", async () => {
    await unlabelled(await world(["investigate"], "viewer"), "source=n-ryan&target=n-phone");
  });
  it("AN15: the conversation refused (403) or failing (500): fails closed, the tool's answer unlabelled on a 200 page", { timeout: 30_000 }, async () => {
    for (const [status, body] of [
      [403, { detail: { error: "right_required", right: "investigate" } }],
      [500, { detail: "boom" }],
    ] as const) {
      const w = await world(["investigate"], "viewer", { ...ASKED, questions_answer: { status, body } });
      await unlabelled(w, "source=n-ryan&target=n-phone");
      expect(w.conduit.calls.some((c) => c.url.endsWith("/questions")), String(status)).toBe(true);
    }
  });

  // FC1 (R96; the conductor's ruling C-0154; the prototype's "Add them to the case" under a found path): an Editor or Author holding the
  // right to investigate, the add route's own gates, is offered a plain form under a route with items off the case's graph. It carries the
  // search the address already holds, never an item's id; the page asks the route again as the person and adds that route's items.
  const OFF_ROUTE = `${GRAPH}&analyse=connected&source=n-callum&target=n-phone&steps=6`;
  const addForm = (d: Document): HTMLFormElement | null => panelOf(d)?.querySelector<HTMLFormElement>("form[data-analyse-add]") ?? null;
  // The review's M1: the form carries the shown route's check, HMAC-SHA256 under the page's derived key of the reader (the session's
  // subject, `providerFor`'s), the case and the route's sorted node and link ids. A hand-made post (a Viewer's, AN18) carries the check of
  // the route they were shown, worked out here as the page works it out.
  const SUBJECT = "sub-studio-test";
  const shownCheck = (w: World, route: { nodes: { id: string }[]; edges: { id: string }[] } = PATH_CALLUM_PHONE): string =>
    routeCheck(w.app.locals["routeCheckKey"] as Buffer, SUBJECT, CASE, route.nodes.map((n) => n.id), route.edges.map((e) => e.id));
  const post = async (w: World, fields: Record<string, string>) => {
    // The token from the graph's plain address, which asks no route, so each paths call counted is the post's own.
    const page = await request(w.app).get(GRAPH).set("Cookie", w.cookie);
    return request(w.app).post(GRAPH).set("Cookie", w.cookie).type("form").send(new URLSearchParams({ _csrf: csrfFromPage(page.text), route: shownCheck(w), ...fields }).toString());
  };
  const ADD_ASKED = { add_path: "1", source: "n-callum", target: "n-phone", steps: "6" };

  it("AN16: an Editor is offered Add them to the case under a route with items off the graph: a POST to the graph, the search alone, no id; a Viewer is not, nor a route wholly on the graph", async () => {
    const editor = await world(["investigate"], "editor");
    const { d } = await open(editor, OFF_ROUTE);
    const form = addForm(d);
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe(GRAPH);
    expect(words(form?.querySelector("button"))).toBe("Add them to the case");
    const fields = Array.from(form?.querySelectorAll<HTMLInputElement>("input") ?? []).map((i) => `${i.name}=${i.name === "_csrf" ? "…" : i.value}`);
    expect(fields).toEqual(["_csrf=…", "add_path=1", "source=n-callum", "target=n-phone", "steps=6", `route=${shownCheck(editor)}`]);
    expect(form?.querySelector<HTMLInputElement>("input[name='route']")?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(form?.outerHTML).not.toContain("n-kestrel");
    // Wholly on the graph: nothing to add, so nothing offered.
    expect(addForm((await open(editor, `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`)).d)).toBeNull();
    // A Viewer: the add route's Editor gate, so it is not offered (rule 4: the route refuses all the same, AN18).
    const viewer = await world(["investigate"], "viewer");
    const seen = await open(viewer, OFF_ROUTE);
    expect(words(panelOf(seen.d))).toContain("1 of these isn't on the case's graph yet.");
    expect(addForm(seen.d)).toBeNull();
    expect(editor.adds).toEqual([]);
  });

  it("AN17: Add them to the case asks the route again as the person, adds exactly its items, and says once on the way back how many, Case history recording it", async () => {
    const w = await world(["investigate"], "editor");
    const res = await post(w, ADD_ASKED);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`${OFF_ROUTE}#analyse`);
    expect(w.paths.map((b) => JSON.parse(b) as unknown)).toEqual([{ source: "n-callum", target: "n-phone", max_hops: 6, k: 1 }]);
    expect(w.adds).toEqual([{ node_ids: ["n-callum", "n-kestrel", "n-phone"], link_ids: ["e-9", "e-10"] }]);
    const back = await open(w, OFF_ROUTE);
    expect(words(panelOf(back.d)?.querySelector("[data-analyse-added]"))).toBe("1 item added to the case. Case history records it.");
    expect(back.html).not.toMatch(/n-kestrel"?[^,]*added/);
    const again = await open(w, OFF_ROUTE);
    expect(panelOf(again.d)?.querySelector("[data-analyse-added]")).toBeNull();
  });

  it("AN18: a refusal of the add is said for what it is, never as added; a post that is not the panel's form is the 404 page and nothing is asked", { timeout: 30_000 }, async () => {
    const viewer = await world(["investigate"], "viewer");
    await post(viewer, ADD_ASKED);
    expect(words(panelOf((await open(viewer, OFF_ROUTE)).d)?.querySelector("[data-analyse-added]"))).toBe("You need the Editor level on this case to add to it. Nothing was added.");
    const capped = await world(["investigate"], "editor", { add_answer: { status: 409, body: { error: "limit_exceeded", cap: 50_000, would_be: 50_002, options: ["filter", "promote_to_batch"] } } });
    await post(capped, ADD_ASKED);
    const capSaid = words(panelOf((await open(capped, OFF_ROUTE)).d)?.querySelector("[data-analyse-added]"));
    expect(capSaid).toContain("50,000");
    expect(capSaid).toContain("Nothing was added.");
    const failing = await world(["investigate"], "editor", { add_answer: { status: 500, body: {} } });
    await post(failing, ADD_ASKED);
    expect(words(panelOf((await open(failing, OFF_ROUTE)).d)?.querySelector("[data-analyse-added]"))).toBe("The items could not be added just now. Nothing was added. Try again.");
    const w = await world(["investigate"], "editor");
    // The review's S3: an end not on the case's graph (the panel never offers one) and a check of the wrong shape are not the panel's form.
    for (const fields of [{ ...ADD_ASKED, node_ids: "n-kestrel" }, { ...ADD_ASKED, steps: "10" }, { ...ADD_ASKED, source: "n-callum", target: "n-callum" }, { add_path: "1", source: "n-callum", target: "n-phone" }, { ...ADD_ASKED, source: "n-kestrel" }, { ...ADD_ASKED, route: "not-a-check" }]) {
      w.paths.splice(0);
      const res = await post(w, fields);
      expect(res.status, JSON.stringify(fields)).toBe(404);
      expect(w.paths, JSON.stringify(fields)).toEqual([]);
    }
    expect(w.adds).toEqual([]);
  });

  // The review's M1: the route found again is not the one shown (another path of the same length, the dataset changed between): nothing
  // is added, and the page says so.
  it("AN19: a route found again that is not the one shown adds nothing and says the connection has changed", async () => {
    const MORNING_STAR = node("n-star", "Morning Star", "Vessel");
    const other = { nodes: [CALLUM, MORNING_STAR, PHONE], edges: [edge("e-21", "OWNS", "n-callum", "n-star"), edge("e-22", "CALLED", "n-star", "n-phone")], length: 2 };
    const routes: Record<string, unknown[]> = { "n-ryan>n-phone": [PATH_RYAN_PHONE], "n-callum>n-phone": [PATH_CALLUM_PHONE] };
    const w = await world(["investigate"], "editor", { paths: routes });
    const shown = addForm((await open(w, OFF_ROUTE)).d)?.querySelector<HTMLInputElement>("input[name='route']")?.value ?? "";
    expect(shown).toBe(shownCheck(w));
    routes["n-callum>n-phone"] = [other];
    const res = await post(w, { ...ADD_ASKED, route: shown });
    expect(res.status).toBe(303);
    expect(w.adds).toEqual([]);
    expect(words(panelOf((await open(w, OFF_ROUTE)).d)?.querySelector("[data-analyse-added]"))).toBe("That connection has changed. Look at it again. Nothing was added.");
  });

  // The review's S2: the real `add_by_ids` counts in `not_shown` every id asked that it could not keep, links among them; a link it could
  // not keep (re-marked since the route was shown) is said as a count, never named.
  it("AN20: a link the add could not keep is counted in what is said, never named", async () => {
    const w = await world(["investigate"], "editor", { add_unreadable: ["e-9"] });
    await post(w, ADD_ASKED);
    const said = words(panelOf((await open(w, OFF_ROUTE)).d)?.querySelector("[data-analyse-added]"));
    expect(said).toBe("1 item added to the case. Case history records it. 1 of them could not be added.");
    expect(said).not.toContain("e-9");
  });
});

/**
 * 028 (seat 5; v9's `graph.html`, its Analyse panel; D-225): the panel as v9 draws it, beside the graph. The side column's heading is
 * "Analyse panel"; the three tabs' bodies are all drawn (the one asked for shown, the others `hidden`), so the module switches them in place
 * and the links still work with scripts off; How are these connected? says v9's hint, "Or Shift-click 2 to 25 items on the graph."; Query
 * holds the builder's first steps (Ask in words, a part to find), each a plain post to the query builder's own page (`/cases/patterns`),
 * which stays the no-script route and the deep link, as Find connections and Find paths stay theirs; Metrics hands the module the most
 * connected items to light. No new route or read: the panel draws from what the graph page already reads (the rights, the members).
 *
 * Rights (D-225: guard by right, never role; hide what rights do not allow). Each tab is offered by the right its own page and route take:
 * each its route's part of `investigate` since S1 (the paths route's and the members route's `work_graph`, the query builder's
 * `watch_in_case`); Ask in words also `ask_model` (the ask route's two). A tab whose right is not held is not drawn at all, never drawn disabled.
 *
 * Which test fails if it is broken:
 *  - a tab shown to a reader without its right, or drawn disabled; Ask in words shown without `ask_model`              -> AP2, AP3
 *  - a refused read in the panel saying more than the refusal: a count, a name off the form, a route lit               -> AP4
 *  - the tabs' bodies not all drawn, the asked one not the one shown, the heading or hint not v9's                     -> AP1
 *  - Query's forms not posting to the query builder's page, the deep links to the three pages gone                     -> AP5
 *  - Metrics' most connected not handed to the module in order                                                           -> AP6
 */
describe("the Analyse panel as v9 draws it (028)", () => {
  const TAB_IDS = ["connected", "query", "metrics"] as const;
  const bodyOf = (d: Document, tab: string): Element | null => panelOf(d)?.querySelector(`[data-analyse-body='${tab}']`) ?? null;

  it("AP1: the side column says Analyse panel; all three tabs' bodies drawn, the asked one shown and the others hidden; v9's Shift-click hint", async () => {
    const w = await world();
    for (const tab of TAB_IDS) {
      const { d } = await open(w, `${GRAPH}&analyse=${tab}`);
      expect(d.querySelector("[data-panel-frame='side']")?.getAttribute("data-label-title"), tab).toBe("Analyse panel");
      const shown = TAB_IDS.filter((t) => bodyOf(d, t)?.hasAttribute("hidden") === false);
      expect(shown, tab).toEqual([tab]);
      for (const t of TAB_IDS) expect(bodyOf(d, t), `${tab}: ${t} drawn`).not.toBeNull();
      expect(Array.from(panelOf(d)?.querySelectorAll("[data-analyse-tab]") ?? []).map((li) => li.getAttribute("data-analyse-tab")), tab).toEqual([...TAB_IDS]);
    }
    const { d } = await open(w, GRAPH);
    expect(bodyOf(d, "connected")?.hasAttribute("hidden")).toBe(false);
    expect(words(bodyOf(d, "connected")?.querySelector("[data-analyse-hint]"))).toBe("Or Shift-click 2 to 25 items on the graph.");
    expect(pathCalls(w)).toEqual([]);
  });

  it("AP2: each tab is guarded by its page's right (its route's part of investigate), never a role; without it the panel offers no tab at all, hidden not disabled", async () => {
    // S1-P: each tab its route's part: the paths route's and the members route's `work_graph`, the pattern routes' `watch_in_case`.
    expect(TAB_RIGHTS).toEqual({ connected: "work_graph", query: "watch_in_case", metrics: "work_graph" });
    const members = { kind: "read" as const, json: MEMBERS };
    const asked: unknown[] = [];
    const ask = async (call: unknown): Promise<undefined> => {
      asked.push(call);
      return undefined;
    };
    // The rights as the members and paths routes refuse them (an Editor holding none, read_cases alone, a Reports viewer's own, ask_model alone).
    for (const held of [[], ["read_cases"], REPORTS_VIEWER_RIGHTS, ["ask_model"]]) {
      for (const tab of [null, ...TAB_IDS]) {
        const out = await analysePanel({ caseId: CASE, query: { source: "n-ryan", target: "n-phone", steps: "6" }, tab, held, members, ask });
        if (out === "ended") throw new Error("ended");
        const at = `${held.join(",")} ${String(tab)}`;
        expect(out.view.hidden, at).toBe(true);
        expect(out.view.tabs, at).toEqual([]);
        expect(out.view.items, at).toEqual([]);
        expect(out.view.most ?? [], at).toEqual([]);
        expect(out.lit, at).toBeUndefined();
      }
    }
    expect(asked).toEqual([]);
    const holder = await analysePanel({ caseId: CASE, query: {}, tab: null, held: ["investigate"], members, ask });
    if (holder === "ended") throw new Error("ended");
    expect(holder.view.hidden).toBeUndefined();
    expect(holder.view.tabs.map((t) => t.tab)).toEqual([...TAB_IDS]);
  });

  it("AP3: Query's Ask in words is offered only with ask_model (and investigate), the ask route's two rights: hidden without it, nothing drawn disabled", async () => {
    const without = await world(["investigate"]);
    const a = await open(without, `${GRAPH}&analyse=query`);
    expect(bodyOf(a.d, "query")?.querySelector("form[data-analyse-ask]")).toBeNull();
    expect(words(bodyOf(a.d, "query"))).not.toContain("Ask in words");
    const withAsk = await world(["investigate", "ask_model"]);
    const b = await open(withAsk, `${GRAPH}&analyse=query`);
    const form = bodyOf(b.d, "query")?.querySelector<HTMLFormElement>("form[data-analyse-ask]");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe(`/cases/patterns?case=${CASE}`);
    expect(form?.querySelector<HTMLInputElement>("input[name='step']")?.value).toBe("ask");
    expect(form?.querySelector("textarea[name='question']")).not.toBeNull();
    for (const d of [a.d, b.d]) expect(panelOf(d)?.querySelectorAll("[disabled], [aria-disabled]").length).toBe(0);
  });

  it("AP4: a refused read in the panel says only the refusal: no count, no route, no name but the form's own, nothing lit", { timeout: 30_000 }, async () => {
    for (const [status, body, said] of [
      // S1-P: the paths route refuses in its part (`work_graph`), and the panel names it.
      [403, { detail: { error: "right_required", right: "work_graph" } }, "You need the right “Work graph” to analyse this graph."],
      [404, { detail: "Investigation not found" }, "This case could not be found, or you cannot open it, so nothing was found."],
      [500, { detail: "boom" }, "The connection could not be found just now. Try again in a moment."],
    ] as const) {
      for (const query of ["&source=n-ryan&target=n-phone&steps=6", "&choose=n-ryan&choose=n-phone&choose=n-callum&steps=6"]) {
        const w = await world(["investigate"], "viewer", { paths_answer: { status, body } });
        const { d } = await open(w, `${GRAPH}&analyse=connected${query}`);
        const connected = bodyOf(d, "connected");
        const at = `${status} ${query}`;
        expect(words(connected?.querySelector("[data-analyse-problem]")), at).toBe(said);
        // Everything in the body but the form, the hint and the deep links is the refusal alone.
        const rest = Array.from(connected?.children ?? []).filter((el) => el.tagName !== "FORM" && !el.hasAttribute("data-analyse-hint") && !el.hasAttribute("data-analyse-pages"));
        expect(rest.map(words), at).toEqual([said]);
        for (const sel of ["[data-analyse-said]", "[data-analyse-steps]", "[data-analyse-unjoined]", "form[data-analyse-add]"]) expect(connected?.querySelector(sel), `${at} ${sel}`).toBeNull();
        expect(dataOf(d)["analyseLit"], at).toBeUndefined();
        // The form says no count of the refused read (v9's hint, "2 to 25 items", is the panel's own and stays).
        expect(words(connected?.querySelector("form#analyse-connected")), at).not.toMatch(/\d+ (steps?|links?|items?) (shown|join)/);
      }
    }
  });

  it("AP5: Query starts the builder in the panel, each form a post to the query builder's page; the three pages stay as deep links", async () => {
    const w = await world();
    const { d } = await open(w, `${GRAPH}&analyse=query`);
    const query = bodyOf(d, "query");
    const part = query?.querySelector<HTMLFormElement>("form[data-analyse-part]");
    expect(part?.getAttribute("method")).toBe("post");
    expect(part?.getAttribute("action")).toBe(`/cases/patterns?case=${CASE}`);
    expect(part?.querySelector<HTMLInputElement>("input[name='step']")?.value).toBe("add-part");
    expect(JSON.parse(part?.querySelector<HTMLInputElement>("input[name='pattern']")?.value ?? "null")).toEqual({ nodes: [], edges: [] });
    expect(part?.querySelector<HTMLInputElement>("input[name='_csrf']")?.value).toBeTruthy();
    // The kinds of item on the case's graph, by name, as the builder's own type choice.
    const kinds = Array.from(part?.querySelectorAll<HTMLInputElement | HTMLOptionElement>("input[name='type'], option") ?? []).map((o) => o.value);
    expect(kinds).toEqual(["Device", "Endpoint", "Person"]);
    expect(query?.querySelector(`a[href='/cases/patterns?case=${CASE}']`)).not.toBeNull();
    const connected = bodyOf(d, "connected");
    expect(connected?.querySelector(`a[href='/cases/connections?case=${CASE}']`)).not.toBeNull();
    expect(connected?.querySelector(`a[href='/cases/paths?case=${CASE}']`)).not.toBeNull();
    expect(pathCalls(w)).toEqual([]);
  });

  it("AP6: Metrics hands the module its most connected items, in the order said, to light with Show on the graph", async () => {
    const w = await world();
    const { d } = await open(w, `${GRAPH}&analyse=metrics`);
    expect(dataOf(d)["analyseMost"]).toEqual(["n-handset", "n-ryan", "n-phone"]);
    expect(words(bodyOf(d, "metrics"))).not.toContain("n-handset");
  });
});

/**
 * 028, with scripts (`modules/graph/liveAnalyse.ts`), run on the page the server draws: the tabs switched in place as a tab list (the arrow
 * keys, Home and End), How are these connected? answered beside the graph by the paths route the panel already asks (one `POST …/paths`,
 * as the person, the page's token), the route listed in the panel and lit on the graph; a refusal said in the panel's own words and
 * nothing else; Shift-click filling From and To (two) or the selection (3 to 25); Metrics' Show on the graph; the answer brought into
 * view at once for a reader who asked for reduced motion.
 *
 * Which test fails if it is broken:
 *  - the tabs not a tab list, the arrow keys not moving, a body shown that is not the chosen tab's                    -> AM1
 *  - the search sent elsewhere or otherwise, its answer not listed or not lit, the page navigated                     -> AM2
 *  - a refused read saying more than its refusal, an earlier answer or light left standing                           -> AM3
 *  - a route with items off the graph answered in place (its Add them to the case needs the server's check)           -> AM4
 *  - Shift-click not filling From and To, or the 3-to-25 selection not offered                                       -> AM5
 *  - Show on the graph not lighting the most connected                                                                -> AM6
 *  - the answer scrolled smoothly for a reader who asked for reduced motion                                          -> AM7
 */

describe("the Analyse panel in place, with scripts (028)", () => {
  interface Seen {
    lit: { nodes: string[]; edges: string[] }[];
    cleared: number;
    went: string[];
    calls: { url: string; init: RequestInit }[];
    scrolled: unknown[];
  }
  const reply = (status: number, body: unknown) => async (url: string, init: RequestInit, seen: Seen): Promise<Response> => {
    seen.calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  type Answer = ReturnType<typeof reply>;
  const attach = async (path: string, answers: Answer[] = [], opts: { reduced?: boolean; holds?: (id: string) => boolean; most?: string[] } = {}) => {
    const w = await world();
    const { d } = await open(w, path);
    const seen: Seen = { lit: [], cleared: 0, went: [], calls: [], scrolled: [] };
    (d.defaultView as unknown as { Element: { prototype: { scrollIntoView: unknown } } }).Element.prototype.scrollIntoView = function (this: Element, how: unknown) {
      seen.scrolled.push(how);
    };
    const queue = [...answers];
    const ui = attachAnalyse(d, {
      caseId: CASE,
      csrf: "tok-1",
      most: opts.most ?? [],
      holds: opts.holds ?? (() => true),
      light: (nodes, edges) => void seen.lit.push({ nodes, edges }),
      clear: () => void (seen.cleared += 1),
      go: (href) => void seen.went.push(href),
      reduced: () => opts.reduced === true,
      fetcher: (url, init) => (queue.shift() ?? reply(500, {}))(url, init, seen),
    });
    return { d, ui, seen };
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const key = (el: Element | null | undefined, k: string) => el?.dispatchEvent(new (el.ownerDocument.defaultView as unknown as typeof globalThis).KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  const submit = (d: Document) => {
    const ev = new (d.defaultView as unknown as typeof globalThis).Event("submit", { bubbles: true, cancelable: true });
    d.querySelector("form#analyse-connected")?.dispatchEvent(ev);
    return ev;
  };
  const choose = (d: Document, name: string, value: string) => {
    const field = d.querySelector<HTMLSelectElement>(`form#analyse-connected select[name='${name}']`);
    if (field) field.value = value;
  };
  const shownBodies = (d: Document) => Array.from(d.querySelectorAll("[data-analyse-body]")).filter((b) => !b.hasAttribute("hidden")).map((b) => b.getAttribute("data-analyse-body"));

  it("AM1: the tabs are a tab list: one tab stop, the arrow keys, Home and End move and show; a click shows", async () => {
    const { d } = await attach(GRAPH);
    const list = d.querySelector("#analyse [role='tablist']");
    expect(list).not.toBeNull();
    const tabs = Array.from(list?.querySelectorAll<HTMLElement>("[role='tab']") ?? []);
    expect(tabs.map(words)).toEqual(TABS);
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    for (const t of tabs) expect(d.getElementById(t.getAttribute("aria-controls") ?? "")?.getAttribute("role")).toBe("tabpanel");
    key(tabs[0], "ArrowRight");
    expect(d.activeElement).toBe(tabs[1]);
    expect(shownBodies(d)).toEqual(["query"]);
    key(tabs[1], "End");
    expect(shownBodies(d)).toEqual(["metrics"]);
    key(tabs[2], "ArrowRight");
    expect(shownBodies(d)).toEqual(["connected"]);
    key(tabs[0], "ArrowLeft");
    expect(shownBodies(d)).toEqual(["metrics"]);
    key(tabs[2], "Home");
    expect(shownBodies(d)).toEqual(["connected"]);
    tabs[1]?.click();
    expect(shownBodies(d)).toEqual(["query"]);
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true", "false"]);
    // 028 slice b's function check: a click on the tab's own box around its words (its list item, as a mouse lands it) chooses it too.
    (tabs[0]?.parentElement as HTMLElement | null)?.click();
    expect(shownBodies(d)).toEqual(["connected"]);
  });

  it("AM2: Find the connection is answered beside the graph: one paths read as the person, the steps listed, the route lit, no page load", async () => {
    const { d, seen } = await attach(GRAPH, [reply(200, [PATH_RYAN_PHONE])]);
    choose(d, "source", "n-ryan");
    choose(d, "target", "n-phone");
    expect(submit(d).defaultPrevented).toBe(true);
    await settle();
    expect(seen.calls.map((c) => `${String(c.init.method)} ${c.url}`)).toEqual([`POST /v1/investigations/${CASE}/paths`]);
    expect(JSON.parse(String(seen.calls[0]?.init.body))).toEqual({ source: "n-ryan", target: "n-phone", max_hops: 6, k: 1 });
    expect((seen.calls[0]?.init.headers as Record<string, string>)["X-CSRF-Token"]).toBe("tok-1");
    const result = d.querySelector("[data-analyse-result]");
    expect(words(result?.querySelector("[data-analyse-said]"))).toBe("2 steps, shown on the graph:");
    expect(Array.from(result?.querySelectorAll("ol li") ?? []).map(words)).toEqual(["Vance, Ryan", "USES → Seized handset", "CALLED → 07700 900418"]);
    expect(seen.lit).toEqual([{ nodes: ["n-ryan", "n-handset", "n-phone"], edges: ["e-1", "e-2"] }]);
    expect(seen.went).toEqual([]);
    for (const id of ["n-ryan", "n-handset", "e-1"]) expect(words(result)).not.toContain(id);
  });

  it("AM3: a refused read in the panel says only the refusal: the earlier answer gone, nothing lit, no count, no name", { timeout: 30_000 }, async () => {
    for (const [status, said] of [
      [403, "You need the right “Work graph” to analyse this graph."],
      [404, "This case could not be found, or you cannot open it, so nothing was found."],
      [422, "The connection could not be asked as chosen. Choose the items and steps again."],
      [500, "The connection could not be found just now. Try again in a moment."],
    ] as const) {
      const { d, seen } = await attach(GRAPH, [reply(200, [PATH_RYAN_PHONE]), reply(status, { detail: { error: "right_required", right: "investigate" }, nodes: [OFF_GRAPH] })]);
      choose(d, "source", "n-ryan");
      choose(d, "target", "n-phone");
      submit(d);
      await settle();
      const clearedBefore = seen.cleared;
      submit(d);
      await settle();
      const result = d.querySelector("[data-analyse-result]");
      expect(words(result), String(status)).toBe(said);
      expect(result?.querySelector("[data-analyse-problem]")?.getAttribute("role"), String(status)).toBe("alert");
      expect(result?.querySelectorAll("ol, [data-analyse-said]").length, String(status)).toBe(0);
      expect(seen.lit.length, String(status)).toBe(1);
      expect(seen.cleared, String(status)).toBeGreaterThan(clearedBefore);
      expect(words(result), String(status)).not.toContain("Kestrel");
    }
  });

  it("AM4: a route holding items off the graph is asked of the page itself, so Add them to the case carries the server's check", async () => {
    const { d, seen } = await attach(GRAPH, [reply(200, [PATH_CALLUM_PHONE])], { holds: (id) => id !== "n-kestrel" });
    choose(d, "source", "n-callum");
    choose(d, "target", "n-phone");
    submit(d);
    await settle();
    expect(seen.went).toEqual([`${GRAPH}&analyse=connected&source=n-callum&target=n-phone&steps=6#analyse`]);
    expect(seen.lit).toEqual([]);
  });

  it("AM5: Shift-click fills From and To with two chosen, and offers the selection's question with 3 to 25", async () => {
    const { d, ui, seen } = await attach(`${GRAPH}&analyse=metrics`);
    ui?.chosen(["n-callum", "n-phone"]);
    expect(shownBodies(d)).toEqual(["connected"]);
    expect(d.querySelector<HTMLSelectElement>("select[name='source']")?.value).toBe("n-callum");
    expect(d.querySelector<HTMLSelectElement>("select[name='target']")?.value).toBe("n-phone");
    expect(words(d.querySelector("[data-analyse-chosen]"))).toBe("From and To filled in from the 2 items chosen on the graph.");
    ui?.chosen(["n-callum", "n-phone", "n-ryan"]);
    const chosen = d.querySelector("[data-analyse-chosen]");
    expect(words(chosen?.querySelector("p"))).toBe("3 items selected (Shift-click on the graph, up to 25).");
    chosen?.querySelector<HTMLButtonElement>("button")?.click();
    expect(seen.went).toEqual([`/cases/graph?case=${CASE}&analyse=connected&choose=n-callum&choose=n-phone&choose=n-ryan#analyse`]);
    ui?.chosen(["n-callum"]);
    expect(d.querySelector("[data-analyse-chosen]")).toBeNull();
  });

  it("AM6: Metrics' Show on the graph lights the most connected", async () => {
    const { d, seen } = await attach(`${GRAPH}&analyse=metrics`, [], { most: ["n-handset", "n-ryan", "n-phone"] });
    const show = Array.from(d.querySelectorAll<HTMLButtonElement>("[data-analyse-body='metrics'] button")).find((b) => words(b) === "Show on the graph");
    show?.click();
    expect(seen.lit).toEqual([{ nodes: ["n-handset", "n-ryan", "n-phone"], edges: [] }]);
  });

  it("AM7: the answer is brought into view at once for a reader who asked for reduced motion, smoothly for anyone else", async () => {
    for (const reduced of [true, false]) {
      const { d, seen } = await attach(GRAPH, [reply(200, [PATH_RYAN_PHONE])], { reduced });
      choose(d, "source", "n-ryan");
      choose(d, "target", "n-phone");
      submit(d);
      await settle();
      expect(seen.scrolled, String(reduced)).toEqual([{ block: "nearest", behavior: reduced ? "auto" : "smooth" }]);
    }
  });
});

/**
 * 028 slice b (v9's `graph.html`: Query's matches "shown on the graph", Metrics' "Links between groups"). No new route or read:
 *  - the query builder's run offers "Show on the graph" (`patterns.test.ts` PQ-SG), which brings its matches here as `match=` on the
 *    panel's Query tab: those on the case's graph (its members, as this reader may see them) listed by name and lit with the links among
 *    them; those not on it counted, never named; ids never written as text;
 *  - Metrics names the items that join groups otherwise apart (each one's removal leaves the case's graph in more pieces), counted from
 *    the members the page already read.
 *
 * Which test fails if it is broken:
 *  - matches not listed by name, not lit, links to items not matched lit, an id written as text, off-graph not counted  -> AQ1
 *  - matches drawn or lit for a reader without the Query tab's right (D-225: hidden, not disabled)                     -> AQ2
 *  - a refused or unread read of the graph's items, or matches the panel cannot take, saying more than the refusal      -> AQ3
 *  - Links between groups not the items that join groups, or said where there are none                                  -> AQ4
 */
describe("the Analyse panel, slice b (028): Query's matches on the graph, Metrics' links between groups", () => {
  const bodyOf = (d: Document, tab: string): Element | null => panelOf(d)?.querySelector(`[data-analyse-body='${tab}']`) ?? null;
  const MATCHED = `${GRAPH}&analyse=query&match=n-ryan&match=n-handset&match=n-kestrel`;

  it("AQ1: the query builder's matches on Query: those on the graph listed by name and lit with the links among them; the rest counted", async () => {
    const w = await world();
    const { d } = await open(w, MATCHED);
    const query = bodyOf(d, "query");
    expect(query?.hasAttribute("hidden")).toBe(false);
    expect(words(query?.querySelector("[data-analyse-matched]"))).toBe("3 matches from the query builder, shown on the graph:");
    expect(Array.from(query?.querySelectorAll("ol[data-analyse-matches] li") ?? []).map(words)).toEqual(["Vance, Ryan", "Seized handset"]);
    expect(words(query)).toContain("1 of these isn't on the case's graph yet.");
    // Lit: the matches the graph holds and the one link between them (Ryan USES the handset), not the handset's CALLED to the phone.
    expect(dataOf(d)["analyseLit"]).toEqual({ nodes: ["n-ryan", "n-handset"], edges: ["e-1"] });
    for (const id of ["n-ryan", "n-handset", "n-kestrel", "e-1"]) expect(words(panelOf(d)), id).not.toContain(id);
    expect(words(query)).not.toContain("Kestrel");
    expect(pathCalls(w)).toEqual([]);
    // On any other tab the address's matches are not the panel's to draw.
    const other = await open(w, `${GRAPH}&analyse=metrics&match=n-ryan&match=n-handset`);
    expect(dataOf(other.d)["analyseLit"]).toBeUndefined();
    expect(bodyOf(other.d, "query")?.querySelector("[data-analyse-matches]")).toBeNull();
  });

  it("AQ2: without the Query tab's right (investigate) no match is drawn, named, counted or lit: the panel is hidden, not disabled", async () => {
    const members = { kind: "read" as const, json: MEMBERS };
    const ask = async (): Promise<undefined> => undefined;
    const query = { match: ["n-ryan", "n-handset", "n-kestrel"] };
    for (const held of [[], ["read_cases"], REPORTS_VIEWER_RIGHTS, ["ask_model"]]) {
      const out = await analysePanel({ caseId: CASE, query, tab: "query", held, members, ask });
      if (out === "ended") throw new Error("ended");
      expect(out.view.hidden, held.join(",")).toBe(true);
      expect(out.view.matched, held.join(",")).toBeUndefined();
      expect(out.lit, held.join(",")).toBeUndefined();
    }
    const holder = await analysePanel({ caseId: CASE, query, tab: "query", held: ["investigate"], members, ask });
    if (holder === "ended") throw new Error("ended");
    expect(holder.lit).toEqual({ nodes: ["n-ryan", "n-handset"], edges: ["e-1"] });
  });

  it("AQ3: the graph's items refused or unread, or matches the panel cannot take, say only that: no name, no count, nothing lit", { timeout: 30_000 }, async () => {
    const cap = { error: "limit_exceeded", cap_kind: "working_set", cap: 500, would_be: 612, options: ["narrow", "page", "raise"] };
    for (const [answer, said] of [
      [{ status: 500, body: { detail: "boom" } }, "The items on this case's graph could not be read just now, so there is nothing to analyse. Try again in a moment."],
      [{ status: 409, body: cap }, `${capOf(cap) ?? ""} The case's graph holds more than you can open at once, so it cannot be analysed here. Take some items off the graph first.`],
    ] as const) {
      const w = await world(["investigate"], "viewer", { members_answer: answer });
      const { d } = await open(w, MATCHED);
      expect(words(panelOf(d)?.querySelector("#analyse")), String(answer.status)).toBe(`${TABS.join(" ")} ${said}`);
      expect(dataOf(d)["analyseLit"], String(answer.status)).toBeUndefined();
    }
    const w = await world();
    const many = Array.from({ length: 101 }, (_, i) => `match=n-${i}`).join("&");
    for (const bad of ["match=n-ryan&match=n-ryan", many, "match=", "match=n-ryan&match=a%2Fb"]) {
      const { status, d } = await open(w, `${GRAPH}&analyse=query&${bad}`);
      expect(status, bad.slice(0, 40)).toBe(200);
      const query = bodyOf(d, "query");
      expect(words(query?.querySelector("[data-analyse-problem]")), bad.slice(0, 40)).toBe("These matches could not be shown. Run the pattern again on the query builder's page.");
      expect(query?.querySelector("[data-analyse-matches], [data-analyse-matched]"), bad.slice(0, 40)).toBeNull();
      expect(dataOf(d)["analyseLit"], bad.slice(0, 40)).toBeUndefined();
    }
  });

  it("AQ4: Metrics' Links between groups names the items that join groups otherwise apart, from the case's graph; none is said so", async () => {
    const w = await world();
    const metrics = bodyOf((await open(w, `${GRAPH}&analyse=metrics`)).d, "metrics");
    expect(words(metrics?.querySelector("[data-analyse-between-title]"))).toBe("Links between groups");
    expect(Array.from(metrics?.querySelectorAll("ol[data-analyse-between] li") ?? []).map(words)).toEqual(["Seized handset", "Vance, Ryan"]);
    // A ring: every item has another way round, so none joins two groups.
    const ring = { nodes: MEMBERS.nodes, edges: [...MEMBERS.edges, edge("e-4", "CALLED", "n-callum", "n-phone")] };
    const closed = await world(["investigate"], "viewer", { members: { [CASE]: ring } });
    const none = bodyOf((await open(closed, `${GRAPH}&analyse=metrics`)).d, "metrics");
    expect(none?.querySelector("ol[data-analyse-between]")).toBeNull();
    expect(words(none)).toContain("No item joins two groups that are otherwise apart.");
    expect(pathCalls(w)).toEqual([]);
  });
});
