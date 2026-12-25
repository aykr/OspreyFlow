/**
 * C.1b (060, the owner's yes to p11 and p36): two plain spacing slips of the second picture run.
 *  - Your cases: the lede runs straight into the New case and Start a drawing buttons (`.app-no-measure` had no space beneath it)  -> SP1
 *  - Dossiers: Start a dossier sits against the sentence beside it (no space before `.app-start-hint`)                             -> SP2
 * Which test fails if the invariant is broken (rule 12): each rule is read from the theme's css with its comments left out, and the template's
 * class is read from the view; a rule removed, or a class dropped from the view, turns the test red.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, "..", "..");
const css = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "pages.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const view = (name: string): string => readFileSync(join(PAGES, "views", name), "utf8");

describe("two spacing slips of the second picture run (C.1b)", () => {
  it("SP1: the lede above Your cases' buttons has space beneath it", () => {
    expect(view("cases.njk")).toContain('class="app-no-measure"><p>{{ words.lede }}');
    expect(css).toMatch(/\.app-no-measure\s*\{[^}]*margin-bottom:\s*var\(--sp-(20|24|32)\)/);
  });
  it("SP2: Start a dossier has space before the sentence beside it", () => {
    expect(view("dossiers.njk")).toContain('<span class="app-start-hint">{{ words.startHint }}</span>');
    expect(css).toMatch(/\.app-start-row \.app-start-hint\s*\{[^}]*margin-left:\s*var\(--sp-(8|12|16)\)/);
  });
});
