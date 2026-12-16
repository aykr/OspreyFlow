// The case map's seven side-column tabs, without a reload (0.7.5 group 3; the binding prototype's "Case map"). Only saves a page load: each tab
// is a plain link to the map's own address with `tab=<key>` (`server/caseMapTabs.ts`), which with scripts off is a page of its own, and the
// panes are all in the page, the others hidden. Here a press on a tab shows its pane, marks the tab as the current one, and keeps the address
// (`history.replaceState`) so a reload or a copied link opens the same pane. A press with a modifier key, or a link the page does not own, is
// left to the browser. Nothing is read or sent.
const TAB_NAV = "#case-map-tabs";

function navOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>(TAB_NAV);
}

/** Shows the pane `key` and hides the others; marks its tab. Returns false where the page has no such pane (nothing changes). */
export function showPane(key: string, options: { address?: boolean; focus?: boolean } = {}): boolean {
  const panes = Array.from(document.querySelectorAll<HTMLElement>("[data-pane]"));
  const target = panes.find((pane) => pane.getAttribute("data-pane") === key);
  const nav = navOf();
  if (!target || !nav) return false;
  for (const pane of panes) pane.hidden = pane !== target;
  let href: string | null = null;
  for (const item of Array.from(nav.querySelectorAll<HTMLElement>("[data-tab]"))) {
    const at = item.getAttribute("data-tab") ?? "";
    const text = item.textContent ?? "";
    const known = item.getAttribute("href") ?? item.getAttribute("data-href");
    if (at === key) {
      if (item.tagName === "A") {
        const current = document.createElement("strong");
        current.setAttribute("aria-current", "page");
        current.setAttribute("data-tab", at);
        if (known) current.setAttribute("data-href", known);
        current.textContent = text;
        item.replaceWith(current);
      }
      href = known;
    } else if (item.tagName === "STRONG") {
      const link = document.createElement("a");
      link.setAttribute("data-tab", at);
      if (known) link.setAttribute("href", known);
      link.textContent = text;
      item.replaceWith(link);
    }
  }
  // A form of the page keeps the pane it was made in (`keep`'s hidden `tab`).
  for (const input of Array.from(document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="tab"]'))) input.value = key;
  if (options.address !== false && href !== null) {
    // The current address, with its own fields, and the tab changed.
    const now = new URL(window.location.href);
    now.searchParams.set("tab", key);
    window.history.replaceState(window.history.state, "", now.pathname + now.search);
  }
  if (options.focus) target.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  return true;
}

export function mountMapTabs(): void {
  const nav = navOf();
  if (!nav) return;
  // The page's skip link goes to the Places pane's heading: with the map here it opens that pane in place and puts focus on the heading.
  document.getElementById("case-map-skip")?.addEventListener("click", (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (showPane("places", { focus: true })) event.preventDefault();
  });
  nav.addEventListener("click", (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[data-tab]");
    if (!link || !nav.contains(link)) return;
    const key = link.getAttribute("data-tab") ?? "";
    if (showPane(key)) event.preventDefault();
  });
}
