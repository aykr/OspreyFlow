/**
 * S1-P (0.7.7; seat 1's 027): the pages ask the parts of `investigate`. Since S1 every Conduit route that asked `investigate` asks one of
 * its nine parts (`services/api/app.py`), so a page's offer asks the part(s) of the route(s) behind it, and every part where the page must
 * make several reads. A person holding some parts is then offered exactly what the Conduit would answer them, and never a link that
 * answers 403 or 404.
 *
 * What each offer needs is not restated here: it is read from the Conduit's own source (each route's decorator, inline, by a list, or
 * `_as_part(LIST, Right.PART)`, its path a literal or one of the module's path constants), from the routes each page must read. The fakes
 * refuse in the part the real route names (rule 15): a recorded answer whose route asks a part the reader lacks is that route's 403
 * `right_required` naming the part.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a case tab or Case page offered to a holder of one part whose page's reads the Conduit refuses, or withheld from one it answers     -> OP1
 *  - About this case decided by any page answered to a holder of one part, or offered without both parts its reads ask                    -> OP2
 *  - a graph tool offered to a holder of one part whose routes the Conduit refuses, or withheld from one it answers                       -> OP3
 *  - on the real timeline, a holder of `work_graph` alone offered a tab, About, Ask or the case's Search the Conduit would refuse them   -> OP4
 *  - on the real Documents page, a holder of `read_documents` alone not offered Documents, or offered the Graph tab or About             -> OP5
 *  - a holder of `work_dossiers` offered Dossiers without the brief's and the graph's parts the page also reads                           -> OP6
 *  - Analyse's Save result offered without the results route's part, or Cite in a dossier without the dossiers' part too              -> OP7
 *  - an answer's actions on Ask (Show all on graph, Revise, Choose for a dossier, the ask itself) offered against their routes' parts  -> OP8
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { withParts } from "@ospreyflow/glass-shared";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { analysePanel } from "../../server/analyse.js";
import { aboutFromFrame } from "../../server/caseBar.js";
import { caseTabsFor, caseTabsForRights } from "../../server/caseTabs.js";
import { graphTools } from "../../server/liveGraph.js";
import { offers } from "../../server/views/askWords.js";
import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { closeAll, openPage, recording } from "../kit/page.js";
import type { Answer, Recording } from "../kit/page.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { documentConduit } from "./documentConduit.js";
import type { DocumentConduit } from "./documentConduit.js";

const conduits: DocumentConduit[] = [];
afterEach(async () => {
  await closeAll();
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const APP_PY = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "services", "api", "app.py");
const PARTS = ["work_graph", "search_records", "work_boards", "work_dossiers", "write_case_reports", "read_documents", "work_brief", "watch_in_case", "work_matches"] as const;
const PART = new RegExp(`Right\\.(${PARTS.map((p) => p.toUpperCase()).join("|")})\\b`);

interface Route {
  method: string;
  route: string;
  path: RegExp;
  /** The part of `investigate` the route asks, if any. */
  part: string | undefined;
}

/** Every route of the Conduit, with the part of `investigate` it asks, read from `app.py` as the Conduit declares it. */
function conduitRoutes(source: string): Route[] {
  const constants = new Map<string, string>();
  for (const m of source.matchAll(/^(_[A-Z][A-Z_]*)\s*=\s*"([^"]+)"\s*$/gm)) constants.set(m[1] ?? "", m[2] ?? "");
  const lists = new Map<string, string>();
  for (const m of source.matchAll(/^(_?[A-Z][A-Z_]*)(?:\s*:[^=\n]+)?\s*=\s*\[([\s\S]*?)\]\n/gm)) {
    const part = PART.exec(m[2] ?? "")?.[1]?.toLowerCase();
    if (part !== undefined) lists.set(m[1] ?? "", part);
  }
  const routes: Route[] = [];
  const decorator = /@app\.(get|post|put|patch|delete)\(\s*(?:"([^"]+)"|(_[A-Z][A-Z_]*)(?:\s*\+\s*"([^"]*)")?)([\s\S]*?)\)\n(?:@|async def|def)/g;
  for (const m of source.matchAll(decorator)) {
    const route = m[2] ?? `${constants.get(m[3] ?? "") ?? "?"}${m[4] ?? ""}`;
    const deps = m[5] ?? "";
    const part = PART.exec(deps)?.[1]?.toLowerCase() ?? [...lists].find(([name]) => new RegExp(`dependencies=${name}\\b`).test(deps))?.[1];
    const pattern = route.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[^}:]+:path\}/g, ".+").replace(/\{[^}]+\}/g, "[^/]+");
    routes.push({ method: (m[1] ?? "").toUpperCase(), route, path: new RegExp(`^${pattern}$`), part });
  }
  return routes;
}
const ROUTES = conduitRoutes(readFileSync(APP_PY, "utf8"));

