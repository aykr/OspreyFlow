/**
 * 062: the board's zoom (`modules/board-zoom.ts`) sets the picture's `width` attribute (a percentage of its region); a CSS `width` on
 * `.board-picture` would beat that attribute (a stylesheet rule beats a presentation attribute) and the zoom would do nothing: found by
 * `keyboard/canvas-behaviour.spec.ts` CBD4 and CBK4, red for it. The whole width is for a picture without the attribute only.
 *
 * Which test fails if it is broken (rule 12):
 *  - a rule that gives every `.board-picture` a width, so the zoom's attribute is ignored        -> BZ1
 *  - the whole width taken away from a picture without the attribute (no script)                   -> BZ2
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "design", "primitives.css"), "utf8");
const rules = css.split("\n").filter((line) => /^\.board-picture(?:\s|:|\{)/.test(line) && !/^\.board-picture__/.test(line));

describe("the board picture's width and the zoom", () => {
  it("BZ1: no rule of the picture's own gives it a width the attribute cannot override", () => {
    const widths = rules.filter((line) => /[{;\s]width:/.test(line) && !/min-width|max-width/.test(line.replace(/[a-z-]*width/g, (m) => (m === "width" ? m : "x"))));
    for (const line of widths) expect(line, "a width on the picture must wait for the attribute to be absent").toMatch(/^\.board-picture:not\(\[width\]\)/);
  });
  it("BZ2: a picture without the attribute takes the whole width", () => {
    expect(css).toMatch(/\.board-picture:not\(\[width\]\)\s*\{\s*width:\s*100%/);
  });
});
