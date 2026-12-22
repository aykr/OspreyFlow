/**
 * The timeline dock with scripts on (the last UX round of 0.7.5, items 1 and 2; the binding prototype `…_2026-12-12_timeline.html`,
 * `window.OFTL`), under the graph and under the map alike. The server draws the dock whole without a script
 * (`ui/timelineDock.njk`): the views as links, More and its typed panels as plain GET forms, the chart and the zoom strip of the
 * whole case. This adds:
 *
 *  - the two views as real tabs (WAI-ARIA tabs, automatic activation): one chart at a time, the arrow keys, Home and End between them;
 *    the address and every form's kept `timeline` field follow the tab, so a typed choice keeps the view the person is on;
 *  - More's panels opened in place: the panel shown and its first field focused, More closed; Done closes it and gives the focus back
 *    to More. Escape closes More with the focus on its summary;
 *  - the zoom strip: its two handles are sliders (WCAG 2.2 2.1.1: the arrow keys move a period, Page Up and Page Down seven, Home and
 *    End to the case's ends), a handle drags, and a press on the strip moves the nearer handle there (2.5.7: one press, no drag). The
 *    chart is drawn again inside the zoom, and the zoom is kept for the person in this tab (sessionStorage, a convenience only);
 *  - a drag across the chart chooses a span of whole days (outlined as it moves), and opens the page at that span's address, as the
 *    typed dates would (a press with no movement chooses nothing). The typed dates under More are the keyboard's way (2.5.7, 2.1.1).
 *
 * Pointer events only: mouse, pen and touch alike. Nothing here reads or writes the Conduit.
 */
import { DOCK, DOCK_FRAME, DOCK_WORDS, dayUnder, dockChart, dockZoom, momentUnder, zoomMoved } from "../server/views/timelineDockWords.js";
import type { DockChart, DockFrame, DockPeriod, DockSpan, DockZoom } from "../server/views/timelineDockWords.js";

export interface DockData {
  /** [start, end, count] in milliseconds, the case's own. */
  periods: [number, number, number][];
  /** A compared case's, the same way (the graph's Compare). */
  other?: [number, number, number][];
  /** The period's length, milliseconds. */
  interval: number;
  /** The dates chosen, [from, to) in milliseconds. */
  span?: [number, number];
}

export interface DockOptions {
  /** The address of this page with the span chosen, every other choice kept. */
  spanHref: (from: string, to: string) => string;
  /** A bar's title: its period and its count. */
  titleOf: (p: DockPeriod) => string;
  /** Where the zoom is kept for this case in this tab. */
  storageKey: string;
  /** Opens an address (the page's own `location.assign`). */
  go?: (href: string) => void;
  /** The chart's height and where its bars stand, as the server drew it (the graph's dock is smaller: `GRAPH_DOCK_FRAME`). */
  frame?: DockFrame;
  /** Where the person's own fold (open or folded) is kept for this tab (0.7.6 item 5.25; the graph's dock, open by default by the owner's
   * D-046). Kept in sessionStorage, a convenience only; never over a fold the server drew open for what the address asked
   * (`data-dock-asked`). The map's strip keeps its own too (D-296, 07:14). None: the fold is the server's alone. */
  foldKey?: string;
}

/** The person's own fold, kept for the tab: put back on arrival unless the address asked for what the dock shows, and kept as it changes. */
export function keepFold(section: HTMLElement, key: string, storage: Pick<Storage, "getItem" | "setItem"> | undefined): void {
  const fold = section.querySelector<HTMLDetailsElement>("details.timeline-dock__fold");
  if (!fold || !storage) return;
  try {
    const kept = storage.getItem(key);
    if (kept === "folded" && !fold.hasAttribute("data-dock-asked")) fold.open = false;
    else if (kept === "open") fold.open = true;
  } catch {
    // Storage refused: the fold is as the server drew it.
  }
  fold.addEventListener("toggle", () => {
    try {
      storage.setItem(key, fold.open ? "open" : "folded");
    } catch {
      // Storage refused: the fold lasts as long as the page.
    }
  });
}

/**
 * D-296: the opener is a real button (adviser hand-off 101, added 06:39; v9's `.oftl-tw`, a button with `aria-expanded`). The fold is a
 * native `details`, so with scripts off the native fold's summary opens it; with them, the title's word becomes a `button` "Timeline"
 * that says whether the strip is open (`aria-expanded`) and which part it opens (`aria-controls`, the fold's body), and the summary around
 * it leaves the tab order, so the button is the fold's one tab stop. A press anywhere else on the line still opens it, as before.
 */
