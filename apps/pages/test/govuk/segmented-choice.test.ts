/**
 * The segmented choice and the filters panel (UX foundations, pattern 9; uxf 004; the full comparison report of 13 December 2026: radios as big
 * circles stacked in rows; the dataset map's filter form open with the map below the fold). The drawings are the pack's
 * `ui/segmentedChoice.njk` and `ui/filtersPanel.njk`; the look is `packages/themes/govuk/plain.css`.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a page draws a short choice as inline circles again (`radios({ ... inline: true })`)          -> SG1 (an allowlist, each entry with its reason)
 *  - the scan passing on a template that does                                                      -> SG2 (red on planted template text)
 *  - the segmented control losing its radios (one name, arrow keys, no script) or its words         -> SG3 (rendered)
 *  - the dataset map's filter form drawn open again, or closed when a filter is applied            -> SG4 (rendered)
 *  - the stylesheet without the segment rules, which would leave circles                            -> SG5 (red on planted CSS)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { describe, expect, it } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

/** Inline radios that stay, with why: a page that owns them, or a list the control would not fit. */
const KEEP: Record<string, string> = {
  "views/trends.njk": "a filter's field, a list as long as the case's fields",
  "views/admin/ask-safeguards.njk": "a form question: a watch's Active or Inactive is saved with its threshold, not a choice that changes what is shown",
  "views/boards/forms.njk": "chosen by length at the call site (fewer than seven), with hints",
};

export function inlineRadios(source: string): string[] {
  return source.split("\n").filter((line) => /\{\{\s*radios\(.*inline:/.test(line)).map((line) => line.trim().slice(0, 100));
}

export function segmentRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["segments that wrap onto the next line, never clipped", /\.app-segmented\s*\{[^}]*flex-wrap:\s*wrap[^}]*max-width:\s*100%/],
    ["a segment as wide as its label on one line, capped by the screen (uxf 014, 023)", /\.app-segmented \.govuk-radios__item\s*\{[^}]*flex:\s*0 0 auto[^}]*width:\s*max-content[^}]*max-width:\s*calc\(100vw - 40px\)/],
    ["a label that wraps its own words only when a line is narrower than it, and has none of GOV.UK's room for a radio circle (uxf 023)", /\.app-segmented \.govuk-radios__label\s*\{[^}]*max-width:\s*none[^}]*white-space:\s*normal[^}]*overflow-wrap:\s*anywhere/],
    ["the chosen segment filled", /\.app-segmented \.govuk-radios__input:checked \+ \.govuk-radios__label\s*\{[^}]*background:\s*#0b0c0c/],
    ["the circles gone", /\.app-segmented \.govuk-radios__label::before[^{]*\{[^}]*display:\s*none/],
    ["a visible focus", /\.app-segmented \.govuk-radios__input:focus-visible \+ \.govuk-radios__label\s*\{[^}]*outline/],
    ["a filters panel that folds", /\.app-filters\s*>\s*summary\s*\{/],
  ];
  return need.filter(([, re]) => !re.test(css)).map(([name]) => name);
}

/** Declarations that put an intrinsic sizing keyword (max-content, min-content, fit-content) inside `min()`, `max()` or `clamp()`: not valid CSS, so the browser drops the declaration. */
export function invalidIntrinsicSizes(css: string): string[] {
  return [...css.matchAll(/[\w-]+\s*:\s*[^;{}]*\b(?:min|max|clamp)\([^;{}]*\b(?:max-content|min-content|fit-content)\b[^;{}]*;/g)].map((m) => m[0].trim().slice(0, 90));
}

/** Rules in a stylesheet that style a page's `.govuk-radios` parts (a page's own look for a choice the pack draws). */
export function radiosRestyledByPage(css: string): string[] {
  return css.split("\n").filter((line) => /^\.(board-arrange|board-toolbar)[^{]*\.govuk-radios/.test(line)).map((line) => line.trim().slice(0, 100));
}

function njkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? njkFiles(path) : path.endsWith(".njk") ? [path] : [];
  });
}

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });

