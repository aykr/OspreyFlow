/**
 * uxf 024 item 2 (runner adv7): an intro paragraph followed directly by a table's caption had 0px between them, on p17, p33, p68, p73 and p78. The theme's
 * rhythm covered a paragraph before a heading but not before a table (whose caption is its first line). One rule, in the frame's CSS: a table that follows
 * a paragraph or a list stands 20px below it, on every page.
 *
 * jsdom applies the cascade, so the rule is checked on real markup (the computed margin), red against a stylesheet without it (rule 15); the picture is the runner's.
 *  - a table after a paragraph, a list or a definition list gets 20px                                  -> TC1
 *  - a table that opens the page, or follows a heading, is left alone                                  -> TC2
 *  - the same markup on a stylesheet without the rule                                                  -> TC3
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const PLAIN_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const TABLE = '<table class="govuk-table"><caption class="govuk-table__caption">Cases</caption><thead><tr><th>A</th></tr></thead><tbody><tr><td>x</td></tr></tbody></table>';

/** The computed top margin of the page's one table, in `main`, under a stylesheet. */
export function tableMarginTop(before: string, css: string, inRegion = false): string {
  const drawn = inRegion ? '<div class="app-table-region">' + TABLE + "</div>" : TABLE;
  const dom = new JSDOM('<!doctype html><html class="govuk-template"><head><style>' + css + "</style></head><body><main>" + before + drawn + "</main></body></html>");
  const box = dom.window.document.querySelector(inRegion ? ".app-table-region" : "table") as Element;
  return dom.window.getComputedStyle(box).marginTop;
}

describe("the gap between an intro and a table's caption (uxf 024)", () => {
  it("TC1: a table after a paragraph, a list or a definition list stands 20px below it", () => {
    for (const before of ["<p>Intro</p>", "<ul><li>a</li></ul>", "<ol><li>a</li></ol>", "<dl><dt>a</dt><dd>b</dd></dl>", '<p class="govuk-body">Intro</p>']) {
      expect(tableMarginTop(before, PLAIN_CSS), before).toBe("20px");
    }
  });

  it("TC1b (uxf 027): the atom table component draws its table in a scroll region, and the region stands 20px below the paragraph just the same", () => {
    expect(tableMarginTop("<p>Intro</p>", PLAIN_CSS, true)).toBe("20px");
    expect(tableMarginTop("<p>Intro</p>", PLAIN_CSS.replace(/, \.app-table-region\)/, ")"), true)).not.toBe("20px");
  });

  it("TC2: a table that opens the page, or follows a heading, is left alone", () => {
    expect(tableMarginTop("", PLAIN_CSS)).not.toBe("20px");
    expect(tableMarginTop("<h2>Cases</h2>", PLAIN_CSS)).not.toBe("20px");
  });

  it("TC3: the same markup on a stylesheet without the rule has no gap: the gap is the theme's doing", () => {
    expect(tableMarginTop("<p>Intro</p>", "")).not.toBe("20px");
    expect(tableMarginTop("<p>Intro</p>", PLAIN_CSS.replace(/table\.govuk-table/g, "table.nothing"))).not.toBe("20px");
  });
});
