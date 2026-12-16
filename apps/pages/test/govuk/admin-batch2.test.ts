/**
 * uxf 013, batch 2 (the runner's page observations): the template-level checks that the rendered Admin suites do not make.
 *   p77  the Filter was a tall side panel that pushed the list narrow, so names wrapped; the status was a bullet list item -> AB4 (the pattern's fold, open
 *        when a filter is applied; no side panel) and AB5 (the status is a tag)
 *   p70  "No dashboard is registered." was a bare paragraph with the Register button against it                             -> AB1 (the empty-state part)
 * The rendered checks of p79 (Up or Down) and p76 (the saved days in the field) are in `admin-system.test.ts` SY1 and `admin-operations.test.ts` OP1.
 * Red first: each fails on the templates as they stood.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]): string => readFileSync(join(PAGES, ...parts), "utf8");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

describe("Admin batch 2 (uxf 013)", () => {
  it("AB1: Dashboards says it has none through the empty-state part, not a bare paragraph", () => {
    const source = read("views", "admin", "dashboards.njk");
    expect(source).toMatch(/\{% from "ui\/emptyState\.njk" import emptyState %\}/);
    expect(source).toMatch(/emptyState\(\{\s*text:\s*words\.noDashboards\s*\}\)/);
    expect(source).not.toMatch(/<p>\{\{\s*words\.noDashboards\s*\}\}<\/p>/);
  });

  it("AB4: People's Filter is the pattern's fold over the list, open when a filter is applied, and the side panel's layout is gone", () => {
    const source = read("views", "admin", "people.njk");
    expect(source).toMatch(/\{% from "ui\/filtersPanel\.njk" import filtersPanel %\}/);
    expect(source).toMatch(/filtersPanel\(\{\s*summary:\s*words\.filter,\s*html:\s*\w+,\s*open:\s*filters\.asked\s*\}\)/);
    expect(source).not.toContain("app-people__filter");
    expect(PLAIN_CSS).not.toMatch(/\.app-people\s*\{[^}]*grid-template-columns/);
  });

  it("AB5: the status of a person is a tag, and what else is said of the account stays plain words", () => {
    const source = read("views", "admin", "people.njk");
    expect(source).toMatch(/\{% from "ui\/tag\.njk" import tag %\}/);
    const cell = /set stateCell %\}([\s\S]*?)\{% endset %\}/.exec(source)?.[1] ?? "";
    expect(cell).toContain("tag({");
    // The status is the first item and a tag; the list has no bullets (`app-plain-list`, our own class: Admin templates write no `govuk-` class, AL1): a bulleted word is what the runner saw.
    expect(cell).toMatch(/<ul class="app-plain-list">/);
    expect(cell).not.toMatch(/<ul>/);
  });
});