/** The parts the Conduit asks for these routes (`"METHOD /v1/…"`, as `app.py` names each); a route it does not serve fails the test. */
function partsOf(asked: readonly string[]): string[] {
  const parts = new Set<string>();
  for (const one of asked) {
    const [method, route] = one.split(" ");
    const found = ROUTES.find((r) => r.method === method && r.route === route);
    if (found === undefined) throw new Error(`the Conduit serves no ${one}`);
    if (found.part !== undefined) parts.add(found.part);
  }
  return [...parts].sort();
}
const C = "/v1/investigations/{investigation_id}";

/** Each case tab and Case page, by its words, with the reads its page must make (each refused, the page is refused). */
const PAGE_READS: Readonly<Record<string, readonly string[]>> = {
  Graph: [`GET ${C}/working-set/members`],
  Map: ["POST /v1/analytics/geometries", `GET ${C}/working-set/members`],
  Timeline: ["POST /v1/analytics/histogram"],
  "Field intelligence": [`GET ${C}/boards`],
  "Submitted data": [`GET ${C}/submissions`],
  Dossiers: [`GET ${C}/purpose`, `GET ${C}/dossiers`, `GET ${C}/results`],
  "Where to start": [`GET ${C}/explore/counts`],
  "History and restore": [`GET ${C}/history`],
  Assessment: [`GET ${C}/judgements`, `GET ${C}/gaps`, `GET ${C}/assumptions`],
  Documents: [`GET ${C}/documents`],
  "Site plans": [`GET ${C}/sites`],
  "Add items from a list": [`POST ${C}/working-set/add-by-identifiers`],
  "Case settings": [`GET ${C}/access`, `GET ${C}/access/history`],
};
/** The Reports tab's canvas: its list (P7: a reader it refuses is sent to the figures instead). */
const CANVAS_READS = [`GET ${C}/canvas-reports`];
/** About this case: its brief and its history (`cases.ts`' `drawCase`). */
const ABOUT_READS = [`GET ${C}/brief`, `GET ${C}/history`];
/** The graph's tools, by their words, with the routes each tool's page or action sends. */
const TOOL_READS: Readonly<Record<string, readonly string[]>> = {
  Analyse: [`POST ${C}/paths`],
  "Query builder": [`GET ${C}/patterns`],
  "Find connections": [`POST ${C}/suggest`, `POST ${C}/connections`],
  "Find paths": [`POST ${C}/suggest`, `POST ${C}/paths`],
  "Connection strength": [`GET ${C}/strength-influencers`],
};

const SERVED = new Set(["/cases/graph", "/cases/map", "/cases/timeline", "/cases/boards", "/cases/submitted", "/reports/canvas", "/reports", "/cases/dossiers", "/cases/explore", "/cases/history", "/cases/assessment", "/cases/documents", "/cases/sites", "/cases/graph/add", "/cases"]);
/** What the Conduit answers a reader holding `held` (and every right that is not a part: `read_reports` for the Reports tab). */
const answers = (held: readonly string[], reads: readonly string[]): boolean => partsOf(reads).every((p) => withParts(held).includes(p));
/** The holders the checks are made for: each part alone, none, two parts, and all nine (a holder of the whole, as `rights_for` answers one). */
const HOLDERS: readonly (readonly string[])[] = [[], ...PARTS.map((p) => [p]), ["work_graph", "work_brief"], ["work_dossiers", "read_documents"], ["work_brief", "work_dossiers", "work_graph"], [...PARTS]];

