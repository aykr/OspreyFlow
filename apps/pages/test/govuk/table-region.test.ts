/**
 * uxf 025: the shared table is contained at 320 CSS px (izi 026: p11, p18, p33, p35, p38, p39, p42 scrolled sideways). The list frame (`.app-list-table`, drawn
 * by `listTable(p)` and `listTableFrame()`) said `max-width: 100%; overflow-x: auto`, but a frame inside a grid or flex item still widens that item to the table's
 * width (an item's minimum is its content). One rule fixes every page: the frame takes no width from what it holds (`contain: inline-size`, which makes its
 * intrinsic width nothing to its parent) and may shrink below it (`min-width: 0`), and scrolls its own table.
 *
 * jsdom has no layout: this guards the rule's text, red without it (rule 15); the numbers are `keyboard/table-region.spec.ts`'s, in a browser, which the runner runs.
 *  - the frame has width: 100%, max-width: 100%, min-width: 0, overflow-x: auto and contain: inline-size                -> TG1
 *  - the check red on a frame that lacks each                                                                           -> TG2
 *  - no page's stylesheet lets a table frame grow with its content (`overflow-x: visible` or `min-width: max-content` on it) -> TG3
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const THEMES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk");
const sheets = ["plain.css", "pages.css"].map((f) => readFileSync(join(THEMES, f), "utf8"));
const ALL = sheets.join("\n");

/** What the table frame's rules, taken together, do not say. */
export function frameRulesMissing(css: string): string[] {
  const declarations = [...css.matchAll(/\.app-list-table\s*\{([^}]*)\}/g)].map((m) => m[1] as string).join(";");
  const need: [string, RegExp][] = [
    ["scrolls its own table sideways", /overflow-x:\s*auto/],
    ["never wider than its column", /max-width:\s*100%/],
    ["may be narrower than its content", /min-width:\s*0/],
    ["takes no width from its table", /contain:\s*inline-size/],
    ["the column's whole width", /(?:^|[;\s])width:\s*100%/],
  ];
  return need.filter(([, re]) => !re.test(declarations)).map(([name]) => name);
}

export function frameGrowsWithContent(css: string): string[] {
  return [...css.matchAll(/\.app-list-table\s*\{([^}]*)\}/g)].map((m) => m[1] as string).filter((d) => /overflow-x:\s*visible|min-width:\s*max-content|width:\s*max-content/.test(d)).map((d) => d.trim().slice(0, 80));
}

