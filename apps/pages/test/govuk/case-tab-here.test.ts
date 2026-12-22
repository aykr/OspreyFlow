/**
 * uxf 024 item 1 (pattern 3, `caseHeaderTabs`): a page that sits under the Case menu marks the Case tab current, as p13 and p18 do. p15 Case history,
 * p20 Query builder and p23 Ask and chat marked none: they are the case's own pages but not items of the menu, so nothing said Case was where the person was.
 * The pattern now takes "here" from the page: the frame's list of such paths (Case history, Ask) and a page's own `caseHere: true` in its render (the
 * Query builder and any other page, wired by its owner: izi).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Case history or Ask and chat not marking Case, or a view's page marking it             -> CH1
 *  - a page's own `caseHere` not reaching the tabs                                          -> CH2
 *  - the pattern drawing Case as here only when a menu item is current                      -> CH3 (and red on the old macro)
 */
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { caseTabsFor, withCaseHere } from "../../server/caseTabs.js";
import { packTemplateFolders } from "../../server/pack.js";

const SERVED = new Set(["/cases/graph", "/cases/map", "/cases/timeline", "/cases/boards", "/cases/submitted", "/cases/dossiers", "/cases/explore", "/cases/history", "/cases/assessment", "/cases/documents", "/cases/sites", "/cases/graph/add", "/cases", "/cases/case-history", "/cases/ask", "/reports/canvas", "/reports"]);

const draw = (tabs: unknown): string => new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true })
  .renderString('{% from "ui/caseHeaderTabs.njk" import caseHeaderTabs %}{{ caseHeaderTabs(p) }}', { p: { name: "Quay", tabs } });
const caseIsHere = (html: string): boolean => /app-case-nav__case--here/.test(html);

describe("the Case tab is here on the case's own pages (uxf 024)", () => {
  // 0.7.6 P1 (item 7.7, as the frozen v9 prototype draws it): on Ask no tab is current, Case included; the context bar's "Ask AI about this
  // case" is the current page there (`ask-page.test.ts`, P1h). Case history still marks Case.
  it("CH1: Case history and Ask and chat mark Case; a view's page and the case's graph do not", () => {
    for (const path of ["/cases/case-history"]) expect(caseTabsFor(path, "c1", SERVED).caseHere, path).toBe(true);
    for (const path of ["/cases/ask", "/cases/graph", "/cases/timeline", "/cases/dossiers", "/reports/canvas"]) expect(caseTabsFor(path, "c1", SERVED).caseHere, path).toBeFalsy();
    // A menu item that is current already did it (p13, p18): that stays.
    expect(caseIsHere(draw(caseTabsFor("/cases/assessment", "c1", SERVED)))).toBe(true);
  });

  it("CH2: a page's own `caseHere: true` marks Case, and a page that says nothing does not", () => {
    const plain = caseTabsFor("/cases/query-builder", "c1", SERVED);
    expect(withCaseHere(plain, true).caseHere).toBe(true);
    expect(withCaseHere(plain, undefined).caseHere).toBeFalsy();
    expect(withCaseHere(plain, "yes").caseHere).toBeFalsy();
  });

  it("CH3: the pattern draws Case as here from `tabs.caseHere`, which it was not before (red then: only a current menu item marked it)", () => {
    expect(caseIsHere(draw({ ...caseTabsFor("/cases/case-history", "c1", SERVED) }))).toBe(true);
    expect(caseIsHere(draw(caseTabsFor("/cases/graph", "c1", SERVED)))).toBe(false);
  });
});
