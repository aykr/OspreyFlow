// The Places tab's Filter (0.7.5 group 3; the binding prototype's "Case map", Places: a field, "name or type", that narrows the table as the
// person types). It only hides rows of the table the page already holds: nothing is read or sent, the map's markers stay as they are, and
// what is shown is said in a status line ("Showing 2 of 12 places."). With scripts off the field is not offered (the page draws it hidden):
// the gazetteer search below the map is the no-script way to find a place.
const FIELD = "#case-map-filter-input";
const WRAP = "#case-map-filter";
const ROWS = "#case-map-places tbody tr";

const norm = (s: string): string => s.toLocaleLowerCase("en-GB").trim();

export function mountPlacesFilter(): void {
  const wrap = document.querySelector<HTMLElement>(WRAP);
  const field = document.querySelector<HTMLInputElement>(FIELD);
  const said = document.getElementById("case-map-filter-said");
  if (!wrap || !field || !said) return;
  const rows = Array.from(document.querySelectorAll<HTMLElement>(ROWS));
  if (rows.length === 0) return;
  const words = {
    some: wrap.getAttribute("data-said") ?? "Showing {shown} of {total} places.",
    none: wrap.getAttribute("data-said-none") ?? "No place matches.",
  };
  const apply = (): void => {
    const q = norm(field.value);
    let shown = 0;
    for (const row of rows) {
      // The name is the row's first cell and the type its second, as the table draws them.
      const cells = Array.from(row.querySelectorAll("th, td"));
      const hit = q === "" || norm(cells[0]?.textContent ?? "").includes(q) || norm(cells[1]?.textContent ?? "").includes(q);
      row.hidden = !hit;
      if (hit) shown += 1;
    }
    said.textContent = q === "" ? "" : shown === 0 ? words.none : words.some.replace("{shown}", String(shown)).replace("{total}", String(rows.length));
  };
  field.addEventListener("input", apply);
  // Enter in the field is not a submit of anything: it only keeps the filtered table.
  field.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key === "Enter") event.preventDefault();
  });
  wrap.hidden = false;
  apply();
}
