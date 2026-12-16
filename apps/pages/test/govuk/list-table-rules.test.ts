/**
 * The list table's stylesheet rules (UX foundations, pattern 4; uxf 004; the full comparison report of 13 December 2026: the Submitted data table was
 * centred, the promotions table ran off the right of the window). The markup is `submitted.test.ts` LT1's; this file holds the look.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the list's rules missing: left alignment, its own scroll region, a long id that breaks, actions that never wrap  -> LR1
 *  - the rules check passing on a stylesheet that lacks them                                                          -> LR2 (red on planted CSS)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const PLAIN_CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

/** The list-table rules a stylesheet must hold: returns the ones it lacks. */
export function listTableRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["its own scroll region", /\.app-list-table\s*\{[^}]*overflow-x:\s*auto/],
    ["left alignment", /\.app-list-table \.govuk-table__header[^{]*\{[^}]*text-align:\s*left/],
    ["a long word that breaks without narrowing its column", /\.govuk-table code\s*\{[^}]*overflow-wrap:\s*break-word/],
    ["a short id kept in one piece", /\.app-short-id\s*\{[^}]*white-space:\s*nowrap/],
    ["a frame that is its column's width and scrolls", /\.app-list-table\s*\{[^}]*min-width:\s*0[^}]*\}/],
    ["actions that never wrap", /\.app-list-table__actions\s*\{[^}]*white-space:\s*nowrap/],
    ["a row button that never wraps its own words", /\.app-list-table \.govuk-table__cell \.govuk-button\s*\{[^}]*white-space:\s*nowrap/],
    ["row forms that sit side by side", /\.app-list-table \.govuk-table__cell form\s*\{[^}]*display:\s*inline-block/],
    ["a cell that wraps between actions at 1024", /@media \(max-width:\s*80em\)\s*\{[^}]*\.app-list-table__actions\s*\{[^}]*white-space:\s*normal/],
  ];
  return need.filter(([, re]) => !re.test(css)).map(([name]) => name);
}

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Tables a template draws outside the list frame (uxf 005): a `<table` not opened by `{% call listTableFrame() %}` (or `listTableFrame(label)`, the frame with a named region, sol 015). */
export function unframedTables(source: string): number {
  return (source.match(/<table\b/g) ?? []).length - (source.match(/\{% call listTableFrame\([^)]*\) %\}<table\b/g) ?? []).length;
}

/** Frames that name their region without being a keyboard stop (uxf 018): an `app-list-table` with an `aria-label` and no `tabindex`. */
export function labelledFramesWithoutStop(html: string): number {
  return [...new JSDOM(html).window.document.querySelectorAll(".app-list-table[aria-label]")].filter((e) => !e.hasAttribute("tabindex") || e.getAttribute("role") !== "group").length;
}

function njkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? njkFiles(path) : path.endsWith(".njk") ? [path] : [];
  });
}

