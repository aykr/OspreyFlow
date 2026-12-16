/**
 * Play and Select what is shown on the map's timeline dock (the owner's ruling of 12 December 2026: in 0.7.5, with no new read). Play steps
 * the dates through the case, asking the map's own read for each step and waiting for its answer before the next; Select what is shown
 * selects the places lit now. Which test fails if it is broken (rule 12):
 *  - Play not starting from the dates chosen (or the case's first week), not stepping a day at a time (a week where the dock draws
 *    weeks), or running past the last day                                                                                          -> MP1
 *  - a step's read sent before the last one has answered, or a step drawn before its answer is in                                     -> MP2
 *  - a read that fails drawn as no events, or Play going on after it; Pause not stopping after the step in hand                      -> MP3
 *  - Select what is shown selecting anything but the places lit now, or selecting with no dates chosen                             -> MP4
 *  - the map's step answer not the page's own read (another read, or a node id in it), or answered for a case the person may not open -> MP5
 */
import { afterEach, describe, expect, it } from "vitest";

import { FAINT, opacityFor, selectedFilter } from "../../modules/map/caseMapMarks.js";
import { mapPlayer, nextWindow, selectedOf, startWindow } from "../../modules/map/caseMapPlay.js";
import type { DatesAnswer, Window } from "../../modules/map/caseMapPlay.js";
import { closeAll, openPage } from "../kit/page.js";
import { switchReads } from "../support/analyticsSeam.js";
import { MAP, mapWorld } from "./support/mapWorld.js";

afterEach(async () => {
  switchReads({});
  await closeAll();
});

const WORDS = { failed: "failed", end: "end", at: (from: string, to: string) => `${from}..${to}` };
const answer = (w: Window, lit: number[]): DatesAnswer => ({ from: w.from, to: w.to, lit, places: 5, dimmed: 5 - lit.length });

describe("Play on the map", () => {
  it("MP1: from the dates chosen, else the case's first week; a day at a time; never past the case's last day", () => {
    expect(startWindow({ from: "2026-03-08", to: "2026-03-10" }, "2026-03-01", "2026-03-31")).toEqual({ from: "2026-03-08", to: "2026-03-10" });
    expect(startWindow(null, "2026-03-01", "2026-03-31")).toEqual({ from: "2026-03-01", to: "2026-03-07" });
    // Dates already at the end start again at the beginning, the same length.
    expect(startWindow({ from: "2026-03-29", to: "2026-03-31" }, "2026-03-01", "2026-03-31")).toEqual({ from: "2026-03-01", to: "2026-03-03" });
    // A case shorter than a week: the whole case.
    expect(startWindow(null, "2026-03-01", "2026-03-04")).toEqual({ from: "2026-03-01", to: "2026-03-04" });
    expect(nextWindow({ from: "2026-03-08", to: "2026-03-10" }, "2026-03-31")).toEqual({ from: "2026-03-09", to: "2026-03-11" });
    expect(nextWindow({ from: "2026-03-29", to: "2026-03-31" }, "2026-03-31")).toBeNull();
    // A case drawn a bar a week (over a year, the owner's ruling of 12 December 2026) steps a week at a time, and stops at the last day.
    expect(nextWindow({ from: "2024-01-01", to: "2024-01-07" }, "2026-03-08", 7)).toEqual({ from: "2024-01-08", to: "2024-01-14" });
    expect(nextWindow({ from: "2026-03-02", to: "2026-03-08" }, "2026-03-08", 7)).toBeNull();
  });

  it("MP2: each step's read waits for the last one's answer, and a step is drawn only from its own answer", async () => {
    const asked: Window[] = [];
    const drawn: Window[] = [];
    const pending: ((a: DatesAnswer) => void)[] = [];
    const player = mapPlayer({ first: "2026-03-01", last: "2026-03-05" }, { from: "2026-03-01", to: "2026-03-03" }, {
      read: (w) => {
        asked.push(w);
        return new Promise((resolve) => pending.push(resolve));
      },
      apply: (a) => drawn.push({ from: a.from, to: a.to }),
      wait: async () => undefined,
      say: () => undefined,
      stopped: () => undefined,
      words: WORDS,
    });
    const run = player.play();
    await Promise.resolve();
    // One read out, nothing drawn, until it answers.
    expect(asked).toEqual([{ from: "2026-03-01", to: "2026-03-03" }]);
    expect(drawn).toEqual([]);
    for (let step = 0; step < 3; step += 1) {
      const w = asked[step] as Window;
      (pending[step] as (a: DatesAnswer) => void)(answer(w, [step]));
      await new Promise((r) => setTimeout(r, 0));
      expect(asked).toHaveLength(Math.min(step + 2, 3));
    }
    await run;
    expect(drawn).toEqual([
      { from: "2026-03-01", to: "2026-03-03" },
      { from: "2026-03-02", to: "2026-03-04" },
      { from: "2026-03-03", to: "2026-03-05" },
    ]);
    expect(player.playing).toBe(false);
    expect(player.shown).toEqual({ from: "2026-03-03", to: "2026-03-05" });
  });

  it("MP3: a read that fails stops Play and says so, drawing nothing; Pause stops after the step in hand", async () => {
    const said: string[] = [];
    const drawn: DatesAnswer[] = [];
    const failing = mapPlayer({ first: "2026-03-01", last: "2026-03-31" }, null, {
      read: async () => undefined,
      apply: (a) => drawn.push(a),
      wait: async () => undefined,
      say: (w) => said.push(w),
      stopped: () => undefined,
      words: WORDS,
    });
    await failing.play();
    expect(drawn).toEqual([]);
    expect(said).toEqual(["failed"]);
    expect(failing.playing).toBe(false);

    let reads = 0;
    let stoppedAt: Window | null = null;
    const paused = mapPlayer({ first: "2026-03-01", last: "2026-03-31" }, null, {
      read: async (w) => {
        reads += 1;
        if (reads === 2) paused.pause();
        return answer(w, [1]);
      },
      apply: () => undefined,
      wait: async () => undefined,
      say: () => undefined,
      stopped: (w) => {
        stoppedAt = w;
      },
      words: WORDS,
    });
    await paused.play();
    expect(reads).toBe(2);
    expect(stoppedAt).toEqual({ from: "2026-03-02", to: "2026-03-08" });
  });
});

