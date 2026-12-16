/**
 * uxf 013, batch 1 (the runner's page observations; p72 Demo packs; p70 Dashboards is in batch 2):
 *   p72  each pack's heading followed the previous pack's last line with no gap, so the packs ran together -> AB2 (a separated section) and AB3 (CSS)
 * Red first: both fail on the templates and the stylesheet as they stood.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]): string => readFileSync(join(PAGES, ...parts), "utf8");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

describe("Admin batch 1 (uxf 013)", () => {
  it("AB2: each pack of Demo packs is a section the stylesheet separates from the one before", () => {
    const source = read("views", "admin", "demo-packs.njk");
    expect(source).toMatch(/<section class="app-section" aria-label="\{\{ p\.title \}\}">/);
  });

  it("AB3: the stylesheet separates a section from the one before it (a gap and a rule), and is red without", () => {
    const rule = /\.app-section\s*\+\s*\.app-section\s*\{[^}]*margin-top:\s*\d+px[^}]*border-top:\s*1px solid/;
    expect(PLAIN_CSS).toMatch(rule);
    expect(".app-section + .app-section { margin: 0; }").not.toMatch(rule);
  });
});
