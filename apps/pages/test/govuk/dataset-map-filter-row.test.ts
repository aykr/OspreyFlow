/**
 * 041 p59 (the Dataset map's filter): the filter's box and its button are one row, the box under its visible label, not a box with the button stacked
 * below it. The form is the page's own (`dataset-map-drawing.njk`); its row is the theme's, once.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the box unlabelled, or the button outside the form's row            -> DMF1 (the template's markup)
 *  - the theme's row rule removed, or the button left to stack            -> DMF2 (the same function on the real file and a planted one)
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const TEMPLATE = readFileSync(new URL("../../tree-govuk/studio/dataset-map-drawing.njk", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../../../../packages/themes/govuk/plain.css", import.meta.url), "utf8");

/** Whether the stylesheet lays the filter form's children in one row, bottom-aligned so the button sits level with the box. */
function oneRow(css: string): boolean {
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  return rules.some((m) => /\.dataset-map-filter\s*$/.test((m[1] as string).trim()) && /display:\s*flex/.test(m[2] as string) && /align-items:\s*flex-end/.test(m[2] as string));
}

describe("the Dataset map's filter is one row (041 p59)", () => {
  it("DMF1: the box has its visible label and the button is in the same form", () => {
    const form = /<form[^>]*class="dataset-map-filter"[\s\S]*?<\/form>/.exec(TEMPLATE)?.[0] ?? "";
    expect(form).toContain("drawWords.filterLabel");
    expect(form).toContain("mapTextField(");
    expect(form).toContain("mapButton(");
  });

  it("DMF2: the theme lays the form out as one row, and the same function finds it gone", () => {
    expect(oneRow(CSS)).toBe(true);
    expect(oneRow(CSS.replace(/\.dataset-map-filter \{[^}]*\}\n/, ""))).toBe(false);
  });
});
