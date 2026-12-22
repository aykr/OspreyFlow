/**
 * The library's `chipSelect` (0.7.6 F1; the frozen v8 prototype's composer chips, `ask.html`): with scripts off a native select, its options in
 * groups and a disabled option saying why; with scripts on (`modules/chip-select.ts`) a chip that opens the same options as a grouped list.
 * The scripted chip removes the select it replaces and sends the same name and value (the library's pattern 2 rule).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: no native select, its groups lost, the disabled option choosable or its reason gone          -> CS1
 *  - scripts on: the select left beside the chip, or the chosen value no longer sent under the same name       -> CS2
 *  - the list not opened by the chip, unnamed, its groups unnamed, or the focus not put on the chosen option   -> CS3
 *  - the arrow keys, Home or End not moving through the options, the disabled one (with its reason) included   -> CS4
 *  - Enter or a click on an option not choosing it, closing the list and returning the focus to the chip      -> CS5
 *  - a disabled option chosen by Enter, Space or a click                                                        -> CS6
 *  - Esc or a click outside not closing the list, or Esc not returning the focus to the chip                   -> CS7
 *  - the open list not accessible                                                                              -> CS8
 *  - the chip's state said by colour alone (no shape that turns), or the chosen option by colour alone         -> CS9
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { contractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, scriptsOff, scriptsOn, sent, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(contractFolder(), "chipSelect.json"), "utf8")) as { params: Record<string, unknown> }).params;
const PLAIN_CSS = readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const REASON = "Your administrator has not turned this on.";
const load = () => import("../../modules/chip-select.js");

afterEach(() => {
  vi.unstubAllGlobals();
});

async function chip() {
  const { doc } = await scriptsOn(drawn("chipSelect", SAMPLE), load);
  const button = doc.querySelector<HTMLButtonElement>("button[aria-haspopup=listbox]");
  const list = doc.querySelector<HTMLElement>("[role=listbox]");
  if (button === null || list === null) throw new Error("no chip or no list");
  const options = () => Array.from(list.querySelectorAll<HTMLElement>("[role=option]"));
  const named = (text: string) => options().find((o) => (o.textContent ?? "").includes(text)) as HTMLElement;
  return { doc, button, list, options, named };
}

describe("chipSelect with scripts off", () => {
  it("CS1: is a native select, labelled, its options in named groups, the disabled option disabled and saying why", () => {
    const doc = scriptsOff(drawn("chipSelect", SAMPLE));
    const select = doc.querySelector("select");
    expect(select?.getAttribute("name")).toBe("model");
    expect(doc.querySelector(`label[for="${select?.id}"]`)?.textContent?.trim()).toBe("Model");
    expect(Array.from(doc.querySelectorAll("optgroup")).map((g) => g.label)).toEqual(["Recommended", "On this service", "Subscriptions"]);
    const off = Array.from(doc.querySelectorAll("option")).filter((o) => o.disabled);
    expect(off).toHaveLength(1);
    expect(off[0]?.textContent).toContain("Cloud Summary");
    expect(off[0]?.textContent).toContain(REASON);
    expect((select as HTMLSelectElement).value).toBe("harbour-small");
    expect(doc.querySelector("button[aria-haspopup]")).toBeNull();
    expect(sent(doc)).toEqual([["model", "harbour-small"]]);
  });
});

describe("chipSelect with scripts on", () => {
  it("CS2: the chip replaces the select, says the label and the choice, and the form sends the same name and value", async () => {
    const { doc, button, list } = await chip();
    expect(doc.querySelector("select")).toBeNull();
    expect(button.getAttribute("type")).toBe("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toContain("Model: Harbour Small");
    expect(list.hidden).toBe(true);
    expect(sent(doc)).toEqual([["model", "harbour-small"]]);
  });

  it("CS3: the chip opens a named list of named groups, with the focus on the chosen option", async () => {
    const { doc, button, list, named } = await chip();
    click(doc, button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(list.id);
    expect(list.hidden).toBe(false);
    expect(list.getAttribute("aria-label")).toBe("Model");
    const groups = Array.from(list.querySelectorAll("[role=group]")).map((g) => doc.getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent);
    expect(groups).toEqual(["Recommended", "On this service", "Subscriptions"]);
    expect(doc.activeElement).toBe(named("Harbour Small"));
    expect(named("Harbour Small").getAttribute("aria-selected")).toBe("true");
    expect(named("Harbour Large").getAttribute("aria-selected")).toBe("false");
    const off = named("Cloud Summary");
    expect(off.getAttribute("aria-disabled")).toBe("true");
    expect(off.textContent).toContain(REASON);
  });

  it("CS4: the arrow keys move through every option, the disabled one included; Home and End go to the ends", async () => {
    const { doc, button, options } = await chip();
    click(doc, button);
    const all = options();
    expect(all).toHaveLength(3);
    expect(key(doc, "ArrowDown").defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(all[1]);
    key(doc, "ArrowDown");
    expect(doc.activeElement).toBe(all[2]);
    expect(doc.activeElement?.textContent).toContain(REASON);
    key(doc, "ArrowDown");
    expect(doc.activeElement).toBe(all[2]);
    key(doc, "ArrowUp");
    expect(doc.activeElement).toBe(all[1]);
    key(doc, "Home");
    expect(doc.activeElement).toBe(all[0]);
    key(doc, "End");
    expect(doc.activeElement).toBe(all[2]);
  });

  it("CS5: Enter or a click on an option chooses it, closes the list, returns the focus to the chip and says the change", async () => {
    const { doc, button, list, named } = await chip();
    const changes: string[] = [];
    doc.getElementById("the-form")?.addEventListener("change", (e) => changes.push((e.target as HTMLInputElement).value));
    click(doc, button);
    key(doc, "ArrowDown");
    key(doc, "Enter");
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(button);
    expect(button.textContent).toContain("Model: Harbour Large");
    expect(sent(doc)).toEqual([["model", "harbour-large"]]);
    expect(named("Harbour Large").getAttribute("aria-selected")).toBe("true");
    expect(named("Harbour Small").getAttribute("aria-selected")).toBe("false");
    click(doc, button);
    key(doc, " ", { on: named("Harbour Small") });
    expect(sent(doc)).toEqual([["model", "harbour-small"]]);
    click(doc, button);
    click(doc, named("Harbour Large"));
    expect(sent(doc)).toEqual([["model", "harbour-large"]]);
    expect(list.hidden).toBe(true);
    expect(changes).toEqual(["harbour-large", "harbour-small", "harbour-large"]);
  });

  it("CS6: the disabled option is not chosen by Enter, Space or a click; the list stays open", async () => {
    const { doc, button, list, named } = await chip();
    click(doc, button);
    key(doc, "End");
    key(doc, "Enter");
    key(doc, " ");
    click(doc, named("Cloud Summary"));
    expect(list.hidden).toBe(false);
    expect(sent(doc)).toEqual([["model", "harbour-small"]]);
    expect(button.textContent).toContain("Model: Harbour Small");
    expect(named("Cloud Summary").getAttribute("aria-selected")).toBe("false");
  });

  it("CS7: Esc closes the list with the choice unchanged and returns the focus to the chip; a click outside closes it", async () => {
    const { doc, button, list } = await chip();
    click(doc, button);
    key(doc, "ArrowDown");
    key(doc, "Escape");
    expect(list.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(button);
    expect(sent(doc)).toEqual([["model", "harbour-small"]]);
    click(doc, button);
    expect(list.hidden).toBe(false);
    click(doc, doc.querySelector("h1") as Element);
    expect(list.hidden).toBe(true);
    // The chip again closes what it opened.
    click(doc, button);
    click(doc, button);
    expect(list.hidden).toBe(true);
  });

  it("CS8: the open list is accessible", async () => {
    const { doc, button } = await chip();
    click(doc, button);
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });

  it("CS9: the stylesheet says the chip's state and the chosen option by shape, not colour alone", () => {
    expect(PLAIN_CSS).toMatch(/\.app-chip-select__chip\[aria-expanded="true"\] \.app-chip-select__turn\s*\{[^}]*transform:\s*rotate\(180deg\)/);
    expect(PLAIN_CSS).toMatch(/\.app-chip-select__option\[aria-selected="true"\]\s*\{[^}]*border-left:\s*5px solid/);
  });
});
