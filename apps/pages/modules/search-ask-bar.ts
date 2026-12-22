// The library's `searchAskBar` (UX foundations 1.6.0; `packages/themes/govuk/ui/searchAskBar.njk`): the row under the navigation that holds
// it (`[data-search-ask-row]`, the frame's context bar), pinned, with Hide (the owner's UX-27 of 18 December 2026: "The row stays pinned under
// the navigation as you scroll; once pinned it shows Hide; Hide tucks it away until you scroll back up, when it returns"; the frozen v8
// prototype's `.ctx-stuck`, `.ctx-hide`, `.ctx-off` and the script that sets them).
//
//   pinned        the row's `data-search-ask-pin="on"`: the stylesheet holds it at the navigation's foot as the page scrolls (`plain.css`).
//                 While it is, `<html>` carries the same attribute, so a stop or a section the page scrolls to lands below the row.
//   Hide          made here from the server's placeholder, hidden; shown while the row is pinned away from its own place (the page scrolled under it), hidden
//                 at the page's top. Pressed (a real button: Enter, Space or a click), the row is tucked away (`"tucked"`: back in the
//                 page's flow, so it goes with the page) and the focus goes to the main landmark, without scrolling, never left in the row.
//   returning     tucked, the row stays away while the reader scrolls on down; once they scroll back up 40 px (the prototype's), or
//                 reach the top, it is pinned again, with Hide.
//   the focus     Hide is never hidden with the focus in it: if the row comes unpinned while Hide has the focus, the focus moves first to
//                 the row's stop before Hide (as Shift+Tab would), or to the main landmark when the row has none.
// Nothing moves: the row is pinned or not, as the prototype draws it (no slide, with or without reduced motion). With scripts off the row
// is simply in the page and Hide is not offered. A page with no `[data-search-ask-row]` gets nothing. It makes no request, writes no style
// and keeps nothing.

export const PIN = "data-search-ask-pin";
/** How far back up the reader scrolls before a tucked-away row returns (the prototype's 40 px). */
export const RETURN_PX = 40;
/** The navigation's foot, where the row is pinned, if the stylesheet does not say (`plain.css`: `top: 79px`). */
const PIN_TOP = 79;

const STOPS = "a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex='-1'])";

/** The row's Hide, made here from the server's placeholder (its words and spoken name in its attributes), never drawn by the server: a
 * control that needs a script exists only where the script runs. Hidden until the row is pinned. `null` for a row with no placeholder. */
function hideFrom(row: HTMLElement): HTMLButtonElement | null {
  const existing = row.querySelector<HTMLButtonElement>("button[data-search-ask-hide]");
  if (existing !== null) return existing;
  const slot = row.querySelector<HTMLElement>("[data-search-ask-hide]");
  if (slot === null) return null;
  const button = row.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "app-search-ask__hide";
  button.setAttribute("data-search-ask-hide", "");
  button.setAttribute("aria-label", slot.getAttribute("data-label") ?? "");
  button.textContent = slot.getAttribute("data-words") ?? "";
  button.hidden = true;
  slot.replaceWith(button);
  return button;
}

/** Pins one row and gives it its Hide. */
export function mountSearchAskBar(row: HTMLElement): void {
  if (row.hasAttribute(PIN)) return;
  const doc = row.ownerDocument;
  const win = doc.defaultView;
  const hide = hideFrom(row);
  if (hide === null || win === null) return;
  const root = doc.documentElement;
  const main = doc.getElementById("main");

  const set = (state: "on" | "tucked"): void => {
    row.setAttribute(PIN, state);
    if (state === "on") root.setAttribute(PIN, "on");
    else root.removeAttribute(PIN);
  };
  const pinTop = (): number => {
    const top = parseFloat(win.getComputedStyle(row).top);
    return Number.isFinite(top) ? top : PIN_TOP;
  };
  // Pinned away from its own place: the page has scrolled and the row is held at the pin.
  const stuck = (): boolean => row.getAttribute(PIN) === "on" && win.scrollY > 0 && row.getBoundingClientRect().top <= pinTop() + 1;

  const toMain = (): void => {
    if (main) main.focus({ preventScroll: true });
    else hide.blur();
  };
  const showHide = (on: boolean): void => {
    if (hide.hidden === !on) return;
    if (!on && doc.activeElement === hide) {
      const before = Array.from(row.querySelectorAll<HTMLElement>(STOPS)).filter(
        (el) => el !== hide && el.closest("[hidden]") === null && (hide.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
      );
      const previous = before[before.length - 1];
      if (previous) previous.focus({ preventScroll: true });
      else toMain();
    }
    hide.hidden = !on;
  };

  // The furthest down the reader has scrolled since the row was tucked away.
  let lowest = win.scrollY;
  const update = (): void => {
    const y = win.scrollY;
    if (row.getAttribute(PIN) === "tucked") {
      if (y > lowest) lowest = y;
      else if (lowest - y >= RETURN_PX || y <= 0) set("on");
    }
    showHide(stuck());
  };

  hide.addEventListener("click", () => {
    set("tucked");
    lowest = win.scrollY;
    toMain();
    hide.hidden = true;
  });
  win.addEventListener("scroll", update, { passive: true });
  win.addEventListener("resize", update);
  set("on");
  update();
}

/** Every such row on the page (the frame draws one). */
export function mountSearchAskBars(within: ParentNode = document): void {
  for (const row of Array.from(within.querySelectorAll<HTMLElement>("[data-search-ask-row]"))) mountSearchAskBar(row);
}

mountSearchAskBars();
