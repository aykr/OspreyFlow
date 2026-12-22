// The library's scripted patterns (UX foundations 1.4.0: `sendToDossier`, 0.7.6 F7; `selectionBar`, F8) on one sample page built in memory,
// for a real browser, as `uxAtomsPage.ts` builds the atoms': each contract's own sample drawn by the GOV.UK pack, with GOV.UK Frontend's
// stylesheet and the pack's `plain.css`, and, with scripts on, the modules they stand on bundled by esbuild. Three answers to choose from,
// each a `toggleButton`, in a form the selection bar's Send submits; the bar; the send-to-dossier dialog with its opener. The browser's own
// request interception serves the page, the plain page the dialog's link and the bar's Send lead to (the pattern drawn as that page's
// content), and what a form posts, said back as words. No server, stack or Conduit. Read by `keyboard/ux-patterns.spec.ts` and
// `scripts-off/ux-patterns.spec.ts`. No page of the service uses these patterns yet.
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

export const ORIGIN = "https://patterns.example.org";
export const SAMPLE_PATH = "/sample";
/** The plain page the dialog's opener links to and the bar's Send submits to (with GET), and where its form posts (with POST). */
export const PLAIN_PATH = "/sample/send-to-dossier";

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
export const sample = (name: string): Record<string, unknown> =>
  (JSON.parse(readFileSync(join(patternContractFolder(), `${name}.json`), "utf8")) as { params: Record<string, unknown> }).params;
const draw = (name: string, params: Record<string, unknown>): string => env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });

async function bundled(): Promise<string> {
  const out: string[] = [];
  for (const name of ["toggle-button", "dialog", "selection-bar"]) {
    const made = await build({ entryPoints: [join(PAGES, "modules", `${name}.ts`)], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
    out.push(made.outputFiles[0]?.text ?? "");
  }
  return out.join("\n");
}

const shell = (body: string, script: string): string =>
  '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main">' +
  body + "</main></div>" + (script === "" ? "" : `<script type="module">${script}</script>`) + "</body></html>";

/** The sample page: three answers (the first chosen) with a toggle each, the selection bar for them, and the send-to-dossier dialog. */
export function samplePage(script: string): string {
  const answers = [1, 2, 3]
    .map((n) => draw("toggleButton", { name: "answer", value: `turn-${n}`, text: `Answer ${n}`, pressed: n === 1, words: { on: "Selected", off: "Not selected" } }))
    .join("");
  return shell(
    '<h1 class="govuk-heading-l">Sample</h1><p><a class="govuk-link" href="#main" id="before">Before</a></p>' +
      `<form method="get" action="${PLAIN_PATH}" id="answers-form"><div id="answers">${answers}</div></form>` +
      draw("sendToDossier", sample("sendToDossier")) +
      '<p><a class="govuk-link" href="/after" id="after">After</a></p>' +
      '<div style="height:150vh"></div>' +
      draw("selectionBar", { ...sample("selectionBar"), count: 1 }),
    script,
  );
}

/** The plain page: the pattern drawn as its content, Cancel back to the sample page. */
export const plainPage = (): string => shell(draw("sendToDossier", { ...sample("sendToDossier"), plain: { back: SAMPLE_PATH } }), "");

/** Opens the sample page, with the modules when `scripts` is true (the browser context decides whether scripts run at all). */
export async function openSample(page: Page, scripts: boolean): Promise<void> {
  const html = samplePage(scripts ? await bundled() : "");
  await page.route(`${ORIGIN}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    if (path === PLAIN_PATH && request.method() === "POST") {
      return route.fulfill({ status: 200, contentType: "text/html", body: shell(`<h1 class="govuk-heading-l">Posted</h1><p id="posted">${request.postData() ?? ""}</p>`, "") });
    }
    if (path === PLAIN_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: plainPage() });
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