describe("S1-P: a holder of some parts is offered exactly what the Conduit answers them", () => {
  it("OP1: each case tab and Case page is offered to exactly the holders whose rights the Conduit's reads behind it answer", () => {
    // The table is the Conduit's: Documents asks `read_documents`, Dossiers three parts, Case settings the access history's.
    expect(partsOf(PAGE_READS["Documents"] ?? [])).toEqual(["read_documents"]);
    expect(partsOf(PAGE_READS["Dossiers"] ?? [])).toEqual(["work_brief", "work_dossiers", "work_graph"]);
    expect(partsOf(PAGE_READS["Case settings"] ?? [])).toEqual(["work_graph"]);
    expect(partsOf(CANVAS_READS)).toEqual(["write_case_reports"]);
    for (const held of HOLDERS) {
      const rights = new Set([...held, "read_reports"]);
      const tabs = caseTabsForRights(caseTabsFor("/cases/risk", "c1", SERVED), rights, "editor");
      const offered = [...tabs.views.map((v) => v.text), ...tabs.links.map((l) => l.text), ...tabs.more.map((m) => m.text)];
      for (const [page, reads] of Object.entries(PAGE_READS)) {
        expect(offered.includes(page), `${page} for ${held.join("+") || "no part"}`).toBe(answers(held, reads));
      }
      // Reports goes to the figures for a reader the canvas's read refuses, never to nothing (P7).
      expect(tabs.links.filter((l) => l.text === "Reports").map((l) => l.href.split("?")[0]), held.join("+")).toEqual([answers(held, CANVAS_READS) ? "/reports/canvas" : "/reports"]);
    }
  });

  it("OP2: About this case is offered, where the page cannot vouch for it, to exactly the holders of both parts its reads ask", () => {
    expect(partsOf(ABOUT_READS)).toEqual(["work_brief", "work_graph"]);
    // Pages answered to a holder of one part alone vouch for nothing: the frame's reading decides, by About's own reads.
    for (const path of ["/cases/documents", "/cases/boards", "/cases/timeline", "/cases/patterns", "/cases/assessment", "/cases/ask", "/cases/risk"]) {
      for (const held of HOLDERS) {
        const said = aboutFromFrame({}, path, { case: "c1" }, new Set(held));
        expect(said.aboutOffered, `${path} for ${held.join("+") || "no part"}`).toBe(answers(held, ABOUT_READS));
      }
    }
    // About's own page shows its reader holds both: it keeps the bar's rule.
    expect(aboutFromFrame({}, "/cases", { case: "c1" }, new Set(["read_documents"]))).toEqual({});
  });

  it("OP3: each graph tool is offered to exactly the holders whose rights the Conduit's routes behind it answer", () => {
    expect(partsOf(TOOL_READS["Connection strength"] ?? [])).toEqual(["work_matches"]);
    expect(partsOf(TOOL_READS["Find paths"] ?? [])).toEqual(["search_records", "work_graph"]);
    for (const held of HOLDERS) {
      const offered = graphTools("c1", { mayTrace: false, held: new Set(withParts(held)) }).map((t) => t.text);
      for (const [tool, reads] of Object.entries(TOOL_READS)) expect(offered.includes(tool), `${tool} for ${held.join("+") || "no part"}`).toBe(answers(held, reads));
    }
  });
});

