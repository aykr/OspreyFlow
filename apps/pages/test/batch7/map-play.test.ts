/**
 * Play and Select what is shown on the map's timeline dock (the owner's ruling of 12 December 2026; 0.7.6 item 6.2: Play's steps in one
 * read, `POST /v1/analytics/time-steps`, ADR-087 Amendment 1). Play reads the whole span it will play once, as the person, then steps the
 * dates chosen along it at the speed chosen, each step lighting the places the read answered for it; Select what is shown selects the
 * places lit now. Which test fails if it is broken (rule 12):
 *  - Play not starting from the dates chosen (or the case's first week), not stepping a day at a time (a week where the dock draws
 *    weeks), or running past the last day; a window on a weekly strip not a whole number of weeks                                  -> MP1
 *  - a read per step (rule 10), not one read for the whole span; a step lit from anything but its own steps of that one read          -> MP2
 *  - a read that fails or is refused drawn as no events, or its refusal not said in its own words (Play silently truncated, rule 2);
 *    Play going on after it; Pause not stopping after the step in hand; a resume reading again                                     -> MP3
 *  - Select what is shown selecting anything but the places lit now, or selecting with no dates chosen                             -> MP4
 *  - the map's steps answer not the page's own read (another read, a node id or a count in it), the ceiling's refusal cut or
 *    unsaid, or answered for a case the person may not open                                                                         -> MP5
 *  - under reduced motion the lit places fading in and out at each step, not changing at once (ADR-155, WCAG 2.3.3)                  -> MP6
 */
import { afterEach, describe, expect, it } from "vitest";

import { FAINT, MARKS_FADE_MS, marksFade, opacityFor, selectedFilter } from "../../modules/map/caseMapMarks.js";
import { litOf, mapPlayer, nextWindow, selectedOf, startWindow } from "../../modules/map/caseMapPlay.js";
import type { DatesAnswer, StepsAnswer, StepsRead, Window } from "../../modules/map/caseMapPlay.js";
import { MAP_STRIP_WORDS } from "../../server/views/caseMapStripWords.js";
import { closeAll, openPage } from "../kit/page.js";
import { switchReads } from "../support/analyticsSeam.js";
import { MAP, mapWorld } from "./support/mapWorld.js";

afterEach(async () => {
  switchReads({});
  await closeAll();
});

const WORDS = { end: "end", at: (from: string, to: string) => `${from}..${to}` };
const quiet = { wait: async () => undefined, say: () => undefined, stopped: () => undefined, words: WORDS };

