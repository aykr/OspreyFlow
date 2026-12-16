/**
 * uxf 018 part 2 and 021: the Load data pages' heading is no lower than 340px at 1440x900 (the refrozen prototype's seven-section Load data page puts
 * its h1 at 340; ours was 377 on p59 and 446 on the Pipeline editor: the runner's adv6 numbers).
 *
 * jsdom has no layout, so this cannot measure the h1's top. It is the structural proxy the brief asks for: each part above the h1 has a stated
 * maximum, the maxima add up to no more than the target, and the markup puts the heading first in its column. The runner measures the real top with
 * adv6's script on the trial.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the steps band two rows tall (the status drawn beside the step's name until the row wrapped)          -> LH1
 *  - the space above the dataset bar or under it growing back                                              -> LH2, LH3
 *  - the sub-tabs drawn above the page's heading (the Pipeline editor's 446)                               -> LH4
 *  - the parts' maxima adding up to more than the target                                                   -> LH5
 *  - each of those checks passing on CSS or markup that breaks it                                          -> LH6 (planted)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLAIN_CSS = readFileSync(join(PAGES, "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const read = (...parts: string[]): string => readFileSync(join(PAGES, ...parts), "utf8");

/** The target (uxf 021): the h1's top at 1440x900, in pixels. */
export const TARGET = 340;
/** What stands above the Studio's own share at 1440x900, measured by the runner (adv6): classification strip 29, header 92, context bar 51. */
export const ABOVE_THE_STUDIO = 172;
/** The sizes that are not the stylesheet's to choose: a numbered circle (1.5rem) and the dataset bar's one line with its padding, closed form. */
const PILL = 24;
const BAR_LINE = 25;
/** What the runner's measurement had above the model (uxf 028, runner 75): the Pipeline editor's h1 was at 341 where the parts modelled here add up to 302 (172 + 41 + 24 + 45 + 20). The model leaves out the status line under a step (the band is about 54 tall, not 41),
 * borders, the context bar's own padding and rounding: 39px in all, held as measured so the sum predicts what the runner sees (-19 as first built: 341). */
export const UNMODELLED = 39;
/** The closed dataset bar on p59 drew 10px taller than the Pipeline editor's link form (351 against 341): the `details` and the link sat on a baseline in a flex row, the summary's 16px
 * line against the paragraph's 25px one. Pinning each part of the bar's line to the same 25px line removes it. */
export const DETAILS_EXCESS = 10;

const rule = (css: string, selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?:^|[\\s,}])" + escaped + "\\s*\\{([^}]*)\\}", "m").exec(css)?.[1] ?? "";
};
const px = (declarations: string, property: string): number | undefined => {
  const found = new RegExp("(?:^|;|\\s)" + property + ":\\s*(-?\\d+)px", "m").exec(declarations);
  return found ? Number(found[1]) : undefined;
};
/** `padding: a b c d` or `padding: a b c` or `a b` or `a`: the top and bottom, in pixels. */
const verticalPadding = (declarations: string): [number, number] => {
  const found = /(?:^|;|\s)padding:\s*([^;]+)/.exec(declarations)?.[1]?.trim().split(/\s+/).map((v) => Number.parseInt(v, 10));
  if (!found || found.some(Number.isNaN)) return [0, 0];
  const [a = 0, b = a, c = a, d = b] = found;
  void d;
  return [a, c];
};

/** `margin: a b c [d]`: the bottom (the third value, or the first when there are fewer). */
const marginBottom = (declarations: string): number => {
  const found = /(?:^|;|\s)margin:\s*([^;]+)/.exec(declarations)?.[1]?.trim().split(/\s+/).map((v) => Number.parseInt(v, 10));
  if (!found || found.some(Number.isNaN)) return 0;
  return found[2] ?? found[0] ?? 0;
};

export interface Parts { steps: number; mainTop: number; bar: number; gap: number; stepsAreOneRow: boolean; barLinePinned: boolean }

