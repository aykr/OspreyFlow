/**
 * The tables of Cases, Dossiers, Boards, Documents, Load data and Rules and alerts on the column-width pattern (hand-off cols_move,
 * D-239; the owner: every table resizes in 0.7.6). Seat 1's list (`cols_move_seat2.txt`) names the templates: each draws every table, by
 * the `table` atom or by hand, inside `listTableFrame`, so the pattern's resize handles, its Reset and its scroll region reach it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a table on one of these pages drawn outside `listTableFrame`        -> CM2a
 *  - the check passing on a template with a table outside the frame      -> CM2b (red on planted source)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { tablesOutsideTheFrame } from "./cols-move-seat3.test.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The templates on seat 1's list for the cases, dossiers, boards, documents, Load data and Rules and alerts pages. */
const TEMPLATES = [
  "tree-govuk/case-documents.njk",
  "tree-govuk/studio/source-leaf.njk",
  "tree-govuk/studio/pipeline-suggestion.njk",
  "views/alert-monitoring.njk",
  "views/boards/board.njk",
  "views/boards/list.njk",
  "views/case-history-part.njk",
  "views/cases.njk",
  "views/document-findings.njk",
  "views/document.njk",
  "views/dossiers.njk",
  "views/studio/preview-rows.njk",
  "views/studio/provenance.njk",
  "views/studio/step-preview.njk",
];

describe("the cases, dossiers, boards, documents, Load data and Rules tables sit in the list frame (D-239)", () => {
  it("CM2a: no listed template draws a table outside listTableFrame", () => {
    expect(TEMPLATES.filter((t) => tablesOutsideTheFrame(readFileSync(join(PAGES, t), "utf8")) !== 0)).toEqual([]);
  });

  it("CM2b: the check finds a table outside the frame, and takes one inside it", () => {
    expect(tablesOutsideTheFrame("<div id=\"x\">{{ table({ head: h, rows: r }) }}</div>")).toBe(1);
    expect(tablesOutsideTheFrame('<table class="govuk-table pipeline-suggestion__table"></table>')).toBe(1);
    expect(tablesOutsideTheFrame("<div>{% call listTableFrame() %}{{ table({ head: h }) }}{% endcall %}</div>")).toBe(0);
  });
});
