/**
 * The case header and tabs, one pattern for every case page (UX foundations, pattern 3; uxf 004; the full comparison report of 13 December 2026:
 * the Reports pages had no case header or tabs, so a person lost their place in the case). The drawing is the pack's `ui/caseHeaderTabs.njk`;
 * which pages carry it, and which tab is current, is `server/caseBar.ts` and `server/caseTabs.ts`.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a Reports page, or Connection strength, of a chosen case drawn without the case's name and tabs     -> CT1
 *  - the Reports tab not marked on a Reports page (and the Reports page's own places lost)               -> CT1, CT2
 *  - the tabs drawn on a page that is no case's (the cases' list, or Reports with no case chosen)         -> CT3
 *  - the tab check passing on a row that has no current tab                                               -> CT4 (red on planted rows)
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { caseTabsFor } from "../../server/caseTabs.js";
import { closeAll, openPage } from "../kit/page.js";

afterEach(closeAll);

const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The tab row's current entries, as words (`strong[aria-current]` said and not linked, or a link marked `aria-current`). */
export function currentTabs(d: Document): string[] {
  return Array.from(d.querySelectorAll(".app-case-tabs [aria-current]")).map((e) => words(e));
}

const SERVED = new Set(["/cases/graph", "/cases/map", "/cases/timeline", "/cases/boards", "/cases/submitted", "/cases/dossiers", "/reports", "/reports/canvas", "/cases/explore"]);

describe("the case header and tabs on every case page", () => {
  it("CT1: a Reports page of a chosen case draws the case's tabs, Reports marked", async () => {
    const page = await openPage("/reports/trends?case=case-estuary", { recording: "reports-trends" });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    expect(d.querySelector(".app-case-header")).not.toBeNull();
    expect(words(d.querySelector(".app-case-tabs"))).toContain("Graph");
    expect(currentTabs(d)).toContain("Reports");
  });

  it("CT2: the Reports page keeps its own places under the case's tabs (Trends current)", async () => {
    const page = await openPage("/reports/trends?case=case-estuary", { recording: "reports-trends" });
    expect(page.html).toMatch(/<nav class="app-sub-tabs" aria-label="Reports">[\s\S]*<strong aria-current="page">Trends<\/strong>[\s\S]*<\/nav>/);
  });

  it("CT3: with no case chosen there is no case header", async () => {
    const page = await openPage("/reports", { recording: "reports-figures" });
    expect(doc(page.html).querySelector(".app-case-header")).toBeNull();
  });

  it("CT4: caseTabsFor marks Reports on every Reports page and Dossiers on its own, and the check is red on a row with none", () => {
    for (const path of ["/reports", "/reports/canvas", "/reports/trends", "/reports/data-feeds", "/reports/published"]) {
      const t = caseTabsFor(path, "c1", SERVED);
      expect(t.links.filter((l) => l.text === "Reports").some((l) => l.current === true || l.here === true), path).toBe(true);
    }
    expect(caseTabsFor("/cases/dossiers", "c1", SERVED).links.find((l) => l.text === "Dossiers")?.current).toBe(true);
    expect(caseTabsFor("/cases/graph", "c1", SERVED).links.some((l) => l.current === true || l.here === true)).toBe(false);
    expect(currentTabs(doc('<nav class="app-case-tabs"><ul><li><a href="/x">Graph</a></li></ul></nav>'))).toEqual([]);
    expect(currentTabs(doc('<nav class="app-case-tabs"><ul><li><strong aria-current="page">Reports</strong></li></ul></nav>'))).toEqual(["Reports"]);
  });
});
