// Adjustable column widths in the library's table pattern (adviser hand-off 059, the owner's word, D-239): built once, for every table drawn
// by `listTable` or inside `listTableFrame` (`packages/themes/govuk/ui/listTable.njk`), whose frame carries `data-column-widths`. Loaded on
// every page by the pack's frame; a page with no such frame gets nothing.
//
//   the table     the frame's own (`listTable`), or the one a page draws inside `listTableFrame`, by hand or by the `table` atom (one level in),
//                 with one header row and no spanning header; not an ARIA grid (the Matrix: its arrow keys and one Tab stop are its own).
//   the handles   one in each column's header: a `separator` (`aria-orientation="vertical"`, named "Resize column <the header's words>",
//                 `aria-valuenow` the column's width in px between `aria-valuemin`, the frame's `data-min`, and `aria-valuemax`, said
//                 "<n> pixels wide"): ArrowRight widens and ArrowLeft narrows by 20 px, Home and End go to the limits; a pointer drags its
//                 edge. The header is named by its own words (`aria-label`), so the handle's name does not become part of it.
//                 The keys, the drag and the kept store are `resize-sash.ts`'s, the side column's own (one way of resizing).
//   the widths    untouched until the reader resizes: the table keeps its own layout. On the first change every column is held at the width
//                 it had, and the one moved changes; the widths are written to the header cells, and the table is as wide as its columns
//                 (a CSSOM write, which the page's style policy allows). A table wider than its frame scrolls inside the frame (its own region), never the page.
//                 No column is ever narrower than the minimum.
//   kept          in this browser's storage under `ospreyflow.columns.<name>`, as `{ "widths": [px, …] }`, read again when the page is
//                 drawn (a kept value of another shape, a column added since, is not drawn). The name is the frame's `data-keep`; with
//                 none, the page's name (`#page-data`'s `page`) and a hash of the columns' header words, so the same table is the same
//                 key on every record it is drawn for and nothing of a row, the address or the person is stored. The service exposes no
//                 non-identifying handle for the signed-in person to a page's script, so the key holds none: the browser's own
//                 storage is the person's.
//   Reset         "Reset column widths", a button the script adds at the end of the frame, shown once a width is changed: the table
//                 takes its own widths again, the key is forgotten, the focus goes to the first handle.
// With scripts off none of this is drawn: the table has its own widths, as before. Nothing moves (no transition, so reduced motion has
// nothing to stop). It makes no request.
import { bindSash, made, readKept, writeKept } from "./resize-sash.js";

const STEP = 20;
const MAX = 1200;
const NAME = /^[A-Za-z0-9_-]{1,64}$/;
const PAGE = /^[a-z0-9][a-z0-9-]{0,47}$/;

/** FNV-1a, 32 bits, in base 36: a short, stable name for a table's columns that does not hold their words. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The page's name from its data block, when it is a plain name. */
function pageName(): string {
  try {
    const page = (JSON.parse(document.getElementById("page-data")?.textContent ?? "{}") as { page?: unknown }).page;
    return typeof page === "string" && PAGE.test(page) ? page : "page";
  } catch {
    return "page";
  }
}

const words = (el: Element): string => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** The table's name: the frame's `data-keep`, else the page's name and its columns' words hashed. */
export function tableName(frame: HTMLElement, heads: HTMLElement[]): string {
  const keep = frame.getAttribute("data-keep") ?? "";
  return NAME.test(keep) ? keep : `${pageName()}.${hash(heads.map(words).join("\u001f"))}`;
}

/** The table pattern's one CSSOM write (`packages/glass-shared/src/PATTERNS.md`): each header cell's width in pixels and the table as wide
 * as its columns, or, with no widths, all of them taken away so the table keeps its own layout. */
function setColumnWidths(table: HTMLElement, heads: readonly HTMLElement[], widths: readonly number[] | null): void {
  if (widths === null) {
    for (const th of heads) th.style.removeProperty("width");
    table.style.removeProperty("width");
  } else {
    heads.forEach((th, i) => th.style.setProperty("width", `${widths[i]}px`));
    // As wide as its columns, each at least the width said: a column whose words cannot break never squeezes another below its own.
    table.style.setProperty("width", "max-content");
  }
}

