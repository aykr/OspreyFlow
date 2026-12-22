/**
 * The body width of the Ask page and the Ask safeguards guide (0.7.6 batch: the frozen v9 prototype's `ask.html`, whose conversation column is
 * 960px at a 1440 window and whose drawing fits it). The default column's text is GOV.UK's two-thirds (640px, `plain.css`'s izi 040 cap); these
 * two pages' bodies are drawn under `app-body-wide`, which lifts that cap to 960px for text (a table, a form's controls and the drawing use the
 * width they ask for), and the trace's drawing scales to its column (its viewBox) instead of scrolling sideways.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the Ask page or the guide not drawn under `app-body-wide`, or the class not holding the wide column's text to 960px (054) -> BW1
 *  - the trace's drawing a fixed width wider than its column (no viewBox, or no `max-width: 100%` with `height: auto`)  -> BW2
 *  - the shared frame or another page given the wide measure (`frame.njk`, `layout.njk`, `context-bar.njk`)             -> BW3
 *  - a design-system class in the two views (pack seam)                                                                 -> BW4
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const PAGES = join(import.meta.dirname, "..", "..");
const THEME = join(PAGES, "..", "..", "packages", "themes", "govuk");
const css = readFileSync(join(THEME, "plain.css"), "utf8");
const view = (n: string): string => readFileSync(join(PAGES, "views", n), "utf8");

describe("the Ask page and guide body width", () => {
  // Adviser hand-off 054 (D-215) changed this: there is no 640px cap to lift. The Ask page stands in the wide column (1260px) and its
  // conversation keeps v9's 960px measure under `app-body-wide`; the guide is Help's, in the standard column, its text the column's width.
  it("BW1 both pages draw under app-body-wide, which holds the Ask page's conversation to 960px in the wide column", () => {
    for (const n of ["ask.njk", "ask-safeguards-guide.njk"]) expect(view(n), n).toMatch(/<div class="app-body-wide">/);
    const rule = /\.app-col--wide \.app-body-wide[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/max-width:\s*960px/);
    expect(rule).not.toMatch(/max-width:\s*640px/);
  });
  it("BW2 the trace's drawing has a viewBox and scales to its column", () => {
    const tpl = readFileSync(join(THEME, "ui", "askTrace.njk"), "utf8");
    expect(tpl).toMatch(/<svg class="app-ask-trace__svg"[^>]*viewBox="0 0 900 \{\{ H \}\}"/);
    const rule = /\.app-ask-trace__svg\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/max-width:\s*100%/);
    expect(rule).toMatch(/height:\s*auto/);
  });
  it("BW3 the frame and the other layouts do not carry the wide measure", () => {
    for (const n of ["frame.njk"]) expect(readFileSync(join(THEME, n), "utf8")).not.toContain("app-body-wide");
    for (const n of ["layout.njk", "context-bar.njk"]) expect(view(n)).not.toContain("app-body-wide");
  });
  it("BW4 neither view names a design-system class", () => {
    for (const n of ["ask.njk", "ask-safeguards-guide.njk"]) expect(view(n).replace(/\{#-[\s\S]*?-#\}/g, ""), n).not.toMatch(/class="[^"]*\bgovuk-/);
  });
});
