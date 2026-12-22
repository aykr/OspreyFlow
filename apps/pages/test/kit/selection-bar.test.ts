/**
 * The library's `selectionBar` pattern (UX foundations 1.4.0; 0.7.6 F8; the frozen v8 prototype's `ask.html` `.selbar` and `graph.html`
 * `selbar()`): a count in words, the caller's actions, and Clear, in a labelled region. With scripts off it is what the server drew: links and
 * form buttons that work alone. With scripts on (`modules/selection-bar.ts`) it counts the pressed `toggleButton`s in the container it is for,
 * says a change of count politely (a status, `aria-live`), hides itself when nothing is chosen, and Clear lets go of every one in place.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - not a region with a name, or the count not in the caller's words (one and many)                              -> SB1, SB2
 *  - an action not a link or a form's submit button, or Clear missing                                              -> SB1
 *  - scripts on: the count not the pressed toggles' number, or the bar shown when nothing is chosen                -> SB3
 *  - a press not changing the count, or the change not said in a polite live status                               -> SB4
 *  - Clear not letting every toggle go, navigating away, or leaving the focus on the hidden bar                   -> SB5
 *  - a bar for no container on the page changed by the script (its links must still work)                         -> SB6
 *  - a caller's words not escaped                                                                                 -> SB7
 *  - the bar not accessible, drawn or scripted                                                                    -> SB8
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { barePage, click, drawn, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "selectionBar.json"), "utf8")) as { params: Record<string, unknown> }).params;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The answers to choose from, each a `toggleButton`, in the form the bar's Send submits; then the bar. */
function page(bar: Record<string, unknown> = SAMPLE, pressed: boolean[] = [true, true, false]): string {
  const toggles = pressed
    .map((on, i) => drawn("toggleButton", { name: "answer", value: `turn-${i + 1}`, text: `Answer ${i + 1}`, pressed: on, words: { on: "Selected", off: "Not selected" } }))
    .join("");
  return `<form method="get" action="/sample/send-to-dossier" id="answers-form"><div id="answers">${toggles}</div></form>` + drawn("selectionBar", bar);
}

