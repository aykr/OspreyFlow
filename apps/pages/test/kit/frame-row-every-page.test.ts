/**
 * The frame's row under the navigation on every page of the layout tracker's list (0.7.6, adviser hand-off 047 item 2: "every page in the
 * tracker's list renders the frame's context row once (search box, Search, Ask AI) and no page draws a second"). The row is drawn by the
 * one shared frame (`packages/themes/govuk/frame.njk`, `views/context-bar.njk`, `views/frame-search.njk`, `views/case-bar.njk`), so the
 * fix and its check are made once, never per page.
 *
 * Two halves, because the kit holds recordings for some of the tracker's pages and not all:
 *  - **rendered**: each tracker page the kit can serve from a recording is served, with the preview deployment's frame, and holds exactly
 *    one row, exactly one search landmark (the row's: its box and its Search), and Ask AI only in the row, once on a case's page whose
 *    reader may ask (none outside a case: the Ask page needs a case, `server/ask.ts`; adviser 047 item 4 is reported, not built);
 *    **Home is the one stated exception** (the frozen v9 prototype's search-first Home, adviser 045 item 3): its one search landmark is
 *    the same frame search (`views/frame-search.njk`, the same GET to the case list with the same words box), drawn large in the page
 *    under its heading, and the row holds none, as v9 draws Home's row ("Where you are: Home" alone). Still one search, never two;
 *  - **templates**: no template outside the frame's own draws a search landmark, the shared Search and Ask part, or an Ask AI button,
 *    so no page the kit cannot serve draws a second (the canvases' own "Find on the graph", `canvasFind`, is a find on a canvas, a
 *    pattern of its own, and is named).
 * Every tracker page is in one half or the other, so a page added to the tracker fails here until it is placed (rule 12).
 *
 * Which test fails if the invariant is broken:
 *  - a tracker page with no row, two rows, a second search box or Search, or Ask AI outside the row           -> FR1
 *  - a template outside the frame drawing a search form, the shared part or an Ask AI button                    -> FR2
 *  - a tracker page in neither half                                                                             -> FR3
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "./page.js";
import { trackerFile } from "./trackerFile.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES_DIR = join(HERE, "..", "..");
const PREVIEW = { phase: "beta" as const, organisation: "Preview organisation", serviceName: "OspreyFlow preview", bannerText: "Preview: synthetic data only" };

afterEach(closeAll);

/** The tracker's page ids, read from its list (`{id: …, …}` one to a line). */
function trackerIds(): string[] {
  return [...readFileSync(trackerFile() as string, "utf8").matchAll(/^\s*- \{id: ([a-z0-9-]+),/gm)].map((m) => m[1] as string);
}

/** The tracker's pages the kit serves from a recording: `[path, recording, status, Ask AI links expected in the row, where the one search
 * is]`: the row's on every page but Home, whose one search is the page's own (v9; the frame's search, drawn in `<main>`). */
type SearchIn = "row" | "main";
const RENDERED: Record<string, readonly [string, string, number, number, SearchIn?]> = {
  home: ["/", "home", 200, 0, "main"],
  "cases-list": ["/cases", "batch8-cases-list", 200, 0],
  "new-case": ["/cases", "batch8-cases-list", 200, 0],
  // Hand-off 053 (D-218): outside a case a holder of ask_model meets "Ask AI" (the help's) beside the row's Search; the account reader holds it.
  account: ["/account", "account", 200, 1],
  search: ["/cases/search?case=c-quay&q=harbour", "search-results", 200, 1],
  ask: ["/cases/ask?case=c-harbour", "ask-editor", 200, 1],
  "case-settings": ["/cases?case=c-quay", "case-page", 200, 1],
  boards: ["/cases/boards?case=c-quay", "batch8-boards", 200, 1],
  "canvas-board": ["/cases/boards?case=c-quay", "batch8-boards", 200, 1],
  "canvas-board-noscript": ["/cases/boards?case=c-quay", "batch8-boards", 200, 1], // the same page, drawn with scripts off
  rules: ["/rules?case=case-b9", "b9-rules", 200, 1],
  "canvas-rule-area": ["/rules?case=case-b9", "b9-rules", 200, 1],
  "alert-queue": ["/alert-queue?case=case-b4", "b4-queue-one-alert", 200, 1],
  "admin-home": ["/admin", "admin-index", 200, 0],
  "admin-people": ["/admin?section=people&person=p-alex", "admin-people", 200, 0],
  // The Figures reader holds read_reports and not investigate: no Ask AI (R121).
  reports: ["/reports?case=case-wing", "reports-figures", 200, 0],
  graph: ["/cases/graph?case=c-harbour", "graph", 200, 1],
  map: ["/cases/map?case=c-quay&graph=now", "batch8-case-map", 200, 1],
  timeline: ["/cases/timeline?case=c-quay", "timeline-days", 200, 1],
  "canvas-site-plans": ["/cases/sites?case=c-harbour", "sites-list", 200, 1],
};

/** The tracker's pages the kit holds no recording for (the Load data pages are Studio servers of their own, walked by their specs), and the
 * signed-out pages, which draw no row (the signed-out frame: `frame.njk`): held by the template half. */
const TEMPLATES_ONLY = new Set([
  "error-not-found", "needs-you", "help", "how-it-works", "welcome", "sign-in-help",
  "studio-model", "studio-model-proposals", "studio-sources", "studio-connect", "studio-cloud-storage", "studio-pipelines",
  "studio-screening-lists", "studio-load-rules", "studio-runs", "studio-held-rows", "studio-publish", "studio-publish-export", "studio-releases",
  "studio-review-submitted", "studio-provenance", "case-history", "documents", "submitted", "dossiers", "admin-maps", "admin-models",
  "admin-dashboards", "admin-markings", "reports-published", "reports-trends", "reports-data-feeds", "graph-empty", "graph-paths",
  "graph-patterns", "graph-connections", "person", "map-near", "map-provenance", "canvas-report", "canvas-pipeline", "canvas-dataset-map",
  "canvas-saved-view", "canvas-studio-verify",
  // Admin pages added to the tracker after the frame (API-1, Admin › Audit › Ask): drawn inside the frame, held by FR2.
  "admin-api-reference", "admin-audit-ask",
  // Admin › System map's explorer (WM-1b; the tracker row of hand-off 082): drawn inside the frame, held by FR2.
  "admin-system-map",
  // Admin › Roles and rights (the tracker row of 093, p78): drawn inside the frame, held by FR2.
  "admin-roles",
]);

const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("the frame's row under the navigation, once on every tracker page (adviser 047)", () => {
  it.skipIf(trackerFile() === null)("FR3: every page of the tracker's list is held by one half or the other", () => {
    const ids = trackerIds();
    expect(ids.length).toBeGreaterThan(50);
    expect(ids.filter((id) => !(id in RENDERED) && !TEMPLATES_ONLY.has(id))).toEqual([]);
    expect(Object.keys(RENDERED).filter((id) => TEMPLATES_ONLY.has(id))).toEqual([]);
  });

  it.each(Object.entries(RENDERED))("FR1: %s holds the frame's row once: one search box and Search, in it (Home: in its main, the row holding none); Ask AI only in it", async (id, [path, rec, status, asks, searchIn = "row"]) => {
    const page = await openPage(path, { recording: rec, app: { frame: PREVIEW } });
    expect(page.status, id).toBe(status);
    const d = new JSDOM(page.html, { url: "https://pages.test/" }).window.document;
    const rows = d.querySelectorAll(".app-context-bar");
    expect(rows.length, id).toBe(1);
    const row = rows[0] as Element;
    const searches = Array.from(d.querySelectorAll("[role=search], search"));
    expect(searches.length, `${id}: search landmarks`).toBe(1);
    const form = searches[0] as Element;
    // Always the frame's own search (`data-frame-search`), never a page's copy.
    expect(form.hasAttribute("data-frame-search"), `${id}: the frame's search`).toBe(true);
    if (searchIn === "row") expect(row.contains(form), `${id}: the search is the row's`).toBe(true);
    else {
      expect(row.contains(form), `${id}: the row holds no search`).toBe(false);
      expect(d.querySelector("main")?.contains(form), `${id}: the search is the page's`).toBe(true);
    }
    expect(form.querySelectorAll("input[name=q]:not([type=hidden])").length, id).toBe(1);
    expect(Array.from(form.querySelectorAll("button")).filter((b) => words(b) === "Search").length, id).toBe(1);
    // Ask AI: the AI-marked button-styled link, only in the row (the graph's open Ask panel is the panel, headed, not a button).
    const askLinks = Array.from(d.querySelectorAll("a")).filter((a) => /^AI Ask AI/.test(words(a)));
    expect(askLinks.filter((a) => !row.contains(a)).map(words), `${id}: Ask AI outside the row`).toEqual([]);
    expect(askLinks.length, `${id}: Ask AI in the row`).toBe(asks);
    // Nothing of it in the service navigation row (v9).
    expect(d.querySelector(".govuk-service-navigation input:not([type=hidden]), .govuk-service-navigation [role=search]"), id).toBeNull();
  });

  it("FR2: no template outside the frame's own draws a search form, the shared Search and Ask part, or an Ask AI button", () => {
    const FRAME_OWN = new Set(["views/context-bar.njk", "views/frame-search.njk", "views/case-bar.njk"]);
    const found: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name.endsWith(".njk")) {
          const at = relative(PAGES_DIR, full);
          if (FRAME_OWN.has(at)) continue;
          const text = readFileSync(full, "utf8").replace(/\{#[\s\S]*?#\}/g, "");
          if (/role="search"/.test(text)) found.push(`${at}: a search landmark`);
          if (/searchAskBar\(/.test(text)) found.push(`${at}: the shared Search and Ask part`);
          if (/barSearch\(/.test(text)) found.push(`${at}: the frame's search box`);
          if (/aiMark\(\s*\{[^}]*href/.test(text)) found.push(`${at}: an Ask AI button`);
        }
      }
    };
    walk(join(PAGES_DIR, "views"));
    walk(join(PAGES_DIR, "tree-govuk"));
    expect(found).toEqual([]);
  });
});
