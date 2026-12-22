// The library's toggle button (UX foundations 1.1.0, 0.7.6 F2; `packages/themes/govuk/ui/toggleButton.njk`): the native checkbox the server
// drew, replaced by a button that is on or off (the frozen v8 prototype's Revise toggles).
//
//   the button      `aria-pressed` is the state; its text is its name, the same on and off; the state's words ("Read", "Left out") are
//                   shown beside the text for the eye and hidden from a screen reader, which says "pressed" or "not pressed"
//   the look        off is dashed and struck through as well as grey (`plain.css`): shape and words, never colour alone
//   what is sent    a hidden field of the checkbox's name and value, disabled when off, so the form sends what the checkbox sent
//                   (pattern 2: the checkbox is gone); a press fires `change` on it, bubbling, for a page that listens.
// Enter and Space are the native button's. A page with no `[data-toggle-button]` gets nothing. It makes no request, and nothing moves.

/** Turns one server-drawn toggle into its scripted form. */
export function mountToggleButton(root: HTMLElement): void {
  const box = root.querySelector<HTMLInputElement>("input[type=checkbox]");
  if (box === null || root.hasAttribute("data-toggle-button-mounted")) return;
  root.setAttribute("data-toggle-button-mounted", "");
  const words = { on: root.getAttribute("data-word-on") ?? "", off: root.getAttribute("data-word-off") ?? "" };
  const label = root.querySelector(`label[for="${box.id}"]`);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "app-toggle__button";
  button.id = box.id;
  const text = document.createElement("span");
  text.className = "app-toggle__text";
  text.textContent = (label?.textContent ?? "").trim();
  const word = document.createElement("span");
  word.className = "app-toggle__word";
  word.setAttribute("aria-hidden", "true");
  button.append(text, " ", word);

  const field = document.createElement("input");
  field.type = "hidden";
  field.name = box.name;
  field.value = box.value;
  // 1.9.0: a toggle sent with a form it is not inside (`form`, as `askAnswer`'s Select is) keeps that form.
  const form = box.getAttribute("form");
  if (form !== null) field.setAttribute("form", form);

  const draw = (on: boolean): void => {
    button.setAttribute("aria-pressed", String(on));
    word.textContent = on ? words.on : words.off;
    field.disabled = !on;
  };
  button.addEventListener("click", () => {
    draw(button.getAttribute("aria-pressed") !== "true");
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });

  draw(box.checked);
  // Pattern 2: the checkbox and its label go; the button and the hidden field take their place.
  root.className = "app-toggle app-toggle--button";
  root.replaceChildren(button, field);
}

/** Every toggle on the page. */
export function mountToggleButtons(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-toggle-button]"))) mountToggleButton(root);
}

mountToggleButtons();
