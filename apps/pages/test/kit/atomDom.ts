/**
 * The library's scripted atoms in a jsdom window (0.7.6 F1, F2, F3): a component's sample drawn by the pack, put in a page with a form
 * around it, and the atom's browser module run on it as a browser runs it once the page has loaded (the module mounts itself on
 * `document`). The browser's names the modules use are taken from the page's own window, as `test/govuk/pipeline-canvas-edit.test.ts`
 * does. jsdom moves no focus on Tab and lays nothing out: the real keys are `test/govuk/keyboard/ux-atoms.spec.ts`'s.
 */
import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { vi } from "vitest";

import { packTemplateFolders } from "../../server/pack.js";

const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "Event", "KeyboardEvent", "MouseEvent", "FocusEvent"];

/** The sample page: the component inside a form with a submit button, a link after it, and nothing else that takes the focus. */
export const atomPage = (body: string): string =>
  `<!DOCTYPE html><html lang="en" class="govuk-template"><head><title>Sample</title></head><body class="govuk-template__body"><main id="main"><h1>Sample</h1><form method="post" action="/x" id="the-form">${body}<button type="submit" id="send">Send</button></form><p><a href="/after" id="after">After</a></p></main></body></html>`;

/** The component drawn by the GOV.UK pack with `params`. */
export function drawn(name: string, params: unknown): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
  return env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });
}

/** The same sample page with no form around the body, for a pattern that brings its own form (0.7.6 F7, F8): a form holds no form. */
export const barePage = (body: string): string =>
  `<!DOCTYPE html><html lang="en" class="govuk-template"><head><title>Sample</title></head><body class="govuk-template__body"><main id="main"><h1>Sample</h1>${body}<p><a href="/after" id="after">After</a></p></main></body></html>`;

/** The page in a jsdom window, with no module run: what a browser with scripts off has. */
export function scriptsOff(body: string, page: (body: string) => string = atomPage): Document {
  return new JSDOM(page(body), { url: "https://pages.example.org/sample" }).window.document;
}

/** The page in a jsdom window, and `load` (the atom's module, imported afresh) run on it. */
export async function scriptsOn(
  body: string,
  load: () => Promise<unknown>,
  page: (body: string) => string = atomPage,
): Promise<{ doc: Document; win: Window & typeof globalThis }> {
  const dom = new JSDOM(page(body), { url: "https://pages.example.org/sample", pretendToBeVisual: true });
  const win = dom.window as unknown as Window & typeof globalThis;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.resetModules();
  await load();
  return { doc: win.document, win };
}

/** A key pressed on the element that has the focus (or on `on`), as the browser sends it. */
export function key(doc: Document, name: string, options: { shift?: boolean; on?: Element } = {}): KeyboardEvent {
  const view = doc.defaultView as Window & typeof globalThis;
  const event = new view.KeyboardEvent("keydown", { key: name, shiftKey: options.shift === true, bubbles: true, cancelable: true });
  (options.on ?? doc.activeElement ?? doc.body).dispatchEvent(event);
  return event;
}

/** A click, as a pointer (or Enter and Space on a native button) gives it. */
export function click(doc: Document, element: Element): void {
  const view = doc.defaultView as Window & typeof globalThis;
  element.dispatchEvent(new view.MouseEvent("click", { bubbles: true, cancelable: true }));
}

/** The serialised page, for axe. */
export const serialised = (doc: Document): string => "<!DOCTYPE html>" + doc.documentElement.outerHTML;

/** What the form sends, as name=value pairs, the way a browser builds it (disabled controls left out). */
export function sent(doc: Document, formId = "the-form"): [string, string][] {
  const view = doc.defaultView as Window & typeof globalThis;
  const form = doc.getElementById(formId) as HTMLFormElement;
  const pairs = new view.FormData(form) as unknown as Iterable<[string, unknown]>;
  return Array.from(pairs, ([k, v]): [string, string] => [k, String(v)]);
}