describe("S1-P: the graph's Analyse panel and Ask's answers offer by their routes' parts", () => {
  const node = (id: string, name: string) => ({ id, type: "Person", properties: { name } });
  const members = { kind: "read" as const, json: { nodes: [node("n-a", "Ann"), node("n-b", "Bo")], edges: [] } };
  const found = { nodes: [node("n-a", "Ann"), node("n-b", "Bo")], edges: [{ id: "e-1", type: "KNOWS", source: "n-a", target: "n-b" }], length: 1 };
  const ask = async (call: { path: string }): Promise<{ status: number; json: unknown; text: string }> => (call.path.endsWith("/paths") ? { status: 200, json: [found], text: "" } : { status: 200, json: [], text: "" });

  it("OP7: Save result to a holder of the results route's rights; Cite in a dossier only with the dossiers' part as well", async () => {
    const save = partsOf([`POST ${C}/results`]);
    const cite = partsOf([`POST ${C}/results`, `GET ${C}/dossiers`]);
    expect(save).toEqual(["work_graph"]);
    expect(cite).toEqual(["work_dossiers", "work_graph"]);
    for (const held of [["work_graph"], ["work_graph", "work_dossiers"], [...PARTS], ["work_graph", "work_dossiers", "work_brief"]]) {
      const rights = [...held, "record_assessment"];
      const out = await analysePanel({ caseId: "c1", query: { source: "n-a", target: "n-b", steps: "3" }, tab: "connected", held: rights, members, ask });
      if (out === "ended") throw new Error("ended");
      expect(out.view.save !== undefined, `save for ${held.join("+")}`).toBe(answers(held, [`POST ${C}/results`]));
      expect(out.view.save?.citeHref !== undefined, `cite for ${held.join("+")}`).toBe(answers(held, [`POST ${C}/results`, `GET ${C}/dossiers`]));
    }
  });

  it("OP8: an answer's actions are offered by their routes' parts: Show all on graph the add's, Revise and the ask the brief's, a dossier's choice the dossiers'", () => {
    const cases = [{ id: "c1", level: "editor" }];
    const reads = {
      show: [`POST ${C}/working-set/add-by-ids`],
      revise: [`POST ${C}/questions/{question_id}/revise`],
      send: [`POST ${C}/dossiers`],
      ask: [`POST ${C}/questions`],
    } as const;
    for (const held of HOLDERS) {
      const rights = [...held, "ask_model", "record_assessment"];
      const may = offers({ rights }, cases, "c1");
      if (may === undefined) throw new Error("unread");
      for (const [action, routes] of Object.entries(reads)) expect(may[action as keyof typeof reads], `${action} for ${held.join("+") || "no part"}`).toBe(answers(held, routes));
    }
  });
});

const RIGHT_REQUIRED = (right: string) => ({ detail: { error: "right_required", right } });
/** A recording as the real Conduit answers a reader holding `held`: their rights, and each recorded read whose route asks a part they
 * lack refused in that part, as `require_right` refuses it (rule 15). */
function refusingIn(name: string, held: readonly string[]): Recording {
  const rec = recording(name);
  const parts = new Set(withParts(held));
  const answered: Answer[] = rec.answers.map((a) => {
    if (a.request === "GET /v1/me/rights") return { ...a, status: 200, body: { rights: withParts(held) } };
    const [method, address] = a.request.split(" ");
    const path = (address ?? "").split("?")[0] ?? "";
    const route = ROUTES.find((r) => r.method === method && r.path.test(path));
    return route?.part !== undefined && !parts.has(route.part) ? { ...a, status: 403, body: RIGHT_REQUIRED(route.part) } : a;
  });
  return { ...rec, answers: answered };
}
const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const caseNav = (d: Document): string[] => Array.from(d.querySelectorAll("main nav[aria-label='This case'] li")).map((li) => words(li.querySelector(":scope > a, :scope > span, :scope > details > summary") ?? li)).filter((t) => t !== "");

