// 071 (the GOV.UK keyboard half): the case workspace's tables drawn inside `listTableFrame` are `framed`, so the frame is each one's
// single focusable, named scroll region. The table macro draws its own region (`.app-table-region`, `tabindex="0"`, named by its caption)
// unless told it is framed; the move onto the frame (cols_move, D-239) left that out, so each table was two keyboard stops of one name, and
// the boards, document and cases walks (BK1, BO1, DK1, DO1, CK1, CO1 ...) failed on the repeat. Case settings' History (hand-off 050 item 4,
// `case-history-part.njk`) is the case's too.
//
// Which test fails if it is broken (rule 12): a case-workspace view whose `table()` inside `listTableFrame` is not `framed: true` -> CTF1;
// the check unable to see the fault at its real shape (a real call site with `framed: true` taken out) -> CTF2.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const VIEWS = ["views/boards/list.njk", "views/boards/board.njk", "views/document.njk", "views/document-findings.njk", "views/cases.njk", "tree-govuk/case-documents.njk", "views/case-history-part.njk"];

/** Each `table({...})` drawn inside a `listTableFrame` call in `source` that does not say `framed: true`, by its line. */
function unframedTables(source: string): number[] {
  const found: number[] = [];
  const calls = /\{%-?\s*call(?:\([^)]*\))?\s+listTableFrame\([^)]*\)\s*-?%\}([\s\S]*?)\{%-?\s*endcall\s*-?%\}/g;
  for (const call of source.matchAll(calls)) {
    for (const table of (call[1] ?? "").matchAll(/\btable\(\{([\s\S]*?)\}\)\s*\}\}/g)) {
      if (!/\bframed:\s*true\b/.test(table[1] ?? "")) found.push(source.slice(0, call.index ?? 0).split("\n").length);
    }
  }
  return found;
}

describe("the case workspace's tables on the frame are framed (071; D-239)", () => {
  it("CTF1: every table inside listTableFrame on the boards, document and cases pages is framed: true, so it is one keyboard stop", () => {
    const unframed = VIEWS.flatMap((f) => unframedTables(readFileSync(join(PAGES, f), "utf8")).map((line) => `${f}:${line}`));
    expect(unframed).toEqual([]);
  });

  it("CTF2: the check finds a real call site with framed: true taken out (rule 15)", () => {
    const real = readFileSync(join(PAGES, "views/cases.njk"), "utf8");
    expect(real).toContain("listTableFrame");
    expect(unframedTables(real.replace(/,?\s*framed:\s*true/g, "")).length).toBeGreaterThan(0);
  });
});
