/**
 * 039 C (p68, p73, p78): the gap between an intro paragraph and the first heading under it, once, in the frame's stylesheet, for a heading drawn
 * with a class (the pack's heading sizes) and for a bare h2 or h3 alike: the Admin pages draw their section headings bare, and the rule named only
 * the classes, so they sat tight under the intro (uxf 009 had fixed the classed ones).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a bare h2 or h3 tight under a paragraph, a list or a description list  -> SPC1
 *  - the rule removed, or narrowed to the classed headings again              -> SPC2 (the same function on the real file and a planted one)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CSS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css");

/** A selector list split at its top-level commas only (the commas inside `:is(...)` stay). */
function topLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      parts.push(list.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(list.slice(from));
  return parts;
}

/** The selectors of the rules that give a margin-top of at least 20px, split into their alternatives. */
function marginRules(css: string): string[] {
  const out: string[] = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const top = /(?:^|;|\s)margin-top:\s*(\d+)px/.exec(m[2] as string)?.[1];
    if (top === undefined || Number(top) < 20) continue;
    out.push(...topLevel(m[1] as string).map((s) => s.trim()));
  }
  return out;
}

/** Whether a bare `h2` and a bare `h3` that follow a paragraph, list or description list in main take the gap. */
function bareHeadingsTakeTheGap(css: string): { h2: boolean; h3: boolean } {
  const joined = marginRules(css).join("\n");
  const follows = (name: string): boolean => new RegExp(`^\\.govuk-template main :is\\(p, ul, ol, dl\\) \\+ :is\\([^)]*\\b${name}\\b[^)]*\\)$`, "m").test(joined);
  return { h2: follows("h2"), h3: follows("h3") };
}

describe("the gap under the intro takes a bare heading too (039 C)", () => {
  const css = readFileSync(CSS, "utf8");

  it("SPC1: a bare h2 and h3 after a paragraph, list or description list take the gap", () => {
    expect(bareHeadingsTakeTheGap(css)).toEqual({ h2: true, h3: true });
  });

  it("SPC2: the same function finds the classed headings alone, and the rule gone", () => {
    const rule = /\.govuk-template main :is\(p, ul, ol, dl\) \+ :is\(h2, h3\) \{[^}]*\}\n/;
    expect(rule.test(css)).toBe(true);
    expect(bareHeadingsTakeTheGap(css.replace(rule, ""))).toEqual({ h2: false, h3: false });
  });
});
