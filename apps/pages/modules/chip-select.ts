// The library's chip select (UX foundations 1.1.0, 0.7.6 F1; `packages/themes/govuk/ui/chipSelect.njk`): the native select the server drew,
// replaced by a chip that says the label and the choice and opens the same options as a grouped list (the frozen v8 prototype's composer).
//
//   the chip        a button (`aria-haspopup="listbox"`, `aria-expanded`), "Label: choice", with a turned mark when open (shape, not colour)
//   the list        a listbox named by the label, one group per optgroup named by its heading; each option its words and a second line
//                   (its hint, or a disabled option's reason). The focus moves onto the options: the arrow keys, Home and End, the
//                   disabled ones included so their reason is read; Enter, Space or a click chooses an enabled one, closes the list and
//                   returns the focus to the chip. Esc closes and returns the focus; Tab out of it, or a click outside, closes it.
//   what is sent    a hidden field of the select's name and value, so the form sends what the select sent (pattern 2: the select is gone);
//                   a choice fires `change` on it, bubbling, for a page that listens.
// A page with no `[data-chip-select]` gets nothing. It makes no request, and nothing moves: no animation to reduce.

interface Choice {
  value: string;
  text: string;
  line: string;
  disabled: boolean;
}

let made = 0;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string>, text = ""): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  if (text !== "") el.textContent = text;
  return el;
}

/** Turns one server-drawn chip select into its scripted form. */
export function mountChipSelect(root: HTMLElement): void {
  const select = root.querySelector("select");
  if (select === null || root.hasAttribute("data-chip-select-mounted")) return;
  root.setAttribute("data-chip-select-mounted", "");
  made += 1;
  const id = select.id !== "" ? select.id : `chip-select-${made}`;
  const label = root.getAttribute("data-label") ?? "";

  const field = element("input", { type: "hidden", name: select.name, value: select.value });
  const chip = element("button", { type: "button", class: "app-chip-select__chip", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-controls": `${id}-list`, id: `${id}-chip` });
  const chipText = element("span", { class: "app-chip-select__value" });
  chip.append(chipText, element("span", { class: "app-chip-select__turn", "aria-hidden": "true" }, "▾"));
  const list = element("div", { class: "app-chip-select__list", role: "listbox", id: `${id}-list`, "aria-label": label, tabindex: "-1" });
  list.hidden = true;

  const options: HTMLElement[] = [];
  const choices = new Map<HTMLElement, Choice>();
  Array.from(select.querySelectorAll("optgroup")).forEach((group, g) => {
    const heading = element("div", { class: "app-chip-select__group", id: `${id}-group-${g}`, role: "presentation" }, group.label);
    const box = element("div", { role: "group", "aria-labelledby": heading.id });
    box.append(heading);
    Array.from(group.querySelectorAll("option")).forEach((o, i) => {
      const choice: Choice = { value: o.value, text: o.getAttribute("data-text") ?? o.text, line: (o.disabled ? o.getAttribute("data-reason") : o.getAttribute("data-hint")) ?? "", disabled: o.disabled };
      const option = element("div", { class: "app-chip-select__option", role: "option", id: `${id}-option-${g}-${i}`, tabindex: "-1", "aria-selected": "false" }, choice.text);
      if (choice.disabled) option.setAttribute("aria-disabled", "true");
      if (choice.line !== "") option.append(element("span", { class: "app-chip-select__line" }, choice.line));
      box.append(option);
      options.push(option);
      choices.set(option, choice);
    });
    list.append(box);
  });

  const draw = (): void => {
    let shown = "";
    for (const [option, choice] of choices) {
      const chosen = choice.value === field.value && !choice.disabled;
      option.setAttribute("aria-selected", String(chosen));
      if (chosen) shown = choice.text;
    }
    chipText.textContent = `${label}: ${shown}`;
  };

  const isOpen = (): boolean => !list.hidden;
  const close = (returnFocus: boolean): void => {
    if (!isOpen()) return;
    list.hidden = true;
    chip.setAttribute("aria-expanded", "false");
    if (returnFocus) chip.focus();
  };
  const open = (): void => {
    list.hidden = false;
    chip.setAttribute("aria-expanded", "true");
    const chosen = options.find((o) => o.getAttribute("aria-selected") === "true") ?? options.find((o) => choices.get(o)?.disabled !== true) ?? options[0];
    chosen?.focus();
  };
  const choose = (option: HTMLElement): void => {
    const choice = choices.get(option);
    if (choice === undefined || choice.disabled) return;
    const changed = field.value !== choice.value;
    field.value = choice.value;
    draw();
    close(true);
    if (changed) field.dispatchEvent(new Event("change", { bubbles: true }));
  };

  chip.addEventListener("click", () => (isOpen() ? close(false) : open()));
  chip.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open();
    }
  });
  list.addEventListener("click", (event) => {
    const option = (event.target as Element).closest<HTMLElement>("[role=option]");
    if (option !== null) choose(option);
  });
  list.addEventListener("keydown", (event) => {
    const at = options.indexOf(event.target as HTMLElement);
    const go = (to: number): void => {
      event.preventDefault();
      options[Math.max(0, Math.min(options.length - 1, to))]?.focus();
    };
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(options.length - 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[at];
      if (option !== undefined) choose(option);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    }
  });
  // Tab out of the list, or a click anywhere else, closes it; the focus goes where the reader sent it.
  root.addEventListener("focusout", (event) => {
    const next = event.relatedTarget as Node | null;
    if (next !== null && !root.contains(next)) close(false);
  });
  document.addEventListener("click", (event) => {
    if (isOpen() && !root.contains(event.target as Node)) close(false);
  });

  if (root.getAttribute("data-opens") === "up") list.classList.add("app-chip-select__list--up");
  // Pattern 2: the select and its label go; the chip, its list and the hidden field take their place.
  root.replaceChildren(chip, list, field);
  root.classList.add("app-chip-select--chip");
  draw();
}

/** Every chip select on the page. */
export function mountChipSelects(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-chip-select]"))) mountChipSelect(root);
}

mountChipSelects();
