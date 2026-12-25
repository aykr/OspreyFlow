/**
 * 0.7.7 W7 (hand-off 010; the control drawn and approved in 0.7.6 and still waiting for its page): *Submit a direct link…*, under a found
 * route on the graph's Analyse panel, How are these connected? One `POST …/boards/{board}/analysis-links`; no route added or changed.
 * The Conduit's own routes of the Analyse panel are the cases fixture's (`casesConduit.ts`); the sketches' routes this step reads and the
 * analysis-links route are a small stub behind one address with it, answering what the real routes answer, each refusal in its own shape.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the link offered to a person the route would refuse (no right, a Viewer), or over a route with items off the graph        -> SL1
 *  - the step's form not the sketches, kinds of link, marking and grade the route takes, or an id in it                        -> SL2
 *  - one post not one call of exactly the route the paths route found now, with the marking and grade chosen                    -> SL3
 *  - a refusal of the route (each of its codes) not said in its own words, or said as submitted                                 -> SL4
 *  - a post that is not the form's, or names a route other than the one shown, asked of the route                               -> SL5
 *  - no sketch of one's own, or a part that cannot be read, drawing a form                                                      -> SL6
 */
import { createServer, request as forward } from "node:http";
import type { AddressInfo } from "node:net";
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
import type { Case, CasesConduit, Reader } from "./casesConduit.js";
import { routeCheck } from "../../server/analyse.js";

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASE = "c-harbour";
const UNIT = "harbour-unit";
const GRAPH = `/cases/graph?case=${CASE}`;
const ROUTE = `${GRAPH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`;
const OFF_ROUTE = `${GRAPH}&analyse=connected&source=n-callum&target=n-phone&steps=6`;
const SUBJECT = "sub-studio-test";
const CASES = [{ id: CASE, name: "Harbour watch", created_at: "2026-10-02T09:05:00Z", created_by: "acct-reader", owning_unit: UNIT, domains: [], datasets: [], brief: { priority: "", requirements: [] } }] as Case[];

const handling = { classification: "OFFICIAL", handling_code: null, caveats: [] };
const node = (id: string, name: string, type = "Person") => ({ id, type, properties: { name }, handling, datasets: ["ds-a"] });
const edge = (id: string, type: string, source: string, target: string) => ({ id, type, source, target, properties: {}, handling, datasets: ["ds-a"] });
const RYAN = node("n-ryan", "Vance, Ryan");
const CALLUM = node("n-callum", "Vance, Callum");
const HANDSET = node("n-handset", "Seized handset", "Device");
const PHONE = node("n-phone", "07700 900418", "Endpoint");
const KESTREL = node("n-kestrel", "Kestrel Holdings", "Organisation");
const MEMBERS = { nodes: [RYAN, CALLUM, HANDSET, PHONE], edges: [edge("e-1", "USES", "n-ryan", "n-handset"), edge("e-2", "CALLED", "n-handset", "n-phone")] };
const PATH = { nodes: [RYAN, HANDSET, PHONE], edges: [edge("e-1", "USES", "n-ryan", "n-handset"), edge("e-2", "CALLED", "n-handset", "n-phone")], length: 2 };
const OFF_PATH = { nodes: [CALLUM, KESTREL, PHONE], edges: [edge("e-9", "DIRECTOR_OF", "n-callum", "n-kestrel"), edge("e-10", "PAID_BY", "n-kestrel", "n-phone")], length: 2 };