describe("the shared table is contained (uxf 025)", () => {
  it("TG1: the table frame scrolls its own table, is never wider than its column, and takes no width from it", () => {
    expect(frameRulesMissing(ALL)).toEqual([]);
  });

  it("TG2: red on a frame that lacks each of the declarations (planted)", () => {
    expect(frameRulesMissing("")).toHaveLength(5);
    expect(frameRulesMissing(".app-list-table { max-width: 100%; overflow-x: auto; }")).toEqual(["may be narrower than its content", "takes no width from its table", "the column's whole width"]);
    expect(frameRulesMissing(ALL.replace(/(\.app-list-table\s*\{[^}]*)contain:\s*inline-size;?/, "$1"))).toEqual(["takes no width from its table"]);
  });

  it("TG3: nothing lets a table frame grow with its content", () => {
    expect(frameGrowsWithContent(ALL)).toEqual([]);
    expect(frameGrowsWithContent(".app-list-table { overflow-x: visible; }")).toHaveLength(1);
    expect(frameGrowsWithContent(".app-list-table { min-width: max-content; }")).toHaveLength(1);
  });

  it("TG4 (uxf 027): the atom table component draws its table inside the scroll region, whichever way it draws it, and the region's rule holds", () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const draw = (p: object): string => env.renderString('{% from "ui/table.njk" import table %}{{ table(p) }}', { p });
    const base = { caption: "Items", head: [{ text: "A" }, { text: "B" }], rows: [[{ text: "1" }, { text: "2" }]] };
    for (const params of [base, { ...base, rowHeaderAt: 1 }]) {
      const html = draw(params);
      expect(html, JSON.stringify(Object.keys(params))).toMatch(/^\s*<div class="app-table-region"[^>]*>[\s\S]*<table[\s\S]*<\/table>\s*<\/div>\s*$/);
    }
    const region = [...ALL.matchAll(/\.app-table-region\s*\{([^}]*)\}/g)].map((m) => m[1]).join(";");
    for (const re of [/overflow-x:\s*auto/, /max-width:\s*100%/, /min-width:\s*0/, /contain:\s*inline-size/, /(?:^|[;\s])width:\s*100%/]) expect(region).toMatch(re);
    expect(draw(base).includes("app-list-table"), "the atom's frame is its own class, so a list's cell rules do not reach every table").toBe(false);
  });

  it("TG5 (uxf 027): on a phone the case menu's open list is bounded by the window, not by a box that may itself be wider", () => {
    const phone = /@media\s*\(max-width:\s*40\.0525em\)\s*\{(?:[^{}]*\{[^}]*\}\s*)*?\.app-case-menu__list\s*\{([^}]*)\}/.exec(ALL)?.[1] ?? "";
    expect(phone).toMatch(/max-width:\s*calc\(100vw\s*-\s*\d+px\)/);
    expect(".app-case-menu__list { left: 0; top: 100%; max-width: 100%; }").not.toMatch(/calc\(100vw/);
  });

  const pack = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
  const base = { caption: "Items & more", head: [{ text: "A" }], rows: [[{ text: "1" }]] };
  const FRAMES = {
    listTable: (p: object): string => pack.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p }),
    table: (p: object): string => pack.renderString('{% from "ui/table.njk" import table %}{{ table(p) }}', { p }),
    "table (row header)": (p: object): string => pack.renderString('{% from "ui/table.njk" import table %}{{ table(p) }}', { p: { ...p, rowHeaderAt: 1 } }),
    listTableFrame: (p: { caption?: string; label?: string }): string =>
      pack.renderString('{% from "ui/listTable.njk" import listTableFrame %}{% call listTableFrame(p.label) %}<table class="govuk-table">{% if p.caption %}<caption>{{ p.caption }}</caption>{% endif %}<tr><td>x</td></tr></table>{% endcall %}', { p }),
  };

  it("TG6 (uxf 030): every scroll frame is a focusable group with a name: the table's own caption, or the page's label", () => {
    for (const [what, draw] of Object.entries(FRAMES)) {
      const frame = /<div class="app-(?:list-table|table-region)"([^>]*)>/.exec(draw(base))?.[1] ?? "";
      expect(frame, what).toMatch(/role="group"/);
      expect(frame, what).toMatch(/tabindex="0"/);
      expect(frame, what + " (the caption, escaped once)").toMatch(/aria-label="Items &amp; more"/);
      const named = /<div class="app-(?:list-table|table-region)"([^>]*)>/.exec(draw({ ...base, label: "People you can add" }))?.[1] ?? "";
      expect(named, what + " (the page's label wins)").toMatch(/aria-label="People you can add"/);
    }
  });

  it("TG7 (uxf 030): a frame with neither a caption nor a label is still focusable and labelled", () => {
    for (const [what, draw] of Object.entries(FRAMES)) {
      const frame = /<div class="app-(?:list-table|table-region)"([^>]*)>/.exec(draw({ ...base, caption: undefined }))?.[1] ?? "";
      expect(frame, what).toMatch(/aria-label="[^"]+"/);
      expect(frame, what + " (a group, never a landmark: axe's unique-landmark rule)").toMatch(/role="group"/);
    }
  });

  it("TG8 (uxf 030): a focused frame has a visible ring, for the list frame and the component's alike", () => {
    for (const cls of ["app-list-table", "app-table-region"]) {
      const rule = new RegExp("\\." + cls + ":focus[^{]*\\{([^}]*)\\}").exec(ALL)?.[1] ?? "";
      expect(rule, cls).toMatch(/outline:\s*3px solid/);
      expect(rule, cls).not.toMatch(/outline:\s*(?:none|0)\b/);
    }
  });

  it("TG9 (uxf 030, p74): raw values in the main (build commands in <code>) break rather than run off the page, and a <pre> scrolls itself", () => {
    expect(/main\s+code\b[^{]*\{[^}]*overflow-wrap:\s*anywhere/.test(ALL), "code").toBe(true);
    expect(/main\s+pre\b[^{]*\{[^}]*overflow-x:\s*auto/.test(ALL), "pre").toBe(true);
  });

  it("TG10 (uxf 031, p74): both frame classes are positioned, so an absolutely positioned visually-hidden span inside one is clipped by it and cannot widen the page", () => {
    for (const cls of ["app-list-table", "app-table-region"]) {
      const rules = [...ALL.matchAll(new RegExp("(?:^|[\\s,}])(?:\\.govuk-template\\s+)?\\." + cls + "\\s*\\{([^}]*)\\}", "gm"))].map((m) => m[1]).join(";");
      expect(rules, cls).toMatch(/position:\s*relative/);
    }
  });
});

