/**
 * The library's `canvasFind` pattern (UX foundations 1.7.0; 0.7.6 item S.8, owner decision D-112): find an item on a canvas, after the frozen
 * v8 prototype's `graph.html` `.gfind` (~136-149, its script ~1285: "Find on the graph" opens a box, Find, Close, the result said in a status
 * line). With scripts off it is a plain GET search form to the page's own address (the server answers it). `modules/canvas-find.ts` hides the
 * form behind "Find on the graph", asks the page for the matches (a `canvas-find` event the page answers), says them in words, steps through
 * them, and closes on Esc with the focus back on the button.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: not a GET form to the page's address with its field, label and the kept fields; a script-only control shown  -> CF1
 *  - scripts on: no button with aria-expanded and aria-controls, or the form not hidden behind it                              -> CF2
 *  - opening not putting the focus in the box; Esc or Close not closing it, not clearing it, or not returning the focus          -> CF3
 *  - the matches not said in words (none, one, many with "i of n"), or the page not told which to show                          -> CF4
 *  - Enter again or Next not going to the next match, Shift+Enter or Previous not to the one before (wrapping)                   -> CF5
 *  - with no page answering, the form not left to go to the server                                                              -> CF6
 *  - the closed and the open find not accessible                                                                                 -> CF7
 *  - any movement of it                                                                                                          -> CF8
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "canvasFind.json"), "utf8")) as { params: Record<string, unknown> }).params;
const load = () => import("../../modules/canvas-find.js");
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The find on a page of its own: `atomDom.ts`'s sample page puts its body in a form, and a form may not hold a form. */
const page = (params: Record<string, unknown> = SAMPLE): string => drawn("canvasFind", params);
const html = (body: string): string =>
  `<!DOCTYPE html><html lang="en" class="govuk-template"><head><title>Sample</title></head><body class="govuk-template__body"><main id="main"><h1>Sample</h1><div class="sample-canvas">${body}</div><p><a href="/after" id="after">After</a></p></main></body></html>`;
const BROWSER = ["window", "document", "Node", "Element", "HTMLElement", "Event", "CustomEvent", "KeyboardEvent", "MouseEvent", "FocusEvent"];

function scriptsOff(body: string): Document {
  return new JSDOM(html(body), { url: "https://pages.example.org/sample" }).window.document;
}

async function scriptsOn(body: string, loader: () => Promise<unknown>): Promise<{ doc: Document; win: Window & typeof globalThis }> {
  const dom = new JSDOM(html(body), { url: "https://pages.example.org/sample", pretendToBeVisual: true });
  const win = dom.window as unknown as Window & typeof globalThis;
  for (const name of BROWSER) vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
  vi.resetModules();
  await loader();
  return { doc: win.document, win };
}

async function find(answer: ((q: string) => string[]) | null = (q) => ["Alpha Road", "Alpha Street", "Alpha Way"].filter((l) => l.toLowerCase().includes(q.toLowerCase()))) {
  const { doc, win } = await scriptsOn(page(), load);
  const root = doc.querySelector<HTMLElement>("[data-canvas-find]") as HTMLElement;
  const shown: [number, string][] = [];
  if (answer !== null) {
    root.addEventListener("canvas-find", (e) => {
      const d = (e as CustomEvent<{ query: string; answer: (labels: string[]) => void }>).detail;
      d.answer(answer(d.query));
    });
    root.addEventListener("canvas-find-show", (e) => {
      const d = (e as CustomEvent<{ index: number; label: string }>).detail;
      shown.push([d.index, d.label]);
    });
  }
  const open = root.querySelector<HTMLButtonElement>(".app-canvas-find__open") as HTMLButtonElement;
  const form = root.querySelector<HTMLFormElement>("form") as HTMLFormElement;
  const box = form.querySelector<HTMLInputElement>("input[type=search]") as HTMLInputElement;
  const said = (): string => form.querySelector("[role=status]")?.textContent?.trim() ?? "";
  const submit = (): Event => {
    const e = new win.Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(e);
    return e;
  };
  const button = (text: string): HTMLButtonElement => Array.from(form.querySelectorAll("button")).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
  return { doc, win, root, open, form, box, said, submit, shown, button };
}