export function foldOpener(section: HTMLElement): HTMLButtonElement | null {
  const fold = section.querySelector<HTMLDetailsElement>("details.timeline-dock__fold");
  const summary = fold?.querySelector<HTMLElement>(":scope > summary") ?? null;
  const title = summary?.querySelector<HTMLElement>(".timeline-dock__title") ?? null;
  const body = fold?.querySelector<HTMLElement>(":scope > .timeline-dock__body") ?? null;
  if (!fold || !summary || !title || title.querySelector("button")) return null;
  const opener = document.createElement("button");
  opener.type = "button";
  opener.className = "timeline-dock__opener";
  opener.textContent = (title.textContent ?? "").trim();
  if (body?.id) opener.setAttribute("aria-controls", body.id);
  const said = (): void => opener.setAttribute("aria-expanded", String(fold.open));
  said();
  title.replaceChildren(opener);
  summary.setAttribute("tabindex", "-1");
  opener.addEventListener("click", (event) => {
    // The summary's own toggle is not left to run as well: the button opens or folds the strip, once.
    event.preventDefault();
    fold.open = !fold.open;
  });
  fold.addEventListener("toggle", said);
  return opener;
}

const NS = "http://www.w3.org/2000/svg";

function svgEl(name: string, attrs: Record<string, string | number>, parent: Element): SVGElement {
  const el = document.createElementNS(NS, name) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent.append(el);
  return el;
}

/** Draws the chart's marks again inside `svg`, keeping its title and description: the same marks `dockChart` in the template draws. */
export function drawChart(svg: SVGSVGElement, c: DockChart): void {
  for (const child of Array.from(svg.children)) if (child.tagName !== "title" && child.tagName !== "desc") child.remove();
  svg.setAttribute("viewBox", c.viewBox);
  svg.setAttribute("data-from", String(c.from));
  svg.setAttribute("data-to", String(c.to));
  for (const s of c.scale) {
    svgEl("line", { class: "timeline-dock__gridline", x1: c.left, x2: c.right, y1: s.y, y2: s.y }, svg);
    svgEl("text", { class: "timeline-dock__count", x: c.left - 6, y: s.y + 4 }, svg).textContent = s.text;
  }
  if (c.span) svgEl("rect", { class: "graph-timeline__span timeline-dock__span", x: c.span.x, y: c.top, width: c.span.width, height: c.base - c.top }, svg);
  for (const b of c.bars) {
    const cls = `graph-timeline__bar${b.compare ? " graph-timeline__bar--compare" : ""}${b.on ? "" : " timeline-dock__bar--off"}`;
    const attrs: Record<string, string | number> = { class: cls, x: b.x, y: b.y, width: b.width, height: b.height };
    if (!b.compare) attrs["data-day"] = b.day;
    if (c.chosen && b.on && !b.compare) attrs["data-on"] = "";
    svgEl("rect", attrs, svg);
    svgEl("title", {}, svg.lastElementChild as Element).textContent = b.title;
  }
  svgEl("line", { class: "timeline-dock__baseline", x1: c.left, x2: c.right, y1: c.base, y2: c.base }, svg);
  for (const a of c.axis) {
    svgEl("line", { class: "timeline-dock__tick", x1: a.x, x2: a.x, y1: c.base, y2: c.base + 4 }, svg);
    svgEl("text", { class: `timeline-dock__date timeline-dock__date--${a.anchor}`, x: a.x, y: c.base + 18 }, svg).textContent = a.text;
  }
}

