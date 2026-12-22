/**
 * The case map's date strip (0.7.5 item 8, F04c): the events by day at the places the map draws (073: `node_ids`, this render's places, so
 * the scale is what is shown, never the whole case's), as bars under the map, from one read as the person.
 *
 * The read is the graph timeline's own: `POST /v1/analytics/histogram` with `{filter: {investigation_scope}, bucketing: "fixed_interval",
 * interval_seconds: 86400}`, the case alone and no window, so the bars show the case's whole span and the dates chosen mark their days in
 * it. The route is behind `investigate` and its adapter filters in its own `WHERE` (rule 3): an event the person may not see is in no bar.
 * It is asked only while the heat gate is on (`MAP_HEAT.reads`), as the page's other histograms are. A read that fails or is refused draws
 * no bars and says so, never "no events" (rule 2), and never takes the map away; a 401 ends the session. A span past a year (`MOST_STRIP_DAYS`)
 * is drawn a bar a week (the owner's ruling of 12 December 2026); past seven years (`MOST_STRIP_WEEKS`) it
 * draws no bars and says why. The dates chosen are `caseMap.ts`'s own `from` and `to`; this file decides nothing about them.
 *
 * The last UX round (item 2; the binding prototype's "Case map", 12 December 2026): the strip is the timeline dock, as under the graph. The
 * same days are drawn as the dock's chart (a count scale, a dated axis, the zoom strip of the whole case: `views/timelineDockWords.ts`),
 * and, once there are bars, one more read by weekday and hour (`bucketing: "weekday_hour"`, the case alone, the graph's own) draws the
 * By day and hour tab. Its failure draws no grid and says so; it never takes the bars away.
 */
import { v1 } from "./conduit.js";
import type { Call, Reply } from "./conduit.js";
import { MAP_STRIP_WORDS, MOST_STRIP_DAYS, MOST_STRIP_WEEKS } from "./views/caseMapStripWords.js";
import { rightName } from "./views/helpWords.js";
import { MAP_HEAT } from "./views/batch6MapWords.js";
import { cellsOf, dateWords, periodsOf } from "./views/timelineWords.js";
import { gridOf, sparkOf } from "./views/graphTimelineWords.js";
import { DOCK_WORDS, dockChart, dockZoom, spanOfDays } from "./views/timelineDockWords.js";
import type { DockChart, DockPeriod, DockZoom } from "./views/timelineDockWords.js";
import type { DateWindow } from "./views/timelineWords.js";

export interface StripBar {
  /** The day, a plain date. */
  day: string;
  count: number;
  /** Whether the day is in the dates chosen. */
  on: boolean;
  /** The bar's height, 3 to 40 (a day with no events keeps a sliver, so every day is seen). */
  height: number;
}

export interface StripPart {
  /** "9 dated events, 8 March 2026 to 12 March 2026", or that the case has none; empty when the read was not made or failed. */
  says: string;
  /** The bars, one a day from the case's first day to its last; `undefined` where none are drawn (see `problem`, or `says` when there are no events). */
  bars?: StripBar[];
  /** Why no bars are drawn, when it is a failure or a limit. */
  problem?: string;
  /** The dock's drawing of the same days (the last UX round), with the bars. */
  dock?: { title: string; chart: DockChart; zoom: DockZoom; periods: [number, number, number][]; span?: [number, number]; step: number; scaleSays: string; desc: string };
  /** The By day and hour grid (`gridOf`), or why it is not drawn; absent with no bars. */
  week?: ReturnType<typeof gridOf> | { problem: string };
  /** 073: the events counted (the line above the map's "N events") and the folded line's sparkline (v9's `.oftl-mini`), with the bars. */
  total?: number;
  spark?: string;
}

const DAY = 86_400_000;
const isoDay = (at: number): string => new Date(at).toISOString().slice(0, 10);

function rightOf(reply: Reply): string | undefined {
  const detail = (reply.json as { detail?: { error?: unknown; right?: unknown } } | null)?.detail;
  return reply.status === 403 && typeof detail === "object" && detail !== null && detail.error === "right_required" && typeof detail.right === "string" && /^[a-z][a-z_]*$/.test(detail.right)
    ? detail.right
    : undefined;
}

