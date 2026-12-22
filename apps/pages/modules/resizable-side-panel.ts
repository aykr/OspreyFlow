// The library's resizable side panel (UX foundations 1.7.0, 0.7.6 item S.8, owner decision D-112; `packages/themes/govuk/ui/resizableSidePanel.njk`):
// a page's side column, which the reader can narrow, hide and show again, and resize by its edge. After the frozen v8 prototype's side column
// (`map.html` ~242, `graph.html` ~207: Narrow and Hide in one row; "Show the side column" where it was; remembered for the person).
//
//   the head row     becomes a group named by the column's title: Narrow (a toggle, `aria-pressed`, in a group named "Width") and Hide
//                    (`aria-expanded`, `aria-controls` the column). Narrow keeps its name pressed or not: the state is `aria-pressed`'s, not
//                    a changed word (the prototype's "Wider" is not used, so a screen reader hears one control).
//   Show             is put after the column, hidden until Hide; Hide puts the focus on Show, Show puts it back on Hide.
//   the edge         a `separator` on the column's left edge (`aria-orientation="vertical"`, `aria-valuenow` its width in px, between
//                    `aria-valuemin` and `aria-valuemax`, said "<n> pixels wide"): ArrowLeft widens and ArrowRight narrows by 20 px,
//                    Home and End go to the limits; a pointer drags it. A width at or under Narrow's shows Narrow pressed.
//   the width        is written as the column's `--app-side-panel-width` (a CSSOM write, which the page's style policy allows); the stylesheet
//                    does the rest, and stacks the column under the content on a narrow screen, where the edge is not drawn.
//   kept             only when the column names `data-keep`: { width, hidden } in this browser's storage, `ospreyflow.side-panel.<keep>`; a kept
//                    value out of the limits is held to them; a store that refuses is left alone.
// The edge's keys and drag and the kept store are `resize-sash.ts`'s, shared with the table pattern's columns (hand-off 059).
// With scripts off none of this is drawn: the column is in the page, open. Nothing moves. It makes no request.

import { bindSash, made, readKept, writeKept } from "./resize-sash.js";

const STEP = 20;

interface Kept {
  width?: number;
  hidden?: boolean;
}

/** The side panel's one CSSOM write (`packages/glass-shared/src/PATTERNS.md`): its width as `--app-side-panel-width`, in pixels, which the
 * stylesheet reads (`packages/themes/govuk/plain.css`). */
function setSidePanelWidth(side: HTMLElement, pixels: number): void {
  side.style.setProperty("--app-side-panel-width", `${pixels}px`);
}

/** Turns one server-drawn column into its resizable form. */
export function mountResizableSidePanel(side: HTMLElement): void {
  const head = side.querySelector<HTMLElement>(".app-side-panel__head");
  const title = side.querySelector<HTMLElement>(".app-side-panel__title");
  if (head === null || title === null || side.hasAttribute("data-resizable-side-panel-mounted")) return;
  side.setAttribute("data-resizable-side-panel-mounted", "");
  const said = (name: string): string => side.getAttribute(`data-${name}`) ?? "";
  const number = (name: string, fallback: number): number => {
    const n = Number(side.getAttribute(`data-${name}`));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const min = number("min", 240);
  const max = Math.max(min, number("max", 560));
  const clamp = (n: number): number => Math.round(Math.min(max, Math.max(min, n)));
  const wide = clamp(number("width", 380));
  const narrowAt = clamp(number("narrow", 300));
  const key = side.hasAttribute("data-keep") ? `ospreyflow.side-panel.${said("keep")}` : null;
  const classes = said("button-class");

  head.setAttribute("role", "group");
  head.setAttribute("aria-labelledby", title.id);
  const widthGroup = made("span", { class: "app-side-panel__width", role: "group", "aria-label": said("name-width") });
  const narrow = made("button", { type: "button", class: classes, "aria-pressed": "false", "aria-label": said("name-narrow"), "data-action": "narrow-side-panel" }, said("label-narrow"));
  widthGroup.append(narrow);
  const hide = made("button", { type: "button", class: classes, "aria-expanded": "true", "aria-controls": side.id, "aria-label": said("name-hide"), "data-action": "hide-side-panel" }, said("label-hide"));
  head.append(widthGroup, hide);
  const show = made("button", { type: "button", class: `${classes} app-side-panel__show`, "aria-expanded": "false", "aria-controls": side.id, "data-action": "show-side-panel" }, said("label-show"));
  show.hidden = true;
  side.after(show);
  const sash = made("div", {
    class: "app-side-panel__sash",
    role: "separator",
    tabindex: "0",
    "aria-orientation": "vertical",
    "aria-label": said("name-resize"),
    "aria-controls": side.id,
    "aria-valuemin": String(min),
    "aria-valuemax": String(max),
  });
  side.prepend(sash);

  const kept = readKept<Kept>(key);
  let width = typeof kept.width === "number" ? clamp(kept.width) : wide;
  let before = width > narrowAt ? width : wide;
  let hidden = kept.hidden === true;

  const draw = (): void => {
    setSidePanelWidth(side, width);
    sash.setAttribute("aria-valuenow", String(width));
    sash.setAttribute("aria-valuetext", `${width} pixels wide`);
    narrow.setAttribute("aria-pressed", String(width <= narrowAt));
    side.hidden = hidden;
    show.hidden = !hidden;
    writeKept(key, { width, hidden });
  };
  const resize = (to: number): void => {
    width = clamp(to);
    if (width > narrowAt) before = width;
    draw();
  };

  narrow.addEventListener("click", () => resize(width <= narrowAt ? before : narrowAt));
  hide.addEventListener("click", () => {
    hidden = true;
    draw();
    show.focus();
  });
  show.addEventListener("click", () => {
    hidden = false;
    draw();
    hide.focus();
  });
  bindSash(sash, { width: () => width, resize, step: STEP, min: () => min, max: () => max, grows: "left" });
  draw();
}

/** Every resizable side panel on the page. */
export function mountResizableSidePanels(within: ParentNode = document): void {
  for (const side of Array.from(within.querySelectorAll<HTMLElement>("[data-resizable-side-panel]"))) mountResizableSidePanel(side);
}

mountResizableSidePanels();