describe("S1-P on the real pages, the Conduit refusing in the part", () => {
  it("OP4: the timeline, for a holder of work_graph alone: the graph's tabs and Case pages, and no Sketches, Reports, Dossiers, Assessment, Documents, About, Ask or case search", async () => {
    const page = await openPage("/cases/timeline?case=c-quay", { recording: refusingIn("timeline-days", ["work_graph"]) });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    const nav = caseNav(d).join(" | ");
    for (const shown of ["Graph", "Map", "Timeline", "Submitted data", "Where to start", "History and restore", "Site plans", "Case settings"]) expect(nav, shown).toContain(shown);
    for (const gone of ["Field intelligence", "Reports", "Dossiers", "Assessment", "Documents"]) expect(nav, gone).not.toContain(gone);
    // About asks the brief's part too: not offered, and the bar says which rights.
    expect(d.querySelector("a.app-case-bar__about")).toBeNull();
    expect(page.text).toContain("About this case needs the rights “Work brief” and “Work graph”");
    // Ask reads the case's questions (`work_brief`); the case's search finds (`search_records`): neither offered.
    expect(page.html).not.toContain("/cases/ask?case=c-quay");
    expect(d.querySelector("form[action='/cases/search'] input[name='case']")).toBeNull();
  });

  it("OP4b: the same timeline, for a holder of all nine parts: every tab, About, Ask and the case's search (nobody who held investigate loses anything)", async () => {
    const page = await openPage("/cases/timeline?case=c-quay", { recording: refusingIn("timeline-days", [...PARTS, "read_reports"]) });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    const nav = caseNav(d).join(" | ");
    for (const shown of ["Graph", "Map", "Timeline", "Field intelligence", "Submitted data", "Reports", "Dossiers", "Where to start", "History and restore", "Assessment", "Documents", "Site plans", "Case settings"]) expect(nav, shown).toContain(shown);
    expect(d.querySelector("a.app-case-bar__about")).not.toBeNull();
    expect(page.html).toContain("/cases/ask?case=c-quay");
    expect(d.querySelector("form[action='/cases/search'] input[name='case']")).not.toBeNull();
  });
});

/** The case's Documents page, as the real list's fixture Conduit answers a reader holding `rights` (it refuses in the list's part). */
async function documentsFor(rights: string[]): Promise<{ status: number; html: string; text: string }> {
  const token = bearer();
  const conduit = await documentConduit({
    readers: [{ token, id: "acct-reader", name: "Priya Shah", unit: "u-docs", rights, levels: { "c-docs": "viewer" }, clearance: 0 }],
    cases: [{ id: "c-docs", owning_unit: "u-docs" }],
    documents: [{ case_id: "c-docs", id: "d-log", title: "Visit log", text: "", truncated: false, spans: [], sent_at: null, sender_id: null, recipient_id: null, edge_id: null, event_id: null, media_kind: null, has_file: false, added_at: "2026-10-01T09:00:00Z" }],
  });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 1 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const res = await request(app).get("/cases/documents?case=c-docs").set("Cookie", cookie);
  return { status: res.status, html: res.text, text: textOf(res.text) };
}
const hrefs = (d: Document): string[] => Array.from(d.querySelectorAll("main a[href]")).map((a) => a.getAttribute("href") ?? "");

describe("S1-P on the real Documents page", () => {
  it("OP5: a holder of read_documents alone is offered Documents, and neither the Graph tab nor About this case, nor any way to them", async () => {
    // The list asks `read_documents` (as the real route does: the fake refuses in it).
    expect(partsOf(PAGE_READS["Documents"] ?? [])).toEqual(["read_documents"]);
    const page = await documentsFor(["read_documents"]);
    expect(page.status).toBe(200);
    expect(page.text).toContain("Visit log");
    const d = doc(page.html);
    const nav = caseNav(d).join(" | ");
    expect(nav).toContain("Documents");
    for (const gone of ["Graph", "Map", "Timeline", "Dossiers", "Assessment", "Where to start"]) expect(nav, gone).not.toContain(gone);
    // About this case: not offered in the bar (the bar says which rights), and no link on the page leads to it or to the graph.
    expect(d.querySelector("a.app-case-bar__about")).toBeNull();
    expect(page.text).toContain("About this case needs the rights “Work brief” and “Work graph”");
    expect(hrefs(d).filter((h) => h === "/cases?case=c-docs" || h.startsWith("/cases/graph?case=c-docs"))).toEqual([]);
  });

  it("OP6: Dossiers is offered only with all three parts its page reads: not for work_dossiers (with read_documents to open a page), yes with the brief's and the graph's parts too", async () => {
    const without = caseNav(doc((await documentsFor(["read_documents", "work_dossiers"])).html)).join(" | ");
    expect(without).toContain("Documents");
    expect(without).not.toContain("Dossiers");
    const withAll = caseNav(doc((await documentsFor(["read_documents", "work_dossiers", "work_brief", "work_graph"])).html)).join(" | ");
    expect(withAll).toContain("Dossiers");
  });
});
