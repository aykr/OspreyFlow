// The Timeline page's chart in the shared canvas frame (0.7.6 item 5.25; ADR-155 decision 1, "the Timeline page's chart and swimlanes", and
// decision 6; UX01's `canvas-camera.ts`). The server draws each chart whole, with no script (`views/timeline.njk`): the count over time, the
// weekday and hour grid, and the swimlanes, each an SVG in a box (`[data-timeline-canvas]`) under the frame's row, drawn hidden. This shows
// the row and makes the chart a canvas:
//
//   zoom along time   + and − (the row's, the keys, Ctrl and the wheel) widen the time axis from 100% (the whole span, as drawn) to 400%: every bar,
//                     cell, mark, rule and date at or right of the plot's left edge is drawn again further along, and the box scrolls
//                     sideways. The words keep their size and the counts their height (an SVG cannot stretch one axis without stretching
//                     its words, so the drawing is redrawn along x, not scaled). The plot's left edge is where its first mark stands; the
//                     names of the lanes and the days, left of it, stay where they are. Less than the whole span is never asked for, so
//                     100% is the least.
//   the rest          the shared camera's: Ctrl (Cmd) and the wheel, or a pinch, zoom about the pointer (a plain wheel scrolls the page), a drag on an
//                     empty part moves the view (a swimlane's mark is a link, never a pan), the arrows move it, F or 0 fits, and full screen
//                     keeps the zoom and the middle with the marking kept and the filter rail behind "Show side column".
//
// Hand-off 030 (v9): the drawing is one unit to a pixel. The server draws it 1,090 wide (the events part's width at 1440); when the module
// makes it a canvas it lays the plot out again to the box's own width (as the zoom does, along time alone), so at 1024 a 15px name is still
// 15px and a mark still 16px, as v9's lanes are (its `.ln` and `.ev` are CSS pixels), and not the drawing scaled down to fit. A square mark
// (`data-half`, half its side) is moved by its middle and never stretched.
//
// No style is written: the chart's size is its own `width` and `height` attributes, which the theme lets stand once the box is the camera's
// (`plain.css`, 0.7.6 item 5.25's block). It reads and writes no storage.
import { mountCanvasCamera, scrollBoxCamera } from "../canvas-camera.js";

const NUMBER = /^-?\d+(?:\.\d+)?$/;

/** Each drawn part's place along x, as the server drew it, and how each is moved: `at` the attributes that are places, `long` lengths. */
const PARTS: Record<string, { at: string[]; long: string[] }> = {
  rect: { at: ["x"], long: ["width"] },
  circle: { at: ["cx"], long: [] },
  line: { at: ["x1", "x2"], long: [] },
  text: { at: ["x"], long: [] },
};

interface Drawn {
  element: Element;
  values: Record<string, number>;
  /** Half the side of a square mark (it is placed by its middle and its length is its own), else 0. */
  half: number;
}

/** The chart as the server drew it: its view box's size, its parts' places, and the plot's left edge (the first mark's). */
export interface TimelineChart {
  width: number;
  height: number;
  left: number;
  parts: Drawn[];
}

export function readChart(svg: SVGSVGElement): TimelineChart | null {
  const box = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some((n) => !Number.isFinite(n)) || (box[2] as number) <= 0) return null;
  const parts: Drawn[] = [];
  for (const [tag, { at, long }] of Object.entries(PARTS)) {
    for (const element of Array.from(svg.querySelectorAll(tag))) {
      const values: Record<string, number> = {};
      for (const name of [...at, ...long]) {
        const raw = element.getAttribute(name);
        if (raw !== null && NUMBER.test(raw)) values[name] = Number(raw);
      }
      const half = Number(element.getAttribute("data-half"));
      parts.push({ element, values, half: Number.isFinite(half) && half > 0 ? half : 0 });
    }
  }
  // The plot's left edge: the part the server marked (`data-plot-left`), else where the first mark stands (a square by its middle).
  const marked = parts.find((p) => p.element.hasAttribute("data-plot-left"));
  const marks = parts.filter((p) => p.element.tagName.toLowerCase() !== "text").map((p) => (p.values["x"] !== undefined && p.half > 0 ? (p.values["x"] as number) + p.half : (p.values["x"] ?? p.values["cx"] ?? p.values["x1"])));
  const placed = marks.filter((x): x is number => typeof x === "number");
  const left = marked?.values["x"] ?? (placed.length === 0 ? undefined : Math.min(...placed));
  if (left === undefined) return null;
  return { width: box[2] as number, height: box[3] as number, left, parts };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Draws the chart `k` times as long along time (1 as the server drew it): the places at or right of the plot's left edge move out from
 * it, the lengths there grow, and the view box widens by as much; nothing left of the edge moves, and nothing changes up and down. */
