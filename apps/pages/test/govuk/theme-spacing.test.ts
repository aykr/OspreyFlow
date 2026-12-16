/**
 * The spacing under an intro line, once in the theme (uxf 009; the Cowork builder's pictures of 14 December 2026: Case history, Submitted data's
 * filter tabs and the Admin lists had captions and headings tight under the paragraph). The rules are in `packages/themes/govuk/plain.css`.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the theme without the rule for a heading, a caption, a table frame or a row of tabs after a paragraph   -> TS1
 *  - the check passing on a stylesheet that lacks them                                                       -> TS2 (red on planted CSS)
 *  - a page template setting its own margin-top on a heading to get the gap (a page building its own)        -> TS3 (scan, red on planted markup)
 *  - the rule not reaching real markup (the selector wrong, or not matching a caption or frame)              -> TS4 (computed style on real markup)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

export function spacingRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["a heading or caption after a paragraph", /:is\(p, ul, ol, dl\) \+ :is\(\.govuk-heading-s, \.govuk-heading-m, \.govuk-heading-l, \.govuk-table__caption\)\s*\{[^}]*margin-top:\s*30px/],
    ["a captioned table frame after a paragraph", /\+ \.app-list-table:has\(> \.govuk-table > \.govuk-table__caption\)\s*\{[^}]*margin-top:\s*30px/],
    ["a bare table frame or tabs after a paragraph", /:is\(p, ul, ol, dl\) \+ :is\(\.app-list-table, \.app-sub-tabs\)\s*\{[^}]*margin-top:\s*20px/],
  ];
  return need.filter(([, re]) => !re.test(css)).map(([name]) => name);
}

/** A page template giving a heading its own top margin (utility class or inline style) where the theme owns the gap. */
export function ownHeadingGap(source: string): string[] {
  return source.split("\n").filter((line) => /<h[23][^>]*(govuk-!-margin-top-\d|style="[^"]*margin-top)/.test(line)).map((line) => line.trim().slice(0, 110));
}

function njkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? njkFiles(path) : path.endsWith(".njk") ? [path] : [];
  });
}

/** The margin-top the stylesheet gives an element in a page of real markup (jsdom applies the cascade, not layout). */
function marginTopOf(html: string, selector: string, css: string): string {
  const dom = new JSDOM(`<html class="govuk-template"><head><style>${css}</style></head><body><main>${html}</main></body></html>`);
  const el = dom.window.document.querySelector(selector);
  return el === null ? "no element" : dom.window.getComputedStyle(el).marginTop;
}

describe("the spacing under an intro line", () => {
  it("TS1: the theme holds the rules", () => {
    expect(spacingRulesMissing(PLAIN_CSS)).toEqual([]);
  });

  it("TS2: the check is red on planted stylesheets", () => {
    expect(spacingRulesMissing("")).toHaveLength(3);
    expect(spacingRulesMissing(".govuk-template main :is(p, ul, ol, dl) + :is(.app-list-table, .app-sub-tabs) { margin-top: 20px; }")).toEqual(["a heading or caption after a paragraph", "a captioned table frame after a paragraph"]);
  });

  it("TS3: no page template gives a heading a top margin of its own; the scan is red on planted markup", () => {
    const files = [...njkFiles(join(PAGES, "tree-govuk")), ...njkFiles(join(PAGES, "views"))];
    const found = files.flatMap((file) => ownHeadingGap(readFileSync(file, "utf8")).map((line) => `${file.replace(PAGES, "")}: ${line}`));
    expect(found).toEqual([]);
    expect(ownHeadingGap('<h2 class="govuk-heading-m govuk-!-margin-top-6">x</h2>')).toHaveLength(1);
    expect(ownHeadingGap('<h2 class="govuk-heading-m">x</h2>')).toHaveLength(0);
  });

  it("TS4: on real markup a heading after a paragraph gets 30px, tabs and a bare frame 20px, and a heading after nothing none", () => {
    expect(marginTopOf('<p>Intro</p><h2 class="govuk-heading-m">Items</h2>', "h2", PLAIN_CSS)).toBe("30px");
    expect(marginTopOf('<p>Intro</p><nav class="app-sub-tabs">t</nav>', "nav", PLAIN_CSS)).toBe("20px");
    expect(marginTopOf('<p>Intro</p><div class="app-list-table"><table class="govuk-table"><tbody><tr><td>a</td></tr></tbody></table></div>', ".app-list-table", PLAIN_CSS)).toBe("20px");
    expect(marginTopOf('<h2 class="govuk-heading-m">Items</h2>', "h2", PLAIN_CSS)).not.toBe("30px");
    // The same markup against a stylesheet without the rules is red: the gap is the theme's doing.
    expect(marginTopOf('<p>Intro</p><h2 class="govuk-heading-m">Items</h2>', "h2", "")).not.toBe("30px");
  });
});
