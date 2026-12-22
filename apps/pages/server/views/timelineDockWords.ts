/**
 * The timeline dock (the last UX round of 0.7.5; the binding prototype `…_2026-12-12_timeline.html`, its screens "Live graph" and "Case
 * map", `window.OFTL`): the one timeline under the graph and under the map. Its words, and its two drawings, the chart and the zoom strip,
 * as plain functions with no read and no DOM, so the server draws them (scripts off, the first view) and the dock's module draws the same
 * thing again when the zoom strip is moved (`modules/timelineDock.ts`).
 *
 *  - the chart: the case's events by period inside the zoom, a count scale at its left (gridlines at round steps, "events a day"), a dated
 *    axis under it (at most seven ticks), the periods in the dates chosen in the darker colour, the span outlined, and a compared case's
 *    periods beside this case's, outlined (the graph's Compare);
 *  - the zoom strip: the whole case, small, the zoomed part outlined between two handles.
 *
 * The drawing's frame is the prototype's: a 1000 by 170 view box, the bars between x 46 and 992 and y 6 and 140; the strip 1000 by 34.
 * The module draws both again at the chart's own width in pixels (`width`), so that their words are the frame's 16px wherever the chart
 * stands (the kit's rule C4: no text at any other size), and never stretched. Every colour is the stylesheet's (classes alone).
 */

export const DOCK = { width: 1000, height: 170, left: 46, right: 992, top: 10, base: 140, view: "0 0 1000 170", zoomView: "0 0 1000 34", zoomTop: 2, zoomHeight: 28, gutter: 8 } as const;

/** The chart's height and where its bars stand, in its own units: the map's strip draws the prototype's 170, the graph's dock a smaller one. */
export interface DockFrame {
  height: number;
  top: number;
  base: number;
}
export const DOCK_FRAME: DockFrame = { height: DOCK.height, top: DOCK.top, base: DOCK.base };
/** The graph's dock, smaller (the owner's D-046 of 16 December 2026: "timeline docked under the graph, open by default, smaller"): 120 high,
 * the bars between y 10 and 90, the dates under them; the same width, scale and axis rules. */
export const GRAPH_DOCK_FRAME: DockFrame = { height: 120, top: 10, base: 90 };

/** The right edge of the bars in a drawing `width` wide. */
const rightOf = (width: number): number => width - DOCK.gutter;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const DOCK_WORDS = {
  label: "Timeline",
  overTime: "Over time",
  byWeek: "By day and hour",
  views: "Timeline views",
  play: "Play",
  pause: "Pause",
  speed: "Speed",
  speedTimes: (s: number): string => `${s}×`,
  selectShown: "Select what is shown",
  more: "More",
  chooseDates: "Choose dates",
  chooseCells: "Choose days and hours",
  compare: "Compare with another case",
  trend: "Save as a trend",
  playStart: "Play from the start",
  asTables: "The same figures as tables, on the Timeline page",
  done: "Done",
  clear: "Clear",
  scaleSays: "The scale is events a day. Drag across the chart to choose a span; the strip under it is the whole case, so drag its handles, or press it, to zoom.",
  scaleSaysHour: "The scale is events an hour. Drag across the chart to choose a span; the strip under it is the whole case, so drag its handles, or press it, to zoom.",
  scaleSaysPeriod: (days: number): string => `The scale is events in ${days} days. Drag across the chart to choose a span; the strip under it is the whole case, so drag its handles, or press it, to zoom.`,
  scaleSaysOff: "Type the dates under More to choose a span.",
  zoomLabel: "The whole case. Its two handles zoom the chart above: move them with the arrow keys, or press the strip.",
  zoomFrom: "Start of the zoom",
  zoomTo: "End of the zoom",
  zoom: "Zoom",
  items: (n: number): string => `${n.toLocaleString("en-GB")} ${n === 1 ? "item" : "items"}`,
  links: (n: number): string => `${n.toLocaleString("en-GB")} ${n === 1 ? "link" : "links"}`,
  places: (n: number): string => `${n.toLocaleString("en-GB")} ${n === 1 ? "place" : "places"}`,
  dimmed: (n: number): string => `${n.toLocaleString("en-GB")} dimmed by the timeline`,
  noneDimmed: "None dimmed by the timeline",
  /** While Play has run (the owner's ruling of 12 December 2026): how many items the clock has not reached yet. */
  notYetSeen: (n: number): string => `${n.toLocaleString("en-GB")} not yet seen at this date`,
  sameDates: "The graph uses the same dates.",
  sameDatesMap: "The map uses the same dates.",
  searchTip: "Tip: press / to search this case",
} as const;