describe("the list table's rules", () => {
  it("RT1: every table a page template draws sits in the list frame, so the pattern's alignment, scroll and button rules reach it", () => {
    const files = [...njkFiles(join(PAGES, "tree-govuk")), ...njkFiles(join(PAGES, "views"))];
    expect(files.filter((f) => unframedTables(readFileSync(f, "utf8")) !== 0).map((f) => f.replace(PAGES, ""))).toEqual([]);
  });

  it("RT2: the frame check is red on a planted table", () => {
    expect(unframedTables('<table class="govuk-table"></table>')).toBe(1);
    expect(unframedTables('{% call listTableFrame() %}<table class="govuk-table"></table>{% endcall %}')).toBe(0);
  });

  it("RT3: a frame is a named group and a keyboard stop, from both macros (labelled or by its caption), and the contract's sample carries a label (hand-off 024)", () => {
    // Red on a planted frame of the shape the macros emit: a label and no stop.
    expect(labelledFramesWithoutStop('<div class="app-list-table" role="group" aria-label="Lists"><table></table></div>')).toBe(1);
    expect(labelledFramesWithoutStop('<div class="app-list-table" role="group" tabindex="0" aria-label="Lists"></div>')).toBe(0);
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const sample = JSON.parse(readFileSync(join(PAGES, "..", "..", "packages", "ux_foundations", "patterns", "listTable.json"), "utf8")) as { params: Record<string, unknown> };
    expect(sample.params["label"], "the contract's sample names its region").toBeTruthy();
    const drawn = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: sample.params });
    expect(new JSDOM(drawn).window.document.querySelector(".app-list-table")?.getAttribute("aria-label")).toBe(sample.params["label"]);
    expect(labelledFramesWithoutStop(drawn)).toBe(0);
    const plain = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: { ...sample.params, label: undefined } });
    // uxf 030, ruled in cowork 060 (the owner's word): every frame is a keyboard stop with a name, role="group"; with no label it is named by
    // the table's caption (else "Table"), so a frame wider than its column is always reachable.
    const plainFrame = new JSDOM(plain).window.document.querySelector(".app-list-table");
    expect(plainFrame?.getAttribute("tabindex"), "no label: still a stop").toBe("0");
    expect(plainFrame?.getAttribute("aria-label"), "no label: named by the caption, else Table").toBe(String(sample.params["caption"] ?? "Table"));
    const called = env.renderString('{% from "ui/listTable.njk" import listTableFrame %}{% call listTableFrame("Lists, scrolls sideways") %}<table></table>{% endcall %}', {});
    expect(labelledFramesWithoutStop(called)).toBe(0);
    expect(new JSDOM(called).window.document.querySelector(".app-list-table")?.getAttribute("tabindex")).toBe("0");
  });

  it("LR1: the stylesheet holds the list's rules", () => {
    expect(listTableRulesMissing(PLAIN_CSS)).toEqual([]);
  });

  it("LR2: the rules check is red on planted stylesheets", () => {
    expect(listTableRulesMissing(".govuk-template .app-list-table { overflow-x: auto; }")).toEqual(["left alignment", "a long word that breaks without narrowing its column", "a short id kept in one piece", "a frame that is its column's width and scrolls", "actions that never wrap", "a row button that never wraps its own words", "row forms that sit side by side", "a cell that wraps between actions at 1024"]);
    expect(listTableRulesMissing("")).toHaveLength(9);
    // uxf 005: a stylesheet with the old rules and no row-button rules is red for the clipping the ruling names.
    const old = PLAIN_CSS.replace(/\.govuk-template \.app-list-table \.govuk-table__cell \.govuk-button[^}]*\}/, "").replace(/@media \(max-width: 80em\)[^}]*\}\s*\}/, "");
    expect(listTableRulesMissing(old)).toEqual(["a row button that never wraps its own words", "a cell that wraps between actions at 1024"]);
  });

  it("RB1: a row button is a small POST form: the token, the named fields, one button, its words said to a screen reader", () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const html = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', {
      p: { caption: "Lists", head: [{ text: "List" }, { text: "Action", hidden: true }], csrf: "tok-9", rows: [[{ text: "Watch list <A>" }, { forms: [{ action: "/studio/screening-lists", button: "Subscribe", hiddenText: "to Watch list <A>", name: "action", value: "subscribe", fields: { dataset: "d1", list: "l1" } }] }]] },
    });
    const form = new JSDOM(html).window.document.querySelector("form.app-list-table__form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/studio/screening-lists");
    expect(form?.querySelector("input[name='_csrf']")?.getAttribute("value")).toBe("tok-9");
    expect(form?.querySelector("input[name='list']")?.getAttribute("value")).toBe("l1");
    expect(form?.querySelector("button")?.getAttribute("value")).toBe("subscribe");
    expect(form?.querySelector(".govuk-visually-hidden")?.textContent).toContain("Watch list <A>");
    expect(html).not.toContain("<A>");
    expect(form?.closest("td")?.classList.contains("app-list-table__actions")).toBe(true);
  });
});