describe("the segmented choice and the filters panel", () => {
  it("SG1: no page draws a short choice as inline circles, bar the listed few", () => {
    const files = [...njkFiles(join(PAGES, "tree-govuk")), ...njkFiles(join(PAGES, "views"))];
    const found = files.map((f) => f.replace(`${PAGES}/`, "")).filter((f) => KEEP[f] === undefined).flatMap((f) => inlineRadios(readFileSync(join(PAGES, f), "utf8")).map((l) => `${f}: ${l}`));
    expect(found).toEqual([]);
  });

  it("SG1c (izi 024): Trends' What to count, By and Split are the segmented choice, the same ids and names", () => {
    const source = readFileSync(join(PAGES, "views", "trends.njk"), "utf8");
    for (const [id, name] of [["measure", "measure"], ["interval", "interval"], ["group-by", "group_by"]]) {
      expect(source, id).toMatch(new RegExp(`segmentedChoice\\(\\{ id: "${id}", name: "${name}"`));
      expect(source, id).not.toMatch(new RegExp(`radios\\(\\{ id: "${id}"`));
    }
  });

  it("SG1b (izi 021; D-294, hand-off 101): the Live graph's and the case map's Speed are the dock's one drop-down (v9's `.oftl-spd`), not inline radios", () => {
    // D-294 (the owner, hand-off 101 step 1) asks for v9's drop-down, departing from REQ-006 (radios under seven choices), which kept a
    // segmented row of five here (izi 021, 090). Both pages call the pack's `dockSpeed`, so the strip they share is drawn once.
    for (const file of [join(PAGES, "tree-govuk", "live-graph.njk"), join(PAGES, "views", "case-map-strip.njk")]) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toContain("govuk-radios--inline");
      expect(source, file).not.toMatch(/(segmentedChoice|radios)\(\{[^}]*name: "(map-)?speed"/);
      expect(source, file).toMatch(/dockSpeed\(\{[^}]*name: "(map-)?speed"/);
    }
  });

  it("SG2: the scan is red on a planted template", () => {
    expect(inlineRadios('{{ radios({ name: "x", items: a, inline: true }) }}')).toHaveLength(1);
    expect(inlineRadios('{{ segmentedChoice({ name: "x", items: a }) }}')).toHaveLength(0);
  });

  it("SG3: the segmented control is radios: one name, a segment per option, the chosen one checked, the legend and words kept", () => {
    const html = env.renderString('{% from "ui/segmentedChoice.njk" import segmentedChoice %}{{ segmentedChoice(p) }}', {
      p: { name: "layout", id: "arr", legend: "Arrange", items: [{ value: "grid", text: "Grid", checked: true }, { value: "rows", text: "Rows" }] },
    });
    const doc = new JSDOM(html).window.document;
    const inputs = Array.from(doc.querySelectorAll("input[type=radio]"));
    expect(inputs.map((i) => i.getAttribute("name"))).toEqual(["layout", "layout"]);
    expect(inputs.map((i) => (i as HTMLInputElement).checked)).toEqual([true, false]);
    expect(doc.querySelector(".govuk-radios.app-segmented")).not.toBeNull();
    expect(doc.querySelector("legend")?.textContent).toContain("Arrange");
    expect(Array.from(doc.querySelectorAll("label")).map((l) => l.textContent?.trim())).toEqual(["Grid", "Rows"]);
  });

  it("SG6 (uxf 008, at 1024 and 360): five long labels, as the board's Arrange has, stay whole in the markup and the stylesheet lets them wrap, never clip", () => {
    const labels = ["Tidy (a grid, grouped by what each item is)", "Stacked in rows by their kind", "Spread in a ring around the chosen item", "As a timeline, oldest first", "Where the dates and places put them"];
    const html = env.renderString('{% from "ui/segmentedChoice.njk" import segmentedChoice %}{{ segmentedChoice(p) }}', {
      p: { name: "layout", legend: "Arrange", items: labels.map((text, i) => ({ value: `v${i}`, text, checked: i === 0 })) },
    });
    const doc = new JSDOM(html).window.document;
    expect(Array.from(doc.querySelectorAll("label")).map((l) => l.textContent?.trim())).toEqual(labels);
    expect(segmentRulesMissing(PLAIN_CSS)).toEqual([]);
    expect(PLAIN_CSS).toMatch(/\.app-segmented\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(PLAIN_CSS).not.toMatch(/\.app-segmented \.govuk-radios__label\s*\{[^}]*white-space:\s*nowrap/);
  });

  it("SG8 (uxf 014; runner result 60): each segment keeps its label on one line, and the row wraps whole segments; red on the squeezed rule and on each part taken away", () => {
    expect(segmentRulesMissing(PLAIN_CSS)).toEqual([]);
    const squeezed = PLAIN_CSS.replace(/(\.app-segmented \.govuk-radios__item\s*\{[^}]*)flex:\s*0 0 auto;\s*width:[^;]*;/, "$1flex: 0 1 auto;");
    expect(squeezed).not.toBe(PLAIN_CSS);
    expect(segmentRulesMissing(squeezed)).toHaveLength(1);
    expect(segmentRulesMissing(PLAIN_CSS.replace("width: max-content;", "width: auto;"))).toHaveLength(1);
    expect(segmentRulesMissing(PLAIN_CSS.replace(/flex:\s*0 0 auto;\s*width/, "flex: 0 1 auto; width"))).toHaveLength(1);
    // The layout's own numbers (a segment as wide as its label) are the runner's picture: jsdom has no layout.
  });

  it("SG7 (uxf 010): no stylesheet outside the pack restyles a segmented control's radios, which is what squeezed the board's Arrange row at the merged head", () => {
    for (const sheet of [["design", "primitives.css"], ["themes", "govuk", "pages.css"], ["themes", "govuk", "plain.css"]]) {
      const css = readFileSync(join(PAGES, "..", "..", "packages", ...sheet), "utf8");
      expect(radiosRestyledByPage(css), sheet.join("/")).toEqual([]);
    }
    expect(radiosRestyledByPage(".board-arrange .govuk-radios--inline { display: flex; flex-wrap: nowrap; }")).toHaveLength(1);
    expect(radiosRestyledByPage(".board-arrange { display: flex; }")).toHaveLength(0);
  });

  it("SG4: the filters panel is a fold, closed until asked, open when a filter is applied", () => {
    const draw = (open: boolean): Document => new JSDOM(env.renderString('{% from "ui/filtersPanel.njk" import filtersPanel %}{{ filtersPanel(p) }}', { p: { summary: "Filter", html: "<p>form</p>", open } })).window.document;
    expect(draw(false).querySelector("details.app-filters")?.hasAttribute("open")).toBe(false);
    expect(draw(true).querySelector("details.app-filters")?.hasAttribute("open")).toBe(true);
    expect(draw(false).querySelector("details > summary")?.textContent).toBe("Filter");
  });

  it("SG5: the stylesheet holds the segment rules, and the check is red without them", () => {
    expect(segmentRulesMissing(PLAIN_CSS)).toEqual([]);
    expect(segmentRulesMissing(".app-segmented { display: inline-flex; flex-wrap: nowrap; }")).toEqual(["segments that wrap onto the next line, never clipped", "a segment as wide as its label on one line, capped by the screen (uxf 014, 023)", "a label that wraps its own words only when a line is narrower than it, and has none of GOV.UK's room for a radio circle (uxf 023)", "the chosen segment filled", "the circles gone", "a visible focus", "a filters panel that folds"]);
  });

  it("SG9 (uxf 023; runner result 71): no intrinsic keyword inside min(), max() or clamp(), which Chromium drops whole, in any stylesheet the pages serve; red on the rule that did", () => {
    for (const sheet of [["design", "primitives.css"], ["themes", "govuk", "pages.css"], ["themes", "govuk", "plain.css"]]) {
      const css = readFileSync(join(PAGES, "..", "..", "packages", ...sheet), "utf8");
      expect(invalidIntrinsicSizes(css), sheet.join("/")).toEqual([]);
    }
    expect(invalidIntrinsicSizes(".a { min-width: min(max-content, calc(100vw - 40px)); }")).toHaveLength(1);
    expect(invalidIntrinsicSizes(".a { width: clamp(10px, fit-content, 50px); }")).toHaveLength(1);
    expect(invalidIntrinsicSizes(".a { width: max-content; max-width: calc(100vw - 40px); }")).toEqual([]);
  });
});

