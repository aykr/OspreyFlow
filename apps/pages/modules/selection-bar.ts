// The library's selection bar (UX foundations 1.4.0, 0.7.6 F8; `packages/themes/govuk/ui/selectionBar.njk`): the count, actions and Clear the
// server drew, kept true to the `toggleButton`s that choose (the frozen v8 prototype's `.selbar`, shown while something is chosen).
//
//   the count       the number of pressed toggles in the container the bar is for (`data-selection-for`), in the caller's words
//                   (`data-word-one`, `data-word-many`); a toggle not yet scripted counts when its checkbox is ticked
//   a change        each press (the toggle's `change`, bubbling) redraws the count and says it in the live status (`role=status`,
//                   `aria-live=polite`), which sits outside the region so that "0 … selected" is said as the bar goes
//   none chosen     the region is hidden (`hidden`); it comes back with the first press
//   Clear           (`[data-selection-clear]`) lets every toggle go in place, by pressing each pressed one, so each sends nothing; no
//                   request, the link or button not followed; the focus goes to the first toggle, as the bar it was on is hidden
// A bar whose container is not on the page is left as the server drew it: its links and buttons work as they do with scripts off. It makes
// no request, and nothing moves.

const PRESSED = '[data-toggle-button] button[aria-pressed="true"], [data-toggle-button] input[type="checkbox"]:checked';
const TOGGLES = '[data-toggle-button] button[aria-pressed], [data-toggle-button] input[type="checkbox"]';

/** Keeps one server-drawn bar true to its container's toggles. */
export function mountSelectionBar(root: HTMLElement): void {
  const container = document.getElementById(root.getAttribute("data-selection-for") ?? "");
  if (container === null || root.hasAttribute("data-selection-bar-mounted")) return;
  root.setAttribute("data-selection-bar-mounted", "");
  const region = root.querySelector<HTMLElement>("[data-selection-region]");
  const count = root.querySelector<HTMLElement>("[data-selection-count] b") ?? root.querySelector<HTMLElement>("[data-selection-count]");
  const status = root.querySelector<HTMLElement>("[data-selection-status]");
  const one = root.getAttribute("data-word-one") ?? "";
  const many = root.getAttribute("data-word-many") ?? "";

  const draw = (say: boolean): void => {
    const n = container.querySelectorAll(PRESSED).length;
    const text = `${n} ${n === 1 ? one : many}`;
    if (count !== null) count.textContent = text;
    if (region !== null) region.hidden = n === 0;
    if (say && status !== null) status.textContent = text;
  };

  container.addEventListener("change", () => draw(true));
  for (const clear of Array.from(root.querySelectorAll<HTMLElement>("[data-selection-clear]"))) {
    clear.addEventListener("click", (event) => {
      event.preventDefault();
      for (const on of Array.from(container.querySelectorAll<HTMLElement>(PRESSED))) {
        if (on.tagName === "BUTTON") on.click();
        else {
          (on as HTMLInputElement).checked = false;
          on.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      draw(true);
      container.querySelector<HTMLElement>(TOGGLES)?.focus();
    });
  }
  draw(false);
}

/** Every selection bar on the page. */
export function mountSelectionBars(within: ParentNode = document): void {
  for (const root of Array.from(within.querySelectorAll<HTMLElement>("[data-selection-bar]"))) mountSelectionBar(root);
}

mountSelectionBars();
