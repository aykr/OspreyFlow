/**
 * A list of choices the live graph's module fills (batch 2, 0.7.5; REQ-006: a short list of choices is radios, not a dropdown): drawn
 * as GOV.UK radios when it holds fewer than seven, else as a select, decided each time it is filled. The page serves only its box, inside
 * a fieldset whose legend names it, so no select of a length nobody knows yet is ever served. `value` and `onChange` read the same
 * whichever is drawn, so a caller need not know which. Plain DOM, no framework.
 */

import { MARKING_CHOICE_WORDS } from "../../server/views/markingChoiceWords.js";
import type { MarkingChoice } from "../../server/views/markingChoiceWords.js";

export interface ChoiceItem {
  value: string;
  text: string;
}

export interface ChoiceControl {
  /** The chosen value; `""` when nothing is drawn. */
  readonly value: string;
  /** Draws `items`, `chosen` (else the first) chosen. */
  set(items: readonly ChoiceItem[], chosen?: string): void;
  /** Called after the person changes the choice. */
  onChange(fn: () => void): void;
  /** Gives the focus to the chosen choice. */
  focus(): void;
}

/** Fewer than this many choices are radios (REQ-006, "fewer than about seven"; the kit's page check, `test/kit/pageRules.ts`). */
export const RADIOS_BELOW = 7;

export function choiceControl(box: HTMLElement, name: string, label: string): ChoiceControl {
  const listeners: (() => void)[] = [];
  const fire = (): void => listeners.forEach((fn) => fn());
  let select: HTMLSelectElement | null = null;
  let radios: HTMLInputElement[] = [];
  return {
    get value(): string {
      if (select) return select.value;
      return radios.find((r) => r.checked)?.value ?? "";
    },
    set(items, chosen): void {
      const pick = chosen !== undefined && items.some((i) => i.value === chosen) ? chosen : items[0]?.value;
      select = null;
      radios = [];
      if (items.length >= RADIOS_BELOW) {
        const s = document.createElement("select");
        s.className = "govuk-select";
        s.id = `${box.id}-select`;
        s.name = name;
        s.setAttribute("aria-label", label);
        for (const item of items) {
          const option = document.createElement("option");
          option.value = item.value;
          option.textContent = item.text;
          s.append(option);
        }
        if (pick !== undefined) s.value = pick;
        s.addEventListener("change", fire);
        select = s;
        box.replaceChildren(s);
        return;
      }
      const group = document.createElement("div");
      group.className = "govuk-radios govuk-radios--small";
      items.forEach((item, i) => {
        const row = document.createElement("div");
        row.className = "govuk-radios__item";
        const input = document.createElement("input");
        input.className = "govuk-radios__input";
        input.type = "radio";
        input.id = `${box.id}-${i}`;
        input.name = name;
        input.value = item.value;
        input.checked = item.value === pick;
        input.addEventListener("change", fire);
        const words = document.createElement("label");
        words.className = "govuk-label govuk-radios__label";
        words.htmlFor = input.id;
        words.textContent = item.text;
        row.append(input, words);
        group.append(row);
        radios.push(input);
      });
      box.replaceChildren(group);
    },
    onChange(fn): void {
      listeners.push(fn);
    },
    focus(): void {
      (select ?? radios.find((r) => r.checked) ?? radios[0])?.focus();
    },
  };
}

/** The value of the checked radio named `name` inside `root` (a fixed group the page serves); `fallback` when none is checked. */
export function checkedIn(root: ParentNode, name: string, fallback: string): string {
  return root.querySelector<HTMLInputElement>(`input[type="radio"][name="${name}"]:checked`)?.value ?? fallback;
}

/** A marking drop-down a module fills (UX21 M8; ADR-157 decision 7), as the pages' shared `markingSelect.njk` draws one: `GET /v1/markings`'
 * choices by label, sending the code, an empty first choice chosen (`prompt`) unless `chosen` keeps a code, always a select (the kit's one
 * exception to REQ-006, `data-marking-choice`). Choices that could not be read draw no choice and say so; none draws the "none" words. */
export interface MarkingControl {
  /** The chosen code; `""` when none is chosen or none is drawn. */
  readonly value: string;
  set(choices: readonly MarkingChoice[] | undefined, chosen?: string, prompt?: string): void;
  onChange(fn: () => void): void;
}

/** D-219 question 3 (b): the page is a single-marking deployment's (`<html data-single-marking>`, the page service's own setting). */
export function singleMarkingPage(): boolean {
  return document.documentElement.hasAttribute("data-single-marking");
}

export function markingControl(box: HTMLElement, name: string, label: string): MarkingControl {
  const listeners: (() => void)[] = [];
  let select: HTMLSelectElement | null = null;
  let single = "";
  return {
    get value(): string {
      return select?.value ?? single;
    },
    set(choices, chosen, prompt = "Choose a marking"): void {
      select = null;
      single = "";
      if (choices === undefined || choices.length === 0) {
        const said = document.createElement("p");
        said.className = "govuk-body";
        said.textContent = choices === undefined ? MARKING_CHOICE_WORDS.unreadable : MARKING_CHOICE_WORDS.none;
        box.replaceChildren(said);
        return;
      }
      // A single-marking deployment: no choice drawn; the value is the one marking offered (the first, lowest).
      if (singleMarkingPage()) {
        single = choices[0]?.code ?? "";
        box.replaceChildren();
        return;
      }
      const wrap = document.createElement("div");
      wrap.setAttribute("data-marking-choice", "");
      const s = document.createElement("select");
      s.className = "govuk-select";
      s.id = `${box.id}-select`;
      s.name = name;
      s.setAttribute("aria-label", label);
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = prompt;
      s.append(empty);
      for (const choice of choices) {
        const option = document.createElement("option");
        option.value = choice.code;
        option.textContent = choice.label;
        s.append(option);
      }
      s.value = chosen !== undefined && choices.some((c) => c.code === chosen) ? chosen : "";
      s.addEventListener("change", () => listeners.forEach((fn) => fn()));
      select = s;
      wrap.append(s);
      box.replaceChildren(wrap);
    },
    onChange(fn): void {
      listeners.push(fn);
    },
  };
}