/** Draws the zoom strip again: its ground, the whole case's bars, the zoomed part and the two handles (kept, with their roles). */
export function drawZoom(svg: SVGSVGElement, z: DockZoom): void {
  svg.setAttribute("viewBox", z.viewBox);
  const handles = Array.from(svg.querySelectorAll<SVGRectElement>("[data-handle]"));
  for (const child of Array.from(svg.children)) if (!child.hasAttribute("data-handle") && !child.classList.contains("timeline-dock__zoom-word")) child.remove();
  const first = handles[0] ?? null;
  const put = (el: SVGElement): void => {
    if (first) svg.insertBefore(el, first);
    else svg.append(el);
  };
  const make = (attrs: Record<string, string | number>): SVGElement => {
    const el = document.createElementNS(NS, "rect") as SVGElement;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    put(el);
    return el;
  };
  make({ class: "timeline-dock__zoom-ground", x: z.left, y: 2, width: z.right - z.left, height: 28 });
  for (const b of z.bars) make({ class: `timeline-dock__zoom-bar${b.on ? "" : " timeline-dock__zoom-bar--off"}`, x: b.x, y: b.y, width: b.width, height: b.height });
  make({ class: "timeline-dock__zoom-window", x: z.x0, y: 2, width: Math.max(1, z.x1 - z.x0), height: 28 });
  handles[0]?.setAttribute("x", String(z.x0 - 4));
  handles[1]?.setAttribute("x", String(z.x1 - 4));
}

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A moment in words for a slider's value: "8 March 2026", or with the hour when the periods are hours. */
export function momentWords(ms: number, interval: number): string {
  const d = new Date(ms);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] as string} ${d.getUTCFullYear()}`;
  return interval < 86_400_000 ? `${day}, ${String(d.getUTCHours()).padStart(2, "0")}:00` : day;
}

/** The two views as tabs: the nav of links becomes a tablist of buttons controlling the two views. */
function mountTabs(section: HTMLElement): void {
  const nav = section.querySelector<HTMLElement>("[data-dock-tabs]");
  if (!nav) return;
  const items = Array.from(nav.querySelectorAll<HTMLElement>("[data-dock-view]"));
  const panels = new Map(Array.from(section.querySelectorAll<HTMLElement>("[data-dock-panel-view]")).map((p) => [p.dataset["dockPanelView"] ?? "", p]));
  if (items.length < 2 || panels.size < 2) return;
  const list = document.createElement("div");
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", nav.getAttribute("aria-label") ?? DOCK_WORDS.views);
  list.className = "timeline-dock__tablist";
  const tabs: HTMLButtonElement[] = [];
  const select = (tab: HTMLButtonElement, focus: boolean): void => {
    const key = tab.dataset["dockView"] ?? "";
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panels.get(t.dataset["dockView"] ?? "");
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
    // The address and every typed form keep the view the person is on.
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("case")) {
        url.searchParams.set("timeline", key);
        window.history.replaceState(window.history.state, "", url.toString());
      }
    } catch {
      // No address to keep: the tab is still shown.
    }
    for (const kept of Array.from(section.querySelectorAll<HTMLInputElement>("input[type='hidden'][name='timeline']"))) kept.value = key;
  };
  for (const item of items) {
    const key = item.dataset["dockView"] ?? "";
    const panel = panels.get(key);
    const tab = document.createElement("button");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.id = `${section.id}-tab-${key}`;
    tab.dataset["dockView"] = key;
    tab.textContent = item.textContent;
    if (panel) {
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = -1;
    }
    tab.addEventListener("click", () => select(tab, false));
    tab.addEventListener("keydown", (event) => {
      const at = tabs.indexOf(tab);
      const to = event.key === "ArrowRight" ? (at + 1) % tabs.length : event.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
      if (to < 0) return;
      event.preventDefault();
      select(tabs[to] as HTMLButtonElement, true);
    });
    tabs.push(tab);
    list.append(tab);
  }
  nav.replaceWith(list);
  const current = tabs.find((t) => !panels.get(t.dataset["dockView"] ?? "")?.hidden) ?? (tabs[0] as HTMLButtonElement);
  for (const t of tabs) {
    t.setAttribute("aria-selected", String(t === current));
    t.tabIndex = t === current ? 0 : -1;
  }
}

/** More's panels, opened and closed in place. */
function mountPanels(section: HTMLElement): void {
  const more = section.querySelector<HTMLDetailsElement>(".timeline-dock__more");
  const summary = more?.querySelector<HTMLElement>("summary") ?? null;
  more?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !more.open) return;
    event.preventDefault();
    more.open = false;
    summary?.focus();
  });
  for (const link of Array.from(section.querySelectorAll<HTMLAnchorElement>("a[data-dock-panel]"))) {
    link.addEventListener("click", (event) => {
      const panel = document.getElementById(link.dataset["dockPanel"] ?? "");
      if (!panel) return;
      event.preventDefault();
      for (const other of Array.from(section.querySelectorAll<HTMLElement>(".timeline-dock__type[data-open]"))) if (other !== panel) other.removeAttribute("data-open");
      panel.setAttribute("data-open", "");
      if (more) more.open = false;
      panel.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea, button")?.focus();
    });
  }
  for (const done of Array.from(section.querySelectorAll<HTMLAnchorElement>("a[data-dock-close]"))) {
    done.addEventListener("click", (event) => {
      event.preventDefault();
      document.getElementById(done.dataset["dockClose"] ?? "")?.removeAttribute("data-open");
      summary?.focus();
    });
  }
}

const tuple = (t: [number, number, number]): DockPeriod => ({ start: t[0], end: t[1], count: t[2] });

/** What the dock's owner may change after it is set going: the dates outlined (the map's Play steps them). */
export interface DockHandle {
  setSpan(from: string, to: string): void;
}

/** Sets the dock going on `section` as the server drew it. */
export function mountDock(section: HTMLElement | null, data: DockData | undefined, options: DockOptions): DockHandle | null {
  if (!section) return null;
  const go = options.go ?? ((href: string) => window.location.assign(href));
  for (const p of Array.from(section.querySelectorAll<HTMLElement>(".graph-timeline__scripted"))) p.hidden = false;
  for (const p of Array.from(section.querySelectorAll<HTMLElement>(".graph-timeline__unscripted"))) p.hidden = true;
  foldOpener(section);
  mountTabs(section);
  mountPanels(section);
  if (options.foldKey !== undefined) {
    let storage: Storage | undefined;
    try {
      storage = window.sessionStorage;
    } catch {
      storage = undefined;
    }
    keepFold(section, options.foldKey, storage);
  }
  const chartSvg = section.querySelector<SVGSVGElement>("svg.timeline-dock__chart");
  const zoomSvg = section.querySelector<SVGSVGElement>("svg.timeline-dock__zoom");
  if (!data || !chartSvg || data.periods.length === 0) return null;
  const own = data.periods.map(tuple);
  const other = data.other ? data.other.map(tuple) : null;
  const all = [...own, ...(other ?? [])];
  const whole: DockSpan = { from: Math.min(...all.map((p) => p.start)), to: Math.max(...all.map((p) => p.end)) };
  let span: DockSpan | null = data.span ? { from: data.span[0], to: data.span[1] } : null;
  let zoom: DockSpan = { ...whole };
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(options.storageKey) ?? "null") as [number, number] | null;
    if (Array.isArray(kept) && kept[0] >= whole.from && kept[1] <= whole.to && kept[1] > kept[0]) zoom = { from: kept[0], to: kept[1] };
  } catch {
    // Storage refused: the zoom starts at the whole case.
  }
  // The chart and the strip drawn at their own width in pixels, so their words are the frame's own size, never stretched.
  const widthNow = (): number => Math.max(320, Math.round(chartSvg.getBoundingClientRect().width || DOCK.width));
  let width = widthNow();
  let chart = dockChart(own, other, span, zoom, data.interval, options.titleOf, width, options.frame ?? DOCK_FRAME);
  const handles = zoomSvg ? Array.from(zoomSvg.querySelectorAll<SVGRectElement>("[data-handle]")) : [];
  const sayHandles = (): void => {
    handles.forEach((h, i) => {
      const value = i === 0 ? zoom.from : zoom.to;
      h.setAttribute("aria-valuemin", String(whole.from));
      h.setAttribute("aria-valuemax", String(whole.to));
      h.setAttribute("aria-valuenow", String(value));
      h.setAttribute("aria-valuetext", momentWords(i === 0 ? value : value - 1, data.interval));
    });
  };
  const redraw = (): void => {
    chart = dockChart(own, other, span, zoom, data.interval, options.titleOf, width, options.frame ?? DOCK_FRAME);
    drawChart(chartSvg, chart);
    if (zoomSvg) drawZoom(zoomSvg, dockZoom(own, span, zoom, width));
    sayHandles();
    try {
      window.sessionStorage.setItem(options.storageKey, JSON.stringify([zoom.from, zoom.to]));
    } catch {
      // Storage refused: the zoom lasts as long as the page.
    }
  };
  redraw();
  // Drawn again when the chart's width changes (the window, the side column narrowed or hidden); not while it is hidden (width 0).
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      const now = chartSvg.getBoundingClientRect().width;
      if (now > 0 && Math.round(now) !== width) {
        width = widthNow();
        redraw();
      }
    }).observe(chartSvg);
  }
  const fraction = (event: PointerEvent, box: DOMRect): number => (box.width > 0 ? (event.clientX - box.left) / box.width : 0);

  // The zoom strip's handles: sliders, dragged or keyed; a press on the strip moves the nearer handle there.
  if (zoomSvg && handles.length === 2) {
    handles.forEach((h, i) => {
      h.setAttribute("role", "slider");
      h.setAttribute("tabindex", "0");
      h.setAttribute("aria-label", i === 0 ? DOCK_WORDS.zoomFrom : DOCK_WORDS.zoomTo);
      h.addEventListener("keydown", (event) => {
        const step = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : event.key === "PageUp" ? 7 : event.key === "PageDown" ? -7 : 0;
        let at: number | null = step !== 0 ? (i === 0 ? zoom.from : zoom.to) + step * data.interval : null;
        if (event.key === "Home") at = i === 0 ? whole.from : zoom.from;
        if (event.key === "End") at = i === 0 ? zoom.to : whole.to;
        if (at === null) return;
        event.preventDefault();
        zoom = zoomMoved(zoom, whole, i as 0 | 1, at, data.interval);
        redraw();
      });
    });
    sayHandles();
    let held: 0 | 1 | null = null;
    zoomSvg.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const at = momentUnder(fraction(event, zoomSvg.getBoundingClientRect()), whole, width);
      const h = (event.target as Element).getAttribute?.("data-handle");
      held = h === "0" || h === "1" ? (Number(h) as 0 | 1) : Math.abs(at - zoom.from) <= Math.abs(at - zoom.to) ? 0 : 1;
      zoomSvg.setPointerCapture?.(event.pointerId);
      zoom = zoomMoved(zoom, whole, held, at, data.interval);
      redraw();
      event.preventDefault();
    });
    zoomSvg.addEventListener("pointermove", (event) => {
      if (held === null) return;
      zoom = zoomMoved(zoom, whole, held, momentUnder(fraction(event, zoomSvg.getBoundingClientRect()), whole, width), data.interval);
      redraw();
    });
    const release = (): void => {
      held = null;
    };
    zoomSvg.addEventListener("pointerup", release);
    zoomSvg.addEventListener("pointercancel", release);
  }

  // A drag across the chart: the span from the day under the press to the day under the release, opened as the typed dates would.
  let start: string | null = null;
  let moved = false;
  let drawn: SVGRectElement | null = null;
  const outline = (a: string, b: string): void => {
    const s = a <= b ? { from: a, to: b } : { from: b, to: a };
    const length = Math.max(1, chart.to - chart.from);
    const x = (t: number): number => chart.left + ((Math.min(chart.to, Math.max(chart.from, t)) - chart.from) / length) * (chart.right - chart.left);
    const x0 = x(Date.parse(`${s.from}T00:00:00Z`));
    const x1 = x(Date.parse(`${s.to}T00:00:00Z`) + 86_400_000);
    if (!drawn) {
      drawn = svgEl("rect", { class: "graph-timeline__span timeline-dock__span timeline-dock__span--drawing", y: 10, height: 130 }, chartSvg) as SVGRectElement;
    }
    drawn.setAttribute("x", String(x0));
    drawn.setAttribute("width", String(Math.max(1, x1 - x0)));
  };
  chartSvg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    start = dayUnder(fraction(event, chartSvg.getBoundingClientRect()), chart);
    moved = false;
    drawn = null;
    chartSvg.setPointerCapture?.(event.pointerId);
  });
  chartSvg.addEventListener("pointermove", (event) => {
    if (start === null) return;
    moved = true;
    outline(start, dayUnder(fraction(event, chartSvg.getBoundingClientRect()), chart));
  });
  chartSvg.addEventListener("pointerup", (event) => {
    if (start === null) return;
    const end = dayUnder(fraction(event, chartSvg.getBoundingClientRect()), chart);
    const began = start;
    start = null;
    if (!moved && end === began) return;
    go(options.spanHref(began <= end ? began : end, began <= end ? end : began));
  });
  chartSvg.addEventListener("pointercancel", () => {
    start = null;
    drawn?.remove();
    drawn = null;
  });
  return {
    setSpan(from: string, to: string): void {
      span = { from: Date.parse(`${from}T00:00:00Z`), to: Date.parse(`${to}T00:00:00Z`) + 86_400_000 };
      redraw();
    },
  };
}

export { isoDay };
