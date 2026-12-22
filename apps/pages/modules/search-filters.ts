// The search results page's filters applying themselves (adviser hand-off 052; the frozen v9 prototype's Search results, D-151: "the list
// updates when a choice changes"). The page is whole with no script: its filters are a GET form (`views/search.njk`) whose Filter button
// applies them. With this module:
//
//   said beforehand      the words "The results update as you choose." (drawn hidden, first in the filters) are shown: WCAG 3.2.2 asks
//                        that a change of context on input is advised before it happens
//   a tick               a change of a tick box (Show, or a dataset under More filters) sends the form at once, as Filter would: Space
//                        and a click are each one deliberate act
//   a drop-down          (Where from) a choice made with a pointer, which closes the list, sends the form at once. A choice made from the
//                        keyboard (the arrow keys, a typed letter: each fires `change` in most browsers) waits, so that moving through the
//                        choices never reloads the page (WCAG 3.2.2): it is sent on Enter, or when the drop-down loses the focus, and only
//                        when its value differs from the one the page was drawn with
//   a typed field        a date's day, month or year sends nothing, since a half-typed date is no filter; Filter sends it
//   Filter               the form is marked `search-filters--auto`, and the pack (`plain.css`) keeps Filter out of sight while More filters
//                        is closed and Filter does not have the focus; Tab still reaches it and shows it, and it is shown whenever More
//                        filters is open, where the dates are
//   the focus            the page comes back with the focus on the control that was changed, so a keyboard user keeps their place: its
//                        name (and a tick box's value) is kept in the tab's session storage for the one load that follows, then forgotten;
//                        not its id, which the pack numbers by position, and the datasets offered can change with the filter
//
// It makes no request of its own; the address and what is asked are the form's, the same as Filter's.

const KEPT = "search-filters:focus";

/** What finds the control again on the next page: a drop-down by its name, a tick box by its name and value. */
const keyOf = (control: HTMLInputElement | HTMLSelectElement): string =>
  control instanceof HTMLSelectElement ? `select[name="${CSS.escape(control.name)}"]` : `input[type="checkbox"][name="${CSS.escape(control.name)}"][value="${CSS.escape(control.value)}"]`;

function keepFocus(key: string): void {
  try {
    window.sessionStorage.setItem(KEPT, key);
  } catch {
    // Storage refused (a private window's policy): the page still applies the change, and the focus starts at the top as with no script.
  }
}

function takeFocus(form: HTMLFormElement): void {
  let key: string | null = null;
  try {
    key = window.sessionStorage.getItem(KEPT);
    window.sessionStorage.removeItem(KEPT);
  } catch {
    return;
  }
  if (key === null) return;
  form.querySelector<HTMLElement>(key)?.focus();
}

/** Sends the form for `control`, keeping the focus's place for the page that comes back. */
function apply(form: HTMLFormElement, control: HTMLInputElement | HTMLSelectElement): void {
  if (control.name !== "") keepFocus(keyOf(control));
  form.requestSubmit();
}

/** A drop-down that waits for Enter or for leaving it when changed from the keyboard, and applies a pointer's choice at once. */
function mountSelect(form: HTMLFormElement, select: HTMLSelectElement): void {
  const drawn = select.value;
  // The last way the drop-down was worked: a key (wait) or a pointer (apply). No key yet is a pointer's choice.
  let byKey = false;
  const send = (): void => {
    if (select.value !== drawn) apply(form, select);
  };
  select.addEventListener("pointerdown", () => {
    byKey = false;
  });
  select.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      // Enter sends the form in some browsers by itself; here it sends it once, and only for a changed value.
      event.preventDefault();
      send();
      return;
    }
    if (event.key !== "Tab" && event.key !== "Shift") byKey = true;
  });
  select.addEventListener("change", () => {
    if (!byKey) send();
  });
  select.addEventListener("blur", () => {
    if (byKey) send();
  });
}

/** Makes one server-drawn filter form apply itself. */
export function mountSearchFilters(form: HTMLFormElement): void {
  if (form.hasAttribute("data-search-filters-mounted")) return;
  form.setAttribute("data-search-filters-mounted", "");
  form.classList.add("search-filters--auto");
  form.querySelector<HTMLElement>("[data-search-auto-hint]")?.removeAttribute("hidden");
  for (const select of Array.from(form.querySelectorAll("select"))) mountSelect(form, select);
  form.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === "checkbox") apply(form, target);
  });
  takeFocus(form);
}

/** Every such form on the page. */
export function mountAllSearchFilters(within: ParentNode = document): void {
  for (const form of Array.from(within.querySelectorAll<HTMLFormElement>("form[data-search-filters]"))) mountSearchFilters(form);
}

mountAllSearchFilters();