describe("canvasFind with scripts off", () => {
  it("CF1: a GET search form to the page's address, its labelled box, Find, the kept fields and the server's words; no script-only control", () => {
    const doc = scriptsOff(page({ ...SAMPLE, value: "alpha", said: "3 found." }));
    const form = doc.querySelector("form.app-canvas-find__form") as HTMLFormElement;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toBe("/sample/find");
    expect(form.getAttribute("role")).toBe("search");
    expect(form.hasAttribute("hidden")).toBe(false);
    const box = form.querySelector("input[type=search]") as HTMLInputElement;
    expect(box.name).toBe("find");
    expect(box.value).toBe("alpha");
    expect(doc.querySelector(`label[for="${box.id}"]`)?.textContent?.trim()).toBe("Find an item on this graph");
    expect(Array.from(form.querySelectorAll("input[type=hidden]")).map((i) => [i.getAttribute("name"), i.getAttribute("value")])).toEqual([["case", "case-sample-1"]]);
    const shownButtons = Array.from(doc.querySelectorAll(".app-canvas-find button")).filter((b) => b.closest("[hidden]") === null);
    expect(shownButtons.map((b) => [b.textContent?.trim(), b.getAttribute("type")])).toEqual([["Find", "submit"]]);
    expect(form.querySelector("[role=status]")?.textContent?.trim()).toBe("3 found.");
  });
});

describe("canvasFind with scripts on", () => {
  it("CF2: the button with aria-expanded false and aria-controls the form is shown; the form is hidden behind it", async () => {
    const { open, form } = await find();
    expect(open.hidden).toBe(false);
    expect(open.textContent?.trim()).toBe("Find on the graph");
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(open.getAttribute("aria-controls")).toBe(form.id);
    expect(form.hidden).toBe(true);
  });

  it("CF3: the button opens it with the focus in the box; Esc closes it, clears it and returns the focus; Close does the same", async () => {
    const { doc, open, form, box, said, submit, button } = await find();
    open.focus();
    click(doc, open);
    expect(form.hidden).toBe(false);
    expect(open.hidden).toBe(true);
    expect(open.getAttribute("aria-expanded")).toBe("true");
    expect(doc.activeElement).toBe(box);
    expect(button("Close").hidden).toBe(false);
    box.value = "alpha";
    submit();
    expect(said()).not.toBe("");
    const esc = key(doc, "Escape");
    expect(esc.defaultPrevented).toBe(true);
    expect(form.hidden).toBe(true);
    expect(open.hidden).toBe(false);
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(open);
    expect(box.value).toBe("");
    expect(said()).toBe("");
    click(doc, open);
    click(doc, button("Close"));
    expect(form.hidden).toBe(true);
    expect(doc.activeElement).toBe(open);
  });

  it("CF4: the matches are said in words: none (with what was typed), one, many with which is shown; the page is told which to show", async () => {
    const { doc, open, box, said, submit, shown } = await find();
    click(doc, open);
    expect(submit().defaultPrevented).toBe(true);
    expect(said()).toBe("Type a name, number, registration or place.");
    box.value = "zebra";
    submit();
    expect(said()).toBe("Nothing on the graph matches “zebra”. To look further, use Search this case at the top.");
    box.value = "way";
    submit();
    expect(said()).toBe("Found in this case: Alpha Way.");
    box.value = "alpha";
    submit();
    expect(said()).toBe("3 items in this case match. Showing 1 of 3: Alpha Road.");
    expect(shown).toEqual([[0, "Alpha Way"], [0, "Alpha Road"]]);
  });

  it("CF5: Enter again or Next goes to the next match, Shift+Enter or Previous to the one before, wrapping; they show only with more than one", async () => {
    const { doc, open, box, said, submit, shown, button } = await find();
    click(doc, open);
    box.value = "alpha";
    submit();
    expect(button("Next").hidden).toBe(false);
    expect(button("Previous").hidden).toBe(false);
    submit();
    expect(said()).toBe("3 items in this case match. Showing 2 of 3: Alpha Street.");
    const back = key(doc, "Enter", { shift: true, on: box });
    expect(back.defaultPrevented).toBe(true);
    expect(said()).toBe("3 items in this case match. Showing 1 of 3: Alpha Road.");
    click(doc, button("Previous"));
    expect(said()).toBe("3 items in this case match. Showing 3 of 3: Alpha Way.");
    click(doc, button("Next"));
    expect(said()).toBe("3 items in this case match. Showing 1 of 3: Alpha Road.");
    expect(shown.map((s) => s[0])).toEqual([0, 1, 0, 2, 0]);
    box.value = "way";
    submit();
    expect(button("Next").hidden).toBe(true);
    expect(button("Previous").hidden).toBe(true);
  });

  it("CF6: with no page answering, the form is left to go to the server", async () => {
    const { doc, open, box, submit } = await find(null);
    click(doc, open);
    box.value = "alpha";
    expect(submit().defaultPrevented).toBe(false);
  });

  it("CF7: the closed and the open find are accessible", async () => {
    const { doc, open, box, submit } = await find();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    click(doc, open);
    box.value = "alpha";
    submit();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

describe("canvasFind's look", () => {
  it("CF8: nothing of it moves (no transition or animation)", () => {
    const rules = [...CSS.matchAll(/([^{}]*app-canvas-find[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(/\b(transition|animation)[a-z-]*\s*:/.test(r[2] ?? ""), r[0]).toBe(false);
  });
});