export interface DockPeriod {
  /** The period's first moment and the moment after its last, in milliseconds. */
  start: number;
  end: number;
  count: number;
}

export interface DockSpan {
  /** The dates chosen, as milliseconds: the first day's start and the start of the day after the last. */
  from: number;
  to: number;
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

/** A span of plain days as milliseconds. */
export function spanOfDays(from: string, to: string): DockSpan {
  return { from: Date.parse(`${from}T00:00:00Z`), to: Date.parse(`${to}T00:00:00Z`) + DAY_MS };
}

/** The scale's round step for a tallest count: 1, 2, 5 or 10 times a power of ten, three to six steps high (the prototype's rule). */
export function scaleStep(most: number): { step: number; top: number } {
  const m = Math.max(1, most);
  let step = Math.pow(10, Math.floor(Math.log10(m)));
  if (m / step < 3) step /= 2;
  if (step < 1) step = 1;
  return { step, top: Math.ceil(m / step) * step };
}

/** A tick's words: "11 Mar" by the day or longer, "06:00" by the hour. */
export function tickWords(at: number, interval: number): string {
  const d = new Date(at);
  if (interval < DAY_MS) return `${String(d.getUTCHours()).padStart(2, "0")}:00`;
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()] as string}`;
}

export interface DockChart {
  viewBox: string;
  /** The drawing's width in its own units (1000 as the server draws it; the chart's pixels once the module draws it). */
  width: number;
  /** Whether dates are chosen (a bar's "on" then marks it as in them). */
  chosen: boolean;
  /** The zoom's range, milliseconds. */
  from: number;
  to: number;
  scale: { y: number; text: string }[];
  bars: { x: number; y: number; width: number; height: number; on: boolean; compare: boolean; title: string; day: string }[];
  span: { x: number; width: number } | null;
  axis: { x: number; text: string; anchor: "start" | "middle" | "end" }[];
  left: number;
  right: number;
  /** The top and the foot of the bars (the frame's). */
  top: number;
  base: number;
}

/**
 * The chart, inside `zoom` (the whole case when null). `title` words a period for its bar's title. A period is "on" when no span is chosen
 * or it meets the span.
 */
export function dockChart(own: readonly DockPeriod[], other: readonly DockPeriod[] | null, span: DockSpan | null, zoom: DockSpan | null, interval: number, title: (p: DockPeriod) => string, width: number = DOCK.width, frame: DockFrame = DOCK_FRAME): DockChart {
  const right = rightOf(width);
  const all = [...own, ...(other ?? [])];
  const t0 = all.length ? Math.min(...all.map((p) => p.start)) : 0;
  const t1 = all.length ? Math.max(...all.map((p) => p.end)) : 1;
  const from = zoom ? Math.max(t0, zoom.from) : t0;
  const to = zoom ? Math.min(t1, zoom.to) : t1;
  const length = Math.max(1, to - from);
  const inside = (p: DockPeriod): boolean => p.end > from && p.start < to;
  const most = Math.max(1, ...all.filter(inside).map((p) => p.count));
  const { step, top } = scaleStep(most);
  const tall = frame.base - frame.top;
  const scale: DockChart["scale"] = [];
  for (let v = 0; v <= top; v += step) scale.push({ y: r1(frame.base - (v / top) * tall), text: v.toLocaleString("en-GB") });
  const x = (t: number): number => r1(DOCK.left + ((Math.min(to, Math.max(from, t)) - from) / length) * (right - DOCK.left));
  const bar = (p: DockPeriod, compare: boolean) => {
    const x0 = x(p.start);
    const width = Math.max(1, x(p.end) - x0 - 1);
    const half = other ? width / 2 : width;
    const height = r1((p.count / top) * tall);
    return {
      x: r1(x0 + 0.5 + (compare ? half : 0)),
      y: r1(frame.base - height),
      width: r1(Math.max(0.6, half)),
      height,
      on: span === null || (p.end > span.from && p.start < span.to),
      compare,
      title: title(p),
      day: new Date(p.start).toISOString().slice(0, 10),
    };
  };
  const shownSpan = span && span.to > from && span.from < to ? { x: x(span.from), width: r1(Math.max(1, x(span.to) - x(span.from))) } : null;
  const ticks = Math.max(1, Math.min(6, Math.round(length / interval) - 1));
  const axis: DockChart["axis"] = [];
  for (let k = 0; k <= ticks; k += 1) {
    const at = from + Math.round(((length - interval) * k) / ticks / interval) * interval;
    axis.push({ x: r1(x(at) + ((right - DOCK.left) * interval) / length / 2), text: tickWords(at, interval), anchor: k === 0 ? "start" : k === ticks ? "end" : "middle" });
  }
  return {
    viewBox: `0 0 ${width} ${frame.height}`,
    width,
    chosen: span !== null,
    from,
    to,
    scale,
    bars: [...own.filter(inside).map((p) => bar(p, false)), ...(other ?? []).filter(inside).map((p) => bar(p, true))],
    span: shownSpan,
    axis,
    left: DOCK.left,
    right,
    top: frame.top,
    base: frame.base,
  };
}

export interface DockZoom {
  viewBox: string;
  bars: { x: number; y: number; width: number; height: number; on: boolean }[];
  /** The zoomed part, outlined, and its two handles' x. */
  x0: number;
  x1: number;
  left: number;
  right: number;
}

/** The zoom strip: the whole case, small, the zoomed part between two handles. */
export function dockZoom(own: readonly DockPeriod[], span: DockSpan | null, zoom: DockSpan | null, width: number = DOCK.width): DockZoom {
  const right = rightOf(width);
  const t0 = own.length ? Math.min(...own.map((p) => p.start)) : 0;
  const t1 = own.length ? Math.max(...own.map((p) => p.end)) : 1;
  const length = Math.max(1, t1 - t0);
  const most = Math.max(1, ...own.map((p) => p.count));
  const x = (t: number): number => r1(DOCK.left + ((Math.min(t1, Math.max(t0, t)) - t0) / length) * (right - DOCK.left));
  return {
    viewBox: `0 0 ${width} 34`,
    bars: own.map((p) => {
      const height = r1((p.count / most) * (DOCK.zoomHeight - 2));
      return { x: x(p.start), y: r1(DOCK.zoomTop + DOCK.zoomHeight - height), width: r1(Math.max(0.6, x(p.end) - x(p.start) - 0.4)), height, on: span === null || (p.end > span.from && p.start < span.to) };
    }),
    x0: x(zoom ? zoom.from : t0),
    x1: x(zoom ? zoom.to : t1),
    left: DOCK.left,
    right,
  };
}

/** The whole day under a place along the chart (0 to 1 of its width) inside the zoom, as a plain date, held to the zoom. */
export function dayUnder(fraction: number, chart: { from: number; to: number; width?: number }): string {
  const width = chart.width ?? DOCK.width;
  const x = fraction * width;
  const along = Math.min(1, Math.max(0, (x - DOCK.left) / (rightOf(width) - DOCK.left)));
  const at = Math.min(chart.to - 1, Math.max(chart.from, chart.from + along * (chart.to - chart.from)));
  return new Date(at).toISOString().slice(0, 10);
}

/** The moment under a place along the zoom strip (0 to 1 of its width), held to the case: for moving a handle. */
export function momentUnder(fraction: number, whole: { from: number; to: number }, width: number = DOCK.width): number {
  const x = fraction * width;
  const along = Math.min(1, Math.max(0, (x - DOCK.left) / (rightOf(width) - DOCK.left)));
  return whole.from + along * (whole.to - whole.from);
}

/** A zoom moved to `at` by one of its handles, kept at least `least` periods wide and inside the case; whole days or hours (`interval`). */
export function zoomMoved(zoom: DockSpan, whole: DockSpan, handle: 0 | 1, at: number, interval: number, least = 7): DockSpan {
  const snap = (t: number): number => whole.from + Math.round((t - whole.from) / interval) * interval;
  const wide = Math.min(least * interval, whole.to - whole.from);
  if (handle === 0) return { from: Math.max(whole.from, Math.min(snap(at), zoom.to - wide)), to: zoom.to };
  return { from: zoom.from, to: Math.min(whole.to, Math.max(snap(at), zoom.from + wide)) };
}

export { DAY_MS as DOCK_DAY_MS, HOUR_MS as DOCK_HOUR_MS };
