/**
 * izi 025 (14 December 2026): the open minors on izi's case pages. Each is a fact of the page's words or its template, so each is a source
 * check, red on the old file, with the page's own behaviour suites proving nothing else moved.
 *
 * Which test fails if it is broken (rule 12):
 *  - Ownership's field labelled with a list of three nouns (not plain)                                             -> OM1 (p16)
 *  - Assessment's intro naming "an assessment" over a form that records a judgement                                 -> OM2 (p18)
 *  - Find connections' "Find paths" and the two ways back as stacked paragraphs, not one action row                 -> OM3 (p19)
 *  - the Query builder's question as a one-line input; no count                                                     -> OM4 (p20)
 *  - the 15-minute warning sitting straight on the Ask buttons                                                      -> OM5 (p23)
 *  - Connection strength: a heading stacked on the table's own caption; table cells without the theme's cell classes -> OM6 (p37)
 *  - a dossier's version line tight under the title row                                                              -> OM7 (p36)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ASSESSMENT_WORDS } from "../../server/views/assessmentWords.js";
import { OWNERSHIP_WORDS } from "../../server/views/ownershipWords.js";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]): string => readFileSync(join(PAGES, ...parts), "utf8");

describe("the open minors on izi's pages (izi 025)", () => {
  it("OM1 (p16): Ownership's field label is plain, not a list of three nouns", () => {
    expect(OWNERSHIP_WORDS.findLabel).toBe("Name to look up");
  });

  it("OM2 (p18): Assessment's forms are recorded under one name, not 'an assessment' over a judgement", () => {
    expect(ASSESSMENT_WORDS.record).toBe("Record in this case");
    expect(ASSESSMENT_WORDS.judgementHeading).toBe("Record a judgement");
  });

  it("OM3 (p19): Find connections puts Find paths and the two ways back in one action row", () => {
    const source = read("tree-govuk", "connections.njk");
    const row = /<div class="govuk-button-group">([\s\S]*?)<\/div>/.exec(source.slice(source.indexOf("{% endif %}{% endif %}")))?.[1] ?? "";
    expect(row).toContain("words.toPaths");
    expect(row).toContain("words.toCase");
    expect(row).toContain("words.back");
    expect(row).toMatch(/govuk-button--secondary/);
  });

  it("OM4 (p20): the Query builder's question is a textarea with a character count", () => {
    const source = read("tree-govuk", "patterns.njk");
    expect(source).toMatch(/<textarea[^>]*name="question"/);
    expect(source).not.toMatch(/<input[^>]*name="question"/);
    expect(source).toContain("govuk-character-count");
  });

  // 0.7.6 P1: the 15-minute warning and its two buttons went with the old form; the composer (F6's `askComposer`) says the time under its
  // one button, Ask, with space between them.
  it("OM5 (p23): the 15-minute warning has space before the buttons under it", () => {
    const css = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
    expect(css).toMatch(/app-ask-composer__note[^{]*\{[^}]*margin: 6px 0 0/);
    expect(read("views", "ask.njk")).toContain("askComposer(");
  });
  it("OM6 (p37): Connection strength has no heading stacked on the table's caption, and its cells carry the table's classes (left-aligned)", () => {
    const source = read("tree-govuk", "connection-strength.njk");
    expect(source).not.toContain("<h2>{{ words.inForce }}</h2>");
    expect(source).toContain('<th scope="col" class="govuk-table__header">');
    expect(source).toContain('<td class="govuk-table__cell"');
  });

  it("OM7 (p36): a dossier's version line has its own class, with space under it", () => {
    expect(read("views", "dossiers.njk")).toContain('<p class="app-dossier-line">{{ view.versionLine }}</p>');
    const css = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
    expect(css).toMatch(/\.app-dossier-line\s*\{[^}]*margin-bottom/);
  });
});
