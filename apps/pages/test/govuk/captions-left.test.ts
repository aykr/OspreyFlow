/**
 * 039 A4 (p50, p51, p52): a table's caption is left-aligned over left-aligned rows, once, in the pattern, for every table of every page
 * (the browser's own rule centres a caption). The rule is the theme's, not a page's: a page that draws its own table inherits it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a table's caption centred because its table is not inside a frame the theme names        -> CAP-L1
 *  - the rule removed, or narrowed to one frame again                                          -> CAP-L2 (the same function, on the real file and on a planted one)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CSS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css");

/** The rules of the stylesheet that set a caption's alignment, each with its selector and its text-align. */
function captionAlignments(css: string): { selector: string; align: string }[] {
  const found: { selector: string; align: string }[] = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const align = /text-align:\s*([a-z]+)/.exec(m[2] as string)?.[1];
    if (align && /caption/.test(m[1] as string)) found.push({ selector: (m[1] as string).trim(), align });
  }
  return found;
}

/** Whether the stylesheet left-aligns the caption of any table in the page's main (not one frame's alone). */
const leftEverywhere = (css: string): boolean =>
  captionAlignments(css).some((r) => r.align === "left" && r.selector.split(",").some((s) => /^\.govuk-template main table\s*>\s*caption$/.test(s.trim())));
const centred = (css: string): string[] => captionAlignments(css).filter((r) => r.align === "center").map((r) => r.selector);

describe("a table's caption is left-aligned in the pattern (039 A4)", () => {
  const css = readFileSync(CSS, "utf8");

  it("CAP-L1: the theme left-aligns the caption of every table in the page's main, and centres none", () => {
    expect(leftEverywhere(css)).toBe(true);
    expect(centred(css)).toEqual([]);
  });

  it("CAP-L2: the same function finds the rule gone, narrowed to one frame, or a centred caption", () => {
    const rule = /\.govuk-template main table > caption \{[^}]*\}\n/;
    expect(rule.test(css)).toBe(true);
    expect(leftEverywhere(css.replace(rule, ""))).toBe(false);
    expect(leftEverywhere(css.replace(rule, ".govuk-template .app-list-table > table > caption { text-align: left; }\n"))).toBe(false);
    expect(centred(css + "\n.govuk-table__caption { text-align: center; }\n")).toEqual([".govuk-table__caption"]);
  });
});
