// The library's Ask panel (UX foundations 1.8.0, 0.7.6 F6; `packages/themes/govuk/ui/askAnswer.njk`): the two things in an answer that a
// script makes better, each working without it (pattern 2).
//
//   the versions    the server draws an answer's versions through the `tabs` atom: a list of links, each to its version's panel, every
//                   panel shown. Here the list becomes a tablist named by the tabs' own title ("Versions of this answer"), each link a tab
//                   (`aria-selected`, `aria-controls`, one in the Tab order), each panel a tabpanel; the version the server names current
//                   (`data-current`) is chosen and the others hidden. Left and Right (wrapping), Home and End move the focus and choose;
//                   a click chooses. The links and panels are found by what the `tabs` contract promises (a link to each panel's id),
//                   never by a design system's class.
//   a source number each `[data-ask-source]` link goes to its row in Sources, a fold closed until opened (item 3.4): here a press on it
//                   opens the fold and puts the focus on the row's number.
// A page with no `[data-ask-versions]` or `[data-ask-source]` gets nothing. It makes no request, and nothing moves: no animation to reduce.

const panelOf = (root: HTMLElement, link: HTMLAnchorElement): HTMLElement | null => {
  const id = (link.getAttribute("href") ?? "").replace(/^#/, "");
  const panel = id === "" ? null : document.getElementById(id);
  return panel !== null && root.contains(panel) && panel !== root ? panel : null;
};

/** Turns one answer's versions, drawn as the `tabs` atom, into tabs. */
export function mountVersions(root: HTMLElement): void {
  if (root.hasAttribute("data-ask-versions-mounted")) return;
  // The tab links: the first list whose links each lead to a panel inside the root.
  const list = Array.from(root.querySelectorAll<HTMLElement>("ul")).find((ul) => {
    const links = Array.from(ul.querySelectorAll<HTMLAnchorElement>(":scope > li > a[href^='#']"));
    return links.length > 1 && links.every((a) => panelOf(root, a) !== null);
  });
  if (list === undefined) return;
  root.setAttribute("data-ask-versions-mounted", "");
  const tabs = Array.from(list.querySelectorAll<HTMLAnchorElement>(":scope > li > a[href^='#']"));
  const panels = tabs.map((a) => panelOf(root, a) as HTMLElement);
  const title = root.querySelector("h2, h3, h4");

  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", (title?.textContent ?? "").trim());
  tabs.forEach((tab, i) => {
    const panel = panels[i] as HTMLElement;
    tab.parentElement?.setAttribute("role", "presentation");
    tab.setAttribute("role", "tab");
    if (tab.id === "") tab.id = `${panel.id}-tab`;
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
  });

  const choose = (at: number, focus: boolean): void => {
    tabs.forEach((tab, i) => {
      const on = i === at;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      (panels[i] as HTMLElement).hidden = !on;
    });
    if (focus) tabs[at]?.focus();
  };
  const current = root.getAttribute("data-current") ?? "";
  const first = panels.findIndex((p) => p.id === current);
  choose(first >= 0 ? first : panels.length - 1, false);

  list.addEventListener("click", (event) => {
    const tab = (event.target as Element).closest<HTMLAnchorElement>("[role=tab]");
    const at = tab === null ? -1 : tabs.indexOf(tab);
    if (at < 0) return;
    event.preventDefault();
    choose(at, true);
  });
  list.addEventListener("keydown", (event) => {
    const at = tabs.indexOf(event.target as HTMLAnchorElement);
    if (at < 0) return;
    const to = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(to, true);
  });
  root.classList.add("app-ask-versions--tabs");
}

/** A press on a source number opens the Sources fold that holds its row and puts the focus there. */
function followSource(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[data-ask-source]");
  if (link === null || link === undefined) return;
  const target = document.getElementById((link.getAttribute("href") ?? "").replace(/^#/, ""));
  if (target === null) return;
  event.preventDefault();
  for (let fold = target.closest("details"); fold !== null; fold = fold.parentElement?.closest("details") ?? null) (fold as HTMLDetailsElement).open = true;
  target.focus();
}

/** Every answer's versions on the page, and its source numbers. */
export function mountAskPanels(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-ask-versions]"))) mountVersions(root);
}

mountAskPanels();
document.addEventListener("click", followSource);