/** What each part above the heading adds, read from the stylesheet's own numbers. */
export function partsAboveTheHeading(css: string): Parts {
  const step = rule(css, ".app-steps__step");
  const [top, bottom] = verticalPadding(step);
  const border = px(step, "border-bottom") ?? 3;
  const bar = rule(css, ".app-dataset-bar");
  const [barTop, barBottom] = verticalPadding(bar);
  return {
    steps: top + Math.max(PILL, 0) + bottom + border,
    mainTop: px(rule(css, 'main[data-page="load-data"]'), "padding-top") ?? 40,
    bar: barTop + BAR_LINE + barBottom,
    gap: px(bar, "margin-bottom") ?? marginBottom(bar),
    barLinePinned: /\.app-dataset-bar__line\s*>\s*\*[^{]*\{[^}]*line-height:\s*25px/.test(css) && /\.app-dataset-bar__line\s*\{[^}]*align-items:\s*center/.test(css),
    stepsAreOneRow: /display:\s*grid/.test(step) && /grid-row:\s*1\s*\/\s*span\s*2/.test(rule(css, ".app-steps__step::before")),
  };
}

/** The order of the heading and the sub-tabs in a template: the heading first wherever both are drawn. */
export function tabsBeforeAHeading(source: string): boolean {
  const lines = source.split("\n");
  let tabsAt = -1;
  for (const [i, line] of lines.entries()) {
    if (/frameSubTabs\(\{/.test(line)) tabsAt = i;
    if (/<h1>/.test(line) && tabsAt >= 0 && !/\{% macro pipelineTabs/.test(lines[tabsAt] ?? "")) return true;
  }
  return false;
}

describe("Load data's frame height (uxf 018 part 2, 021)", () => {
  it("LH1: the steps are one row: each step's status sits under its name, beside the number, so the band does not wrap into two", () => {
    expect(partsAboveTheHeading(PLAIN_CSS).stepsAreOneRow).toBe(true);
  });

  it("LH2: the space above the dataset bar is the prototype's 24px or less", () => {
    expect(partsAboveTheHeading(PLAIN_CSS).mainTop).toBeLessThanOrEqual(24);
  });

  it("LH3: the space under the dataset bar is 20px or less", () => {
    expect(partsAboveTheHeading(PLAIN_CSS).gap).toBeLessThanOrEqual(20);
  });

  it("LH4: the Pipeline editor and the frame draw the heading before the sub-tabs, and name the page for the stylesheet", () => {
    for (const file of [["tree-govuk", "pipelines.njk"], ["views", "studio", "frame.njk"]] as const) {
      const source = read(...file);
      expect(tabsBeforeAHeading(source), file.join("/")).toBe(false);
      expect(source, file.join("/")).toMatch(/\{% set pageKey = "load-data" %\}/);
    }
  });

  it("LH5: the parts add up to the target or less on both pages: " + String(TARGET) + "px at 1440x900 (uxf 028: the Pipeline editor 341 and p59 351 were over)", () => {
    const p = partsAboveTheHeading(PLAIN_CSS);
    const sum = ABOVE_THE_STUDIO + p.steps * (p.stepsAreOneRow ? 1 : 2) + p.mainTop + p.bar + p.gap + UNMODELLED;
    // A band that is not one row wraps into two (the runner measured 95 for it: two rows of 48), so it counts twice.
    expect(sum, "the Pipeline editor's heading (the bar a link)").toBeLessThanOrEqual(TARGET);
    expect(sum + (p.barLinePinned ? 0 : DETAILS_EXCESS), "p59's heading (the bar's closed details)").toBeLessThanOrEqual(TARGET);
  });

  it("LH7 (uxf 028): the sum is what the runner measured on the first build: 341 and 351, so the model is not a flattering one", () => {
    const first = partsAboveTheHeading(PLAIN_CSS.replace(/(main\[data-page="load-data"\]\s*\{[^}]*padding-top:\s*)\d+px/, "$124px").replace(/(\.app-dataset-bar\s*\{[^}]*padding:\s*)[\d]+px/, "$110px").replace(/\.app-dataset-bar__line\s*>\s*\*/, ".app-dataset-bar__unpinned"));
    expect(first.mainTop).toBe(24);
    expect(ABOVE_THE_STUDIO + first.steps + first.mainTop + first.bar + first.gap + UNMODELLED).toBe(341);
    expect(ABOVE_THE_STUDIO + first.steps + first.mainTop + first.bar + first.gap + UNMODELLED + (first.barLinePinned ? 0 : DETAILS_EXCESS)).toBe(351);
  });

  it("LH6: the checks are red on a stylesheet and a template that break them (planted)", () => {
    const old = PLAIN_CSS
      .replace(/(\.app-steps__step\s*\{[^}]*)display:\s*grid;?/, "$1")
      .replace(/(\.app-dataset-bar\s*\{[^}]*)margin-bottom:\s*20px/, "$1margin-bottom: 25px")
      .replace(/(main\[data-page="load-data"\]\s*\{[^}]*)padding-top:\s*\d+px/, "$1padding-top: 40px");
    expect(old).not.toBe(PLAIN_CSS);
    const p = partsAboveTheHeading(old);
    expect(p.stepsAreOneRow).toBe(false);
    expect(p.mainTop).toBeGreaterThan(24);
    const planted = '{% call frameSideNav(x) %}\n{{ frameSubTabs({ label: "t", groups: [] }) }}\n<h1>{{ pv.pipeline.name }}</h1>\n{% endcall %}';
    expect(tabsBeforeAHeading(planted)).toBe(true);
    expect(tabsBeforeAHeading('<h1>x</h1>\n{{ frameSubTabs({ label: "t", groups: [] }) }}')).toBe(false);
  });
});