/** The strip's part: the bars, with `window`'s days marked, or why there are none. */
export async function stripPart(call: (what: Call) => Promise<Reply>, caseId: string, placeIds: readonly string[], window: DateWindow | null, ended: () => never): Promise<StripPart> {
  if (!MAP_HEAT.reads) return { says: "", problem: MAP_STRIP_WORDS.notYet };
  // 073 (p29: "scale it to what's shown"): the events at the places the map draws, from this render's own read of them, as the reader may
  // see them (rule 3: the route's adapter filters in its own `WHERE`). No place drawn, nothing is asked: an empty `node_ids` narrows nothing.
  if (placeIds.length === 0) return { says: MAP_STRIP_WORDS.none };
  const filter = { investigation_scope: caseId, node_ids: [...new Set(placeIds)].sort() };
  const reply = await call({ method: "POST", path: v1("analytics", "histogram"), json: { filter, bucketing: "fixed_interval", interval_seconds: 86_400 } });
  if (reply.status === 401) ended();
  const read = reply.status === 200 ? periodsOf(reply.json) : undefined;
  if (read === undefined) {
    const right = rightOf(reply);
    return { says: "", problem: right === undefined ? MAP_STRIP_WORDS.failed : MAP_STRIP_WORDS.rightNeeded(rightName(right)) };
  }
  if (read.total === 0 || read.periods.length === 0) return { says: MAP_STRIP_WORDS.none };
  // Each bucket belongs to the day it starts on (the route's day step is a day); a bucket the route widened still counts on its first day.
  const counts = new Map<string, number>();
  for (const p of read.periods) {
    const key = isoDay(p.start.getTime());
    counts.set(key, (counts.get(key) ?? 0) + p.count);
  }
  const firstAt = Date.parse(`${[...counts.keys()].sort()[0] as string}T00:00:00Z`);
  const lastAt = Date.parse(`${[...counts.keys()].sort().slice(-1)[0] as string}T00:00:00Z`);
  const says = MAP_STRIP_WORDS.says(read.total, dateWords(isoDay(firstAt)), dateWords(isoDay(lastAt)));
  const days = Math.round((lastAt - firstAt) / DAY) + 1;
  // A case over a year is drawn a bar a week from its first day (the owner's ruling of 12 December 2026: the map's dock, and its Play, for
  // HMP's two years as for a short case); past seven years, none.
  const step = days > MOST_STRIP_DAYS ? 7 : 1;
  const count = Math.ceil(days / step);
  if (step === 7 && count > MOST_STRIP_WEEKS) return { says, problem: MAP_STRIP_WORDS.tooWide };
  const sums: number[] = new Array<number>(count).fill(0);
  for (const [key, n] of counts) {
    const i = Math.floor(Math.round((Date.parse(`${key}T00:00:00Z`) - firstAt) / DAY) / step);
    sums[i] = (sums[i] ?? 0) + n;
  }
  const most = Math.max(...sums);
  const bars: StripBar[] = sums.map((n, i) => {
    const day = isoDay(firstAt + i * step * DAY);
    const end = isoDay(firstAt + ((i + 1) * step - 1) * DAY);
    return { day, count: n, on: window !== null && end >= window.from && day <= window.to, height: Math.max(3, Math.round((40 * n) / most)) };
  });
  const periods: DockPeriod[] = bars.map((b) => ({ start: Date.parse(`${b.day}T00:00:00Z`), end: Date.parse(`${b.day}T00:00:00Z`) + step * DAY, count: b.count }));
  const span = window ? spanOfDays(window.from, window.to) : null;
  const barWords = step === 7 ? MAP_STRIP_WORDS.barWeek : MAP_STRIP_WORDS.bar;
  const dock = {
    title: (step === 7 ? MAP_STRIP_WORDS.chartTitleWeek : MAP_STRIP_WORDS.chartTitle)(dateWords(isoDay(firstAt)), dateWords(isoDay(lastAt))),
    chart: dockChart(periods, null, span, null, step * DAY, (p) => barWords(dateWords(isoDay(p.start)), p.count)),
    zoom: dockZoom(periods, span, null),
    periods: periods.map((p): [number, number, number] => [p.start, p.end, p.count]),
    ...(span ? { span: [span.from, span.to] as [number, number] } : {}),
    step,
    scaleSays: step === 7 ? DOCK_WORDS.scaleSaysPeriod(7) : DOCK_WORDS.scaleSays,
    desc: step === 7 ? MAP_STRIP_WORDS.chartDescWeek : MAP_STRIP_WORDS.chartDesc,
  };
  // The By day and hour tab: one more read, the graph's own.
  const weekly = await call({ method: "POST", path: v1("analytics", "histogram"), json: { filter, bucketing: "weekday_hour" } });
  if (weekly.status === 401) ended();
  const cells = weekly.status === 200 ? cellsOf(weekly.json) : undefined;
  const week = cells === undefined ? { problem: MAP_STRIP_WORDS.weekFailed } : gridOf(cells.cells, null);
  return { says, total: read.total, spark: sparkOf(bars), bars, dock, week };
}
