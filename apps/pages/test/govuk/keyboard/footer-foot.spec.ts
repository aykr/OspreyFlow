// The footer at the window's foot, measured in a real browser (uxf 024 item 3; the runner's adv7 on p17, p33 and p43). jsdom has no layout, so the stylesheet's
// text is guarded in `test/govuk/footer-foot.test.ts` and the numbers are measured here. A page is built in memory with the frame's own structure (the pinned
// rows, the width container with `main` in it, the footer) and GOV.UK Frontend's stylesheet then the theme's, at 1440x900 and 1024x768. No server, no stack. I cannot
// run a browser: the runner runs it, red on a stylesheet without the grid rules and green with them.
//
//  - a short page: the footer's bottom is the window's bottom, nothing beneath it                                   -> FT1
//  - a tall page: the footer follows main with no overlap, and the page is exactly as tall as its content            -> FT2
//  - the width container is as wide as before (960px, centred at 1440): the grid did not shrink or stretch it         -> FT3
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(HERE, "..", "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

const FRAME = (content: string): string =>
  '<!doctype html><html class="govuk-template"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + GOVUK_CSS + "</style><style>" + PLAIN_CSS +
  '</style></head><body class="govuk-template__body"><div class="app-marking-pin" role="region" aria-label="Protective marking"><p>OFFICIAL</p></div>' +
  '<header class="app-frame-header"><p>Header</p></header><div class="app-context-bar" role="region" aria-label="Where you are"><p>Where you are: Home</p></div>' +
  '<div class="govuk-width-container"><main class="govuk-main-wrapper" id="main" tabindex="-1">' + content + "</main></div>" +
  '<footer class="govuk-footer app-footer"><div class="govuk-width-container"><p>Support links</p></div></footer></body></html>';

async function open(page: Page, width: number, height: number, content: string): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.setContent(FRAME(content));
}

const geometry = (page: Page) => page.evaluate(() => {
  const rect = (selector: string): { top: number; bottom: number; width: number; left: number } => {
    const r = (document.querySelector(selector) as Element).getBoundingClientRect();
    return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, width: r.width, left: r.left };
  };
  return { main: rect("main"), footer: rect("footer"), container: rect(".govuk-width-container"), page: document.documentElement.scrollHeight, window: window.innerHeight };
});

for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
  test("FT1 at " + String(width) + ": on a short page the footer's bottom is the window's bottom", async ({ page }) => {
    await open(page, width, height, "<h1>Short</h1><p>One line.</p>");
    const g = await geometry(page);
    expect(g.page, "the page is not taller than the window").toBeLessThanOrEqual(g.window + 1);
    expect(g.footer.bottom, "the footer ends at the window's foot").toBeGreaterThanOrEqual(g.window - 1);
    expect(g.footer.top, "the footer is below main").toBeGreaterThanOrEqual(g.main.bottom - 1);
  });

  test("FT2 at " + String(width) + ": on a tall page the footer follows main, and the page is as tall as its content", async ({ page }) => {
    await open(page, width, height, "<h1>Tall</h1>" + "<p>A line of text.</p>".repeat(120));
    const g = await geometry(page);
    expect(g.footer.top, "no overlap").toBeGreaterThanOrEqual(g.main.bottom - 1);
    expect(g.page, "the page ends at the footer").toBeLessThanOrEqual(g.footer.bottom + 1);
    expect(g.page).toBeGreaterThan(g.window);
  });
}

test("FT3 at 1440: the width container is 960px and centred, as it was before the grid", async ({ page }) => {
  await open(page, 1440, 900, "<h1>Short</h1>");
  const g = await geometry(page);
  expect(Math.round(g.container.width)).toBe(960);
  expect(Math.abs(g.container.left - (1440 - 960) / 2)).toBeLessThanOrEqual(1);
});