/** A sketch as `GET …/boards/{board}` answers it for its creator: no items, the case's kinds of link, markings and grades. */
const BOARD_OPENED = (id: string, by: string, markings: string[] = ["OFFICIAL", "OFFICIAL-SENSITIVE"]) => ({
  board: { id, case_id: CASE, name: id === "b-mine" ? "Quay sketch" : "Other sketch", created_by: by, created_at: "2026-11-10T09:30:00Z", shared: true, drawn: 0, start: "blank" },
  nodes: [],
  edges: [],
  drawn: [],
  items: {},
  layout: {},
  missing: 0,
  node_types: ["Person"],
  proposed_node_types: {},
  link_types: ["ASSOCIATE_OF", "SUPPLIES"],
  markings,
  ceiling: "OFFICIAL-SENSITIVE",
  grading_scheme: "5x5x5",
  grading_grades: { scheme: "5x5x5", source: ["A", "B"], intelligence: ["1", "2"], handling: ["1", "2"] },
  may_draw: true,
});

interface Stub {
  /** What each stub route was asked, as `METHOD path` and its body. */
  calls: { line: string; body: string }[];
  boards?: { id: string; name: string; created_by: string }[];
  /** The analysis-links answer. */
  answer: { status: number; body: unknown };
  /** A part the step reads, answered 500. */
  broken?: "boards" | "me" | "markings";
  /** The markings the sketch offers (default: two the reader holds). */
  sketchMarkings?: string[];
  /** The route's body in place of the cases fixture's. */
  paths?: unknown;
}

const stops: { stop: () => Promise<void> }[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.stop();
});

interface World {
  app: Express;
  cases: CasesConduit;
  cookie: string;
  stub: Stub;
}

async function world(rights: string[], level: "viewer" | "editor", more: Partial<Stub> = {}): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, unit: UNIT, rights, levels: { [CASE]: level } };
  const stub: Stub = { calls: [], boards: [{ id: "b-mine", name: "Quay sketch", created_by: "acct-me" }, { id: "b-theirs", name: "Other sketch", created_by: "acct-other" }], answer: { status: 201, body: { element_id: "edge-1", item_id: "item-1" } }, ...more };
  const cases = await casesConduit(byRole({ readers: [reader], cases: CASES, members: { [CASE]: MEMBERS }, paths: { "n-ryan>n-phone": [PATH], "n-callum>n-phone": [OFF_PATH] } }));
  const ours = (url: string): boolean => /^\/v1\/investigations\/[^/]+\/boards(?:\/|\?|$)/.test(url) || url === "/v1/me" || url === "/v1/markings";
  const front = createServer((req, res) => {
    const url = req.url ?? "";
    if (!ours(url)) {
      const target = new URL(cases.url);
      const onward = forward({ host: target.hostname, port: target.port, path: url, method: req.method, headers: req.headers }, (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      });
      req.pipe(onward);
      return;
    }
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      stub.calls.push({ line: `${req.method ?? ""} ${url}`, body: Buffer.concat(chunks).toString("utf8") });
      const send = (status: number, body: unknown): void => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (url === "/v1/me") return stub.broken === "me" ? send(500, {}) : send(200, { id: "acct-me", clearance: "OFFICIAL-SENSITIVE", org_unit: UNIT, roles: ["Analyst"], receivable_handling_codes: [] });
      if (url === "/v1/markings") return stub.broken === "markings" ? send(500, {}) : send(200, { markings: [{ code: "OFFICIAL", label: "Official" }, { code: "OFFICIAL-SENSITIVE", label: "Official-Sensitive" }, { code: "SECRET", label: "Secret" }] });
      if (req.method === "GET" && url === `/v1/investigations/${CASE}/boards`) {
        return stub.broken === "boards" ? send(500, {}) : send(200, (stub.boards ?? []).map((b) => ({ id: b.id, case_id: CASE, name: b.name, created_by: b.created_by, created_at: "2026-11-10T09:30:00Z", shared: true, drawn: 0, start: "blank" })));
      }
      const opened = /^\/v1\/investigations\/[^/]+\/boards\/([^/]+)$/.exec(url);
      if (req.method === "GET" && opened) return send(200, BOARD_OPENED(opened[1] as string, "acct-me", stub.sketchMarkings));
      if (req.method === "POST" && /\/boards\/[^/]+\/analysis-links$/.test(url)) return send(stub.answer.status, stub.answer.body);
      return send(404, { error: "not_found" });
    });
  });
  await new Promise<void>((resolve) => front.listen(0, "127.0.0.1", resolve));
  stops.push({ stop: () => new Promise<void>((resolve) => front.close(() => resolve())) }, cases);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    sessionEvents: noSessionEvents,
    forward: { conduitUrl: `http://127.0.0.1:${(front.address() as AddressInfo).port}`, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    assets: { dir: PAGES_DIR, manifest: { "modules/graph/live-graph.page.ts": "live-graph.page-ABCD1234.js" } },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  cases.calls.splice(0);
  return { app, cases, cookie, stub };
}

