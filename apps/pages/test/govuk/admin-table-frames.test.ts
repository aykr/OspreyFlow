// 071 (the GOV.UK keyboard half): a table drawn inside `listTableFrame` is `framed`, so the frame is its one focusable, named scroll region.
// The table macro draws its own region (`.app-table-region`, `tabindex="0"`, named by its caption) unless told it is framed; the move of
// Admin's tables onto the frame (cols_move, D-239) left that out, so each table was two keyboard stops of one name ("div: The grades of
// 5x5x5" twice), and the Admin keyboard and scripts-off walks (GD6, MG8, MO8, AK1, AX14 ...) failed on the repeat.
//
// Which test fails if it is broken (rule 12): an Admin view whose `table()` inside `listTableFrame` is not `framed: true` -> TF1; the check
// unable to see the fault at its real shape (a real call site with `framed: true` taken out) -> TF2.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const ADMIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "views", "admin");

/** Each `table({...})` drawn inside a `listTableFrame` call in `source` that does not say `framed: true`, by its line. */
export function unframedTables(source: string): number[] {
  const found: number[] = [];
  const calls = /\{%-?\s*call(?:\([^)]*\))?\s+listTableFrame\([^)]*\)\s*-?%\}([\s\S]*?)\{%-?\s*endcall\s*-?%\}/g;
  for (const call of source.matchAll(calls)) {
    const body = call[1] ?? "";
    for (const table of body.matchAll(/\btable\(\{([\s\S]*?)\}\)\s*\}\}/g)) {
      if (!/\bframed:\s*true\b/.test(table[1] ?? "")) found.push(source.slice(0, (call.index ?? 0)).split("\n").length);
    }
  }
  return found;
}

const views = readdirSync(ADMIN).filter((f) => f.endsWith(".njk"));

describe("Admin's tables on the frame are framed (071; D-239)", () => {
  it("TF1: every Admin table inside listTableFrame is framed: true, so it is one keyboard stop", () => {
    const unframed = views.flatMap((f) => unframedTables(readFileSync(join(ADMIN, f), "utf8")).map((line) => `${f}:${line}`));
    expect(unframed).toEqual([]);
  });

  it("TF2: the check finds a real call site with framed: true taken out (rule 15)", () => {
    const real = readFileSync(join(ADMIN, "grading-scheme.njk"), "utf8");
    expect(real).toContain("listTableFrame");
    const planted = real.replace(/,?\s*framed:\s*true/g, "");
    expect(unframedTables(planted).length).toBeGreaterThan(0);
  });
});
