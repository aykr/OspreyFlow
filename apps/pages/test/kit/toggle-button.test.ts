/**
 * The library's `toggleButton` (0.7.6 F2; the frozen v8 prototype's Revise toggles, `ask.html`): one thing on or off. With scripts off a native
 * checkbox (its tick is the state); with scripts on (`modules/toggle-button.ts`) a button with `aria-pressed` that says its state in words,
 * drawn by shape as well as colour. The button removes the checkbox it replaces and sends the same name and value when on (pattern 2).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: no checkbox, unlabelled, or its state not the sample's                                     -> TB1
 *  - scripts on: the checkbox left, no `aria-pressed`, the state not in words, or the value not sent when on -> TB2
 *  - pressing it not flipping `aria-pressed`, its words, and what the form sends, both ways                  -> TB3
 *  - its accessible name changing with its state (the state is `aria-pressed`'s, the words are for the eye)  -> TB4
 *  - not accessible on or off                                                                                -> TB5
 *  - off drawn by colour alone (no dashed border, no line through)                                           -> TB6
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { contractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, scriptsOff, scriptsOn, sent, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(contractFolder(), "toggleButton.json"), "utf8")) as { params: Record<string, unknown> }).params;
const PLAIN_CSS = readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const load = () => import("../../modules/toggle-button.js");

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The accessible name a button gets from its content: its text, with what is hidden from assistive technology left out. */
function nameOf(button: HTMLElement): string {
  const copy = button.cloneNode(true) as HTMLElement;
  for (const hidden of Array.from(copy.querySelectorAll("[aria-hidden=true]"))) hidden.remove();
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
}

describe("toggleButton with scripts off", () => {
  it("TB1: is a labelled native checkbox, ticked when on, sending its value only when ticked", () => {
    const on = scriptsOff(drawn("toggleButton", SAMPLE));
    const box = on.querySelector<HTMLInputElement>("input[type=checkbox]");
    expect(box?.name).toBe("read");
    expect(box?.value).toBe("person-1");
    expect(box?.checked).toBe(true);
    expect(on.querySelector(`label[for="${box?.id}"]`)?.textContent?.trim()).toBe("Alex Morgan");
    expect(on.querySelector("[aria-pressed]")).toBeNull();
    expect(sent(on)).toEqual([["read", "person-1"]]);
    const off = scriptsOff(drawn("toggleButton", { ...SAMPLE, pressed: false }));
    expect(off.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked).toBe(false);
    expect(sent(off)).toEqual([]);
  });
});

describe("toggleButton with scripts on", () => {
  it("TB2: a button with aria-pressed replaces the checkbox, says its state in words, and the form sends the value when on", async () => {
    const { doc } = await scriptsOn(drawn("toggleButton", SAMPLE), load);
    expect(doc.querySelector("input[type=checkbox]")).toBeNull();
    const button = doc.querySelector<HTMLButtonElement>("button[aria-pressed]");
    expect(button?.getAttribute("type")).toBe("button");
    expect(button?.getAttribute("aria-pressed")).toBe("true");
    expect(button?.textContent).toContain("Alex Morgan");
    expect(button?.textContent).toContain("Read");
    expect(button?.textContent).not.toContain("Left out");
    expect(sent(doc)).toEqual([["read", "person-1"]]);
    const { doc: offDoc } = await scriptsOn(drawn("toggleButton", { ...SAMPLE, pressed: false }), load);
    const off = offDoc.querySelector<HTMLButtonElement>("button[aria-pressed]");
    expect(off?.getAttribute("aria-pressed")).toBe("false");
    expect(off?.textContent).toContain("Left out");
    expect(sent(offDoc)).toEqual([]);
  });

  it("TB3: pressing it flips aria-pressed, its words and what the form sends, and pressing again flips them back", async () => {
    const { doc } = await scriptsOn(drawn("toggleButton", SAMPLE), load);
    const button = doc.querySelector<HTMLButtonElement>("button[aria-pressed]") as HTMLButtonElement;
    const changes: boolean[] = [];
    doc.getElementById("the-form")?.addEventListener("change", () => changes.push(button.getAttribute("aria-pressed") === "true"));
    click(doc, button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.textContent).toContain("Left out");
    expect(button.textContent).not.toContain("Read");
    expect(sent(doc)).toEqual([]);
    expect(doc.activeElement === button || doc.activeElement === doc.body).toBe(true);
    click(doc, button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.textContent).toContain("Read");
    expect(sent(doc)).toEqual([["read", "person-1"]]);
    expect(changes).toEqual([false, true]);
  });

  it("TB4: its accessible name is the same on and off; the state is aria-pressed's", async () => {
    const { doc } = await scriptsOn(drawn("toggleButton", SAMPLE), load);
    const button = doc.querySelector<HTMLButtonElement>("button[aria-pressed]") as HTMLButtonElement;
    expect(nameOf(button)).toBe("Alex Morgan");
    click(doc, button);
    expect(nameOf(button)).toBe("Alex Morgan");
  });

  it("TB5: is accessible on and off", async () => {
    const { doc } = await scriptsOn(drawn("toggleButton", SAMPLE), load);
    const problems = async () => (await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`);
    expect(await problems()).toEqual([]);
    click(doc, doc.querySelector("button[aria-pressed]") as Element);
    expect(await problems()).toEqual([]);
  });

  it("TB6: off is drawn by shape (a dashed border, a line through) as well as colour", () => {
    expect(PLAIN_CSS).toMatch(/\.app-toggle__button\[aria-pressed="false"\]\s*\{[^}]*border-style:\s*dashed/);
    expect(PLAIN_CSS).toMatch(/\.app-toggle__button\[aria-pressed="false"\] \.app-toggle__text\s*\{[^}]*text-decoration:\s*line-through/);
  });
});
