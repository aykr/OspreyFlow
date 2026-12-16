/**
 * izi 063 item 2: a tab is current on Search (p24) and Connection strength (p37): the Case tab is marked, as on Case history and Ask.
 * Which test fails if it is broken (rule 12): Search or Connection strength offered no marked tab -> CD1 (Connection strength's own page
 * is CT1 in connection-strength.test.ts).
 */
import { describe, expect, it } from "vitest";

import { caseTabsFor } from "../../server/caseTabs.js";

const SERVED = new Set(["/cases/graph", "/cases/map", "/cases/timeline", "/cases/boards", "/cases/submitted", "/cases/explore", "/cases/search", "/connection-strength"]);

describe("the case's tabs on pages that were marked on none (izi 063)", () => {
  it.each(["/cases/search", "/connection-strength"])("CD1: %s marks the Case tab", (path) => {
    expect(caseTabsFor(path, "c1", SERVED).caseHere).toBe(true);
  });
  it("CD1b: a page of no such kind does not", () => {
    expect(caseTabsFor("/cases/graph", "c1", SERVED).caseHere).toBeUndefined();
  });
});
