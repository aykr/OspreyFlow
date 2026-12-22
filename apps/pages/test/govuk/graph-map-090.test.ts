/**
 * Adviser hand-off 090 (the owner's tracker review, 18:36), fixes 3 and 4: p26 Live graph and p29 Case map against the frozen v9 prototype
 * (`graph.html`, `map.html`). What the server draws; the colours, the places on the page and the spacing are `graph-map-090.spec.ts`'s.
 *
 * The timeline's steps v9 draws that ours lacked (each named; v9's `.oftl-shown`):
 *  - one Clear: the open graph dock drew a second Clear in its row of controls, beside the one on the Shown line         -> T90G1
 *  - the chosen dates in bold on the Shown line (v9: "Shown: <b>8 March to 21 March 2026</b> Clear"), graph and map         -> T90G2, T90M1
 *  - the map's Shown line has no " · " before Clear (v9: "… 2026 Clear")                                                     -> T90M1
 * p29's spacing (v9's `.head` over `.main`):
 *  - the line above the map is the layout's first part, over the map and the side column both, not inside the map's column  -> T90M2
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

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

describe("p26: the graph's timeline, v9's steps", () => {
  it("T90G1: open with a span, the dock has one Clear, on the Shown line (v9's one), and no second one in the row of controls", async () => {
    const page = await openMatched(`${GRAPH}&from=2026-03-08&to=2026-03-21&timeline=time`, REC);
    const d = doc(page.html);
    expect(d.querySelector("#graph-timeline-fold")?.hasAttribute("open")).toBe(true);
    const clears = Array.from(d.querySelectorAll("#graph-timeline a")).filter((a) => words(a) === "Clear");
    expect(clears.length).toBe(1);
    expect(clears[0]?.closest("[data-dock-shown]")).not.toBeNull();
    // The row's status stays for a screen reader, saying what is shown, with no link of its own.
    const status = d.querySelector("#graph-timeline-shown");
    expect(words(status)).toBe("Shown: 8 to 21 March 2026.");
    expect(status?.classList.contains("visually-hidden")).toBe(true);
  });

  it("T90G2: the Shown line's dates are bold (v9's <b>), the words unchanged", async () => {
    const page = await openMatched(`${GRAPH}&from=2026-03-08&to=2026-03-21`, REC);
    const line = doc(page.html).querySelector("#graph-timeline > [data-dock-shown]");
    expect(words(line)).toBe("Shown: 8 to 21 March 2026. Clear");
    expect(words(line?.querySelector("b"))).toBe("8 to 21 March 2026");
  });
});

describe("p29: the case map", () => {
  it("T90M1: the Shown line is v9's: the dates bold, then Clear with no ' · ' before it", async () => {
    const chosen = await openPage(`${MAP}&from=2026-03-09&to=2026-03-10`, { recording: world() });
    const line = doc(chosen.html).querySelector("#case-map-strip > [data-dock-shown]");
    expect(words(line)).toBe("Shown: 9 March 2026 to 10 March 2026 Clear");
    expect(words(line?.querySelector("b"))).toBe("9 March 2026 to 10 March 2026");
    expect(words(line?.querySelector("[data-strip-shown]"))).toBe("Shown: 9 March 2026 to 10 March 2026");
  }, 60_000);

  it("T90M2: the line above the map is the layout's first part, over the map and the side column, outside the map's column", async () => {
    const page = await openPage(MAP, { recording: world() });
    const d = doc(page.html);
    const line = d.getElementById("case-map-summary");
    expect(words(line)).toBe("12 places · 0 links · 9 events");
    expect(line?.parentElement?.id).toBe("case-map-layout");
    expect(d.getElementById("case-map-layout")?.firstElementChild).toBe(line);
    expect(d.getElementById("case-map")?.contains(line as Node)).toBe(false);
  }, 60_000);
});