const open = async (w: World, path: string): Promise<{ status: number; d: Document; html: string }> => {
  const res = await request(w.app).get(path).set("Cookie", w.cookie);
  return { status: res.status, d: new JSDOM(res.text, { url: "https://pages.test/" } as never).window.document, html: res.text };
};
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const panelOf = (d: Document): Element | null => d.querySelector("[data-panel-slot='connections']");
const shownCheck = (w: World, route: { nodes: { id: string }[]; edges: { id: string }[] } = PATH): string => routeCheck(w.app.locals["routeCheckKey"] as Buffer, SUBJECT, CASE, route.nodes.map((n) => n.id), route.edges.map((e) => e.id));
const GOOD = { submit_link: "1", source: "n-ryan", target: "n-phone", steps: "6", board: "b-mine", type: "ASSOCIATE_OF", marking: "OFFICIAL-SENSITIVE", scheme: "5x5x5", "grade.source": "B", "grade.intelligence": "2", "grade.handling": "1" };
const post = async (w: World, fields: Record<string, string>) => {
  const page = await request(w.app).get(GRAPH).set("Cookie", w.cookie);
  return request(w.app).post(GRAPH).set("Cookie", w.cookie).type("form").send(new URLSearchParams({ _csrf: csrfFromPage(page.text), route: shownCheck(w), ...fields }).toString());
};
const linkOf = (d: Document): HTMLAnchorElement | null => panelOf(d)?.querySelector<HTMLAnchorElement>("a[data-analyse-submit-open]") ?? null;
const sentLinks = (w: World): { line: string; body: Record<string, unknown> }[] => w.stub.calls.filter((c) => c.line.startsWith("POST") && c.line.endsWith("/analysis-links")).map((c) => ({ line: c.line, body: JSON.parse(c.body) as Record<string, unknown> }));
const MAY = ["work_boards", "work_graph", "submit_data"];