describe("Play on the map", () => {
  it("MP1: from the dates chosen, else the case's first week; a day at a time; never past the case's last day; a weekly strip's window whole weeks", () => {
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
    // On a weekly strip the window is whole weeks (proposed): ten days chosen play as two weeks, so each window is whole steps of the read.
    expect(startWindow({ from: "2024-01-01", to: "2024-01-10" }, "2024-01-01", "2026-03-08", 7)).toEqual({ from: "2024-01-01", to: "2024-01-14" });
    expect(startWindow(null, "2024-01-01", "2026-03-08", 7)).toEqual({ from: "2024-01-01", to: "2024-01-07" });
  });

  it("MP2: one read for the whole span, never one a step (rule 10); each step lit by the union of its own steps of that read", async () => {
    const asked: { span: Window; step: number }[] = [];
    const drawn: DatesAnswer[] = [];
    // Read steps a day each from 1 March: day 0 lights place 0, day 1 nothing, day 2 places 1 and 3, day 3 place 0, day 4 place 2.
    const read: StepsAnswer = { from: "2026-03-01", step: 1, places: 5, steps: [[0], [], [1, 3], [0], [2]] };
    const player = mapPlayer({ first: "2026-03-01", last: "2026-03-05" }, { from: "2026-03-01", to: "2026-03-03" }, {
      ...quiet,
      read: async (span, step) => {
        asked.push({ span, step });
        return read;
      },
      apply: (a) => drawn.push(a),
    });
    await player.play();
    expect(asked).toEqual([{ span: { from: "2026-03-01", to: "2026-03-05" }, step: 1 }]);
    expect(drawn).toEqual([
      { from: "2026-03-01", to: "2026-03-03", lit: [0, 1, 3], places: 5, dimmed: 2 },
      { from: "2026-03-02", to: "2026-03-04", lit: [0, 1, 3], places: 5, dimmed: 2 },
      { from: "2026-03-03", to: "2026-03-05", lit: [0, 1, 2, 3], places: 5, dimmed: 1 },
    ]);
    expect(player.playing).toBe(false);
    expect(player.shown).toEqual({ from: "2026-03-03", to: "2026-03-05" });
    // A week a step: a window of two weeks is its read's two steps.
    expect(litOf({ from: "2024-01-01", step: 7, places: 4, steps: [[3], [1], [2]] }, { from: "2024-01-08", to: "2024-01-21" })).toEqual([1, 2]);
  });

  it("MP3: a read that fails or is refused stops Play and says so in its words, drawing nothing; Pause stops after the step in hand; a resume reads nothing again", async () => {
    for (const problem of [MAP_STRIP_WORDS.playFailed, MAP_STRIP_WORDS.playRefused("The dates chosen would be 400 steps; at most 366 are read at once. Choose a longer step, or fewer dates.")]) {
      const said: string[] = [];
      const drawn: DatesAnswer[] = [];
      const failing = mapPlayer({ first: "2026-03-01", last: "2026-03-31" }, null, {
        ...quiet,
        read: async (): Promise<StepsRead> => ({ problem }),
        apply: (a) => drawn.push(a),
        say: (w) => said.push(w),
      });
      await failing.play();
      expect(drawn).toEqual([]);
      expect(said).toEqual([problem]);
      expect(failing.playing).toBe(false);
    }
    expect(MAP_STRIP_WORDS.playRefused("At most 366.")).toBe("Play cannot play these dates. At most 366.");

    let reads = 0;
    let applied = 0;
    let stoppedAt: Window | null = null;
    const steps = Array.from({ length: 31 }, (_, i) => [i % 5]);
    const paused = mapPlayer({ first: "2026-03-01", last: "2026-03-31" }, null, {
      ...quiet,
      read: async () => {
        reads += 1;
        return { from: "2026-03-01", step: 1, places: 5, steps };
      },
      apply: () => {
        applied += 1;
        if (applied === 2) paused.pause();
      },
      stopped: (w) => {
        stoppedAt = w;
      },
    });
    await paused.play();
    expect(applied).toBe(2);
    expect(stoppedAt).toEqual({ from: "2026-03-02", to: "2026-03-08" });
    // Play again goes on from the next step, from the same read.
    applied = 0;
    await paused.play();
    expect(reads).toBe(1);
    expect(stoppedAt).toEqual({ from: "2026-03-04", to: "2026-03-10" });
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

const STEPS = "POST /v1/analytics/time-steps";
const day = (d: string): string => `2026-03-${d}T00:00:00Z`;

describe("the map's answer for Play's steps", () => {
  it("MP5: answer=steps is one time-steps read over the render's items, answered as place indices a step with no node id and no count; the ceiling's refusal said whole; any other answer, or a case not the person's, refused", async () => {
    const answered = {
      step_seconds: 86_400,
      steps: [
        { start: day("08"), end: day("09"), counts: { "k-depot-2": 3, "k-depot-0": 1 } },
        { start: day("09"), end: day("10"), counts: {} },
        { start: day("10"), end: day("11"), counts: { "k-depot-7": 2, "k-not-on-the-map": 9 } },
      ],
    };
    const opened = await openPage(`${MAP}&from=2026-03-08&to=2026-03-10&step=1&answer=steps`, { recording: mapWorld({ answers: [{ request: STEPS, status: 200, body: answered }] }) });
    expect(opened.status).toBe(200);
    const body = JSON.parse(opened.html) as StepsAnswer & Record<string, unknown>;
    expect(body.from).toBe("2026-03-08");
    expect(body.step).toBe(1);
    expect(body.places).toBe(12);
    expect(body.steps).toHaveLength(3);
    expect(body.steps[1]).toEqual([]);
    expect((body.steps[0] as number[]).length).toBe(2);
    expect((body.steps[2] as number[]).length).toBe(1);
    expect(opened.html).not.toMatch(/k-depot|k-not|node_id|target_id|counts/);
    // One read, the time-steps route's, over the dates and the render's items; no histogram of the dates, and none a step.
    const sent = opened.conduit.sent.filter((s) => s.request === STEPS).map((s) => JSON.parse(s.body) as { filter: { investigation_scope: string; node_ids: string[]; window: unknown }; step_seconds: number });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.step_seconds).toBe(86_400);
    expect(sent[0]?.filter.investigation_scope).toBe("k-depots");
    expect(sent[0]?.filter.window).toEqual({ valid_from: "2026-03-08T00:00:00Z", valid_to: "2026-03-11T00:00:00Z" });
    expect(sent[0]?.filter.node_ids).toContain("k-depot-0");
    expect(opened.conduit.sent.some((s) => s.request === "POST /v1/analytics/histogram" && (JSON.parse(s.body) as { filter: { window?: unknown } }).filter.window !== undefined)).toBe(false);
    // A week a step.
    const weekly = await openPage(`${MAP}&from=2026-03-01&to=2026-03-31&step=7&answer=steps`, { recording: mapWorld({ answers: [{ request: STEPS, status: 200, body: { step_seconds: 604_800, steps: [] } }] }) });
    expect((JSON.parse(weekly.conduit.sent.find((s) => s.request === STEPS)?.body ?? "{}") as { step_seconds: number }).step_seconds).toBe(604_800);

    // Past the ceiling: the read's own refusal, in its words, whole (rule 2); no step is answered.
    const detail = "The dates chosen would be 400 steps; at most 366 are read at once. Choose a longer step, or fewer dates.";
    const refusal = { error: "limit_exceeded", cap_kind: "steps", cap: 366, would_be: 400, options: ["choose_a_longer_step", "choose_a_shorter_span"], detail };
    const refused = await openPage(`${MAP}&from=2026-03-08&to=2026-03-10&step=1&answer=steps`, { recording: mapWorld({ answers: [{ request: STEPS, status: 409, body: refusal }] }) });
    expect(refused.status).toBe(409);
    expect(JSON.parse(refused.html)).toEqual({ problem: MAP_STRIP_WORDS.playRefused(detail) });
    // Without the right, it is named; any other failure says Play cannot play just now.
    const noRight = await openPage(`${MAP}&from=2026-03-08&to=2026-03-10&step=1&answer=steps`, { recording: mapWorld({ answers: [{ request: STEPS, status: 403, body: { detail: { error: "right_required", right: "investigate" } } }] }) });
    expect((JSON.parse(noRight.html) as { problem: string }).problem).toMatch(/^You need the right “.+” to play the map's dates/);
    const broken = await openPage(`${MAP}&from=2026-03-08&to=2026-03-10&step=1&answer=steps`, { recording: mapWorld({ answers: [{ request: STEPS, status: 500, body: {} }] }) });
    expect(JSON.parse(broken.html)).toEqual({ problem: MAP_STRIP_WORDS.playFailed });

    expect((await openPage(`${MAP}&from=2026-03-08&to=2026-03-21&answer=dates`, { recording: mapWorld() })).status).toBe(404);
    expect((await openPage(`${MAP}&from=2026-03-08&to=2026-03-21&step=3&answer=steps`, { recording: mapWorld() })).status).toBe(404);
    expect((await openPage(`${MAP}&step=1&answer=steps`, { recording: mapWorld() })).status).toBe(400);
    // A case not the person's: the case's own read is refused (404, as the route answers), and nothing else is asked.
    const elsewhere = mapWorld();
    elsewhere.answers.unshift({ request: "GET /v1/investigations/k-elsewhere", status: 404, body: { detail: "Not Found" } });
    const other = await openPage(`/cases/map?case=k-elsewhere&graph=now&from=2026-03-08&to=2026-03-21&step=1&answer=steps`, { recording: elsewhere });
    expect(other.status).toBe(404);
    expect(other.conduit.sent.some((s) => s.request === STEPS)).toBe(false);
  }, 90_000);
});

describe("Play under reduced motion", () => {
  it("MP6: the lit places change at once at each step under reduced motion, and fade as the map's own default otherwise", () => {
    const was = (globalThis as { matchMedia?: unknown }).matchMedia;
    try {
      (globalThis as { matchMedia?: unknown }).matchMedia = (q: string) => ({ matches: q.includes("reduce") });
      expect(marksFade()).toEqual({ duration: 0, delay: 0 });
      (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: false });
      expect(marksFade()).toEqual({ duration: MARKS_FADE_MS, delay: 0 });
      expect(MARKS_FADE_MS).toBeGreaterThan(0);
    } finally {
      (globalThis as { matchMedia?: unknown }).matchMedia = was;
    }
  });
});
