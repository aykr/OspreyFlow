// The library's tool menu (UX foundations 1.3.0, 0.7.6 F12; `packages/themes/govuk/ui/toolMenu.njk`; ADR-155 decision 2): the disclosure the server
// drew, replaced by a button that opens the same list as a menu next to it.
//
//   the button      `aria-haspopup="menu"`, `aria-expanded` ("true" while the menu is shown), `aria-controls` the menu; in the summary's place
//                   (pattern 2: the disclosure is gone), and its actions, which the server drew hidden, are shown
//   open            by the button (click, Enter, Space), the focus put on the first item; ArrowDown on the button opens it on the first, ArrowUp on the last
//   in the menu     ArrowDown and ArrowUp move among the items (wrapping, a hidden item skipped), Home and End to the first and the last; Enter
//                   chooses (a link follows, an action acts), Space does the same on a link
//   close           Esc, the focus back on the button; Tab, the focus on the button first so it goes on from there; a press outside; the button
//                   again; or an item chosen (the focus back on the button unless the item moved it, as a dialog it opens does)
// Another menu opening closes this one. The short movement of the menu is the style sheet's, none under reduced motion; closing is at once.
// Esc on a closed menu is left to the page. A page with no `[data-tool-menu]` gets nothing. It makes no request.

const closers = new Map<HTMLElement, () => void>();

const visible = (list: HTMLElement): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>("[role=menuitem]")).filter((i) => i.closest("[hidden]") === null);

/** Turns one server-drawn disclosure into the scripted button and menu. */
export function mountToolMenu(details: HTMLElement): void {
  if (details.hasAttribute("data-tool-menu-mounted")) return;
  const summary = details.querySelector("summary");
  const list = details.querySelector<HTMLElement>("ul");
  if (summary === null || list === null) return;
  const root = document.createElement("div");
  root.className = details.className;
  root.id = details.id;
  root.setAttribute("data-tool-menu", "");
  root.setAttribute("data-tool-menu-mounted", "");
  const button = document.createElement("button");
  button.type = "button";
  button.id = summary.id !== "" ? summary.id : `${details.id}-button`;
  button.className = summary.className;
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", list.id);
  button.append(summary.textContent?.trim() ?? "");
  const turn = document.createElement("span");
  turn.className = "app-tool-menu__turn";
  turn.setAttribute("aria-hidden", "true");
  turn.textContent = "▾";
  button.append(turn);
  list.removeAttribute("aria-label");
  list.setAttribute("role", "menu");
  list.setAttribute("aria-labelledby", button.id);
  list.hidden = true;
  for (const li of Array.from(list.children)) {
    li.setAttribute("role", "none");
    li.removeAttribute("hidden");
    li.firstElementChild?.setAttribute("role", "menuitem");
  }
  root.append(button, list);
  details.replaceWith(root);

  const isOpen = (): boolean => button.getAttribute("aria-expanded") === "true";
  const close = (refocus: boolean): void => {
    if (!isOpen()) return;
    const within = root.contains(document.activeElement);
    button.setAttribute("aria-expanded", "false");
    list.hidden = true;
    if (refocus && within) button.focus();
  };
  const open = (which: "first" | "last"): void => {
    for (const [other, closeOther] of closers) if (other !== root) closeOther();
    button.setAttribute("aria-expanded", "true");
    list.hidden = false;
    const items = visible(list);
    (which === "first" ? items[0] : items[items.length - 1])?.focus();
  };
  const move = (to: (items: HTMLElement[], at: number) => number): void => {
    const items = visible(list);
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[to(items, at)]?.focus();
  };

  closers.set(root, () => close(false));
  button.addEventListener("click", () => (isOpen() ? close(true) : open("first")));
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen()) open(event.key === "ArrowDown" ? "first" : "last");
    } else if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      close(true);
    }
  });
  list.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move((items, at) => (at + 1) % items.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        move((items, at) => (at <= 0 ? items.length - 1 : at - 1));
        break;
      case "Home":
        event.preventDefault();
        move(() => 0);
        break;
      case "End":
        event.preventDefault();
        move((items) => items.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        button.focus();
        close(false);
        break;
      case " ":
        event.preventDefault();
        (event.target as HTMLElement).click();
        break;
    }
  });
  list.addEventListener("click", () => close(true));
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target as Node)) close(false);
  });
  root.addEventListener("focusout", (event) => {
    const to = (event as FocusEvent).relatedTarget as Node | null;
    if (to !== null && !root.contains(to)) close(false);
  });
}

/** Every tool menu on the page. */
export function mountToolMenus(within: ParentNode = document): void {
  for (const details of Array.from(within.querySelectorAll<HTMLElement>("details[data-tool-menu]"))) mountToolMenu(details);
}

mountToolMenus();
