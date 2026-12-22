/**
 * The frame's three column widths (adviser hand-off 054 item 1, D-215; the frozen v9 prototype measured at 1440): every page's body stands
 * in one centred column, picked once by the page's type (`server/frameColumn.ts`'s `columnFor`, by its address), never per page view:
 *
 * | type     | v9 column                         | pages                                                                                  |
 * | narrow   | 840px, centred                    | New case                                                                               |
 * | standard | 1040px, centred                   | Home, Your cases, Account, Help, Admin and its sections, Case settings, Case history   |
 * | wide     | 1260px, centred                   | inside a case: search results, dossiers, documents, reports, submitted data, Ask       |
 * | full     | the window less the frame gutters | the canvases, and the pages with a menu at the page's edge (Load data, Rules and alerts) |
 *
 * Which test fails if it is broken (rule 12):
 *  - a page of the layout tracker's list with no type, or a type other than the hand-off's table's        -> FC1 (a page added to the
 *    tracker fails here until it is typed)
 *  - the frame drawing a page in a column other than the one the map picks (a page view's own width winning) -> FC2
 *  - the signed-out Welcome drawing the context row or its Search (v9's welcome has none)                     -> FC3
 * The measurements in a browser (h1 left and the column's width at 1024 and 1440) are `test/govuk/frame-columns.spec.ts`'s.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { columnFor } from "../../server/frameColumn.js";
import type { FrameColumn } from "../../server/frameColumn.js";
import { closeAll, openPage } from "./page.js";
import { trackerFile } from "./trackerFile.js";

const HERE = dirname(fileURLToPath(import.meta.url));

afterEach(closeAll);

/** The tracker's pages: id and path (`{id: …, …, path: "…", …}` one to a line). */
function trackerPages(): { id: string; path: string }[] {
  return [...readFileSync(trackerFile() as string, "utf8").matchAll(/^\s*- \{id: ([a-z0-9-]+),.*?\bpath: "([^"]+)"/gm)].map((m) => ({ id: m[1] as string, path: m[2] as string }));
}

/** The hand-off's table, page by page (v9's file in brackets where it decides). */
const EXPECTED: Record<string, FrameColumn> = {
  home: "standard", "cases-list": "standard", "new-case": "narrow", account: "standard", "error-not-found": "standard", "needs-you": "standard",
  search: "wide", help: "standard", "how-it-works": "standard", welcome: "standard", "sign-in-help": "standard",
  // Inside a case (v9 `ask`: the conversation in the 1260px column at h1 left 90).
  ask: "wide",
  "studio-model": "full", "studio-model-proposals": "full", "studio-sources": "full", "studio-connect": "full", "studio-cloud-storage": "full",
  "studio-pipelines": "full", "studio-screening-lists": "full", "studio-load-rules": "full", "studio-runs": "full", "studio-held-rows": "full",
  "studio-publish": "full", "studio-publish-export": "full", "studio-releases": "full", "studio-review-submitted": "full", "studio-provenance": "full",
  "case-settings": "standard", "case-history": "standard", boards: "full", documents: "wide", submitted: "wide", dossiers: "wide",
  rules: "full", "alert-queue": "full",
  "admin-home": "standard", "admin-people": "standard", "admin-maps": "standard", "admin-models": "standard", "admin-dashboards": "standard",
  "admin-markings": "standard", "admin-roles": "standard", "admin-system-map": "standard", "admin-api-reference": "standard", "admin-audit-ask": "standard",
  reports: "wide", "reports-published": "wide", "reports-trends": "wide", "reports-data-feeds": "wide",
  graph: "full", "graph-empty": "full", "graph-paths": "wide", "graph-patterns": "wide", "graph-connections": "wide",
  // v9's `person.html` draws the person in its 1040px `.wrap` (h1 left 200 at 1440), so standard, as v9 (the hand-off's table says 1260).
  person: "standard",
  map: "full", "map-near": "full", "map-provenance": "full", timeline: "full",
  // Hand-off 088 item 3: the canvas-report row's own address is the Reports tab's list (wide, a Reports tab); the report it follows to is
  // the canvas (full, FOLLOWED below).
  "canvas-report": "wide", "canvas-board": "full", "canvas-board-noscript": "full", "canvas-pipeline": "full", "canvas-dataset-map": "full", "canvas-saved-view": "full",
  "canvas-studio-verify": "full", "canvas-site-plans": "full", "canvas-rule-area": "full",
};

/** The pages a tracker row reaches by following a link from its path (`follow`), at their own addresses. */
const FOLLOWED: readonly [string, string, FrameColumn][] = [
  ["map-provenance", "/cases/map/provenance?case=c&graph=now&place=0", "wide"],
  ["canvas-report", "/reports/canvas?case=c&report=r", "full"],
  // Hand-off 088 item 3: the Reports tab, the case's list of reports, is a Reports tab like the others (v9 `reports.html`), not the canvas.
  ["reports-canvas-list", "/reports/canvas?case=c", "wide"],
  ["canvas-board", "/cases/boards?case=c&board=b", "full"],
  ["canvas-site-plans", "/cases/sites?case=c&site=s", "full"],
];

const split = (path: string): [string, Record<string, string>] => {
  const url = new URL(path.replace(/\{[a-z]+\}/g, "x"), "https://osprey.test");
  return [url.pathname, Object.fromEntries(url.searchParams)];
};

describe("the frame's column widths (adviser 054 item 1)", () => {
  it.skipIf(trackerFile() === null)("FC1: every page of the layout tracker's list has a type, the hand-off's table's", () => {
    const pages = trackerPages();
    expect(pages.length).toBeGreaterThanOrEqual(65);
    const got = Object.fromEntries(pages.map(({ id, path }) => [id, columnFor(...split(path))]));
    expect(got).toEqual(Object.fromEntries(pages.map(({ id }) => [id, EXPECTED[id] ?? "(untyped)"])));
    for (const [id, path, type] of FOLLOWED) expect(columnFor(...split(path)), `${id}: ${path}`).toBe(type);
  });

  const column = (html: string): string | null => {
    const d = new JSDOM(html, { url: "https://osprey.test/" }).window.document;
    const holder = d.querySelector("main")?.closest("[class*='app-col--']") ?? d.querySelector(".app-case-body[class*='app-col--']");
    return holder?.className.match(/app-col--([a-z]+)/)?.[1] ?? null;
  };

  it.each([
    ["/", "home", "standard"],
    ["/cases", "case-page", "standard"],
    ["/account", "account", "standard"],
    ["/admin?section=people&person=p-alex", "admin-people", "standard"],
    ["/cases?case=c-quay", "case-page", "standard"],
    ["/cases/search?case=c-quay&q=harbour", "search-results", "wide"],
    ["/reports?case=case-wing", "reports-figures", "wide"],
    ["/cases/graph?case=c-harbour", "graph", "full"],
    ["/rules?case=case-b9", "b9-rules", "full"],
  ] as const)("FC2: %s is drawn in the map's column (%s: %s)", async (path, rec, type) => {
    const page = await openPage(path, { recording: rec });
    expect(page.status).toBe(200);
    expect(column(page.html)).toBe(type);
  });

  it("FC3: signed out, the Welcome is v9's signed-out frame: no context row and no Search; Sign-in help the same", async () => {
    // A fresh app's own request carries no session cookie: signed out.
    const opened = await openPage("/about", { recording: "home" });
    for (const path of ["/welcome", "/sign-in-help"]) {
      const res = await request(opened.app).get(path);
      expect(res.status, path).toBe(200);
      const d = new JSDOM(res.text, { url: "https://osprey.test/" }).window.document;
      expect(d.querySelector(".app-context-bar"), `${path}: the context row`).toBeNull();
      expect(d.querySelector("input[name=q]"), `${path}: a search box`).toBeNull();
      expect(column(res.text), path).toBe("standard");
    }
  });
});
