/**
 * The empty state, one pattern for every list that has nothing in it (UX foundations, pattern 8; uxf 004; the full comparison report of
 * 13 December 2026: "Nothing is waiting", Runs held and the rest were bare paragraphs, each its own look). The drawing is the pack's
 * `ui/emptyState.njk`; the look is `packages/themes/govuk/plain.css`.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a page template draws its empty text as a bare paragraph again                  -> ES1 (reads every template's source)
 *  - the scan passing on a template that does                                        -> ES2 (red on planted template text)
 *  - the state's own rule missing from the stylesheet                                -> ES3
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

/** A bare paragraph drawing an empty-state word (`none…`, `empty`) straight from the page's words: the shape the pattern replaced. */
const BARE = /<p(?: class="govuk-body")?>\{\{ (?:[a-zA-Z]+\.)*(?:none[A-Za-z]*|empty) \}\}<\/p>/;

export function bareEmptyStates(source: string): string[] {
  return source.split("\n").filter((line) => BARE.test(line)).map((line) => line.trim());
}

function njkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? njkFiles(path) : path.endsWith(".njk") ? [path] : [];
  });
}

describe("the empty state", () => {
  it("ES1: no page template draws an empty list as a bare paragraph", () => {
    const files = [...njkFiles(join(PAGES, "tree-govuk")), ...njkFiles(join(PAGES, "views"))];
    const found = files.flatMap((file) => bareEmptyStates(readFileSync(file, "utf8")).map((line) => `${file.replace(PAGES, "")}: ${line}`));
    expect(found).toEqual([]);
  });

  it("ES2: the scan is red on planted templates", () => {
    expect(bareEmptyStates("<p>{{ words.noneFound }}</p>")).toHaveLength(1);
    expect(bareEmptyStates('<p class="govuk-body">{{ rv.empty }}</p>')).toHaveLength(1);
    expect(bareEmptyStates("{{ emptyState({ text: words.noneFound }) }}")).toHaveLength(0);
  });

  it("ES3: the stylesheet holds the state's rule", () => {
    expect(PLAIN_CSS).toMatch(/\.app-empty\s*\{[^}]*border-left/);
  });
});
