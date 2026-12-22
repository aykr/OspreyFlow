/**
 * The library's `resizableSidePanel` pattern (UX foundations 1.7.0; 0.7.6 item S.8, owner decision D-112): a page's side column, beside its
 * main content, that the reader can narrow, hide and show again, and resize by its edge, by keyboard as well as by pointer. After the frozen
 * v8 prototype's side column (`map.html` ~242 and `graph.html` ~207: "Side column" with Narrow and Hide, `aria-pressed`; "Show the side
 * column" where it was). With scripts off the column is simply in the page, open, with no control. `modules/resizable-side-panel.ts` adds
 * the controls and the edge (a `separator` with `aria-valuenow`, the arrow keys, Home and End).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: a control drawn that cannot work, the column hidden, its words missing                                       -> RS1
 *  - scripts on: the row's controls missing or misnamed; the edge not a focusable separator with its value and limits           -> RS2
 *  - the column resizable only by pointer: the arrow keys, Home and End not changing the width, or past the limits               -> RS3
 *  - Narrow not a toggle (aria-pressed), or not narrowing the column; the state not following a resize                            -> RS4
 *  - Hide not hiding the column, Show not put in its place, the focus not moved to the control that undoes it                     -> RS5
 *  - a pointer's drag at the edge not resizing it                                                                                -> RS6
 *  - the width and the hidden state not kept for the reader when the page asks for it (`keep`), or kept when it does not            -> RS7
 *  - the column with its controls not accessible, open or hidden                                                                 -> RS8
 *  - any movement of the column outside `prefers-reduced-motion: no-preference`; no narrow-screen rule stacking it              -> RS9
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "resizableSidePanel.json"), "utf8")) as { params: Record<string, unknown> }).params;
const load = () => import("../../modules/resizable-side-panel.js");
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

const row = (params: Record<string, unknown> = SAMPLE): string => `<div id="row"><div id="canvas"><p>The canvas</p></div>${drawn("resizableSidePanel", params)}</div>`;

async function panel(params: Record<string, unknown> = SAMPLE, before?: (win: Window & typeof globalThis) => void) {
  const { doc, win } = await scriptsOn(row(params), async () => {
    before?.(window as unknown as Window & typeof globalThis);
    return load();
  });
  const side = doc.querySelector<HTMLElement>("[data-resizable-side-panel]");
  if (side === null) throw new Error("no side panel");
  const sash = side.querySelector<HTMLElement>("[role=separator]") as HTMLElement;
  const narrow = doc.querySelector<HTMLButtonElement>("button[aria-pressed]") as HTMLButtonElement;
  const named = (name: string): HTMLButtonElement => Array.from(doc.querySelectorAll<HTMLButtonElement>("button")).find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name) as HTMLButtonElement;
  const hide = named("Hide the side column");
  const show = named("Show the side column");
  const width = (): string => side.style.getPropertyValue("--app-side-panel-width");
  return { doc, win, side, sash, narrow, hide, show, width };
}

describe("resizableSidePanel with scripts off", () => {
  it("RS1: the column is in the page, open, with its title and content, and no control at all", () => {
    const doc = scriptsOff(row());
    const side = doc.querySelector("[data-resizable-side-panel]") as HTMLElement;
    expect(side.hidden).toBe(false);
    expect(side.closest("[hidden]")).toBeNull();
    expect(doc.getElementById(side.getAttribute("aria-labelledby") ?? "")?.textContent?.trim()).toBe("Side column");
    expect(side.textContent).toContain("The chosen item's details stand here.");
    expect(doc.querySelectorAll("#row button, [role=separator], [tabindex]").length).toBe(0);
    expect(doc.querySelector("[style]")).toBeNull();
  });
});

describe("resizableSidePanel with scripts on", () => {
  it("RS2: a row of Narrow (a toggle) and Hide named after the column; Show apart and hidden; the edge a separator with its value and limits", async () => {
    const { doc, side, sash, narrow, hide, show, width } = await panel();
    const head = side.querySelector(".app-side-panel__head") as HTMLElement;
    expect(head.getAttribute("role")).toBe("group");
    expect(doc.getElementById(head.getAttribute("aria-labelledby") ?? "")?.textContent?.trim()).toBe("Side column");
    expect(narrow.textContent?.trim()).toBe("Narrow");
    expect(narrow.getAttribute("aria-label")).toBe("Narrow the side column");
    expect(narrow.getAttribute("aria-pressed")).toBe("false");
    expect(narrow.closest("[role=group]")?.getAttribute("aria-label")).toBe("Width");
    expect(hide.textContent?.trim()).toBe("Hide");
    expect(hide.getAttribute("aria-expanded")).toBe("true");
    expect(hide.getAttribute("aria-controls")).toBe(side.id);
    expect(show.hidden).toBe(true);
    expect(show.getAttribute("aria-expanded")).toBe("false");
    expect(side.contains(show)).toBe(false);
    expect(sash.tabIndex).toBe(0);
    expect(sash.getAttribute("aria-orientation")).toBe("vertical");
    expect(sash.getAttribute("aria-label")).toBe("Resize the side column");
    expect(sash.getAttribute("aria-controls")).toBe(side.id);
    expect([sash.getAttribute("aria-valuenow"), sash.getAttribute("aria-valuemin"), sash.getAttribute("aria-valuemax")]).toEqual(["380", "240", "560"]);
    expect(sash.getAttribute("aria-valuetext")).toBe("380 pixels wide");
    expect(width()).toBe("380px");
  });

  it("RS3: by keyboard: ArrowLeft widens and ArrowRight narrows by 20, Home and End go to the limits, never past them", async () => {
    const { doc, sash, width } = await panel();
    sash.focus();
    expect(key(doc, "ArrowLeft").defaultPrevented).toBe(true);
    expect(sash.getAttribute("aria-valuenow")).toBe("400");
    expect(width()).toBe("400px");
    key(doc, "ArrowRight");
    key(doc, "ArrowRight");
    expect(sash.getAttribute("aria-valuenow")).toBe("360");
    key(doc, "Home");
    expect(sash.getAttribute("aria-valuenow")).toBe("240");
    key(doc, "ArrowRight");
    expect(sash.getAttribute("aria-valuenow")).toBe("240");
    key(doc, "End");
    expect(width()).toBe("560px");
    key(doc, "ArrowLeft");
    expect(sash.getAttribute("aria-valuenow")).toBe("560");
    expect(sash.getAttribute("aria-valuetext")).toBe("560 pixels wide");
    expect(key(doc, "Tab").defaultPrevented).toBe(false);
  });

  it("RS4: Narrow is a toggle: pressed, the column is narrow; pressed again, the width it had; a resize to narrow or less shows it pressed", async () => {
    const { doc, sash, narrow, width } = await panel();
    click(doc, narrow);
    expect(narrow.getAttribute("aria-pressed")).toBe("true");
    expect(width()).toBe("300px");
    expect(sash.getAttribute("aria-valuenow")).toBe("300");
    click(doc, narrow);
    expect(narrow.getAttribute("aria-pressed")).toBe("false");
    expect(width()).toBe("380px");
    sash.focus();
    for (let i = 0; i < 4; i += 1) key(doc, "ArrowRight");
    expect(sash.getAttribute("aria-valuenow")).toBe("300");
    expect(narrow.getAttribute("aria-pressed")).toBe("true");
    key(doc, "ArrowLeft");
    expect(narrow.getAttribute("aria-pressed")).toBe("false");
  });

  it("RS5: Hide hides the column and puts Show in its place with the focus on it; Show brings it back with the focus on Hide", async () => {
    const { doc, side, hide, show } = await panel();
    hide.focus();
    click(doc, hide);
    expect(side.hidden).toBe(true);
    expect(show.hidden).toBe(false);
    expect(doc.activeElement).toBe(show);
    expect(show.previousElementSibling).toBe(side);
    click(doc, show);
    expect(side.hidden).toBe(false);
    expect(show.hidden).toBe(true);
    expect(doc.activeElement).toBe(hide);
  });

  it("RS6: a pointer's drag at the edge resizes the column, within the limits", async () => {
    const { win, sash, width } = await panel();
    const at = (type: string, clientX: number, on: EventTarget = sash): void => {
      on.dispatchEvent(new win.MouseEvent(type, { clientX, bubbles: true, cancelable: true }));
    };
    at("pointerdown", 1000);
    at("pointermove", 940);
    expect(width()).toBe("440px");
    at("pointermove", 1100);
    expect(width()).toBe("280px");
    at("pointermove", 100);
    expect(width()).toBe("560px");
    at("pointerup", 100);
    at("pointermove", 1000);
    expect(width()).toBe("560px");
    expect(sash.getAttribute("aria-valuenow")).toBe("560");
  });

  it("RS7: with `keep`, the width and the hidden state are kept for the reader and drawn again; with none, nothing is kept", async () => {
    const first = await panel();
    first.sash.focus();
    key(first.doc, "ArrowLeft");
    click(first.doc, first.hide);
    const kept = first.win.localStorage.getItem("ospreyflow.side-panel.sample-side-column");
    expect(JSON.parse(kept ?? "{}")).toEqual({ width: 400, hidden: true });
    const second = await panel(SAMPLE, (win) => win.localStorage.setItem("ospreyflow.side-panel.sample-side-column", JSON.stringify({ width: 300, hidden: true })));
    expect(second.side.hidden).toBe(true);
    expect(second.sash.getAttribute("aria-valuenow")).toBe("300");
    const odd = await panel(SAMPLE, (win) => win.localStorage.setItem("ospreyflow.side-panel.sample-side-column", "{\"width\": 99999}"));
    expect(odd.sash.getAttribute("aria-valuenow")).toBe("560");
    const loose = await panel({ ...SAMPLE, keep: undefined }, (win) => win.localStorage.clear());
    click(loose.doc, loose.hide);
    expect(loose.win.localStorage.length).toBe(0);
  });

  it("RS8: the column with its controls is accessible, open and hidden", async () => {
    const { doc, hide } = await panel();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    click(doc, hide);
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

describe("resizableSidePanel's look", () => {
  it("RS9: nothing of the column moves (no transition or animation); a narrow screen stacks it under the content, without its edge", () => {
    const rules = [...CSS.matchAll(/([^{}]*app-side-panel[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(/\b(transition|animation)[a-z-]*\s*:/.test(r[2] ?? ""), r[0]).toBe(false);
    const blocks = [...CSS.matchAll(/@media \(max-width: 900px\) \{/g)].map((m) => {
      let depth = 1;
      let j = (m.index ?? 0) + m[0].length;
      while (j < CSS.length && depth > 0) {
        if (CSS[j] === "{") depth += 1;
        if (CSS[j] === "}") depth -= 1;
        j += 1;
      }
      return CSS.slice((m.index ?? 0) + m[0].length, j - 1);
    });
    const narrow = blocks.find((b) => b.includes("app-side-panel")) ?? "";
    expect(narrow).toMatch(/app-side-panel__sash[^{]*\{[^}]*display:\s*none/);
    expect(narrow).toMatch(/flex-wrap:\s*wrap/);
  });
});
