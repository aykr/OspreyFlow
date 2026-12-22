// The library's `loadingOutline` (UX foundations 1.2.0; 0.7.6 F10) on one sample page built in memory, for a real browser: a canvas page in
// small, as the graph and the map are drawn. The region the page's module shows (hidden without a script), with the contract's own sample
// outline in it, and the page's own scripts-off view, a table of the same items. GOV.UK Frontend's stylesheet and the pack's `plain.css`;
// with scripts on, `modules/loading-outline.ts` bundled by esbuild with a small entry that does what an adopting page's module does: shows
// the region, starts the outline, and, when the test calls `window.sampleArrive()`, puts the content in and ends it. No server, stack or
// Conduit, as `uxAtomsPage.ts`. Read by `loading-outline.spec.ts` and `scripts-off/loading-outline.spec.ts`. No page uses it yet.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "@playwright/test";
import { build } from "esbuild";
import nunjucks from "nunjucks";

import { packTemplateFolders, patternContractFolder } from "../../server/pack.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, "..", "..");
const THEME = join(PAGES, "..", "..", "packages", "themes", "govuk");
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(THEME, "plain.css"), "utf8");

export const ORIGIN = "https://outline.example.org";
export const SAMPLE_PATH = "/sample";

export const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "loadingOutline.json"), "utf8")) as { params: Record<string, unknown> }).params;
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const outline = (p: Record<string, unknown> = SAMPLE): string => env.renderString('{% from "ui/loadingOutline.njk" import loadingOutline %}{{ loadingOutline(p) }}', { p });
/** A panel that stands with scripts off (as the Ask panel does), its `rows` outline above its own list, outside any hidden region. */
export const PANEL_OUTLINE = { id: "sample-panel-loading", for: "sample-panel", words: "Loading the answers", shape: "rows" };

/** What an adopting page's module does with the outline. */
const ENTRY = `import { endLoading, loadingOutlineFor, startLoading } from "./loading-outline.ts";
const region = document.getElementById(${JSON.stringify(String(SAMPLE["for"]))});
const outline = loadingOutlineFor(${JSON.stringify(String(SAMPLE["for"]))});
region.hidden = false;
startLoading(outline);
window.sampleArrive = () => {
  const content = document.createElement("div");
  content.id = "sample-content";
  content.className = "sample-content";
  content.textContent = "The picture has come";
  region.append(content);
  endLoading(outline);
};
`;

async function bundled(): Promise<string> {
  const made = await build({ stdin: { contents: ENTRY, resolveDir: join(PAGES, "modules"), loader: "ts" }, bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
  return made.outputFiles[0]?.text ?? "";
}

/** The sample page: the region with the outline in it, a panel with its own outline and list, then the page's own table; Before and After links around them. */
export function samplePage(script: string): string {
  return (
    '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
    GOVUK_CSS + "</style><style>" + PLAIN_CSS + "</style><style>.sample-region { min-height: 320px; }</style></head>" +
    '<body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main"><h1 class="govuk-heading-l">Sample</h1>' +
    '<p><a class="govuk-link" href="#main" id="before">Before</a></p>' +
    `<div class="sample-region" id="${String(SAMPLE["for"])}" role="region" aria-label="The picture" hidden>${outline()}</div>` +
    `<section class="sample-panel" id="sample-panel" aria-label="The answers">${outline(PANEL_OUTLINE)}<ul class="govuk-list" id="plain-list"><li>First answer</li></ul></section>` +
    '<table class="govuk-table" id="plain-view"><caption class="govuk-table__caption">The same items</caption><thead class="govuk-table__head"><tr class="govuk-table__row"><th scope="col" class="govuk-table__header">Item</th></tr></thead><tbody class="govuk-table__body"><tr class="govuk-table__row"><td class="govuk-table__cell">Alpha</td></tr></tbody></table>' +
    '<p><a class="govuk-link" href="/after" id="after">After</a></p></main></div>' +
    (script === "" ? "" : `<script type="module">${script}</script>`) +
    "</body></html>"
  );
}

/** Opens the sample page, with the module when `scripts` is true (the browser context decides whether scripts run at all). */
export async function openSample(page: Page, scripts: boolean): Promise<void> {
  const html = samplePage(scripts ? await bundled() : "");
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
