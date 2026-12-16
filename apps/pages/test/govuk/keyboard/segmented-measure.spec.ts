// The segmented choice, measured in a real browser (uxf 023; the runner's result 71 on 55c732db0). jsdom and a stylesheet's text cannot see this (rule 15):
// the first fix wrote `min-width: min(max-content, ...)`, which is not valid CSS, so Chromium dropped it and every short label broke letter by letter.
// This renders the pattern's own sample, and a five-choice row, with the pack's real markup and stylesheets (GOV.UK Frontend's, then the theme's), at
// 1440, 1024 and 360, and measures. No server, no stack, no Conduit: a page built in memory. I cannot run a browser; the runner runs it, red on
// 55c732db0 and green on the fix.
//
// Which assertion fails if the invariant is broken:
//  - a declaration of the rule that the browser drops as invalid                          -> SM1 (`CSS.supports` for each declaration)
//  - a short label on two lines, or a label narrower than its own words                   -> SM2, SM3
//  - a row that clips or squeezes, instead of wrapping whole segments                      -> SM4
//  - a single label longer than the screen overflowing it at 360                           -> SM5
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import nunjucks from "nunjucks";

import { packTemplateFolders, patternContractFolder } from "../../../server/pack.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const THEME = join(HERE, "..", "..", "..", "..", "..", "packages", "themes", "govuk");
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(THEME, "plain.css"), "utf8");
const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "segmentedChoice.json"), "utf8")) as { params: Record<string, unknown> }).params;

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const draw = (params: Record<string, unknown>): string => env.renderString('{% from "ui/segmentedChoice.njk" import segmentedChoice %}{{ segmentedChoice(p) }}', { p: params });

const FIVE = {
  name: "five", legend: "Window", items: ["Today", "Tidy", "Any", "This week", "Last thirty days"].map((text, i) => ({ value: String(i), text, checked: i === 0 })),
};
const LONG = { name: "long", legend: "Choose", items: [{ value: "a", text: "A".repeat(60) + " " + "unbroken".repeat(12), checked: true }, { value: "b", text: "Short" }] };

async function open(page: Page, width: number, html: string): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.setContent('<!doctype html><html class="govuk-template"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><main class="govuk-main-wrapper">' + html + "</main></body></html>");
}

interface Box { text: string; width: number; height: number; lineHeight: number; textWidth: number; left: number; top: number; right: number }
async function labels(page: Page): Promise<Box[]> {
  return page.$$eval(".app-segmented .govuk-radios__label", (els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:" + style.font;
      probe.textContent = el.textContent ?? "";
      document.body.appendChild(probe);
      const textWidth = probe.getBoundingClientRect().width;
      probe.remove();
      return { text: (el.textContent ?? "").trim(), width: r.width, height: r.height, lineHeight: Number.parseFloat(style.lineHeight), textWidth, left: r.left, top: r.top, right: r.right };
    }),
  );
}

// Every declaration the segmented rules write: the browser must accept it (a dropped declaration is what 55c732db0 shipped).
const DECLARATIONS: [string, string][] = [
  ["display", "flex"], ["flex-wrap", "wrap"], ["max-width", "100%"], ["flex", "0 0 auto"], ["width", "max-content"], ["max-width", "calc(100vw - 40px)"],
  ["max-width", "none"], ["white-space", "normal"], ["overflow-wrap", "anywhere"], ["position", "relative"], ["box-sizing", "border-box"],
];

test("SM1: every declaration the segmented rules write is valid in this browser (CSS.supports), and the served rule has the width", async ({ page }) => {
  await open(page, 1440, draw(SAMPLE));
  for (const [property, value] of DECLARATIONS) expect(await page.evaluate(([p, v]) => CSS.supports(p as string, v as string), [property, value]), property + ": " + value).toBe(true);
  // The invalid shape that was shipped is refused by the browser, which is what makes the check above able to fail.
  expect(await page.evaluate(() => CSS.supports("min-width", "min(max-content, calc(100vw - 40px))"))).toBe(false);
  const item = await page.$eval(".app-segmented .govuk-radios__item", (el) => ({ width: getComputedStyle(el).width, maxWidth: getComputedStyle(el).maxWidth, flex: getComputedStyle(el).flex }));
  expect(item.flex).toBe("0 0 auto");
  expect(item.maxWidth).not.toBe("none");
  expect(Number.parseFloat(item.width)).toBeGreaterThan(40);
});

for (const width of [1440, 1024, 360]) {
  test("SM2/SM3 at " + String(width) + ": a single-word label is on one line, and every label is at least as wide as its text", async ({ page }) => {
    for (const params of [SAMPLE, FIVE]) {
      await open(page, width, draw(params));
      for (const box of await labels(page)) {
        const oneWord = !box.text.includes(" ");
        if (oneWord) expect(box.height, "a one-word label is one line: " + box.text).toBeLessThan(box.lineHeight * 1.5 + 8);
        expect(box.width + 0.5, "a label is at least as wide as its words: " + box.text).toBeGreaterThanOrEqual(Math.min(box.textWidth, width - 40));
      }
    }
  });

  test("SM4 at " + String(width) + ": the row wraps whole segments, none clipped by the window", async ({ page }) => {
    await open(page, width, draw(FIVE));
    const boxes = await labels(page);
    for (const box of boxes) {
      expect(box.right, "no segment past the window: " + box.text).toBeLessThanOrEqual(width + 0.5);
      expect(box.left, "no segment left of the window: " + box.text).toBeGreaterThanOrEqual(-0.5);
    }
    const rows = new Set(boxes.map((b) => Math.round(b.top)));
    if (width === 360) expect(rows.size, "five segments wrap to more than one row at 360").toBeGreaterThan(1);
    if (width === 1440) expect(rows.size, "five short segments stay on one row at 1440").toBe(1);
  });
}

test("SM5 at 360: a single label longer than the screen wraps its own words and does not overflow the window", async ({ page }) => {
  await open(page, 360, draw(LONG));
  const boxes = await labels(page);
  for (const box of boxes) expect(box.right, "within the window: " + box.text.slice(0, 20)).toBeLessThanOrEqual(360.5);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll, "the page does not scroll sideways").toBeLessThanOrEqual(361);
});
