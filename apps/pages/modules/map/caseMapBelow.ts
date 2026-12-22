// UX11a (v9): the tables under the map's dock are hidden as the page opens, behind one button that names them. With scripts off the button is a
// link to the page with `&below=shown`. With scripts on this folds them in place, with no new page (so the map's camera stays where it is):
// the sections are shown or hidden, the button says how to bring them back or fold them (the server's own words and addresses, in its
// `data-` attributes), and the address says it too, so a reload keeps it. The sections are in the page either way. The button is a link, so
// Enter (and the pack's button, Space) works by keyboard, and focus stays on it.
export function mountMapBelow(): void {
  const toggle = document.getElementById("case-map-below-toggle");
  const sections = document.getElementById("case-map-below-sections");
  if (!(toggle instanceof HTMLAnchorElement) || !sections) return;
  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    const hiding = !sections.hidden;
    sections.hidden = hiding;
    toggle.textContent = (hiding ? toggle.dataset["showWords"] : toggle.dataset["hideWords"]) ?? toggle.textContent;
    toggle.href = (hiding ? toggle.dataset["showHref"] : toggle.dataset["hideHref"]) ?? toggle.href;
    toggle.setAttribute("aria-expanded", hiding ? "false" : "true");
    const url = new URL(window.location.href);
    url.searchParams.delete("below");
    if (!hiding) url.searchParams.append("below", "shown");
    window.history.replaceState(null, "", url.toString());
    toggle.focus();
  });
}
