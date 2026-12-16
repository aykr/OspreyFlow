// The side menu's Hide and Show (0.7.5, the owner's ruling on one menu and one way of hiding): the menu of Load data, of Rules and alerts
// and of any page that draws `ui/sideNav.njk` as a column is hidden as the graph's and the map's columns are, with the code they share
// (`modules/side-column-bar.ts`): the same one-row bar at the column's top (a title and Hide), Show where the column was, focus to the
// control that undoes what was pressed, and no width control.
//
//   open by default     the server draws the menu open and no control; with scripts off that is the page, whole.
//   remembered          one setting for every menu, `ospreyflow.side-nav` in this browser's localStorage, apart from the graph's and the
//                       map's columns (`ospreyflow.map-side-column`, the panel frame's own): hiding the menu on Load data keeps it hidden on
//                       Rules and alerts, and touches neither column. A value that is not "hidden" is open, never an error.
//   the layout          written to the grid row's `data-side-nav-state`; the stylesheet (`plain.css`) lays the content out the full width.
// A page with no `[data-side-nav]` gets nothing: the module may be loaded on every page. It makes no request.
import { focusUndo, makeSideColumnBar } from "./side-column-bar.js";

export const SIDE_NAV_KEY = "ospreyflow.side-nav";
export type SideNavState = "open" | "hidden";

/** What this browser kept, or open: anything but "hidden" (a hand-edited store, an older build) is open. */
export function kept(storage: Pick<Storage, "getItem"> | null): SideNavState {
  try {
    return storage?.getItem(SIDE_NAV_KEY) === "hidden" ? "hidden" : "open";
  } catch {
    return "open";
  }
}

function keep(storage: Pick<Storage, "setItem" | "removeItem"> | null, state: SideNavState): void {
  try {
    if (state === "hidden") storage?.setItem(SIDE_NAV_KEY, state);
    else storage?.removeItem(SIDE_NAV_KEY);
  } catch {
    // A store that refuses a write (private mode, full) leaves the choice for this page only.
  }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Makes the bar and Show for each menu on the page and draws the kept state. */
export function mountSideNav(): void {
  for (const row of Array.from(document.querySelectorAll<HTMLElement>("[data-side-nav]"))) {
    const menu = row.querySelector<HTMLElement>(":scope > [data-side-nav-menu]");
    const content = row.querySelector<HTMLElement>(":scope > [data-side-nav-content]");
    if (menu === null || content === null) continue;
    const word = (key: string): { label: string; name: string } => {
      const label = row.getAttribute("data-label-" + key) ?? "";
      return { label, name: row.getAttribute("data-name-" + key) ?? label };
    };
    const made = makeSideColumnBar({
      title: row.getAttribute("data-label-title") ?? "",
      segmentsName: row.getAttribute("data-name-width") ?? "",
      buttonClass: "govuk-button govuk-button--secondary",
      segments: [],
      hide: { action: "hide-side-nav", ...word("hide") },
      show: { action: "show-side-nav", ...word("show") },
    });
    made.show.classList.add("side-nav__show");
    menu.prepend(made.bar);
    content.prepend(made.show);
    let state = kept(storage());
    const draw = (): void => {
      row.setAttribute("data-side-nav-state", state);
      menu.hidden = state === "hidden";
      made.show.hidden = state !== "hidden";
    };
    const change = (next: SideNavState, pressed: HTMLElement, undo: HTMLElement): void => {
      state = next;
      keep(storage(), state);
      draw();
      // The control just pressed is no longer drawn: focus goes to the one that undoes it.
      focusUndo(pressed, undo);
    };
    made.hide.addEventListener("click", () => change("hidden", made.hide, made.show));
    made.show.addEventListener("click", () => change("open", made.show, made.hide));
    draw();
  }
}

mountSideNav();
