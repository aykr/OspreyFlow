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

/** Tables a template draws, by hand or with the `table` atom, that are not opened by `{% call listTableFrame(...) %}` (hand-off 061 item 2, D-239: every table resizes). */
export function tablesOutsideFrame(source: string): number {
  const drawn = (source.match(/<table\b|\{\{\s*table\(/g) ?? []).length;
  const framed = (source.match(/\{% call listTableFrame\([^%]*%\}\s*(?:<table\b|\{\{\s*table\()/g) ?? []).length;
  return drawn - framed;
}

/** The seven tables hand-off 061 moved onto the frame: each file, its tables, and the `keep` names its frames carry. */
const MOVED: Record<string, { tables: number; keeps: string[] }> = {
  "views/ask-safeguards-guide.njk": { tables: 1, keeps: ["safeguards-marks", "safeguards-owasp", "safeguards-rails"] },
  // 068 (the owner's D-272): Help's reference, and its two tables, are on their own page, `/help/roles`.
  "views/help-roles.njk": { tables: 2, keeps: ["help-roles", "help-rights"] },
  "views/how-this-works.njk": { tables: 2, keeps: ["how-it-works-glossary", "how-it-works-"] },
  "views/search.njk": { tables: 1, keeps: ["search-results"] },
  "../../packages/themes/govuk/ui/matchExplain.njk": { tables: 1, keeps: ["match-explain-fields"] },
};

/** The tables hand-off 070 item 2 moved (seats 4 and 5): each file, how many tables it draws, and the `keep` expressions its frames carry. */
const MOVED_070: Record<string, { tables: number; keeps: string[] }> = {
  "views/case-map-near.njk": { tables: 1, keeps: ['"case-map-near"'] },
  "views/case-map.njk": { tables: 8, keeps: ["throwovers", "places", "hotspots", "heat", "items", "links", "found", "gazetteers"].map((k) => `"case-map-${k}"`) },
  "views/case-map-respond.njk": { tables: 1, keeps: ['"case-map-keys"'] },
  "views/case-map-trail.njk": { tables: 2, keeps: ['"case-map-sightings"', '"case-map-together"'] },
  "views/item-provenance.njk": { tables: 1, keeps: ['"item-provenance"'] },
  "views/maps-sites.njk": { tables: 1, keeps: ['"maps-sites"'] },
  "views/site-plans.njk": { tables: 2, keeps: ['"site-plans"', '"site-plan-points"'] },
  "views/timeline.njk": { tables: 3, keeps: ['"timeline-density"', '"timeline-grid"', '"timeline-list"'] },
  "views/assessment.njk": { tables: 1, keeps: ['keep'] },
  "views/data-feeds.njk": { tables: 1, keeps: ['"data-feeds"'] },
  "views/ownership.njk": { tables: 2, keeps: ['"ownership-documents"', '"ownership-trace"'] },
  "views/published.njk": { tables: 4, keeps: ['"published-dossiers"', '"published-evidence-" + s.side', '"published-" + b.id + "-points"', '"published-" + b.id + "-rows"'] },
  "views/report-canvas.njk": { tables: 5, keeps: ['"reports-list"', '"report-design-blocks"', '"report-" + b.id + "-points"', '"report-" + b.id + "-rows"'] },
  "views/reports-parts.njk": { tables: 1, keeps: ['id + "-table"'] },
  "views/risk.njk": { tables: 1, keeps: ['"risk"'] },
};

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

  it("RT4: each of seat 1's seven tables (ask-safeguards-guide, help x2, how-this-works x2, search, matchExplain) sits in a listTableFrame with its own keep name, so its columns resize (061 item 2, D-239)", () => {
    for (const [file, want] of Object.entries(MOVED)) {
      const source = readFileSync(join(PAGES, file), "utf8");
      expect({ file, drawn: (source.match(/<table\b|\{\{\s*(?:table|listTable)\(/g) ?? []).length }).toEqual({ file, drawn: want.tables });
      expect({ file, outside: tablesOutsideFrame(source) }).toEqual({ file, outside: 0 });
      for (const keep of want.keeps) expect(source, `${file}: a frame keeps "${keep}"`).toContain(`"${keep}`);
    }
  });

  it("RT7: each table of seats 4 and 5 (case map, site plans, timeline, item provenance, reports, published, data feeds, assessment, ownership, risk) sits in a listTableFrame with its own keep name, so its columns resize (070 item 2, D-239)", () => {
    for (const [file, want] of Object.entries(MOVED_070)) {
      const source = readFileSync(join(PAGES, file), "utf8");
      expect({ file, drawn: (source.match(/\{\{\s*(?:table|listTable)\(/g) ?? []).length }).toEqual({ file, drawn: want.tables });
      expect({ file, outside: tablesOutsideFrame(source) }).toEqual({ file, outside: 0 });
      if (file.endsWith("assessment.njk")) for (const name of ["judgements", "gaps", "assumptions"]) expect(source).toContain(`, "assessment-${name}") }}`);
      const keeps = [...source.matchAll(/listTableFrame\([^%]*?\{ keep: ([^}]+?) \}\)/g)].map((m) => m[1]);
      expect({ file, keeps: [...new Set(keeps)].sort() }).toEqual({ file, keeps: [...want.keeps].sort() });
    }
  });

  it("RT8: each of the Provenance report's four tables (its atom is imported as pvTable, which RT1 and RT7 do not count) sits in a listTableFrame with its own keep name (0.7.7 COL)", () => {
    const source = readFileSync(join(PAGES, "views/studio/provenance.njk"), "utf8");
    const drawn = (source.match(/\{\{\s*pvTable\(/g) ?? []).length;
    const framed = (source.match(/\{% call listTableFrame\([^%]*%\}\s*\{\{\s*pvTable\(/g) ?? []).length;
    expect({ drawn, framed }).toEqual({ drawn: 4, framed: 4 });
    const keeps = [...source.matchAll(/listTableFrame\(none, \{ keep: "([^"]+)" \}\)/g)].map((m) => m[1]);
    expect(keeps.sort()).toEqual(["provenance-item", "provenance-runs", "provenance-sources", "provenance-submissions"]);
  });

  it("RT5: the moved matchExplain part draws its table in a frame that carries the column widths", () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const html = env.renderString('{% from "ui/matchExplain.njk" import matchExplain %}{{ matchExplain(p) }}', {
      p: { id: "m1", match: { score: 0.9, method: "probabilistic", where_words: "Made by the matcher", fields: [{ name: "date_of_birth", agreed: true, weight: 3.1 }] } },
    });
    const frame = new JSDOM(html).window.document.querySelector(".app-list-table[data-column-widths]");
    expect(frame?.getAttribute("data-keep")).toBe("match-explain-fields");
    expect(frame?.querySelector("table.app-match-explain__fields")).not.toBeNull();
  });

  it("RT6: the frame check is red on a planted unframed table", () => {
    expect(tablesOutsideFrame("{{ table({ head: h, rows: r }) }}")).toBe(1);
    expect(tablesOutsideFrame('{% call listTableFrame("x", { keep: "k" }) %}{{ table({ head: h, rows: r }) }}{% endcall %}')).toBe(0);
    expect(tablesOutsideFrame('<table class="govuk-table"></table>')).toBe(1);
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
