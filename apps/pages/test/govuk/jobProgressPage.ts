// The library's `jobProgress` pattern (UX foundations 1.5.0; 0.7.6 F11) on a sample page built in memory, for a real browser: the contract's
// own sample drawn by the GOV.UK pack inside a form, with GOV.UK Frontend's stylesheet and the pack's `plain.css`, and, with scripts on,
// `modules/job-progress.ts` bundled by esbuild as the asset build bundles it. No server, stack or Conduit, as `uxAtomsPage.ts` does: the
// browser's own request interception serves the page, the form's post, the status page (HTML) and the status address (JSON), the last
// from a list of answers the spec sets. Read by `keyboard/job-progress.spec.ts` and `scripts-off/job-progress.spec.ts`. No page of the
// service uses the pattern yet (Pipeline runs, Undo a run, report exports and Ask would adopt it).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Page, Request } from "@playwright/test";
import { build } from "esbuild";
import nunjucks from "nunjucks";

import { packTemplateFolders, patternContractFolder } from "../../server/pack.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, "..", "..");
const THEME = join(PAGES, "..", "..", "packages", "themes", "govuk");
const require = createRequire(import.meta.url);
const GOVUK_CSS = readFileSync(join(dirname(require.resolve("govuk-frontend/package.json")), "dist", "govuk", "govuk-frontend.min.css"), "utf8");
const PLAIN_CSS = readFileSync(join(THEME, "plain.css"), "utf8");

export const ORIGIN = "https://jobs.example.org";
export const SAMPLE_PATH = "/sample";
export const STATUS_PATH = "/sample/jobs/ask-1";
export const RESULT_PATH = "/sample/answer";
export const POLL_MS = 2_000;

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "jobProgress.json"), "utf8")) as { params: Record<string, unknown> }).params;
const draw = (params: Record<string, unknown>): string => env.renderString('{% from "ui/jobProgress.njk" import jobProgress %}{{ jobProgress(p) }}', { p: params });

/** The job in each state, in the sample's words (waiting is the prototype's Ask wait line; the rest are proposed). */
export const JOBS = {
  waiting: SAMPLE["job"] as Record<string, unknown>,
  running: { state: "running", words: "Harbour Small is answering." },
  done: { state: "done", words: "Answered.", result: { href: RESULT_PATH, text: "Read the answer" } },
  failed: { state: "failed", words: "No answer.", failure: "The model did not answer within 15 minutes. Nothing was saved." },
} as const;

async function bundled(): Promise<string> {
  const made = await build({ entryPoints: [join(PAGES, "modules", "job-progress.ts")], bundle: true, write: false, format: "esm", target: "es2018", logLevel: "silent" });
  return made.outputFiles[0]?.text ?? "";
}

const shell = (body: string, script: string): string =>
  '<!doctype html><html lang="en" class="govuk-template"><head><meta charset="utf-8"><title>Sample</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  GOVUK_CSS + "</style><style>" + PLAIN_CSS + '</style></head><body class="govuk-template__body"><div class="govuk-width-container"><main class="govuk-main-wrapper" id="main"><h1 class="govuk-heading-l">Ask</h1>' +
  body + "</main></div>" + (script === "" ? "" : `<script type="module">${script}</script>`) + "</body></html>";

/** The page with the question's form and the job's button, and the job as the server last read it (none: not asked yet). */
export function askPage(job: Record<string, unknown> | null, script: string): string {
  return shell(
    '<p><a class="govuk-link" href="#main" id="before">Before</a></p><form method="post" action="/sample/ask" id="the-form">' +
      '<div class="govuk-form-group"><label class="govuk-label" for="q">Your question</label><textarea class="govuk-textarea" id="q" name="question" rows="2">Who visited Vance?</textarea></div>' +
      draw({ ...SAMPLE, job: job === null ? null : { ...job, href: STATUS_PATH } }) +
      '</form><p><a class="govuk-link" href="/after" id="after">After</a></p>',
    script,
  );
}

/** The status page with scripts off: the job's state alone, as a page serves it at its status address. */
export function statusPage(job: Record<string, unknown>): string {
  return shell(draw({ id: "ask-job", job: { ...job, href: STATUS_PATH }, words: SAMPLE["words"] }), "");
}

export interface Served {
  /** The status address's JSON answers, in order; the last is repeated. */
  answers: Record<string, unknown>[];
  /** Every read of the status address as JSON. */
  reads: Request[];
  /** Every post of the form. */
  posts: Request[];
  /** Holds the form's post until it is called, so that the page in between can be seen. */
  holdPost: Promise<void> | null;
  /** The job as the status page (HTML) draws it. */
  statusJob: Record<string, unknown>;
}

/** Opens the sample page, with the module when `scripts` is true, drawn with `job`. */
export async function openSample(page: Page, scripts: boolean, job: Record<string, unknown> | null, served: Served): Promise<void> {
  const script = scripts ? await bundled() : "";
  await page.route(`${ORIGIN}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === SAMPLE_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: askPage(job, script) });
    if (path === "/sample/ask" && request.method() === "POST") {
      served.posts.push(request);
      if (served.holdPost !== null) await served.holdPost;
      return route.fulfill({ status: 200, contentType: "text/html", body: askPage(JOBS.waiting, script) });
    }
    if (path === STATUS_PATH && (request.headers()["accept"] ?? "").includes("application/json")) {
      served.reads.push(request);
      const answer = served.answers.length > 1 ? served.answers.shift() : served.answers[0];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(answer ?? JOBS.waiting) });
    }
    if (path === STATUS_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: statusPage(served.statusJob) });
    if (path === RESULT_PATH) return route.fulfill({ status: 200, contentType: "text/html", body: shell('<p class="govuk-body">The answer.</p>', "") });
    return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
  });
  await page.goto(ORIGIN + SAMPLE_PATH);
}

export const served = (answers: Record<string, unknown>[] = [JOBS.waiting], statusJob: Record<string, unknown> = JOBS.waiting): Served => ({
  answers: [...answers],
  reads: [],
  posts: [],
  holdPost: null,
  statusJob,
});
