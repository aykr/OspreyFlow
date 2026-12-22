// The library's Ask panel (UX foundations 1.8.0, 0.7.6 F6) on one sample page built in memory, for a real browser, as `uxPatternsPage.ts`
// builds F7's and F8's: `askPanel` drawn by the GOV.UK pack with the `askAnswer` contract's sample (two versions, the first with its trace and
// checklist) as its one turn and the `askComposer` contract's sample as its composer, with GOV.UK Frontend's stylesheet and the pack's
// `plain.css`, and, with scripts on, the modules it stands on bundled by esbuild (`chip-select`, `toggle-button`, `ask-panel`). The browser's
// own request interception serves the page, and what a form posts, said back as words. No server, stack or Conduit. Read by
// `keyboard/ask-panel.spec.ts` and `scripts-off/ask-panel.spec.ts`. No page of the service uses these patterns yet.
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

export const ORIGIN = "https://ask-panel.example.org";
export const SAMPLE_PATH = "/sample";

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const sample = (name: string): Record<string, unknown> =>
  (JSON.parse(readFileSync(join(patternContractFolder(), `${name}.json`), "utf8")) as { params: Record<string, unknown> }).params;
const draw = (name: string, params: Record<string, unknown>): string => env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });

async function bundled(): Promise<string> {
  const out: string[] = [];
  for (const name of ["chip-select", "toggle-button", "ask-panel"]) {
    const made = await build({ entryPoints: [join(PAGES, "modules", `${name}.ts`)], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
    out.push(made.outputFiles[0]?.text ?? "");
  }
  return out.join("\n");
}

const shell = (body: string, script: string): string =>
  '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main">' +
  body + "</main></div>" + (script === "" ? "" : `<script type="module">${script}</script>`) + "</body></html>";

/** The sample page: a heading, a link before, the panel (one turn of two versions, and the composer). */
export function samplePage(script: string): string {
  return shell(
    '<h1 class="govuk-heading-l">Ask AI about this case</h1><p><a class="govuk-link" href="#main" id="before">Before</a></p>' +
      draw("askPanel", { id: "ask-panel", label: "Vance, Ryan and the seized handset", turns: [sample("askAnswer")], composer: sample("askComposer") }),
    script,
  );
}

/** Opens the sample page, with the modules when `scripts` is true (the browser context decides whether scripts run at all). */
export async function openSample(page: Page, scripts: boolean): Promise<void> {
  const html = samplePage(scripts ? await bundled() : "");
  await page.route(`${ORIGIN}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    if (request.method() === "POST") {
      return route.fulfill({ status: 200, contentType: "text/html", body: shell(`<h1 class="govuk-heading-l">Posted</h1><p id="posted-to">${path}</p><p id="posted">${request.postData() ?? ""}</p>`, "") });
    }
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
