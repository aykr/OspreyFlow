/**
 * The library's `searchAskBar` (UX foundations 1.6.0; the owner's UX-27 and D-112 of 18 December 2026; the frozen v8 prototype's `.ofx-ctx`,
 * `.ctx-stuck`, `.ctx-hide` and the script that sets them): Search and Ask AI are one shared part, drawn by the pack's
 * `ui/searchAskBar.njk` wherever the frame draws them (since 3.0.0 both in the row under the navigation, as the frozen v9 prototype
 * draws them: the Search, `views/frame-search.njk`, then Ask AI, `views/case-bar.njk`), never copied into a page or an area. The row under the navigation (`views/context-bar.njk`) carries
 * the part's Hide: with `modules/search-ask-bar.ts` it stays pinned under the navigation as the page scrolls, shows Hide once pinned, and
 * Hide tucks it away until the reader scrolls back up, when it returns. With scripts off the row is simply in the page, and Hide is not
 * offered. The real scrolls and keys are `test/govuk/keyboard/search-ask-bar.spec.ts`'s and `scripts-off/search-ask-bar.spec.ts`'s.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the part not drawing its Search (a GET form, a search landmark), its Ask (the AI mark), or drawing Hide as markup (it is the script's) -> SB1
 *  - the frame's Search, or the row's Ask, drawn by its own markup rather than the part; the row without the part's Hide              -> SB2
 *  - every signed-in page's row without Hide; the frame not loading the part's module                                                -> SB3
 *  - the row pinned with scripts off, or Hide shown at the page's top                                                                 -> SB4
 *  - Hide not shown once the row is pinned                                                                                           -> SB5
 *  - Hide leaving the focus in a hidden or tucked-away row; the row not tucked away                                                  -> SB6
 *  - the row not returning when the reader scrolls back up (40 px), or returning while they scroll on down                           -> SB7
 *  - the focus left on Hide as it is hidden when the row comes unpinned                                                              -> SB8
 *  - the pin not under the navigation, under the marking, or any movement of the row (none in the prototype; none under reduced motion) -> SB9
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn } from "./atomDom.js";
import { closeAll, openPage } from "./page.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = join(HERE, "..", "..");
const THEME = join(PAGES, "..", "..", "packages", "themes", "govuk");
const CSS = readFileSync(join(THEME, "plain.css"), "utf8");
const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "searchAskBar.json"), "utf8")) as { params: Record<string, unknown> }).params;
const HIDE_LABEL = "Hide this bar until you scroll back up";

afterEach(async () => {
  vi.unstubAllGlobals();
  await closeAll();
});

const page = (body: string): string =>
  `<!DOCTYPE html><html lang="en" class="govuk-template"><head><title>Sample</title></head><body class="govuk-template__body"><header class="app-frame-header"><p>Header</p></header>${body}<main id="main" tabindex="-1"><h1>Sample</h1><p><a href="/after" id="after">After</a></p></main></body></html>`;
const ROW = (inner: string): string =>
  `<div class="app-context-bar" role="region" aria-label="Where you are" data-context-bar data-search-ask-row><div class="app-context-bar__inner"><p class="app-context-bar__where">Where you are: <a href="/cases" id="crumb">Analyse networks</a></p>${inner}</div></div>`;

describe("the part, drawn by the pack", () => {
  it("SB1: the sample draws the Search as a GET search form, Ask with the AI mark, and only a placeholder for Hide (no button); all accessible", async () => {
    // In a region, as the frame draws it (the navigation's and the row's).
    const html = '<div role="region" aria-label="Sample">' + drawn("searchAskBar", SAMPLE) + "</div>";
    const doc = new JSDOM(page(html)).window.document;
    const form = doc.querySelector("form[role=search]");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.getAttribute("action")).toBe("/cases/search");
    expect(form?.querySelector("input[type=hidden][name=case]")?.getAttribute("value")).toBe("c-quay");
    expect(form?.querySelector("label[for=case-bar-q]")?.textContent).toBe("Search this case");
    const ask = Array.from(doc.querySelectorAll("a")).find((a) => (a.textContent ?? "").includes("Ask AI about this case"));
    expect(ask?.getAttribute("href")).toBe("/cases/ask?case=c-quay");
    expect(ask?.querySelector("[data-ai-mark]")?.textContent).toBe("AI");
    // Hide needs a script, so the server draws no button: an empty, hidden placeholder holds its words for the module (SB9b makes it).
    expect(doc.querySelector("button[data-search-ask-hide]")).toBeNull();
    const slot = doc.querySelector<HTMLElement>("[data-search-ask-hide]");
    expect(slot?.hidden).toBe(true);
    expect(slot?.tagName).toBe("SPAN");
    expect(slot?.textContent).toBe("");
    expect(slot?.getAttribute("data-words")).toBe("Hide");
    expect(slot?.getAttribute("data-label")).toBe(HIDE_LABEL);
    expect(await accessibilityProblems(page(html))).toEqual([]);
  });

  it("SB10 (0.7.6 F4): Ask may carry the Ask safeguards guide as a plain link beside the button; without it none is drawn", () => {
    const withGuide = new JSDOM(page('<div role="region" aria-label="Sample">' + drawn("searchAskBar", SAMPLE) + "</div>")).window.document;
    const ask = Array.from(withGuide.querySelectorAll("a")).find((a) => (a.textContent ?? "").includes("Ask AI about this case"));
    const guide = ask?.nextElementSibling;
    expect(guide?.tagName).toBe("A");
    expect(guide?.textContent).toBe("Ask safeguards guide");
    expect(guide?.getAttribute("href")).toBe("/help/ask-safeguards?case=c-quay");
    expect(guide?.className).not.toContain("govuk-button");
    const bare = { ...SAMPLE, ask: { words: "Ask AI about this case", href: "/cases/ask?case=c-quay" } };
    expect(drawn("searchAskBar", bare)).not.toContain("Ask safeguards guide");
  });

  it("SB2: the frame's Search and the row's Ask are the part's (no form or AI mark of their own); the row carries the part's Hide", () => {
    const nav = readFileSync(join(PAGES, "views", "frame-search.njk"), "utf8");
    const bar = readFileSync(join(PAGES, "views", "case-bar.njk"), "utf8");
    const row = readFileSync(join(PAGES, "views", "context-bar.njk"), "utf8");
    for (const [name, source] of [["frame-search", nav], ["case-bar", bar], ["context-bar", row]] as const) {
      expect(source, name).toMatch(/import searchAskBar/);
      expect(source, name).toMatch(/\{\{ searchAskBar\(/);
      expect(source, name).not.toMatch(/<form\b/);
      expect(source, name).not.toMatch(/aiMark\(|barSearch\(/);
    }
    expect(row).toMatch(/data-search-ask-row/);
    expect(row).toMatch(/hide: \{/);
  });
});

describe("Hide is the script's", () => {
  it("SB9b: the module makes Hide from the placeholder: a real button, its words and spoken name, hidden, the row's last stop", async () => {
    const { row, hide } = await mounted();
    expect(hide.type).toBe("button");
    expect(hide.hidden).toBe(true);
    expect(hide.textContent).toBe("Hide");
    expect(hide.getAttribute("aria-label")).toBe(HIDE_LABEL);
    expect(row.querySelector("span[data-search-ask-hide]")).toBeNull();
    const stops = Array.from(row.querySelectorAll("a, button"));
    expect(stops[stops.length - 1]).toBe(hide);
  });
});

describe("the frame", () => {
  it.each([
    ["Home", "/", "home"],
    ["a case's page", "/cases?case=c-quay", "case-page"],
  ])("SB3: %s has the row with Hide's placeholder (no button as served), and the frame loads the part's module", async (name, path, rec) => {
    const opened = await openPage(path, { recording: rec });
    expect(opened.status, name).toBe(200);
    const doc = new JSDOM(opened.html).window.document;
    const row = doc.querySelector(".app-context-bar[data-search-ask-row]");
    expect(row, name).not.toBeNull();
    // As served, Hide is no stop at all (no button in the markup); the module makes it at the row's end (SB9b).
    expect(row?.querySelector("button[data-search-ask-hide]"), name).toBeNull();
    const slot = row?.querySelector<HTMLElement>("[data-search-ask-hide]");
    expect(slot?.hidden, name).toBe(true);
    expect(slot?.getAttribute("data-label")).toBe(HIDE_LABEL);
    // One search landmark, the row's since UX foundations 3.0.0 (v9; adviser 045 item 2), and one Hide. Home's is the page's own, under
    // its heading (v9's search-first Home, adviser 045 item 3): the same frame search, the row holding none.
    expect(doc.querySelectorAll("[role=search]")).toHaveLength(1);
    expect((name === "Home" ? doc.querySelector("main") : row)?.querySelector("form[role=search][data-frame-search]"), name).not.toBeNull();
    expect(doc.querySelectorAll("[data-search-ask-hide]")).toHaveLength(1);
    const frame = readFileSync(join(THEME, "frame.njk"), "utf8");
    expect(frame).toMatch(/assetIfBuilt\('modules\/search-ask-bar\.ts'\)/);
  });
});

/** The row in a jsdom window, the part's module run on it; the row's place on the screen and the page's scroll given by the test. */
async function mounted(inner = '<a href="/ask" id="ask">Ask AI about this case</a><span data-search-ask-hide data-words="Hide" data-label="' + HIDE_LABEL + '" hidden></span>') {
  const dom = new JSDOM(page(ROW(inner)), { url: "https://pages.example.org/sample", pretendToBeVisual: true });
  const win = dom.window as unknown as Window & typeof globalThis;
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Event"]) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  const doc = win.document;
  const row = doc.querySelector<HTMLElement>("[data-search-ask-row]") as HTMLElement;
  let y = 0;
  // The row's top: its own place in the page (120 px down) less the scroll, held at the pin (79 px) while it is pinned.
  row.getBoundingClientRect = () => {
    const natural = 120 - y;
    const top = row.getAttribute("data-search-ask-pin") === "on" ? Math.max(79, natural) : natural;
    return { top, bottom: top + 51, left: 0, right: 1024, width: 1024, height: 51, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  };
  Object.defineProperty(win, "scrollY", { configurable: true, get: () => y });
  const scrollTo = (to: number): void => {
    y = to;
    win.dispatchEvent(new win.Event("scroll"));
  };
  vi.resetModules();
  await import("../../modules/search-ask-bar.js");
  // Hide is the module's: it replaces the server's placeholder with the real button as it mounts.
  const hide = doc.querySelector<HTMLButtonElement>("button[data-search-ask-hide]") as HTMLButtonElement;
  return { doc, win, row, hide, scrollTo };
}

describe("with scripts off, and the module", () => {
  it("SB4: with scripts off the row is not pinned and offers no Hide; with the module, at the page's top, it is pinned but Hide is not shown", async () => {
    const off = new JSDOM(page(ROW('<span data-search-ask-hide data-words="Hide" data-label="' + HIDE_LABEL + '" hidden></span>'))).window.document;
    expect(off.querySelector("[data-search-ask-row]")?.hasAttribute("data-search-ask-pin")).toBe(false);
    expect(off.querySelector("button[data-search-ask-hide]")).toBeNull();
    const { row, hide, doc } = await mounted();
    expect(row.getAttribute("data-search-ask-pin")).toBe("on");
    expect(doc.documentElement.getAttribute("data-search-ask-pin")).toBe("on");
    expect(hide.hidden).toBe(true);
  });

  it("SB5: once the row is pinned under the navigation Hide is shown; back at the top it is not", async () => {
    const { hide, scrollTo } = await mounted();
    scrollTo(30);
    expect(hide.hidden).toBe(true);
    scrollTo(400);
    expect(hide.hidden).toBe(false);
    scrollTo(0);
    expect(hide.hidden).toBe(true);
  });

  it("SB6: Hide tucks the row away, hides itself, and puts the focus on the main landmark, never in the row", async () => {
    const { doc, row, hide, scrollTo } = await mounted();
    scrollTo(400);
    hide.focus();
    hide.click();
    expect(row.getAttribute("data-search-ask-pin")).toBe("tucked");
    expect(doc.documentElement.hasAttribute("data-search-ask-pin")).toBe(false);
    expect(hide.hidden).toBe(true);
    expect(doc.activeElement?.id).toBe("main");
    expect(row.contains(doc.activeElement)).toBe(false);
  });

  it("SB7: tucked away, it stays away as the reader scrolls on down, and returns pinned, with Hide, once they scroll back up 40 px", async () => {
    const { row, hide, scrollTo } = await mounted();
    scrollTo(400);
    hide.click();
    scrollTo(700);
    scrollTo(1200);
    expect(row.getAttribute("data-search-ask-pin")).toBe("tucked");
    scrollTo(1170);
    expect(row.getAttribute("data-search-ask-pin")).toBe("tucked");
    scrollTo(1150);
    expect(row.getAttribute("data-search-ask-pin")).toBe("on");
    expect(hide.hidden).toBe(false);
  });

  it("SB8: the row coming unpinned while Hide has the focus moves the focus to the row's stop before it, never into the hidden button", async () => {
    const { doc, hide, scrollTo } = await mounted();
    scrollTo(400);
    hide.focus();
    expect(doc.activeElement).toBe(hide);
    scrollTo(0);
    expect(hide.hidden).toBe(true);
    expect(doc.activeElement?.id).toBe("ask");
  });
});

describe("the pin's look", () => {
  it("SB9: pinned at the navigation's foot (79 px), under the marking and the navigation, static when tucked or printed, and nothing moves", () => {
    const pinned = /\.app-context-bar\[data-search-ask-pin="on"\]\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    expect(pinned).toMatch(/position:\s*sticky/);
    expect(pinned).toMatch(/top:\s*79px/);
    const z = Number(/z-index:\s*(\d+)/.exec(pinned)?.[1] ?? "NaN");
    expect(z).toBeLessThan(1000); // the navigation's 1000 and the marking's 1001 stay over it
    expect(CSS).not.toMatch(/\.app-context-bar\[data-search-ask-pin[^\]]*\][^{]*\{[^}]*(transition|animation)/);
    expect(CSS).toMatch(/@media print\s*\{[^}]*\.app-context-bar\[data-search-ask-pin\]\s*\{[^}]*position:\s*static/);
    expect(CSS).toMatch(/\.app-marking-pin \{ position: sticky; top: 0; z-index: 1001; \}/);
  });
});
