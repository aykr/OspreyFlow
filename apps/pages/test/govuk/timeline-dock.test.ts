/**
 * The timeline dock's drawing (the last UX round of 0.7.5, items 1 and 2; the binding prototype `…_2026-12-12_timeline.html`, `OFTL`):
 * the plain functions the server and the dock's module share (`server/views/timelineDockWords.ts`). Which test fails (rule 12):
 *  - the count scale not at round steps, or its top under the tallest bar                                              -> TD1
 *  - a period outside the dates chosen drawn as chosen, or one inside drawn as not; the span not outlined over its days -> TD2
 *  - the dated axis more than seven ticks, its ends not the zoom's first and last periods                                -> TD3
 *  - the chart drawn from outside the zoom, or the zoom narrower than a week, or past the case's ends                     -> TD4
 *  - the day under a place along the chart not the zoom's own day there                                                  -> TD5
 *  - the chart drawn at another width not filling it, or its day under a place changed by the width                       -> TD6
 */
import { describe, expect, it } from "vitest";

import { DOCK, dayUnder, dockChart, dockZoom, scaleStep, spanOfDays, zoomMoved } from "../../server/views/timelineDockWords.js";
import type { DockPeriod } from "../../server/views/timelineDockWords.js";

const DAY = 86_400_000;
const T0 = Date.parse("2026-03-01T00:00:00Z");
// 61 days, 1 March to 30 April 2026, synthetic counts.
const DAYS: DockPeriod[] = Array.from({ length: 61 }, (_, i) => ({ start: T0 + i * DAY, end: T0 + (i + 1) * DAY, count: (i * 7) % 11 }));
const title = (p: DockPeriod): string => `${new Date(p.start).toISOString().slice(0, 10)}: ${p.count}`;

describe("the timeline dock's drawing", () => {
  it("TD1: the scale's step is 1, 2, 5 or 10 times a power of ten, three to six steps high, its top over the tallest count", () => {
    expect(scaleStep(10)).toEqual({ step: 5, top: 10 });
    expect(scaleStep(9)).toEqual({ step: 1, top: 9 });
    expect(scaleStep(34)).toEqual({ step: 10, top: 40 });
    expect(scaleStep(1)).toEqual({ step: 1, top: 1 });
    const chart = dockChart(DAYS, null, null, null, DAY, title);
    expect(chart.scale.map((s) => s.text)).toEqual(["0", "5", "10"]);
    expect(Math.min(...chart.bars.map((b) => b.y))).toBeGreaterThanOrEqual(DOCK.top);
  });

  it("TD2: with dates chosen, their days are drawn chosen and the rest not; the span outlined over exactly those days", () => {
    const span = spanOfDays("2026-03-08", "2026-03-21");
    const chart = dockChart(DAYS, null, span, null, DAY, title);
    const on = chart.bars.filter((b) => b.on).map((b) => b.title.slice(0, 10));
    expect(on[0]).toBe("2026-03-08");
    expect(on[on.length - 1]).toBe("2026-03-21");
    expect(on).toHaveLength(14);
    const first = chart.bars.find((b) => b.title.startsWith("2026-03-08"));
    expect(chart.span?.x).toBeCloseTo((first?.x ?? 0) - 0.5, 0);
    // No dates chosen: every day is drawn chosen and nothing is outlined.
    const all = dockChart(DAYS, null, null, null, DAY, title);
    expect(all.bars.every((b) => b.on)).toBe(true);
    expect(all.span).toBeNull();
  });

  it("TD3: the dated axis has at most seven ticks, the first the zoom's first day and the last its last", () => {
    const chart = dockChart(DAYS, null, null, null, DAY, title);
    expect(chart.axis.length).toBeLessThanOrEqual(7);
    expect(chart.axis[0]?.text).toBe("1 Mar");
    expect(chart.axis[chart.axis.length - 1]?.text).toBe("30 Apr");
    expect(chart.axis.map((a) => a.text)).toEqual(["1 Mar", "11 Mar", "21 Mar", "31 Mar", "10 Apr", "20 Apr", "30 Apr"]);
  });

  it("TD4: zoomed, the chart draws only the zoom's days; a handle never makes the zoom narrower than a week or takes it past the case", () => {
    const whole = { from: T0, to: T0 + 61 * DAY };
    const zoom = spanOfDays("2026-03-10", "2026-03-31");
    const chart = dockChart(DAYS, null, null, zoom, DAY, title);
    expect(chart.bars).toHaveLength(22);
    expect(chart.axis[0]?.text).toBe("10 Mar");
    // Planted: the start handle dragged past the end: held a week before it.
    expect(zoomMoved(zoom, whole, 0, zoom.to + 5 * DAY, DAY)).toEqual({ from: zoom.to - 7 * DAY, to: zoom.to });
    expect(zoomMoved(zoom, whole, 0, T0 - 9 * DAY, DAY).from).toBe(T0);
    expect(zoomMoved(zoom, whole, 1, whole.to + DAY, DAY).to).toBe(whole.to);
    const strip = dockZoom(DAYS, null, zoom);
    expect(strip.bars).toHaveLength(61);
    expect(strip.x0).toBeGreaterThan(DOCK.left);
    expect(strip.x1).toBeLessThan(DOCK.width - DOCK.gutter);
  });

  it("TD5: the day under a place along the chart is the zoom's own day there, held to the zoom", () => {
    const chart = dockChart(DAYS, null, null, spanOfDays("2026-04-01", "2026-04-30"), DAY, title);
    expect(dayUnder(DOCK.left / DOCK.width, chart)).toBe("2026-04-01");
    expect(dayUnder(1, chart)).toBe("2026-04-30");
    expect(dayUnder(0, chart)).toBe("2026-04-01");
  });

  it("TD6: drawn at the chart's own width (the module's 1,380 pixels), the bars fill it and the day under a place is the same day", () => {
    const wide = dockChart(DAYS, null, null, null, DAY, title, 1380);
    expect(wide.viewBox).toBe("0 0 1380 170");
    expect(wide.right).toBe(1372);
    const last = wide.bars[wide.bars.length - 1];
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(1372);
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeGreaterThan(1340);
    expect(dayUnder(0.5, wide)).toBe(dayUnder(0.5, dockChart(DAYS, null, null, null, DAY, title)));
    expect(dockZoom(DAYS, null, null, 1380).x1).toBe(1372);
  });
});
