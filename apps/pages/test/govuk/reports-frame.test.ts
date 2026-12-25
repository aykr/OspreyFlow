/**
 * The Reports frame (hand-off 088 item 3; p38, p41, p42, p43; the owner on p41: "the look and feel does not match"), as v9's
 * `reports.html` draws it on every one of its tabs: the case's name as a caption, the page's one h1 "Reports" with the green
 * "Create a new report" on the right of its row, then the tabs Reports, Figures, Trends, Published and Data feeds inside the page, then
 * the tab's own heading as an h2 (v9's words: "Reports built in this case" on the Reports tab, the tab's name on the others).
 *
 * "Create a new report" is offered only to someone who may make one (D-225: hidden, not disabled): the rights the create route asks
 * (`services/api/app.py` `_CHANGE_DOSSIERS`: `record_assessment` and `investigate`) and an Editor's level on the case
 * (`InvestigationEditorDep`), read through `mayDo.ts`. It is the existing form of the Reports tab: a POST to `/reports/canvas?case=…`
 * with `action=create`, this session's anti-forgery token, and no new route.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a tab whose head is not v9's (caption, one h1 "Reports", tabs after it, the tab's h2 after the tabs)               -> RFR1
 *  - Create drawn for someone the create route refuses, or missing for someone it allows                                -> RFR2
 *  - Create not the existing create form (its action, its method, its token)                                            -> RFR3
 *  - the tabs drawn differently by right than before (the five tabs show by right as today)                             -> RFR4
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { GOLDENS, goldenConduit, goldenReaders, homeFiguresAside } from "../support/goldenConduit.js";
import type { Beside } from "../support/goldenConduit.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { withoutCaseBar } from "../support/caseBar.js";
import { CASE as FENWICK } from "./dossiersConduit.js";
import { noReportPublished, publishedConduit } from "./publishedConduit.js";
import { publishedWorld } from "./dossiersConduit.js";
import { reportCanvasConduit } from "./reportCanvasConduit.js";

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.();
});

interface Opened {
  main: Element;
  html: string;
  csrf: string;
}

function appFor(url: string, token: string): Express {
  return createApp({
    store: new MemorySessionStore({ clock: testClock() }), identityProvider: providerFor(token), sessionSecret: generateSecret(48),
    pages: ALL_PAGES, tree: "govuk",
    forward: { conduitUrl: url, bodyMaxBytes: 1024 * 64, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 5 },
  });  // fmt: skip
}

async function openWith(app: Express, path: string): Promise<Opened> {
  const signIn = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(signIn);
  const res = await request(app).get(path).set("Cookie", cookie);
  expect(res.status, `${path}: ${res.text.slice(0, 200)}`).toBe(200);
  const csrf = /name="_csrf" value="([^"]+)"/.exec(res.text)?.[1] ?? "";
  return { main: new JSDOM(withoutCaseBar(res.text)).window.document.querySelector("main") as Element, html: res.text, csrf };
}

/** The golden worlds of Figures and Data feeds hold no case list: the route's own list row for the case (`case-list-route`'s golden),
 * with the reader's level as `me-rights`' golden records it, so the frame names the case and the level is the world's own. */
function caseListShell(caseId: string): Beside {
  const list = JSON.parse(readFileSync(join(GOLDENS, "case-list-route", "cases.official-analyst.json"), "utf8")) as { answers: { body: Record<string, unknown>[] }[] };
  const row = (list.answers[0]?.body ?? []).find((r) => r["id"] === caseId) as Record<string, unknown>;
  return (method, path, reader) => {
    if (method !== "GET" || path !== "/v1/investigations") return homeFiguresAside(method, path, reader);
    const levels = (JSON.parse(readFileSync(join(GOLDENS, "me-rights", `me.${reader}.json`), "utf8")) as { levels: Record<string, string> }).levels;
    const level = levels[caseId];
    return { status: 200, body: level === undefined ? [] : [{ ...row, level }] };
  };
}

const GOLDEN_ROUTES = ["report-route", "me-rights", "report-feed", "alert-queue", "data-feeds"];
async function golden(reader: string, path: string): Promise<Opened> {
  const tokens = Object.fromEntries(goldenReaders(GOLDEN_ROUTES).map((r) => [r, bearer()]));
  const shell = caseListShell("case-wing");
  const conduit = await goldenConduit(GOLDEN_ROUTES, tokens, { shell, beside: homeFiguresAside });
  stops.push(() => conduit.stop());
  return openWith(appFor(conduit.url, conduit.tokens[reader] as string), path);
}

async function trends(reader: string): Promise<Opened> {
  const tokens = Object.fromEntries(goldenReaders(["trend-routes"]).map((r) => [r, bearer()]));
  const conduit = await goldenConduit(["trend-routes"], tokens);
  stops.push(() => conduit.stop());
  return openWith(appFor(conduit.url, conduit.tokens[reader] as string), "/reports/trends?case=case-estuary");
}

async function canvas(as: string): Promise<Opened> {
  const token = bearer();
  const conduit = await reportCanvasConduit([{ token, key: as }]);
  stops.push(() => conduit.stop());
  return openWith(appFor(conduit.url, token), `/reports/canvas?case=${FENWICK}`);
}

