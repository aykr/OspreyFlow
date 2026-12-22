/**
 * The case map's date strip (0.7.5 item 8, F04c; the binding prototype `…/client_prototype_2026-12-05/OspreyFlow_prototype_2026-12-10_mapsidecolumn.html`,
 * its `.dstrip` block and `dsDraw`, lines 100 and following of the built file): under the map and its side column, the case's events by
 * day as bars, the dates chosen marked, and the From and To boxes. The dates are the graph timeline's own `from` and `to` (see
 * `map-dates.test.ts`), so the strip's form is a plain GET of those two fields back to the map: whole with scripts off.
 *
 * Which test fails if it is broken (rule 12):
 *  - the bars not one read of the events by day at the places on the map (`fixed_interval`, 86,400 s, the case and the places' ids, no
 *    window; 073), or a day with no events not
 *    drawn as a bar of its own; a bar's count wrong                                                                          -> MS1
 *  - the dates chosen not marking exactly the days in them                                                                  -> MS1
 *  - a read that fails drawn as "no events", a refused read not naming its right, a 401 not ending the session               -> MS2
 *  - a span past a year drawn as a bar a day, not a bar a week; one past seven years dropped without a word (rule 2)        -> MS3
 *  - a case with no dated events drawn as an empty chart                                                                    -> MS3
 *  - the strip drawn inside the side column or before the map's layout; the form carrying the old dates; Clear shown with
 *    none chosen, or keeping them                                                                                           -> MS4
 *  - the strip missing with scripts off                                                                                     -> MS4 (the page is read as the server sends it)
 *  - the strip's read made when the heat gate is off, or its failure taking the map away                                    -> MS5
 *  - the dock (the last UX round, item 2): its chart not the same days, the status line not the places and how many are dimmed  -> MS1, MS6
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type { Call, Reply } from "../../server/conduit.js";
import { stripPart } from "../../server/caseMapStrip.js";
import { closeAll, openPage } from "../kit/page.js";
import { switchReads } from "../support/analyticsSeam.js";
import { MAP, mapWorld } from "./support/mapWorld.js";

afterEach(async () => {
  switchReads({});
  await closeAll();
});

// 073: the strip reads the events at the places the map draws (their ids, given unsorted and once twice; sent sorted, once each).
const PLACES = ["p-2", "p-1", "p-2"];
const ended = (): never => {
  throw new Error("ended");
};
const ok = (body: unknown): Reply => ({ status: 200, json: body }) as Reply;
function stub(answer: (what: Call) => Reply): { call: (what: Call) => Promise<Reply>; calls: Call[] } {
  const calls: Call[] = [];
  return { calls, call: async (what) => (calls.push(what), answer(what)) };
}
const day = (iso: string, count: number): { start: string; end: string; weekday: null; hour: null; label: null; count: number } => ({
  start: `${iso}T00:00:00Z`,
  end: `${new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 19)}Z`,
  weekday: null,
  hour: null,
  label: null,
  count,
});
const histogram = (days: [string, number][]): unknown => ({ bucketing: "fixed_interval", buckets: days.map(([d, n]) => day(d, n)), total: days.reduce((a, [, n]) => a + n, 0) });
const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("the strip's data side", () => {
  it("MS1: one read, by the day, over the case; a day between the first and last with no events is a bar of its own; the dates chosen mark their days", async () => {
    const conduit = stub(() => ok(histogram([["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1]])));
    const part = await stripPart(conduit.call, "case-1", PLACES, { from: "2026-03-09", to: "2026-03-10" }, ended);
    // The last UX round (item 2): then one read by weekday and hour, the graph's own, for the dock's By day and hour.
    expect(conduit.calls).toEqual([
      { method: "POST", path: "/v1/analytics/histogram", json: { filter: { investigation_scope: "case-1", node_ids: ["p-1", "p-2"] }, bucketing: "fixed_interval", interval_seconds: 86_400 } },
      { method: "POST", path: "/v1/analytics/histogram", json: { filter: { investigation_scope: "case-1", node_ids: ["p-1", "p-2"] }, bucketing: "weekday_hour" } },
    ]);
    // The dock's chart of the same days: five bars, the two chosen marked; the zoom strip the whole case.
    expect(part.dock?.chart.bars.map((b) => [b.day, b.on])).toEqual([
      ["2026-03-08", false],
      ["2026-03-09", true],
      ["2026-03-10", true],
      ["2026-03-11", false],
      ["2026-03-12", false],
    ]);
    expect(part.dock?.zoom.bars).toHaveLength(5);
    expect(part.bars?.map((b) => [b.day, b.count, b.on])).toEqual([
      ["2026-03-08", 3, false],
      ["2026-03-09", 0, true],
      ["2026-03-10", 5, true],
      ["2026-03-11", 0, false],
      ["2026-03-12", 1, false],
    ]);
    expect(part.says).toBe("9 dated events at places on the map · 8 March 2026 to 12 March 2026");
    expect(part.problem).toBeUndefined();
  });

  it("MS2: a read that fails is said, never drawn as no events; a 403 names the right; a 401 ends the session", async () => {
    const failed = await stripPart(stub(() => ({ status: 502, json: {} }) as Reply).call, "case-1", PLACES, null, ended);
    expect(failed.bars).toBeUndefined();
    expect(failed.problem).toBe("The events by day could not be read just now, so the bars are not drawn. You can still choose dates in the boxes.");
    const bad = await stripPart(stub(() => ok({ bucketing: "categorical", buckets: [], total: 0 })).call, "case-1", PLACES, null, ended);
    expect(bad.problem).toBe(failed.problem);
    const refused = await stripPart(stub(() => ({ status: 403, json: { detail: { error: "right_required", right: "investigate" } } }) as Reply).call, "case-1", PLACES, null, ended);
    expect(refused.problem).toBe("You need the right “Investigate” to see the events by day, so the bars are not drawn. You can still choose dates in the boxes.");
    await expect(stripPart(stub(() => ({ status: 401, json: {} }) as Reply).call, "case-1", PLACES, null, ended)).rejects.toThrow("ended");
  });

  it("MS3: a span past a year is drawn a bar a week, its Play a week a step (the owner's ruling of 12 December 2026); past seven years no bars, and it says so; a case with no dated events says that", async () => {
    const wide = await stripPart(stub(() => ok(histogram([["2024-01-01", 2], ["2024-01-07", 4], ["2024-01-08", 1], ["2026-03-08", 1]]))).call, "case-1", PLACES, { from: "2024-01-03", to: "2024-01-05" }, ended);
    expect(wide.problem).toBeUndefined();
    expect(wide.says).toBe("8 dated events at places on the map · 1 January 2024 to 8 March 2026");
    // 798 days from 1 January 2024: 114 weeks, each from the case's first day; the 7th falls in the first week, the 8th in the second.
    expect(wide.bars?.length).toBe(114);
    expect(wide.bars?.slice(0, 2).map((b) => [b.day, b.count, b.on])).toEqual([["2024-01-01", 6, true], ["2024-01-08", 1, false]]);
    expect(wide.bars?.reduce((n, b) => n + b.count, 0)).toBe(8);
    expect(wide.dock?.step).toBe(7);
    expect(wide.dock?.periods[0]).toEqual([Date.parse("2024-01-01T00:00:00Z"), Date.parse("2024-01-08T00:00:00Z"), 6]);
    expect(wide.dock?.title).toBe("Dated events by the week, 1 January 2024 to 8 March 2026");
    expect(wide.dock?.scaleSays.startsWith("The scale is events in 7 days.")).toBe(true);
    expect(wide.dock?.desc).toBe("Each bar is one week, taller for more events. The dates chosen are the darker bars, outlined.");
    // A short case keeps a bar a day.
    const short = await stripPart(stub(() => ok(histogram([["2026-03-01", 2], ["2026-03-08", 1]]))).call, "case-1", PLACES, null, ended);
    expect(short.dock?.step).toBe(1);
    expect(short.bars?.length).toBe(8);
    const tooWide = await stripPart(stub(() => ok(histogram([["2018-01-01", 2], ["2026-03-08", 1]]))).call, "case-1", PLACES, null, ended);
    expect(tooWide.bars).toBeUndefined();
    expect(tooWide.problem).toBe("The case's events run over more than seven years, so the bars are not drawn. Choose dates in the boxes.");
    const none = await stripPart(stub(() => ok({ bucketing: "fixed_interval", buckets: [], total: 0 })).call, "case-1", PLACES, null, ended);
    expect(none.bars).toBeUndefined();
    expect(none.says).toBe("No dated events at places on the map.");
    expect(none.problem).toBeUndefined();
  });
});

/** The depots world with the day-by-day answer put first: the world's own histogram answer is for the hotspot read and stays. */
function world(days: [string, number][] = [["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1]], answer?: { status: number; body: unknown }) {
  const w = mapWorld();
  w.answers.unshift({ request: "POST /v1/analytics/histogram", when: { bucketing: "fixed_interval" }, status: answer?.status ?? 200, body: answer?.body ?? histogram(days) });
  return w;
}
const before = (a: Element, b: Element): boolean => Boolean(a.compareDocumentPosition(b) & 4);

describe("the strip on the page", () => {
  it("MS4: under the map's layout and outside the side column; its form sends from and to alone; Clear only with dates, and without them", async () => {
    const page = await openPage(MAP, { recording: world() });
    expect(page.status).toBe(200);
    const d = doc(page.html);
    const strip = d.querySelector("#case-map-strip") as Element;
    expect(strip).not.toBeNull();
    expect(strip.closest("#sidecol")).toBeNull();
    expect(strip.closest("#case-map-layout")).toBeNull();
    expect(before(d.querySelector("#case-map-layout") as Element, strip)).toBe(true);
    expect(before(strip, d.querySelector("#case-map-below") as Element)).toBe(true);
    expect(words(strip.querySelector("h2"))).toBe("Timeline");
    expect(words(strip.querySelector("[data-strip-says]"))).toBe("9 dated events at places on the map · 8 March 2026 to 12 March 2026");
    expect(words(strip.querySelector("[data-strip-shown]"))).toBe("Shown: all dates");
    expect(strip.querySelectorAll("rect[data-day]")).toHaveLength(5);
    expect(strip.querySelectorAll("rect[data-on]")).toHaveLength(0);
    expect(strip.querySelector("a[href*='from=']")).toBeNull();
    const form = strip.querySelector("form") as HTMLFormElement;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toBe("/cases/map");
    expect(Array.from(form.querySelectorAll("input")).map((i) => `${i.getAttribute("name")}=${i.getAttribute("value") ?? ""}`).sort()).toEqual(["case=k-depots", "from=", "graph=now", "to="]);
    expect(words(form.querySelector("button"))).toBe("Show these dates");

    const chosen = await openPage(`${MAP}&from=2026-03-09&to=2026-03-10`, { recording: world() });
    const s = doc(chosen.html).querySelector("#case-map-strip") as Element;
    expect(Array.from(s.querySelectorAll("rect[data-on]")).map((r) => r.getAttribute("data-day"))).toEqual(["2026-03-09", "2026-03-10"]);
    expect(words(s.querySelector("[data-strip-shown]"))).toBe("Shown: 9 March 2026 to 10 March 2026");
    const f = s.querySelector("form") as HTMLFormElement;
    expect(Array.from(f.querySelectorAll("input")).map((i) => `${i.getAttribute("name")}=${i.getAttribute("value") ?? ""}`).sort()).toEqual(["case=k-depots", "from=2026-03-09", "graph=now", "to=2026-03-10"]);
    expect(words(s.querySelector("a[data-strip-clear]"))).toBe("Clear");
    expect(s.querySelector("a[data-strip-clear]")?.getAttribute("href")).toBe("/cases/map?case=k-depots&graph=now");
  }, 60_000);

  it("MS6 (the last UX round, item 2): the strip is the timeline dock: one line, More holding Choose dates, the chart, the zoom strip and the status line", async () => {
    const page = await openPage(`${MAP}&from=2026-03-09&to=2026-03-10`, { recording: world() });
    const s = doc(page.html).querySelector("#case-map-strip") as Element;
    expect(s.classList.contains("timeline-dock")).toBe(true);
    expect(s.querySelector("details#case-map-strip-fold > summary h2")).not.toBeNull();
    expect(Array.from(s.querySelectorAll("#case-map-strip-more a")).map((a) => words(a))).toEqual(["Choose dates", "Save as a trend", "The same figures as tables, on the Timeline page"]);
    expect(s.querySelector("#case-map-strip-dates form#case-map-strip-form")).not.toBeNull();
    // The owner's ruling (12 December 2026): Play, Speed and Select what is shown on the map, drawn hidden (they need the module).
    expect(s.querySelector("#case-map-play[hidden] button[data-action='map-play']")).not.toBeNull();
    // D-294 (hand-off 101): Speed is v9's drop-down, 0.5× to 8×, 1× chosen (REQ-006's radios set aside).
    expect(Array.from(s.querySelectorAll("#case-map-play select[name='map-speed'] option")).map((o) => [o.getAttribute("value"), words(o), o.hasAttribute("selected")])).toEqual([["0.5", "0.5×", false], ["1", "1×", true], ["2", "2×", false], ["4", "4×", false], ["8", "8×", false]]);
    expect(s.querySelector("button[data-action='map-select'][hidden]")).not.toBeNull();
    expect(s.querySelector("svg#case-map-strip-bars[role='img'] .timeline-dock__count")).not.toBeNull();
    expect(s.querySelector("svg#case-map-strip-zoom [data-handle='0']")).not.toBeNull();
    const status = words(s.querySelector("#case-map-strip-status"));
    expect(s.querySelector("#case-map-strip-status [data-strip-dimmed]")).not.toBeNull();
    expect(status).toMatch(/^\d+ places? (None dimmed by the timeline|\d+ dimmed by the timeline) The graph uses the same dates\.$/);
    // Save as a trend keeps the dates; it is the Timeline page's own.
    expect(Array.from(s.querySelectorAll("#case-map-strip-more a")).find((a) => words(a) === "Save as a trend")?.getAttribute("href")).toBe("/cases/timeline?case=k-depots&view=time&from=2026-03-09&to=2026-03-10#timeline-trend-heading");
  }, 60_000);

  it("MS5: the heat gate off makes no read and says so; a read that fails leaves the map whole", async () => {
    switchReads({ heat: false });
    const off = await openPage(MAP, { recording: world() });
    expect(off.status).toBe(200);
    expect(off.conduit.sent.filter((s) => s.request === "POST /v1/analytics/histogram" && s.body.includes("fixed_interval"))).toHaveLength(0);
    expect(doc(off.html).querySelector("#case-map-strip form")).not.toBeNull();
    switchReads({});
    const broken = await openPage(MAP, { recording: world([], { status: 404, body: { error: "investigation_not_found" } }) });
    expect(broken.status).toBe(200);
    expect(doc(broken.html).querySelector("#case-map-places")).not.toBeNull();
    expect(words(doc(broken.html).querySelector("#case-map-strip [data-strip-problem]"))).toContain("could not be read just now");
  }, 60_000);
});
