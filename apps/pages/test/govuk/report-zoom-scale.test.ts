/// <reference lib="dom" />
/**
 * The report canvas's zoom really scales the drawing (0.7.6, seat 5; the hand-off's "fix the report canvas's drag-pan and keyboard pan").
 * It set `data-zoom` and the stylesheet answered with `font-size: N%`, which GOV.UK's own text classes and the edit layout's pixel boxes
 * ignore: the content never grew, the scroll box never overflowed, and the shared camera's pan (arrows, Alt and arrows, a drag) had nothing
 * to move. The step is now CSS `zoom` on `[data-zoom-content]`, a wrapper INSIDE the scroll box (zoom on the box itself would scale the box
 * and leave its content the same size), and `width: N%` so the zoomed drawing is N% as wide as the box and overflows it.
 * The browser walk is `keyboard/canvas-behaviour.spec.ts` (CBZ5, CBP5, CBD5; CI only); here the rule and the module, which jsdom can do.
 *
 * Which test fails if it is broken (rule 12):
 *  - a zoom step that only sets `font-size`, or lacks `zoom` or its `width`, or a step missing        -> RZ1
 *  - the zoom put on the scroll box itself, so the box scales with it and nothing overflows            -> RZ2
 *  - `zoom` reaching a canvas that is not the report's (the board's picture, a map)                    -> RZ3
 *  - a drag or resize in edit mode counting pointer pixels as unzoomed, so a block jumps N columns     -> RZ4
 */
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

const PAGES = new URL("../../", import.meta.url);
const CSS = readFileSync(new URL("../../packages/themes/govuk/plain.css", PAGES), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const VIEW = readFileSync(new URL("views/report-canvas.njk", PAGES), "utf8");
const STEPS = [25, 50, 75, 125, 150, 200, 300, 400];

afterEach(() => {
  vi.unstubAllGlobals();
});

const ruleFor = (percent: number): string | null => new RegExp(`\\.canvas-region \\[data-zoom="${percent}"\\]\\s*\\{([^}]*)\\}`).exec(CSS)?.[1] ?? null;

describe("the report canvas's zoom steps scale the drawing", () => {
  it("RZ1: each step is CSS zoom at its factor and a width of its percentage, and no step is a font-size", () => {
    for (const percent of STEPS) {
      const body = ruleFor(percent) ?? "";
      expect(body, `step ${percent} has a rule`).not.toBe("");
      expect(body, `step ${percent} scales the drawing`).toMatch(new RegExp(`zoom:\\s*${percent / 100}\\s*;`));
      expect(body, `step ${percent} is that wide, so it overflows the box`).toMatch(new RegExp(`width:\\s*${percent}%`));
      expect(body, `step ${percent} is not a font-size`).not.toMatch(/font-size/);
    }
  });

  it("RZ2: the zoomed content is inside the scroll box, not the scroll box", () => {
    const tag = /<div\b[^>]*\bdata-zoom-content\b[^>]*>/.exec(VIEW)?.[0] ?? "";
    expect(tag, "the page draws the zoom content").not.toBe("");
    expect(tag).not.toContain("canvas-region__scroll");
    expect(VIEW).toMatch(/<div class="canvas-region__scroll"[^>]*>\s*<div[^>]*data-zoom-content/);
  });

  it("RZ3: only the report's content is scaled: every zoom rule is on [data-zoom] under .canvas-region, and the board's module does not use data-zoom", () => {
    const zoomed = CSS.split("}").filter((r) => /\bzoom:\s*[\d.]+\s*;/.test(r));
    expect(zoomed.length).toBe(STEPS.length);
    for (const r of zoomed) expect(r.trim()).toMatch(/^\.canvas-region \[data-zoom="\d+"\]\s*\{/);
    expect(readFileSync(new URL("modules/board-zoom.ts", PAGES), "utf8")).not.toContain("data-zoom");
  });
});

describe("the report canvas's editing under zoom: the pointer's pixels are divided by the zoom, so a drag moves the columns it shows", () => {
  type Win = Window & typeof globalThis;

  async function canvas(zoom: number): Promise<{ win: Win; block: HTMLElement; heading: HTMLElement }> {
    const { JSDOM } = (await import("jsdom")) as unknown as { JSDOM: new (html: string, options: object) => { window: Win } };
    const dom = new JSDOM(
      `<!DOCTYPE html><html><body><p id="report-canvas-hint" hidden></p><div id="report-canvas" data-editing="yes"><section class="report-block" data-block="b1" data-x="0" data-y="0" data-w="4" data-h="2"><h2>One</h2></section></div></body></html>`,
      { url: "https://pages.example.org/reports/canvas", pretendToBeVisual: true },
    );
    const win = dom.window;
    for (const name of ["window", "document", "HTMLElement", "Event", "KeyboardEvent", "MouseEvent"]) {
      vi.stubGlobal(name, name === "window" ? win : (win as unknown as Record<string, unknown>)[name]);
    }
    vi.stubGlobal("sessionStorage", win.sessionStorage);
    vi.stubGlobal("CSS", { escape: (s: string) => s });
    const canvasEl = win.document.getElementById("report-canvas") as HTMLElement;
    // 600 px across the canvas on its own scale; the browser draws that `zoom` times as wide on the screen.
    Object.defineProperty(canvasEl, "clientWidth", { configurable: true, value: 600 });
    Object.defineProperty(canvasEl, "offsetWidth", { configurable: true, value: 600 });
    canvasEl.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600 * zoom, height: 100, right: 600 * zoom, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    vi.resetModules();
    await import("../../modules/report-canvas.js");
    const block = win.document.querySelector<HTMLElement>("section.report-block") as HTMLElement;
    return { win, block, heading: block.querySelector("h2") as HTMLElement };
  }

  const drag = (win: Win, heading: HTMLElement, dx: number): void => {
    heading.setPointerCapture = () => undefined;
    const at = (type: string, x: number): Event => {
      const e = new win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 0 });
      Object.defineProperty(e, "pointerId", { value: 1 });
      return e;
    };
    heading.dispatchEvent(at("pointerdown", 100));
    heading.dispatchEvent(at("pointermove", 100 + dx));
  };
  const leftOf = (block: HTMLElement): string => block.style.getPropertyValue("--report-block-left");

  it("RZ4: at 100% a drag of 100 px is two columns; at 300% it takes 300 screen px for the same two columns, not six", async () => {
    // 600 px over twelve columns: 50 px a column on the canvas's own scale.
    let w = await canvas(1);
    drag(w.win, w.heading, 100);
    expect(leftOf(w.block), "100%: 100 px is two columns").toBe(`${(2 / 12) * 100}%`);
    w = await canvas(3);
    drag(w.win, w.heading, 300);
    expect(leftOf(w.block), "300%: 300 screen px are 100 canvas px, two columns").toBe(`${(2 / 12) * 100}%`);
  });
});
