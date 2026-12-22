/**
 * Adviser hand-off 073 (the owner, 06:21): p26 Live graph and p29 Case map, against the frozen v9 prototype (`graph.html`, `map.html`).
 * What the server draws; the colours, the places on the canvas and the keyboard are `graph-map-073.spec.ts`'s.
 *
 * Which test fails if it is broken (rule 12):
 *  - the graph's timeline drawn open on a plain visit (073 p26 item 2: v9's one-line strip, closed by default; this reverses part 1's
 *    D-046 default on this page), or "Shown: … Clear" not its own line beside the fold, seen folded                          -> T73G1
 *  - the map's timeline drawn open on a plain visit (073 p29 item 1, the same strip), its folded sparkline not v9's line, or
 *    "Shown: range Clear" missing (090)                                                                                       -> T73M1
 *  - the map's strip counting events beyond the places on the map (the y axis scaled to the whole case's events): its reads not
 *    narrowed to the places drawn, or, with no place drawn, a read with an empty `node_ids` (which narrows nothing)          -> T73M2, T73M3
 *  - the line above the map not v9's "N places · N links · N events"                                                         -> T73M4
 *  - the keyboard help still a visible paragraph under the map, or not in the Keys tab                                       -> T73M5
 *  - the Throw-overs pane's steps long prose, not v9's four step buttons "1. Where and when" and the others                   -> T73M6
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import type { Call, Reply } from "../../server/conduit.js";
import { stripPart } from "../../server/caseMapStrip.js";
import { closeAll, openPage } from "../kit/page.js";
import { closeMatched, openMatched } from "../batch8/matchConduit.js";
import type { MatchedRecording } from "../batch8/matchConduit.js";
import { MAP, mapWorld } from "../batch7/support/mapWorld.js";

afterEach(closeAll);
afterEach(closeMatched);

const GRAPH = "/cases/graph?case=c-harbour";
const REC = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "recorded", "graph-timeline.json"), "utf8")) as MatchedRecording;
const doc = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const ended = (): never => {
  throw new Error("ended");
};
const day = (iso: string, count: number) => ({
  start: `${iso}T00:00:00Z`,
  end: `${new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 19)}Z`,
  weekday: null,
  hour: null,
  label: null,
  count,
});
const histogram = (days: [string, number][]): unknown => ({ bucketing: "fixed_interval", buckets: days.map(([d, n]) => day(d, n)), total: days.reduce((a, [, n]) => a + n, 0) });
function world() {
  const w = mapWorld();
  w.answers.unshift({ request: "POST /v1/analytics/histogram", when: { bucketing: "fixed_interval" }, status: 200, body: histogram([["2026-03-08", 3], ["2026-03-10", 5], ["2026-03-12", 1]]) });
  return w;
}

describe("p26: the graph's timeline strip", () => {
  it("T73G1: closed by default, one line; what is shown, and Clear with a span, on its own line beside the fold, seen folded", async () => {
    const page = await openMatched(GRAPH, REC);
    const d = doc(page.html);
    const fold = d.querySelector("#graph-timeline-fold");
    expect(fold?.hasAttribute("open")).toBe(false);
    expect(words(fold?.querySelector("summary"))).toBe("Timeline 256 dated events · 1 March to 30 April 2026");
    const line = d.querySelector("#graph-timeline > [data-dock-shown]");
    expect(line).not.toBeNull();
    expect(line?.closest("details")).toBeNull();
    expect(words(line)).toBe("Shown: the whole case.");
    expect(line?.querySelector("a")).toBeNull();

    // A span the address carries: still folded (v9's graph), the line saying it with Clear.
    const span = await openMatched(`${GRAPH}&from=2026-03-08&to=2026-03-21`, REC);
    const s = doc(span.html);
    expect(s.querySelector("#graph-timeline-fold")?.hasAttribute("open")).toBe(false);
    const said = s.querySelector("#graph-timeline > [data-dock-shown]");
    expect(words(said)).toBe("Shown: 8 to 21 March 2026. Clear");
    expect(said?.querySelector("a")?.getAttribute("href")).toBe("/cases/graph?case=c-harbour&timeline=time#graph-timeline");
  });
});

describe("p29: the case map", () => {
  it("T73M1: the timeline is the graph's strip: open as the page arrives (D-296 at 07:14: v9's map, screen 10), v9's sparkline line for when folded, then Shown: range Clear", async () => {
    const page = await openPage(MAP, { recording: world() });
    const d = doc(page.html);
    const fold = d.querySelector("#case-map-strip-fold");
    expect(fold?.hasAttribute("open")).toBe(true);
    const mini = fold?.querySelector("summary .timeline-dock__mini");
    expect(mini?.getAttribute("viewBox")).toBe("0 0 200 20");
    expect(mini?.querySelector("polyline")).not.toBeNull();
    expect(mini?.querySelectorAll("rect").length).toBe(0);
    expect(words(d.querySelector("#case-map-strip > [data-dock-shown]"))).toBe("Shown: all dates");

    const chosen = await openPage(`${MAP}&from=2026-03-09&to=2026-03-10`, { recording: world() });
    const c = doc(chosen.html);
    const line = c.querySelector("#case-map-strip > [data-dock-shown]");
    expect(line?.closest("details")).toBeNull();
    // 090 (v9's `.oftl-shown`): Clear straight after the dates.
    expect(words(line)).toBe("Shown: 9 March 2026 to 10 March 2026 Clear");
    expect(line?.querySelector("a[data-strip-clear]")?.getAttribute("href")).toBe("/cases/map?case=k-depots&graph=now");
    // Open, the chosen days are the marked bars (v9's highlight).
    expect(Array.from(c.querySelectorAll("#case-map-strip rect[data-on]")).map((r) => r.getAttribute("data-day"))).toEqual(["2026-03-09", "2026-03-10"]);
  }, 60_000);

  it("T73M2: the strip counts the events at the places on the map, as the reader may see them: both reads narrowed to the places drawn", async () => {
    const page = await openPage(MAP, { recording: world() });
    const sent = page.conduit.sent.filter((s) => s.request === "POST /v1/analytics/histogram").map((s) => JSON.parse(s.body) as { bucketing: string; filter: { investigation_scope: string; node_ids?: string[] } });
    const strip = sent.filter((b) => b.bucketing === "fixed_interval" || b.bucketing === "weekday_hour");
    expect(strip.length).toBe(2);
    for (const b of strip) {
      expect(b.filter.investigation_scope).toBe("k-depots");
      expect(b.filter.node_ids?.length).toBe(12);
      expect([...(b.filter.node_ids ?? [])].sort()).toEqual(b.filter.node_ids);
    }
    expect(words(doc(page.html).querySelector("#case-map-strip [data-strip-says]"))).toBe("9 dated events at places on the map · 8 March 2026 to 12 March 2026");
  }, 60_000);

  it("T73M3: with no place on the map the strip reads nothing (an empty node_ids narrows nothing) and says there are no events at places", async () => {
    const calls: Call[] = [];
    const call = async (what: Call): Promise<Reply> => (calls.push(what), { status: 200, json: histogram([["2026-03-08", 3]]) } as Reply);
    const part = await stripPart(call, "case-1", [], null, ended);
    expect(calls).toEqual([]);
    expect(part.says).toBe("No dated events at places on the map.");
    expect(part.dock).toBeUndefined();
  });

  it("T73M4: the line above the map is v9's: places, links and events", async () => {
    const page = await openPage(MAP, { recording: world() });
    expect(words(doc(page.html).querySelector("#case-map-summary"))).toBe("12 places · 0 links · 9 events");
  }, 60_000);

  it("T73M5: the keyboard help is in the Keys tab, not a paragraph under the map (kept for the map's description, unseen)", async () => {
    const page = await openPage(MAP, { recording: world() });
    const d = doc(page.html);
    expect(d.querySelector("#case-map-keys")?.classList.contains("visually-hidden")).toBe(true);
    const keys = d.querySelector("#case-map-pane-keys");
    expect(keys?.querySelector("table")).not.toBeNull();
    expect(words(keys)).toContain("Every action also has a button. Dragging is never the only way.");
  }, 60_000);

  it("T73M6: Throw-overs: v9's four step buttons, not long prose", async () => {
    const page = await openPage(MAP, { recording: world() });
    const pane = doc(page.html).querySelector("#case-map-pane-throwovers") as Element;
    const steps = Array.from(pane.querySelectorAll("[data-throwover-step]"));
    expect(steps.map((s) => words(s))).toEqual(["1. Where and when", "2. Who was near", "3. Play one morning", "4. Who is behind it"]);
    for (const s of steps) {
      expect(s.tagName).toBe("A");
      expect(s.classList.contains("govuk-button")).toBe(true);
    }
    expect(pane.querySelector(".case-map-steps__says")).toBeNull();
    expect(words(pane)).toContain("Four steps, each a button; the map follows.");
    expect(words(pane)).not.toContain("The map holds");
  }, 60_000);
});
