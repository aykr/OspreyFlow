// The library's scripted atoms (UX foundations 1.1.0: `chipSelect`, `toggleButton`, `dialog`) on one sample page built in memory, for a real
// browser: each contract's own sample drawn by the GOV.UK pack, inside a form, with GOV.UK Frontend's stylesheet and the pack's `plain.css`,
// and, with scripts on, the three browser modules bundled by esbuild as the asset build bundles them. No server, stack or Conduit, as
// `keyboard/segmented-measure.spec.ts` renders its sample; the page is served by the browser's own request interception at an address that
// needs no network, so the dialog's scripts-off link is followed to a plain page. Read by `keyboard/ux-atoms.spec.ts` and
// `scripts-off/ux-atoms.spec.ts`. No page of the service uses these atoms yet (F6, F7, P1b adopt them).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Page } from "@playwright/test";
import { build } from "esbuild";
import nunjucks from "nunjucks";

import { contractFolder, packTemplateFolders } from "../../server/pack.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, "..", "..");
const THEME = join(PAGES, "..", "..", "packages", "themes", "govuk");
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(THEME, "plain.css"), "utf8");

export const ORIGIN = "https://atoms.example.org";
export const SAMPLE_PATH = "/sample";
/** The plain page the dialog's sample opener links to, served here as the adopting page will serve it. */
export const PLAIN_PATH = "/sample/send-to-dossier";

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const sample = (name: string): Record<string, unknown> =>
  (JSON.parse(readFileSync(join(contractFolder(), `${name}.json`), "utf8")) as { params: Record<string, unknown> }).params;
const draw = (name: string, params: Record<string, unknown>): string => env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });

async function bundled(): Promise<string> {
  const out: string[] = [];
  for (const name of ["chip-select", "toggle-button", "dialog"]) {
    const made = await build({ entryPoints: [join(PAGES, "modules", `${name}.ts`)], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
    out.push(made.outputFiles[0]?.text ?? "");
  }
  return out.join("\n");
}

const shell = (body: string, script: string): string =>
  '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main"><h1 class="govuk-heading-l">Sample</h1>' +
  body + "</main></div>" + (script === "" ? "" : `<script type="module">${script}</script>`) + "</body></html>";

/** The sample page: the chip select, two toggles (on and off), and the dialog with a field, in a form with Send; Before and After links. */
export function samplePage(script: string): string {
  const dialog = { ...sample("dialog"), html: '<div class="govuk-form-group"><label class="govuk-label" for="note">Note</label><textarea class="govuk-textarea" id="note" name="note" rows="2"></textarea></div>' };
  return shell(
    '<p><a class="govuk-link" href="#main" id="before">Before</a></p><form method="post" action="/sample/sent" id="the-form">' +
      draw("chipSelect", sample("chipSelect")) +
      "<div>" + draw("toggleButton", sample("toggleButton")) + draw("toggleButton", { ...sample("toggleButton"), value: "person-2", text: "Sam Reed", pressed: false }) + "</div>" +
      draw("dialog", dialog) +
      '<button type="submit" class="govuk-button" id="send">Send</button></form><p><a class="govuk-link" href="/after" id="after">After</a></p>',
    script,
  );
}

/** Opens the sample page, with the modules when `scripts` is true (the browser context decides whether scripts run at all). */
export async function openSample(page: Page, scripts: boolean): Promise<void> {
  const html = samplePage(scripts ? await bundled() : "");
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    if (path === PLAIN_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: shell('<h2 class="govuk-heading-m">Send to a dossier</h2><p>The plain page.</p>', "") });
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}
