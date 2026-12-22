/**
 * 048, p02 Home: even cards (the owner, 10:30). Every row of the card grid is one height, and a card's way on stays at its foot. The
 * library's `tiles` macro and its CSS (`packages/themes/govuk/plain.css`), so every page that draws the card grid (Home, Welcome, Admin
 * maps) has it. Layout is the browser's; this reads the rules and the markup the rules hang on (the computed heights at 1024 and 1440 are a browser's, which cannot run in this build's environment: checked by the owner
 * on Home)
 *
 * Which test fails if it is broken (rule 12):
 *  - a row's cards not stretched to one height (the grid not `align-items: stretch`)                          -> EC1
 *  - a card not a column with its way on pinned to the foot (the first of how/guide `margin-top: auto`)       -> EC2
 *  - a long card text or lead not held to three lines, or clamped by cutting the text from the page           -> EC3
 *  - the card's padding or heading size moved off v9's Home                                                   -> EC4
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

const themes = join(import.meta.dirname, "..", "..", "..", "..", "packages", "themes", "govuk");
const css = readFileSync(join(themes, "plain.css"), "utf8");
const rule = (selector: string): string => css.split("\n").find((l) => l.startsWith(`${selector} {`)) ?? "";
const html = (items: object[]): string => {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(join(themes, "ui")), { autoescape: true });
  return env.renderString(`{% from "tiles.njk" import tiles %}{{ tiles(p) }}`, { p: { items, columns: "quarters" } });
};

describe("even cards (048)", () => {
  it("EC1: the grid stretches each row's cards to one height", () => {
    expect(rule(".app-tiles")).toContain("align-items: stretch");
  });
  it("EC2: a card is a column and its way on is pinned to the foot", () => {
    expect(rule(".app-tile")).toContain("display: flex");
    expect(rule(".app-tile > section")).toMatch(/flex-direction: column/);
    expect(rule(".app-tile > section")).toMatch(/flex: 1/);
    expect(rule(".app-tile__pin")).toContain("margin-top: auto");
    const one = html([{ title: "A", href: "/a", how: { text: "How", href: "/h" }, guide: { text: "Guide", href: "/g" } }]);
    expect(one.match(/app-tile__pin/g)).toHaveLength(1);
    expect(one.indexOf("app-tile__pin")).toBeLessThan(one.indexOf("Guide"));
    const guideOnly = html([{ title: "A", href: "/a", guide: { text: "Guide", href: "/g" } }]);
    expect(guideOnly.match(/app-tile__pin/g)).toHaveLength(1);
  });
  it("EC3: a long text is held to three lines and kept whole in the page", () => {
    const text = "word ".repeat(200).trim();
    const page = html([{ title: "A", lead: text, text }]);
    expect(page.split(text).length - 1).toBe(2);
    const clamp = rule('.app-tile [data-part="lead"], .app-tile [data-part="text"]');
    expect(clamp).toContain("-webkit-line-clamp: 3");
    expect(clamp).toContain("overflow: hidden");
    expect(clamp).not.toContain("display: none");
  });
  it("EC4: padding and heading size are v9's", () => {
    expect(rule(".app-tile")).toContain("padding-top: 15px");
    expect(rule(".app-tile")).toContain("border-top: 5px solid #0b0c0c");
    expect(html([{ title: "A", href: "/a" }])).toContain('class="govuk-heading-m"');
  });
});
