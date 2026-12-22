// The library's tools panel (UX foundations 1.7.0, 0.7.6 item S.8, owner decision D-112; `packages/themes/govuk/ui/toolsPanel.njk`): the
// Word-style row of a canvas's tools in labelled groups, after the frozen v8 prototype's ribbon (`graph.html`, `.toolsm .menu.ribbon`).
//
//   the disclosure  stays the native `details` the server drew: its button opens and closes the row with no listener of ours
//   the row         becomes a toolbar (`role="toolbar"`, named by the panel's button); its actions and toggles, drawn hidden because they need
//                   a script, and the groups they make whole, are shown (pattern 2)
//   one tab stop    the toolbar is one stop in the Tab order (the last tool used, the first at the start); ArrowRight and ArrowLeft move along
//                   every shown tool across the groups, wrapping; Home and End go to the first and the last. Up and Down are left to the page.
//   Esc             in the toolbar closes the panel and returns the focus to its button
//   a toggle        (a tool with `aria-pressed`) flips it when pressed; the page acts on its `data-action` and reads the state there
// Nothing moves. A page with no `[data-tools-panel]` gets nothing. It makes no request.

const ITEM = ".app-tools-panel__item";

/** Turns one server-drawn panel into its scripted form. */
export function mountToolsPanel(details: HTMLDetailsElement): void {
  if (details.hasAttribute("data-tools-panel-mounted")) return;
  const summary = details.querySelector<HTMLElement>(":scope > summary");
  const bar = details.querySelector<HTMLElement>("[data-tools-panel-ribbon]");
  if (summary === null || bar === null) return;
  details.setAttribute("data-tools-panel-mounted", "");
  details.hidden = false;
  bar.setAttribute("role", "toolbar");
  for (const hidden of Array.from(bar.querySelectorAll<HTMLElement>("[hidden]"))) hidden.hidden = false;

  const tools = (): HTMLElement[] => Array.from(bar.querySelectorAll<HTMLElement>(ITEM)).filter((t) => t.closest("[hidden]") === null);
  const stop = (on: HTMLElement | undefined): void => {
    for (const t of tools()) t.tabIndex = t === on ? 0 : -1;
  };
  stop(tools()[0]);

  const go = (to: (all: HTMLElement[], at: number) => number): void => {
    const all = tools();
    if (all.length === 0) return;
    const next = all[to(all, all.indexOf(document.activeElement as HTMLElement))];
    stop(next);
    next?.focus();
  };

  bar.addEventListener("focusin", (event) => {
    const t = (event.target as HTMLElement).closest<HTMLElement>(ITEM);
    if (t !== null) stop(t);
  });
  bar.addEventListener("keydown", (event) => {
    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        go((all, at) => (at + 1) % all.length);
        break;
      case "ArrowLeft":
        event.preventDefault();
        go((all, at) => (at <= 0 ? all.length - 1 : at - 1));
        break;
      case "Home":
        event.preventDefault();
        go(() => 0);
        break;
      case "End":
        event.preventDefault();
        go((all) => all.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        details.open = false;
        summary.focus();
        break;
    }
  });
  bar.addEventListener("click", (event) => {
    const t = (event.target as HTMLElement).closest<HTMLElement>(`${ITEM}[aria-pressed]`);
    if (t !== null) t.setAttribute("aria-pressed", String(t.getAttribute("aria-pressed") !== "true"));
  });
}

/** Every tools panel on the page. */
export function mountToolsPanels(within: ParentNode = document): void {
  for (const details of Array.from(within.querySelectorAll<HTMLDetailsElement>("details[data-tools-panel]"))) mountToolsPanel(details);
}

mountToolsPanels();