const load = async () => {
  await import("../../modules/toggle-button.js");
  await import("../../modules/selection-bar.js");
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const parts = (doc: Document) => ({
  region: doc.querySelector<HTMLElement>("[role=region]"),
  count: doc.querySelector("[data-selection-count]"),
  status: doc.querySelector("[data-selection-status]"),
  toggle: (n: number) => doc.querySelectorAll<HTMLButtonElement>("#answers button[aria-pressed]")[n] as HTMLButtonElement,
  clear: doc.querySelector<HTMLElement>("[data-selection-clear]"),
});

describe("selectionBar with scripts off", () => {
  it("SB1: a named region with the count in words, the actions as a link or a form's submit button, and Clear", () => {
    const doc = scriptsOff(page({ ...SAMPLE, actions: [...(SAMPLE.actions as unknown[]), { text: "Show on the map", href: "/sample/map" }] }), barePage);
    const { region, count, clear } = parts(doc);
    expect(region?.getAttribute("aria-label")).toBe("Selected answers");
    expect(region?.hasAttribute("hidden")).toBe(false);
    expect(words(count)).toBe("2 answers selected");
    const send = region?.querySelector<HTMLButtonElement>("button");
    expect(words(send)).toBe("Send to a dossier");
    expect(send?.type).toBe("submit");
    expect(send?.form?.id).toBe("answers-form");
    expect(send?.getAttribute("formaction")).toBe("/sample/send-to-dossier");
    expect(send?.getAttribute("formmethod")).toBe("get");
    expect(region?.querySelector("a[href='/sample/map']")?.textContent).toBe("Show on the map");
    expect(words(clear)).toBe("Clear");
    expect(clear?.getAttribute("href")).toBe("/sample?selected=");
    expect(Array.from(region?.children ?? []).map(words)).toEqual(["2 answers selected", "Send to a dossier", "Show on the map", "Clear"]);
  });

  it("SB2: one is said in the caller's one word, and Clear may be a form's button", () => {
    const doc = scriptsOff(page({ ...SAMPLE, count: 1, words: { one: "selected", many: "selected" }, clear: { text: "Clear (Esc)", button: { form: "answers-form", formaction: "/sample/clear" } } }), barePage);
    expect(words(parts(doc).count)).toBe("1 selected");
    const clear = parts(doc).clear as HTMLButtonElement;
    expect(words(clear)).toBe("Clear (Esc)");
    expect(clear.tagName).toBe("BUTTON");
    expect(clear.type).toBe("submit");
    expect(clear.getAttribute("formaction")).toBe("/sample/clear");
  });
});

describe("selectionBar with scripts on", () => {
  it("SB3: the count is the number of pressed toggles in its container, and the bar is hidden when none is", async () => {
    const { doc } = await scriptsOn(page({ ...SAMPLE, count: 5 }, [true, false, false]), load, barePage);
    expect(words(parts(doc).count)).toBe("1 answer selected");
    expect(parts(doc).region?.hidden).toBe(false);
    const none = await scriptsOn(page(SAMPLE, [false, false, false]), load, barePage);
    expect(parts(none.doc).region?.hidden).toBe(true);
  });

  it("SB4: a press changes the count, and the change is said in a polite live status", async () => {
    const { doc } = await scriptsOn(page(), load, barePage);
    const { status } = parts(doc);
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.getAttribute("role")).toBe("status");
    expect(words(status)).toBe("");
    click(doc, parts(doc).toggle(2));
    expect(words(parts(doc).count)).toBe("3 answers selected");
    expect(words(status)).toBe("3 answers selected");
    click(doc, parts(doc).toggle(0));
    click(doc, parts(doc).toggle(1));
    expect(words(parts(doc).count)).toBe("1 answer selected");
    expect(words(status)).toBe("1 answer selected");
    // The live status is outside the region, so it is still in the page when the region is hidden.
    expect(parts(doc).region?.contains(status)).toBe(false);
  });

  it("SB5: Clear lets every toggle go in place, hides the bar, says so, and puts the focus on the first toggle", async () => {
    const { doc } = await scriptsOn(page(), load, barePage);
    const clear = parts(doc).clear as HTMLElement;
    clear.focus();
    const view = doc.defaultView as Window & typeof globalThis;
    const event = new view.MouseEvent("click", { bubbles: true, cancelable: true });
    clear.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(Array.from(doc.querySelectorAll("#answers button[aria-pressed]")).map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "false"]);
    expect(doc.querySelectorAll("#answers input[type=hidden]:not([disabled])")).toHaveLength(0);
    expect(parts(doc).region?.hidden).toBe(true);
    expect(words(parts(doc).status)).toBe("0 answers selected");
    expect(doc.activeElement).toBe(parts(doc).toggle(0));
    click(doc, parts(doc).toggle(1));
    expect(parts(doc).region?.hidden).toBe(false);
    expect(words(parts(doc).count)).toBe("1 answer selected");
  });

  it("SB6: a bar whose container is not on the page is left as the server drew it", async () => {
    const { doc } = await scriptsOn(drawn("selectionBar", { ...SAMPLE, for: "nowhere" }), load, barePage);
    expect(words(parts(doc).count)).toBe("2 answers selected");
    expect(parts(doc).region?.hidden).toBe(false);
    const view = doc.defaultView as Window & typeof globalThis;
    const event = new view.MouseEvent("click", { bubbles: true, cancelable: true });
    (parts(doc).clear as HTMLElement).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe("selectionBar, the caller's words", () => {
  it("SB7: the label, the count's words and the actions are drawn as text, never as markup", () => {
    const doc = scriptsOff(drawn("selectionBar", { ...SAMPLE, label: "<i>L</i>", words: { one: "<u>w</u>", many: "<u>w</u>" }, actions: [{ text: "<img src=x>", href: "/x" }] }), barePage);
    expect(doc.querySelector("main i, main u, main img")).toBeNull();
    expect(words(parts(doc).count)).toBe("2 <u>w</u>");
  });

  it("SB8: the bar is accessible, drawn and scripted", async () => {
    expect((await accessibilityProblems(serialised(scriptsOff(page(), barePage)))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    const { doc } = await scriptsOn(page(), load, barePage);
    click(doc, parts(doc).toggle(2));
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
