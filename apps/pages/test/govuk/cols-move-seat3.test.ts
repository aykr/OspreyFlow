/**
 * Admin's tables on the column-width pattern (hand-off cols_move, D-239; the owner: every table resizes in 0.7.6). Every table an Admin page
 * draws, whether by the `table` atom or by hand, sits in `listTableFrame`, so the pattern's resize handles, its Reset and its scroll region
 * reach it, and no Admin page draws its own.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an Admin table drawn with the `table` atom, or by hand, outside `listTableFrame`        -> CM3a
 *  - the check passing on a template with a table outside the frame                        -> CM3b (red on planted source)
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const ADMIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "views", "admin");

/** The tables a template draws outside the list frame: `table(` atoms and `<table` not opened by `{% call listTableFrame(...) %}`. */
export function tablesOutsideTheFrame(source: string): number {
  const drawn = (source.match(/\{\{ table\(\{|<table\b/g) ?? []).length;
  const framed = (source.match(/\{% call listTableFrame\([^)]*\) %\}\s*(\{\{ table\(\{|<table\b)/g) ?? []).length;
  return drawn - framed;
}

describe("Admin's tables sit in the list frame (D-239)", () => {
  it("CM3a: no Admin template draws a table outside listTableFrame", () => {
    const files = readdirSync(ADMIN).filter((name) => name.endsWith(".njk"));
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter((name) => tablesOutsideTheFrame(readFileSync(join(ADMIN, name), "utf8")) !== 0)).toEqual([]);
  });

  it("CM3b: the check finds a table outside the frame, and takes one inside it", () => {
    expect(tablesOutsideTheFrame("{{ table({ caption: c, head: h, rows: r }) }}")).toBe(1);
    expect(tablesOutsideTheFrame('<table class="govuk-table"></table>')).toBe(1);
    expect(tablesOutsideTheFrame("{% call listTableFrame() %}{{ table({ caption: c }) }}{% endcall %}")).toBe(0);
    expect(tablesOutsideTheFrame('{% call listTableFrame(group.tag) %}<table class="govuk-table"></table>{% endcall %}')).toBe(0);
  });
});