export function stretch(svg: SVGSVGElement, chart: TimelineChart, k: number): void {
  const along = (x: number): number => (x < chart.left ? x : r2(chart.left + (x - chart.left) * k));
  for (const { element, values, half } of chart.parts) {
    const tag = element.tagName.toLowerCase();
    const spec = PARTS[tag];
    if (!spec) continue;
    const first = values[spec.at[0] as string];
    // A square mark: its middle moves along, its sides stay.
    if (half > 0 && first !== undefined) {
      element.setAttribute("x", String(r2(along(first + half) - half)));
      continue;
    }
    for (const name of spec.at) if (values[name] !== undefined) element.setAttribute(name, String(along(values[name] as number)));
    for (const name of spec.long) if (values[name] !== undefined && first !== undefined && first >= chart.left) element.setAttribute(name, String(r2((values[name] as number) * k)));
  }
  svg.setAttribute("viewBox", `0 0 ${along(chart.width)} ${chart.height}`);
}

/** Makes each chart in the page's `[data-timeline-canvas]` boxes a canvas. */
export function mountTimelineCharts(doc: Document = document): void {
  for (const scroller of Array.from(doc.querySelectorAll<HTMLElement>("[data-timeline-canvas]"))) {
    const region = scroller.parentElement;
    const group = region?.querySelector<HTMLElement>("[data-canvas-zoom]");
    const svg = scroller.querySelector<SVGSVGElement>("svg");
    // Once each: a box already the camera's is left alone (Play swaps a week's part in, and the new chart with it).
    if (!region || !group || !svg || scroller.hasAttribute("data-canvas-scroll")) continue;
    const chart = readChart(svg);
    if (chart === null) continue;
    // One unit of the chart is one pixel: the plot is laid out again to the box's width (never narrower than a third of what was drawn).
    const measure = (): number => {
      const room = scroller.clientWidth;
      return room > chart.left ? Math.max(0.3, (room - chart.left) / (chart.width - chart.left)) : 1;
    };
    let base = measure();
    let k = 1;
    const write = (percent: number): void => {
      k = Math.max(1, percent / 100);
      stretch(svg, chart, k * base);
      svg.setAttribute("width", String(Math.round(chart.left + (chart.width - chart.left) * k * base)));
      svg.setAttribute("height", String(Math.round(chart.height)));
    };
    write(100);
    // The window's width changed (a turned screen, a resized window): the plot is laid out to the box again, at the zoom the person has.
    let seen = scroller.clientWidth;
    (doc.defaultView ?? window).addEventListener("resize", () => {
      if (Math.abs(scroller.clientWidth - seen) < 2) return;
      seen = scroller.clientWidth;
      base = measure();
      write(k * 100);
    });
    const title = svg.querySelector("title")?.textContent ?? "";
    scroller.setAttribute("role", "group");
    scroller.setAttribute("tabindex", "0");
    if (title !== "") scroller.setAttribute("aria-label", title);
    scroller.setAttribute("data-canvas-grow", "");
    group.hidden = false;
    const camera = scrollBoxCamera({
      scroller,
      drawing: svg,
      read: () => k * 100,
      write,
      fit: () => {
        base = measure();
        write(100);
        scroller.scrollLeft = 0;
        scroller.scrollTop = 0;
      },
    });
    mountCanvasCamera({
      group,
      region,
      canvas: scroller,
      camera,
      sideColumn: doc.querySelector<HTMLElement>("[data-timeline-rail]"),
      clearSelection: () => false,
      describe: "pan",
    });
  }
}