/** Turns one frame's table; `name` is its key's name. */
export function mountListTableColumns(frame: HTMLElement, name: string): void {
  if (frame.hasAttribute("data-column-widths-mounted")) return;
  const table = frame.querySelector<HTMLTableElement>(":scope > table, :scope > div > table");
  const row = table?.tHead?.rows.length === 1 ? table.tHead.rows[0] : undefined;
  if (table === null || table === undefined || row === undefined) return;
  // A table that is an ARIA grid (the Matrix's, `modules/matrix/grid.ts`: drawn with `data-matrix`) keeps its own keys and its one stop.
  if (table.hasAttribute("data-matrix") || /^(tree)?grid$/.test(table.getAttribute("role") ?? "")) return;
  const heads = Array.from(row.cells) as HTMLElement[];
  if (heads.length === 0 || heads.some((th) => (th as HTMLTableCellElement).colSpan > 1)) return;
  frame.setAttribute("data-column-widths-mounted", "");
  table.setAttribute("data-columns-mounted", "");
  const said = (n: string): string => frame.getAttribute(`data-${n}`) ?? "";
  const asked = Number(said("min"));
  const min = Number.isFinite(asked) && asked > 0 ? Math.round(asked) : 80;
  const clamp = (n: number): number => Math.round(Math.min(MAX, Math.max(min, n)));
  const measured = (th: HTMLElement): number => clamp(Math.ceil(th.getBoundingClientRect().width - 0.01)); // never a fraction narrower than drawn
  const key = `ospreyflow.columns.${name}`;

  const handles = heads.map((th) => {
    // The header keeps its own name: a browser would otherwise take the handle's words into it, or drop its name.
    th.setAttribute("aria-label", words(th));
    const handle = made("span", {
      class: "app-list-table__sash",
      role: "separator",
      tabindex: "0",
      "aria-orientation": "vertical",
      "aria-label": `${said("name-resize") || "Resize column"} ${words(th)}`,
      "aria-valuemin": String(min),
      "aria-valuemax": String(MAX),
    });
    th.append(handle);
    return handle;
  });
  const reset = made("button", { type: "button", class: said("button-class"), "data-action": "reset-column-widths" }, said("label-reset") || "Reset column widths");
  reset.hidden = true;
  frame.append(reset);

  const kept = readKept<{ widths: unknown }>(key).widths;
  let widths: number[] | null =
    Array.isArray(kept) && kept.length === heads.length && kept.every((w) => typeof w === "number" && Number.isFinite(w)) ? (kept as number[]).map(clamp) : null;

  const tell = (handle: HTMLElement, width: number): void => {
    handle.setAttribute("aria-valuenow", String(width));
    handle.setAttribute("aria-valuetext", `${width} pixels wide`);
  };
  const draw = (): void => {
    setColumnWidths(table, heads, widths);
    if (widths === null) table.removeAttribute("data-columns-sized");
    else table.setAttribute("data-columns-sized", "");
    handles.forEach((handle, i) => tell(handle, widths === null ? measured(heads[i] as HTMLElement) : (widths[i] as number)));
    reset.hidden = widths === null;
  };

  handles.forEach((handle, i) => {
    handle.addEventListener("focus", () => {
      if (widths === null) tell(handle, measured(heads[i] as HTMLElement));
    });
    bindSash(handle, {
      width: () => (widths === null ? measured(heads[i] as HTMLElement) : (widths[i] as number)),
      resize: (to) => {
        if (widths === null) return;
        widths[i] = clamp(to);
        draw();
        writeKept(key, { widths });
      },
      step: STEP,
      min: () => min,
      max: () => MAX,
      grows: "right",
      start: () => {
        if (widths === null) widths = heads.map(measured);
      },
    });
  });
  reset.addEventListener("click", () => {
    widths = null;
    writeKept(key, null);
    draw();
    handles[0]?.focus();
  });
  draw();
}

/** Every table frame of the pattern on the page; two frames of one name are told apart by their order. */
export function mountAllListTableColumns(within: ParentNode = document): void {
  const seen = new Map<string, number>();
  for (const frame of Array.from(within.querySelectorAll<HTMLElement>("[data-column-widths]"))) {
    const heads = Array.from(frame.querySelectorAll<HTMLElement>(":scope > table > thead > tr:first-child > th, :scope > div > table > thead > tr:first-child > th"));
    const base = tableName(frame, heads);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    mountListTableColumns(frame, n === 1 ? base : `${base}.${n}`);
  }
}

mountAllListTableColumns();