describe("Submit a direct link, on the Analyse panel (0.7.7 W7)", () => {
  it("SL1: it is offered to a person the route would answer, and not to one without a right, or a Viewer, or over a route with items off the graph", async () => {
    const yes = await world(MAY, "editor");
    const seen = await open(yes, ROUTE);
    expect(words(linkOf(seen.d))).toBe("Submit a direct link…");
    expect(linkOf(seen.d)?.getAttribute("href")).toBe(`${ROUTE}&submit=1#analyse`);
    // The right to investigate alone: the route refuses (submit_data first), so it is not offered.
    expect(linkOf((await open(await world(["work_boards", "work_graph"], "editor"), ROUTE)).d)).toBeNull();
    // A Viewer holding both rights: the case's Editor level, so not offered.
    expect(linkOf((await open(await world(MAY, "viewer"), ROUTE)).d)).toBeNull();
    // A route with an item the graph does not hold: the add's offer is the page's, not this.
    expect(linkOf((await open(await world(MAY, "editor"), OFF_ROUTE)).d)).toBeNull();
    // Nothing is asked of the sketches until the step is.
    expect(yes.stub.calls).toEqual([]);
  });

  it("SL2: the step reads the person's own sketches, the case's kinds of link, markings and grades, and draws them with no id on the page", async () => {
    const w = await world(MAY, "editor");
    const { d, html } = await open(w, `${ROUTE}&submit=1`);
    const form = panelOf(d)?.querySelector<HTMLFormElement>("form[data-analyse-submit-form]");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe(GRAPH);
    expect(words(panelOf(d)?.querySelector("[data-analyse-submit] h3"))).toBe("Submit a direct link");
    expect(words(panelOf(d))).toContain("From Vance, Ryan to 07700 900418. It starts as Added in Submitted data. Another analyst verifies it before a data engineer can merge it.");
    const radios = (name: string): [string, string][] => Array.from(form?.querySelectorAll<HTMLInputElement>(`input[type='radio'][name='${name}']`) ?? []).map((r) => [r.value, words(form?.querySelector(`label[for='${r.id}']`))]);
    // Only the sketches this person made (the other's is not offered).
    expect(radios("board")).toEqual([["b-mine", "Quay sketch"]]);
    expect(radios("type")).toEqual([["ASSOCIATE_OF", "ASSOCIATE_OF"], ["SUPPLIES", "SUPPLIES"], ["SAME_AS", "Same as"]]);
    expect(Array.from(form?.querySelectorAll("select[name='marking'] option") ?? []).map((o) => (o as HTMLOptionElement).value)).toEqual(["", "OFFICIAL", "OFFICIAL-SENSITIVE"]);
    expect(Array.from(form?.querySelectorAll("select[name^='grade.']") ?? []).map((s) => (s as HTMLSelectElement).name)).toEqual(["grade.source", "grade.intelligence", "grade.handling"]);
    expect(words(form)).toContain("Its source is this analysis, How are these connected?, run by you today. The path is attached as its evidence.");
    const hidden = Array.from(form?.querySelectorAll<HTMLInputElement>("input[type='hidden']") ?? []).map((i) => i.name);
    expect(hidden).toEqual(["_csrf", "submit_link", "source", "target", "steps", "route", "scheme"]);
    expect(form?.querySelector<HTMLInputElement>("input[name='route']")?.value).toBe(shownCheck(w));
    // The path's links and items are never in the form: the page asks the route again when it posts.
    expect(form?.outerHTML).not.toMatch(/value="(?:e-1|e-2|n-handset)"/);
    expect(html).toContain("Submit the link");
    expect(w.stub.calls.map((c) => c.line).sort()).toEqual([`GET /v1/investigations/${CASE}/boards`, `GET /v1/investigations/${CASE}/boards/b-mine`, "GET /v1/markings", "GET /v1/me"].sort());
  });

  it("SL3: one post asks the paths route again and sends exactly that route's items and links, the marking and the grade, to the chosen sketch; said once on the way back", async () => {
    const w = await world(MAY, "editor");
    const res = await post(w, GOOD);
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`${ROUTE}#analyse`);
    expect(sentLinks(w)).toEqual([
      {
        line: `POST /v1/investigations/${CASE}/boards/b-mine/analysis-links`,
        body: { source: "n-ryan", target: "n-phone", type: "ASSOCIATE_OF", marking: "OFFICIAL-SENSITIVE", grading: { scheme: "5x5x5", source: "B", intelligence: "2", handling: "1" }, path: { nodes: ["n-ryan", "n-handset", "n-phone"], edges: ["e-1", "e-2"] } },
      },
    ]);
    const back = await open(w, ROUTE);
    expect(words(panelOf(back.d)?.querySelector("[data-analyse-saved]"))).toBe("Submitted. It is in Submitted data as Added, with this analysis as its source, and the two ends are on your sketch. Case history records it.");
    expect(panelOf((await open(w, ROUTE)).d)?.querySelector("[data-analyse-saved]")).toBeNull();
  });

  it("SL4: each refusal the route can give is said in its own words, back on the step, never as submitted", { timeout: 60_000 }, async () => {
    const refusals: [number, unknown, string][] = [
      [403, { detail: { error: "right_required", right: "submit_data" } }, "Ask an administrator"],
      [403, { detail: "editor access is needed on this case; this account has viewer" }, "You need the Editor level on this case to submit a link."],
      [403, { error: "not_the_boards_creator", detail: "Only the person who made this board draws on it." }, "Only the person who made a sketch can put things on it."],
      [404, { error: "board_not_found" }, "That sketch is no longer there, or it is not yours."],
      [404, { error: "item_not_found" }, "An item or link on this path is no longer there, or you may not see it."],
      [422, { error: "not_a_path", detail: "the path's links do not join its items in order" }, "The links found no longer join these items in order."],
      [422, { error: "not_in_the_model", detail: "X is not a link type of this case's model" }, "That kind of link is not one this case's model has."],
      [422, { error: "wrong_ends", detail: "a SUPPLIES link runs from A to B" }, "That kind of link cannot join these two kinds of item."],
      [422, { error: "below_the_path", detail: "a link from this path is marked SECRET or higher, as its path is" }, "The link must be marked as high as the path it comes from, or higher."],
      [422, { error: "grading_scheme", detail: "this deployment grades in 5x5x5" }, "Grade it in this deployment's grading scheme"],
      [409, { error: "above_the_ceiling", detail: "no" }, "You cannot mark it higher than this case may hold"],
      [409, { error: "above_your_clearance", detail: "no" }, "You cannot mark it higher than your own clearance"],
      [500, { detail: "boom" }, "The link could not be submitted just now."],
    ];
    for (const [status, body, said] of refusals) {
      const w = await world(MAY, "editor", { answer: { status, body } });
      const res = await post(w, GOOD);
      expect(res.status, said).toBe(303);
      expect(res.headers["location"], said).toBe(`${ROUTE}&submit=1#analyse`);
      const back = await open(w, `${ROUTE}&submit=1`);
      const says = words(panelOf(back.d)?.querySelector("[data-analyse-saved]"));
      expect(says, said).toContain(said);
      expect(says, said).toContain("Nothing was submitted.");
      expect(says, said).not.toContain("Submitted. It is");
    }
    // A sign-in that has ended is the sign-in page, a case or route that is not there the page of a path nothing serves.
    expect((await post(await world(MAY, "editor", { answer: { status: 401, body: { detail: "Not authenticated" } } }), GOOD)).status).toBe(401);
    expect((await post(await world(MAY, "editor", { answer: { status: 404, body: { error: "investigation_not_found" } } }), GOOD)).status).toBe(404);
  });

  it("SL5: a post that is not the form's, or names another route than the one shown, or leaves a choice out, asks the route for nothing", { timeout: 60_000 }, async () => {
    const w = await world(MAY, "editor");
    const bad: Record<string, string>[] = [
      { ...GOOD, path: "e-1" },
      { ...GOOD, source: "n-ryan", target: "n-ryan" },
      { ...GOOD, steps: "10" },
      { ...GOOD, board: "a/b" },
      { ...GOOD, source: "n-kestrel" },
      { ...GOOD, route: "not-a-check" },
    ];
    for (const fields of bad) expect((await post(w, fields)).status).toBe(404);
    // A route other than the one shown: its check is bound to the shown items, so it is said, and nothing is sent.
    const changed = await post(w, { ...GOOD, route: shownCheck(w, OFF_PATH) });
    expect(changed.status).toBe(303);
    expect(words(panelOf((await open(w, ROUTE)).d)?.querySelector("[data-analyse-saved]"))).toContain("The connection found now is not the one that was shown.");
    // A choice left out: said, and nothing is sent.
    expect((await post(w, { ...GOOD, "grade.source": "" })).status).toBe(303);
    expect(words(panelOf((await open(w, `${ROUTE}&submit=1`)).d)?.querySelector("[data-analyse-saved]"))).toContain("Choose a sketch, a kind of link, a marking and a grade. Nothing was submitted.");
    expect(sentLinks(w)).toEqual([]);
  });

  it("SL7: after a refusal the step is drawn again with the sketch, kind of link, marking and grade the person had chosen", async () => {
    const own = [{ id: "b-mine", name: "Quay sketch", created_by: "acct-me" }, { id: "b-two", name: "Second sketch", created_by: "acct-me" }];
    const w = await world(MAY, "editor", { boards: own, answer: { status: 422, body: { error: "below_the_path", detail: "no" } } });
    const chosen = { ...GOOD, board: "b-two", type: "SUPPLIES", marking: "OFFICIAL", "grade.source": "A", "grade.intelligence": "1", "grade.handling": "2" };
    expect((await post(w, chosen)).status).toBe(303);
    const back = await open(w, `${ROUTE}&submit=1`);
    const form = panelOf(back.d)?.querySelector("form[data-analyse-submit-form]");
    const on = (name: string): string | undefined => form?.querySelector<HTMLInputElement>(`input[type='radio'][name='${name}']:checked`)?.value;
    expect([on("board"), on("type")]).toEqual(["b-two", "SUPPLIES"]);
    expect(form?.querySelector<HTMLSelectElement>("select[name='marking'] option:checked")?.getAttribute("value")).toBe("OFFICIAL");
    const grade = (part: string): string | undefined => (form?.querySelector(`select[name='grade.${part}'] option:checked`) as HTMLOptionElement | null)?.value;
    expect([grade("source"), grade("intelligence"), grade("handling")]).toEqual(["A", "1", "2"]);
    // Kept once: the next draw of the step has the first of each again.
    const again = await open(w, `${ROUTE}&submit=1`);
    expect(again.d.querySelector("input[type='radio'][name='board']:checked")?.getAttribute("value")).toBe("b-mine");
  });

  it("SL6: with no sketch of one's own, or a part that cannot be read, the step says so and draws no form", { timeout: 60_000 }, async () => {
    const none = await world(MAY, "editor", { boards: [{ id: "b-theirs", name: "Other sketch", created_by: "acct-other" }] });
    const a = await open(none, `${ROUTE}&submit=1`);
    expect(words(panelOf(a.d)?.querySelector("[data-analyse-submit-said]"))).toBe("You have no sketch of your own in this case to put it on. Make one in Field intelligence, then come back.");
    expect(panelOf(a.d)?.querySelector("form[data-analyse-submit-form]")).toBeNull();
    for (const broken of ["boards", "me", "markings"] as const) {
      const w = await world(MAY, "editor", { broken });
      const seen = await open(w, `${ROUTE}&submit=1`);
      expect(words(panelOf(seen.d)?.querySelector("[data-analyse-submit-said]")), broken).toContain("could not be read just now. Nothing was submitted.");
      expect(panelOf(seen.d)?.querySelector("form[data-analyse-submit-form]"), broken).toBeNull();
    }
    // 075 item 9: no marking of the reader's is among the sketch's: the step says so in words and draws no form, so no press of Submit can reach the 404 page.
    const unmarked = await open(await world(MAY, "editor", { sketchMarkings: ["TOP-SECRET"] }), `${ROUTE}&submit=1`);
    expect(words(panelOf(unmarked.d)?.querySelector("[data-analyse-submit-said]"))).toBe("None of the handling markings you may use is one this sketch offers, so you can't submit a link from here. Nothing was submitted.");
    expect(panelOf(unmarked.d)?.querySelector("form[data-analyse-submit-form]")).toBeNull();
    // Not asked for, no step: a person who may not submit is not drawn it even by address.
    expect(panelOf((await open(await world(["work_boards", "work_graph"], "editor"), `${ROUTE}&submit=1`)).d)?.querySelector("[data-analyse-submit]")).toBeNull();
  });
});
