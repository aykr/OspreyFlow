/**
 * The Pipeline editor block's tidy white space (the owner's p50, D-254; adviser 043 and 045, against `p50_v9_1440.jpg` and the run 11
 * picture `p50_build_run11_1440.jpg`): in run 11 the toolbar's name field stood over its Rename button with Pipeline: above it, each
 * control carrying a form group's and a button's bottom margin, so the bar was a tall band with a gap under it before the workspace.
 * The bar is one row: the name's label, its field and Rename on a line, no control with a margin of its own, the error (when there is
 * one) above the field.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the name's label, field and Rename not one flex row, or a control in the bar with its own bottom margin      -> PEB6
 *  - the check passing on a stylesheet that lacks them                                                           -> PEB7 (red on planted CSS)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PACKAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages");
/** The layout rules (`design/primitives.css`) and the GOV.UK parts' own margins taken off (`themes/govuk/pages.css`, where a rule naming a GOV.UK class lives: ADR-152 Am. 4). */
const CSS = readFileSync(join(PACKAGES, "design", "primitives.css"), "utf8") + "\n" + readFileSync(join(PACKAGES, "themes", "govuk", "pages.css"), "utf8");

/** The bar rules a stylesheet must hold: returns the ones it lacks. */
export function barRulesMissing(css: string): string[] {
  const need: [string, RegExp][] = [
    ["the name's label, field and Rename on one row", /\.pipeline-editor-block__name\s*\{[^}]*display:\s*flex[^}]*align-items:\s*center/],
    ["the name's error above the field, on its own line", /\.pipeline-editor-block__name \.govuk-error-message\s*\{[^}]*flex-basis:\s*100%/],
    ["no bottom margin on a button in the bar", /\.pipeline-editor-block__bar \.govuk-button[^{]*\{[^}]*margin(-bottom)?:\s*0/],
    ["no margin on a form or paragraph in the bar", /\.pipeline-editor-block__bar form[^{]*\{[^}]*margin:\s*0/],
  ];
  return need.filter(([, re]) => !re.test(css)).map(([name]) => name);
}

describe("the pipeline editor block's bar is one tidy row (p50)", () => {
  it("PEB6: the stylesheet holds the bar's rules", () => {
    expect(barRulesMissing(CSS)).toEqual([]);
  });

  it("PEB7: the check is red on a stylesheet that lacks them", () => {
    expect(barRulesMissing(".pipeline-editor-block__name { font-size: 1.1875rem; }")).toHaveLength(4);
    expect(barRulesMissing(CSS.replace(/\.pipeline-editor-block__bar \.govuk-button[^{]*\{[^}]*\}/, ""))).toEqual(["no bottom margin on a button in the bar"]);
  });
});