describe("Select what is shown on the map", () => {
  it("MP4: the places lit now, each once, in order; none when no dates are chosen", () => {
    expect(selectedOf([7, 2, 2, 11])).toEqual([2, 7, 11]);
    expect(selectedOf([])).toEqual([]);
    expect(selectedOf(null)).toEqual([]);
    // On the map (`caseMapMarks.ts`): the selected ring's filter is the selected indices; the unlit places faint, every place whole with no dates.
    expect(selectedFilter([2, 7])).toEqual(["in", ["get", "i"], ["literal", [2, 7]]]);
    expect(opacityFor(null)).toBe(1);
    expect(opacityFor([2])).toEqual(["case", ["in", ["get", "i"], ["literal", [2]]], 1, FAINT]);
  });
});

describe("the map's answer for one step", () => {
  it("MP5: answer=dates is the page's own windowed read, answered as place indices with no node id; any other answer, or a case not the person's, is the 404", async () => {
    const step = await openPage(`${MAP}&from=2026-03-08&to=2026-03-21&answer=dates`, { recording: mapWorld() });
    expect(step.status).toBe(200);
    const body = JSON.parse(step.html) as DatesAnswer & Record<string, unknown>;
    // The same answer the page itself draws from (`map-dates.test.ts` MD5: four of twelve places lit).
    const page = await openPage(`${MAP}&from=2026-03-08&to=2026-03-21`, { recording: mapWorld() });
    const drawn = JSON.parse(/<script type="application\/json" id="page-data"[^>]*>([\s\S]*?)<\/script>/.exec(page.html)?.[1] ?? "{}") as { dates: { lit: number[] } };
    expect(body.lit).toEqual(drawn.dates.lit);
    expect(body.places).toBe(12);
    expect(body.dimmed).toBe(8);
    expect(step.html).not.toMatch(/"n-|node_id|target_id/);
    // The windowed read alone was the step's; the strip's reads by the day and by the week were not asked.
    const histograms = step.conduit.sent.filter((s) => s.request === "POST /v1/analytics/histogram").map((s) => JSON.parse(s.body) as { bucketing: string; filter: { window?: unknown } });
    expect(histograms.filter((b) => b.bucketing === "categorical" && b.filter.window !== undefined)).toHaveLength(1);
    expect(histograms.some((b) => b.bucketing === "fixed_interval" || b.bucketing === "weekday_hour")).toBe(false);
    expect((await openPage(`${MAP}&from=2026-03-08&to=2026-03-21&answer=places`, { recording: mapWorld() })).status).toBe(404);
    expect((await openPage(`${MAP}&answer=dates`, { recording: mapWorld() })).status).toBe(400);
    // A case not the person's: the case's own read is refused (404, as the route answers), and nothing else is asked.
    const elsewhere = mapWorld();
    elsewhere.answers.unshift({ request: "GET /v1/investigations/k-elsewhere", status: 404, body: { detail: "Not Found" } });
    const refused = await openPage(`/cases/map?case=k-elsewhere&graph=now&from=2026-03-08&to=2026-03-21&answer=dates`, { recording: elsewhere });
    expect(refused.status).toBe(404);
    expect(refused.conduit.sent.some((s) => s.request === "POST /v1/analytics/histogram")).toBe(false);
  }, 60_000);
});
