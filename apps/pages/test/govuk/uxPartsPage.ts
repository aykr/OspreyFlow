// The library's S.8 parts (UX foundations 1.7.0; 0.7.6 item S.8, D-112: `toolsPanel`, `resizableSidePanel`, `canvasFind`, `matchExplain`) on
// sample pages built in memory, for a real browser: a part's contract sample drawn by the GOV.UK pack, with GOV.UK Frontend's stylesheet and
// the pack's `plain.css`, and, with scripts on, the part's module bundled by esbuild. Built like `uxToolMenuPage.ts` (one helper for the four
// parts of this change, so it meets no other change's page). Read by `keyboard/<part>.spec.ts` and `scripts-off/<part>.spec.ts`. No page of
// the service uses these parts yet.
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

export const ORIGIN = "https://parts.example.org";
export const SAMPLE_PATH = "/sample";

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });

/** A pattern's contract sample. */
export const sampleOf = (name: string): Record<string, unknown> =>
  (JSON.parse(readFileSync(join(patternContractFolder(), `${name}.json`), "utf8")) as { params: Record<string, unknown> }).params;

/** The pattern drawn by the GOV.UK pack; `inside` (markup) is the caller's content, for a pattern called with `{% call %}`. */
export function drawPart(name: string, params: Record<string, unknown>, inside?: string): string {
  const call = inside === undefined ? `{{ ${name}(p) }}` : `{% call ${name}(p) %}{{ inside | safe }}{% endcall %}`;
  return env.renderString(`{% from "ui/${name}.njk" import ${name} %}${call}`, { p: params, inside });
}

async function bundled(module: string): Promise<string> {
  const made = await build({ entryPoints: [join(PAGES, "modules", module)], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
  return made.outputFiles[0]?.text ?? "";
}

/** The whole sample page around `body`: a link before it, `body`, a link after it, and a line the tests write what a page heard into. */
export function samplePage(body: string, script: string): string {
  return (
    '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
    GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main"><h1 class="govuk-heading-l">Sample</h1>' +
    '<p><a class="govuk-link" href="#main" id="before">Before</a></p>' + body + '<p><a class="govuk-link" href="/after" id="after">After</a></p><p id="said" aria-live="polite"></p>' +
    "</main></div>" + (script === "" ? "" : '<script type="module">' + script + "</script>") + "</body></html>"
  );
}

/** Opens the sample page of `body`, with `module` (a file in `modules/`) run when `scripts` is true; any other path is a plain page. */
export async function openPart(page: Page, body: string, module: string, scripts: boolean): Promise<void> {
  const html = samplePage(body, scripts ? await bundled(module) : "");
  await page.route(ORIGIN + "/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Plain page</title><h1>Plain page " + url.pathname + "</h1><p id=\"query\">" + url.search + "</p>" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
