/**
 * izi 039: the Case tab's "here" has to survive the rights filter. `caseTabsForRights` (`places.ts` runs every case page's tabs through it) built a
 * fresh object of views, links and more and so dropped `caseHere`, which `caseTabsFor` and a page's own `caseHere: true` had set: Case history, Ask
 * and the Query builder never marked Case on a real page, though the pattern's own tests (which skip the rights filter) passed.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the rights filter dropping `caseHere`                                                         -> CHR1
 *  - the real pages marking Case: Query builder, Find paths, Connections, Ownership                -> CHP1 to CHP4 (patterns, paths, connections, ownership-ux)
 */
import { describe, expect, it } from "vitest";

import { caseTabsFor, caseTabsForRights, withCaseHere } from "../../server/caseTabs.js";

const SERVED = new Set(["/cases/graph", "/cases/history", "/cases/assessment", "/cases/documents", "/cases/sites", "/cases/explore", "/cases/graph/add"]);

describe("the Case tab's here survives the rights filter (izi 039)", () => {
  it("CHR1: a page's caseHere, and a path the frame lists (Case history, Ask), are kept after caseTabsForRights, for a reader with rights and one with none read", () => {
    const rights = new Set(["investigate"]);
    expect(caseTabsForRights(withCaseHere(caseTabsFor("/cases/patterns", "c1", SERVED), true), rights).caseHere).toBe(true);
    expect(caseTabsForRights(caseTabsFor("/cases/case-history", "c1", SERVED), rights).caseHere).toBe(true);
    expect(caseTabsForRights(caseTabsFor("/cases/case-history", "c1", SERVED), null).caseHere).toBe(true);
    // 0.7.6 P1 (item 7.7): Ask is no longer one of the frame's list: no tab is current there, with rights read or not.
    expect(caseTabsForRights(caseTabsFor("/cases/ask", "c1", SERVED), null).caseHere).toBeFalsy();
    // A page that says nothing still does not mark Case.
    expect(caseTabsForRights(caseTabsFor("/cases/graph", "c1", SERVED), rights).caseHere).toBeFalsy();
  });
});
