// The library's `toolMenu` pattern (UX foundations 1.3.0; 0.7.6 F12) on one sample page built in memory, for a real browser: the contract's own
// sample drawn by the GOV.UK pack beside a second menu, with GOV.UK Frontend's stylesheet and the pack's `plain.css`, and, with scripts on,
// `modules/tool-menu.ts` bundled by esbuild. Built like `uxAtomsPage.ts` (a separate file, so the two library changes do not meet).
// Read by `keyboard/tool-menu.spec.ts` and `scripts-off/tool-menu.spec.ts`. No page of the service uses the pattern yet.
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

export const ORIGIN = "https://toolmenu.example.org";
export const SAMPLE_PATH = "/sample";

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const sample = (): Record<string, unknown> => (JSON.parse(readFileSync(join(patternContractFolder(), "toolMenu.json"), "utf8")) as { params: Record<string, unknown> }).params;
const draw = (params: Record<string, unknown>): string => env.renderString('{% from "ui/toolMenu.njk" import toolMenu %}{{ toolMenu(p) }}', { p: params });

async function bundled(): Promise<string> {
  const made = await build({ entryPoints: [join(PAGES, "modules", "tool-menu.ts")], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
  return made.outputFiles[0]?.text ?? "";
}

/** The page: a link before, the sample menu "Tools", a second menu "More" (end-aligned), and a link after. */
export function samplePage(script: string): string {
  const body =
    '<p><a class="govuk-link" href="#main" id="before">Before</a></p><div id="bar" style="display:flex;gap:8px;margin-left:200px">' +
    draw(sample()) +
    draw({ ...sample(), id: "more-tools", label: "More", align: "end" }) +
    '</div><p><a class="govuk-link" href="/after" id="after">After</a></p><p id="said" aria-live="polite"></p>';
  return (
    '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
    GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main"><h1 class="govuk-heading-l">Sample</h1>' +
    body + "</main></div>" + (script === "" ? "" : '<script type="module">' + script + "</script>") + "</body></html>"
  );
}

export async function openSample(page: Page, scripts: boolean): Promise<void> {
  const html = samplePage(scripts ? await bundled() : "");
  await page.route(ORIGIN + "/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Plain page</title><h1>Plain page " + path + "</h1>" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
