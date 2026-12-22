/**
 * uxf 024 item 3 (runner adv7; p17, p33, p43): on a page shorter than the window the footer ended mid-window, with the pale page colour beneath it. The frame
 * keeps the footer at the window's foot: the body is a grid at least as tall as the window, its one flexible row holds the main landmark's wrapper, and the
 * footer is the row under it. Written once for every page.
 *
 * jsdom has no layout, so this guards the rules and is red on a stylesheet without them (rule 15); the real measurement is `keyboard/footer-foot.spec.ts`
 * (a browser: the footer's bottom at the window's foot on a short page, no overlap on a tall one, the width container unchanged), which the runner runs.
 *  - the body is a grid, at least the window tall, with one 1fr row for the main wrapper before the footer's own     -> FF1
 *  - the main wrapper (a bare `main` or the div that holds it) and the footer are placed in those rows               -> FF2
 *  - each check red on a stylesheet that lacks its rule                                                            -> FF3
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PLAIN_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

export function footerRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["a body that is a grid at least the window tall", /\.govuk-template__body\s*\{[^}]*display:\s*grid[^}]*min-height:\s*100(?:d)?vh/],
    ["a flexible row for the main wrapper, then the footer's", /\.govuk-template__body\s*\{[^}]*grid-template-rows:\s*repeat\(\d+,\s*auto\)\s*1fr\s*auto/],
    ["the main wrapper placed in the flexible row", /\.govuk-template__body\s*>\s*:has\(>\s*main\)[^{]*\{[^}]*grid-row:\s*\d+/],
    // Adviser 054: the frame's own columns (`.app-col`) compute their margins; a bare GOV.UK container keeps its 960px.
    ["the width container keeps its 960px, centred, as a grid item (its auto margins would shrink it to its content)", /@media\s*\(min-width:\s*1020px\)\s*\{[^}]*\.govuk-template__body\s*>\s*\.govuk-width-container:not\(\.app-width-container--full\)(?::not\(\.app-(?:width-container--left|col)\))?\s*\{[^}]*width:\s*960px/],
    ["the footer placed in the last row", /\.govuk-template__body\s*>\s*footer\s*\{[^}]*grid-row:\s*\d+/],
  ];
  return need.filter(([, re]) => !re.test(css)).map(([name]) => name);
}

/** The rows the rules use: the footer's row is the one after the main wrapper's, and the flexible row is the one after the `repeat(n, auto)` ones. */
export function rowsAgree(css: string): boolean {
  const n = Number(/grid-template-rows:\s*repeat\((\d+),\s*auto\)\s*1fr\s*auto/.exec(css)?.[1]);
  const main = Number(/\.govuk-template__body\s*>\s*:has\(>\s*main\)[^{]*\{[^}]*grid-row:\s*(\d+)/.exec(css)?.[1]);
  const foot = Number(/\.govuk-template__body\s*>\s*footer\s*\{[^}]*grid-row:\s*(\d+)/.exec(css)?.[1]);
  return Number.isInteger(n) && main === n + 1 && foot === n + 2;
}

describe("the footer at the window's foot on a short page (uxf 024)", () => {
  it("FF1: the body is a grid at least the window tall with one flexible row before the footer's", () => {
    expect(footerRulesMissing(PLAIN_CSS)).toEqual([]);
  });

  it("FF2: the main wrapper and the footer are placed in the flexible row and the one after it", () => {
    expect(rowsAgree(PLAIN_CSS)).toBe(true);
  });

  it("FF3: red on a stylesheet without the rules, and on rows that do not agree (planted)", () => {
    expect(footerRulesMissing("")).toHaveLength(5);
    expect(footerRulesMissing(PLAIN_CSS.replace("min-height: 100vh", "min-height: 0"))).toHaveLength(1);
    expect(rowsAgree(PLAIN_CSS.replace(/(:has\(> main\)[^{]*\{[^}]*grid-row:\s*)\d+/, "$11"))).toBe(false);
  });
});