async function published(as: string): Promise<Opened> {
  const token = bearer();
  const conduit = await publishedConduit([{ token, key: as }], publishedWorld(), noReportPublished());
  stops.push(() => conduit.stop());
  return openWith(appFor(conduit.url, token), `/reports/published?case=${FENWICK}`);
}

const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The head of a Reports tab, in document order: the caption, the h1, Create (or none), the tabs and the tab's first h2. */
function headOf(main: Element): { caption: string; h1s: string[]; create: HTMLFormElement | null; tabs: string[]; current: string; h2: string; order: boolean } {
  const doc = main.ownerDocument;
  const h1 = main.querySelector("h1");
  const nav = main.querySelector("nav.app-sub-tabs");
  const h2 = nav === null ? null : [...main.querySelectorAll("h2")].find((h) => nav.compareDocumentPosition(h) & doc.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING) ?? null;
  const caption = main.querySelector(".app-reports-head .govuk-caption-m");
  const button = [...main.querySelectorAll("button, a")].find((b) => text(b) === "Create a new report");
  const create = (button?.closest("form") ?? null) as HTMLFormElement | null;
  const follows = (a: Element | null, b: Element | null): boolean => a !== null && b !== null && (a.compareDocumentPosition(b) & doc.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  return {
    caption: text(caption),
    h1s: [...main.querySelectorAll("h1")].map(text),
    create,
    tabs: [...(nav?.querySelectorAll("li") ?? [])].map(text),
    current: text(nav?.querySelector("[aria-current=page]")),
    h2: text(h2),
    order: follows(caption, h1) && follows(h1, nav) && follows(nav, h2) && (button === undefined || (follows(h1, button) && follows(button, nav))),
  };
}

describe("RFR: every Reports tab has v9's head", () => {
  const holders: [string, () => Promise<Opened>, string, string, string][] = [
    ["Reports", () => canvas("priya"), "Reports built in this case", "Fenwick Moor throw-overs", FENWICK],
    ["Figures", () => golden("analyst", "/reports?case=case-wing"), "Figures", "Wing review", "case-wing"],
    ["Trends", () => trends("trend-official"), "Trends", "A synthetic case", "case-estuary"],
    ["Published", () => published("priya"), "Published", "Fenwick Moor throw-overs", FENWICK],
    ["Data feeds", () => golden("analyst", "/reports/data-feeds?case=case-wing"), "Data feeds", "Wing review", "case-wing"],
  ];
  for (const [tab, open, h2, caseName, caseId] of holders) {
    it(`RFR1, RFR2, RFR3 (${tab}): the case's name, the h1 Reports, Create a new report, the tabs, then "${h2}"`, async () => {
      const { main, csrf } = await open();
      const head = headOf(main);
      expect(head.h1s).toEqual(["Reports"]);
      expect(head.caption).toBe(caseName);
      expect(head.current).toBe(tab);
      expect(head.h2).toBe(h2);
      expect(head.order, "caption, h1 and Create, the tabs, the tab's h2, in that order").toBe(true);
      // RFR3: the existing create form of the Reports tab, posted with this session's token.
      expect(head.create, "Create a new report for one who may make a report").not.toBeNull();
      expect(head.create?.getAttribute("method")).toBe("post");
      expect(head.create?.getAttribute("action")).toBe(`/reports/canvas?case=${caseId}`);
      expect(head.create?.querySelector("input[name=action]")?.getAttribute("value")).toBe("create");
      expect(head.create?.querySelector("input[name=_csrf]")?.getAttribute("value")).toBe(csrf);
    });
  }

  const others: [string, string, () => Promise<Opened>, string][] = [
    ["Reports", "a Viewer of the case who holds both rights (vic)", () => canvas("vic"), "Reports built in this case"],
    ["Published", "an Editor without investigate (edna)", () => published("edna"), "Published"],
    ["Published", "a Reports viewer", () => published("reports"), "Published"],
    ["Figures", "a Reports viewer", () => golden("official-viewer", "/reports?case=case-wing"), "Figures"],
    ["Figures", "a data engineer (no record_assessment)", () => golden("data-engineer", "/reports?case=case-wing"), "Figures"],
    ["Data feeds", "a Reports viewer", () => golden("official-viewer", "/reports/data-feeds?case=case-wing"), "Data feeds"],
    ["Trends", "a Viewer of the case who holds both rights", () => trends("trend-viewer"), "Trends"],
  ];
  for (const [tab, who, open, h2] of others) {
    it(`RFR2 (${tab}): ${who} has the same head with no Create a new report`, async () => {
      const { main } = await open();
      const head = headOf(main);
      expect(head.h1s).toEqual(["Reports"]);
      expect(head.current).toBe(tab);
      expect(head.h2).toBe(h2);
      expect(head.create).toBeNull();
      expect(text(main)).not.toContain("Create a new report");
    });
  }

  it("RFR4: the tabs show by right as before: a Reports viewer gets Figures, Published and Data feeds; the analyst all five", async () => {
    expect(headOf((await golden("official-viewer", "/reports/data-feeds?case=case-wing")).main).tabs).toEqual(["Figures", "Published", "Data feeds"]);
    expect(headOf((await golden("analyst", "/reports/data-feeds?case=case-wing")).main).tabs).toEqual(["Reports", "Figures", "Trends", "Published", "Data feeds"]);
  });
});
