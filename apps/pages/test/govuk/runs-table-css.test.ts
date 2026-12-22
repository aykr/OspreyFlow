/**
 * The Runs list's table fits its frame and its Result badges are whole (sol2 006 item 3; trial 90 on p53: at 1440 the table was 1062 px
 * in a 1028 px frame and "Succeeded" was cut to "Succeec"). The stylesheet is where that is decided, so this reads it: no column of
 * the list is held on one line (the When column was `nowrap`, which is what made the table wider than its frame), and the badges may
 * wrap rather than be cut. A drawing at 1440 is the runner's check (adv20); this is the guard that keeps the rules in the sheet.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const SHEET = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8");
const rulesFor = (selector: string): string[] =>
  [...SHEET.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => (m[1] as string).split(",").some((s) => s.trim() === selector)).map((m) => m[2] as string);

describe("The Runs list's table fits its frame (sol2 006)", () => {
  it("RT4 (0.7.6 item 8.12): a run's short label (\"Run 459\") is kept on one line, as v8 draws it; its column still wraps", () => {
    const bodies = rulesFor(".studio-runs-list .studio-run-number");
    expect(bodies.join(";")).toMatch(/white-space:\s*nowrap/);
  });
  it("RT1: no column of the list is held on one line", () => {
    expect(SHEET).not.toMatch(/\.studio-runs-list td:nth-child\(3\)\s*\{[^}]*white-space:\s*nowrap/);
    for (const selector of [".studio-runs-list td", ".studio-runs-list th", ".studio-runs-list td:nth-child(3)"]) {
      for (const body of rulesFor(selector)) expect(body, selector).not.toMatch(/white-space:\s*nowrap/);
    }
  });

  it("RT2: a Result badge is never wrapped or cut: it has its own rule, nowrap, with no fixed width or clipping (sol2 011; RF1 measures it)", () => {
    const bodies = rulesFor(".studio-runs-list .govuk-tag");
    expect(bodies.length).toBeGreaterThan(0);
    const all = bodies.join(" ");
    expect(all).toMatch(/white-space:\s*nowrap/);
    expect(all).not.toMatch(/overflow:\s*hidden|text-overflow|\bwidth:\s*\d/);
  });
});
