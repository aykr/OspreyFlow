/**
 * Play and Select what is shown on the map's timeline dock (the owner's ruling of 12 December 2026; 0.7.6 item 6.2, the frozen v8
 * prototype's `OFTL` Play).
 *
 *  - **Play** steps the dates a day at a time through the case (a week where the dock draws weeks): from the dates chosen, or the case's
 *    first week when none are. It reads its steps **once, for the whole span it plays** (`GET /cases/map?…&from&to&step&answer=steps`,
 *    `server/caseMapSteps.ts`: `POST /v1/analytics/time-steps` as the person, ADR-087 Amendment 1), never once a step (rule 10); each step
 *    then lights the places the read answered for its days and dims the rest, on the map, in the dock's chart and in its status line, at
 *    the speed chosen (the prototype's 700 ms a step at 1×). A read that fails or is refused plays nothing, leaves the map as it was and
 *    says so in words, the ceiling's refusal in its own sentence (rule 2: never cut to the steps that fit). Pause stops after the step in
 *    hand; Play again goes on from the next step with the same read; the address keeps the dates shown, so a reload shows the same.
 *  - **Select what is shown** selects the places lit now (the last step's, or the page's own): ringed on the map, and named in the live
 *    line under it.
 *
 * Keyboard: both are buttons, and Speed is radios, in the dock's row (rule 13, `keyboard/case-map-strip.spec.ts`). The stepping is
 * `mapPlayer`, a plain object with its read, waits and drawing handed in, so its order is tested without a page (`test/batch7/map-play.test.ts`).
 */

export interface DatesAnswer {
  from: string;
  to: string;
  /** The indices of the places the page draws that have events in the dates. */
  lit: number[];
  places: number;
  dimmed: number;
}

/** Play's one read, as the page answers it: each read step's lit places, in order, from `from`, a step being `step` days. */
export interface StepsAnswer {
  from: string;
  step: number;
  places: number;
  steps: number[][];
}

/** The read, or why nothing can be played, in words. */
export type StepsRead = StepsAnswer | { problem: string };

export interface Window {
  from: string;
  to: string;
}

const DAY = 86_400_000;
const day = (iso: string, by: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + by * DAY).toISOString().slice(0, 10);
const span = (w: Window): number => Math.round((Date.parse(`${w.to}T00:00:00Z`) - Date.parse(`${w.from}T00:00:00Z`)) / DAY);
/** A window's days, rounded up to whole steps (a week's strip plays whole weeks: proposed, so each window is whole steps of the read). */
const wholeSteps = (days: number, step: number): number => Math.max(1, Math.ceil(days / step)) * step;

/** Where Play starts: the dates chosen, unless they already end on the case's last day; else the case's first week (seven days). */
export function startWindow(chosen: Window | null, first: string, last: string, step = 1): Window {
  if (chosen !== null && chosen.to < last) {
    const width = wholeSteps(span(chosen) + 1, step);
    return width === span(chosen) + 1 ? chosen : { from: chosen.from, to: day(chosen.from, width - 1) };
  }
  const width = wholeSteps(chosen !== null ? span(chosen) + 1 : 7, step);
  const to = day(first, width - 1) < last ? day(first, width - 1) : last;
  return { from: first, to };
}

/** The next step: the window moved on by `step` days, a day where the dock draws days and a week where it draws weeks (a case over a year,
 * the owner's ruling of 12 December 2026: one step a week, so a two-year case plays in about a hundred steps, not seven hundred); null
 * once its last day is the case's last day. */
export function nextWindow(w: Window, last: string, step = 1): Window | null {
  if (w.to >= last) return null;
  return { from: day(w.from, step), to: day(w.to, step) };
}

/** The places a window lights: those the read answered for any of the read's steps inside it, each once, in order. */
export function litOf(read: StepsAnswer, w: Window): number[] {
  const first = Math.round(span({ from: read.from, to: w.from }) / read.step);
  const count = Math.ceil((span(w) + 1) / read.step);
  const lit = new Set<number>();
  for (let k = Math.max(0, first); k < first + count; k += 1) for (const i of read.steps[k] ?? []) lit.add(i);
  return [...lit].sort((a, b) => a - b);
}

/** Whether the read holds `w`'s steps: it starts on or before `w`, a whole number of steps before it. */
const holds = (read: StepsAnswer, w: Window): boolean => read.from <= w.from && span({ from: read.from, to: w.from }) % read.step === 0;

export interface PlayerDeps {
  /** Play's one read, of `span` in steps of `step` days, or why it cannot play. */
  read: (span: Window, step: number) => Promise<StepsRead>;
  /** Draws one step: the places lit, the chart's span, the status line. */
  apply: (answer: DatesAnswer) => void;
  /** Waits between steps (a timer on the page, nothing in a test). */
  wait: (ms: number) => Promise<void>;
  /** Says a sentence in the live line. */
  say: (words: string) => void;
  /** Called when Play stops by itself or by Pause, with the dates last shown. */
  stopped: (shown: Window | null) => void;
  words: { end: string; at: (from: string, to: string) => string };
}

export interface MapPlayer {
  play(): Promise<void>;
  pause(): void;
  readonly playing: boolean;
  speed: number;
  /** The dates last shown, or null before the first step. */
  readonly shown: Window | null;
}

/** The step's length at speed 1, as the prototype's dock (700 ms). */
export const STEP_MS = 700;

export function mapPlayer(days: { first: string; last: string; step?: number }, chosen: Window | null, deps: PlayerDeps): MapPlayer {
  const step = days.step ?? 1;
  let playing = false;
  let shown: Window | null = null;
  let at: Window | null = null;
  let read: StepsAnswer | null = null;
  const player: MapPlayer = {
    speed: 1,
    get playing() {
      return playing;
    },
    get shown() {
      return shown;
    },
    pause(): void {
      playing = false;
    },
    async play(): Promise<void> {
      if (playing) return;
      playing = true;
      at = at === null || nextWindow(at, days.last, step) === null ? startWindow(shown ?? chosen, days.first, days.last, step) : nextWindow(at, days.last, step);
      if (at !== null && (read === null || !holds(read, at))) {
        // One read for the whole span from here to the case's last day (rule 10), never one a step.
        const got = await deps.read({ from: at.from, to: days.last }, step);
        if ("problem" in got) {
          deps.say(got.problem);
          playing = false;
          at = null;
          deps.stopped(shown);
          return;
        }
        read = got;
        // Paused while the read was out: nothing is drawn, and Play again starts from the step it would have shown.
        if (!playing) at = shown;
      }
      while (playing && at !== null && read !== null) {
        const lit = litOf(read, at);
        deps.apply({ from: at.from, to: at.to, lit, places: read.places, dimmed: read.places - lit.length });
        shown = at;
        deps.say(deps.words.at(at.from, at.to));
        const next = nextWindow(at, days.last, step);
        if (next === null) {
          deps.say(deps.words.end);
          playing = false;
          break;
        }
        await deps.wait(STEP_MS / (player.speed > 0 ? player.speed : 1));
        if (!playing) break;
        at = next;
      }
      playing = false;
      deps.stopped(shown);
    },
  };
  return player;
}


/** Select what is shown: the places lit now, in their order; none when no dates are chosen (every place is shown, none is lit). */
export function selectedOf(lit: readonly number[] | null): number[] {
  return lit === null ? [] : [...new Set(lit)].sort((a, b) => a - b);
}

// ------------------------------------------------------------------------------------------------ on the page

/** Draws the lit and the selected places on the map, once the map has loaded (`wireMapMarks`); until then a call is kept and drawn later. */
export const MAP_MARKS: { draw: (lit: readonly number[] | null, selected: readonly number[]) => void; pending: [readonly number[] | null, readonly number[]] | null } = {
  pending: null,
  draw(lit, selected) {
    MAP_MARKS.pending = [lit, selected];
  },
};

export interface MapPlayWords {
  failed: string;
  end: string;
  at: (from: string, to: string) => string;
  selected: (n: number) => string;
  selectedNames: (names: string) => string;
  play: string;
  pause: string;
  shown: string;
  range: (from: string, to: string) => string;
  dimmed: (n: number) => string;
  noneDimmed: string;
  dateWords: (iso: string) => string;
}

export interface MapPlayOptions {
  first: string;
  last: string;
  /** Days a step moves the window: 1 where the dock draws days, 7 where it draws weeks. */
  step?: number;
  chosen: Window | null;
  lit: number[] | null;
  names: readonly string[];
  /** The dock's chart drawn again with these dates outlined. */
  setSpan: (w: Window) => void;
  words: MapPlayWords;
  /** The live line under the map (`#case-map-place`), where Play and Select say what they did. */
  said: HTMLElement | null;
  /** The map's container, which reports what is lit and selected (`data-lit-places`, `data-selected-places`). */
  report: HTMLElement | null;
  /** The page's own fetch and address (a test hands its own). */
  fetcher?: typeof fetch;
}

/** Play's one read, as the page asks it: this page's address with the span, the step and `answer=steps`; a refusal or a failure is its
 * words (the page's own, or `failed` when there are none), never an empty answer. */
export async function readSteps(w: Window, step: number, failed: string, fetcher: typeof fetch = fetch): Promise<StepsRead> {
  const url = new URL(window.location.href);
  url.searchParams.set("from", w.from);
  url.searchParams.set("to", w.to);
  url.searchParams.set("step", String(step));
  url.searchParams.set("answer", "steps");
  url.hash = "";
  try {
    const reply = await fetcher(url.toString(), { headers: { Accept: "application/json" }, credentials: "same-origin" });
    const body = (await reply.json()) as Partial<StepsAnswer> & { problem?: unknown };
    if (typeof body.problem === "string" && body.problem !== "") return { problem: body.problem };
    if (!reply.ok || !Array.isArray(body.steps) || typeof body.from !== "string" || body.step !== step) return { problem: failed };
    const steps = body.steps.map((lit) => (Array.isArray(lit) ? lit.filter((i): i is number => Number.isInteger(i)) : []));
    return { from: body.from, step, places: Number(body.places) || 0, steps };
  } catch {
    return { problem: failed };
  }
}

/** Sets the map dock's Play and Select what is shown going (both drawn hidden by the server: they need this module). */
export function mountMapPlay(section: HTMLElement | null, o: MapPlayOptions): MapPlayer | null {
  if (!section) return null;
  const group = section.querySelector<HTMLElement>("#case-map-play");
  const button = section.querySelector<HTMLButtonElement>('button[data-action="map-play"]');
  const select = section.querySelector<HTMLButtonElement>('button[data-action="map-select"]');
  if (!group || !button || !select) return null;
  group.hidden = false;
  select.hidden = false;
  let lit = o.lit;
  let selected: number[] = [];
  const say = (words: string): void => {
    if (o.said) o.said.textContent = words;
  };
  const shownSays = section.querySelector<HTMLElement>("[data-strip-shown]");
  const dimmedSays = section.querySelector<HTMLElement>("[data-strip-dimmed]");
  const player = mapPlayer({ first: o.first, last: o.last, step: o.step ?? 1 }, o.chosen, {
    read: (w, step) => readSteps(w, step, o.words.failed, o.fetcher),
    apply: (a) => {
      lit = a.lit;
      o.setSpan({ from: a.from, to: a.to });
      MAP_MARKS.draw(lit, selected);
      o.report?.setAttribute("data-lit-places", String(a.lit.length));
      // 090 (v9's `.oftl-shown`): the dates bold, as the server draws them.
      if (shownSays) {
        const dates = document.createElement("b");
        dates.textContent = o.words.range(o.words.dateWords(a.from), o.words.dateWords(a.to));
        shownSays.replaceChildren(`${o.words.shown} `, dates);
      }
      if (dimmedSays) {
        dimmedSays.textContent = a.dimmed > 0 ? o.words.dimmed(a.dimmed) : o.words.noneDimmed;
        dimmedSays.classList.toggle("timeline-dock__dimmed", a.dimmed > 0);
      }
    },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    say,
    stopped: (shown) => {
      button.textContent = o.words.play;
      button.setAttribute("aria-pressed", "false");
      if (shown === null) return;
      // The address keeps the dates last shown, so a reload, a tab or a form shows the same.
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("from", shown.from);
        url.searchParams.set("to", shown.to);
        window.history.replaceState(window.history.state, "", url.toString());
      } catch {
        // No address to keep.
      }
      for (const kept of Array.from(document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="from"]'))) kept.value = shown.from;
      for (const kept of Array.from(document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="to"]'))) kept.value = shown.to;
    },
    words: { end: o.words.end, at: (from, to) => o.words.at(o.words.dateWords(from), o.words.dateWords(to)) },
  });
  button.addEventListener("click", () => {
    if (player.playing) {
      player.pause();
      return;
    }
    button.textContent = o.words.pause;
    button.setAttribute("aria-pressed", "true");
    void player.play();
  });
  // Speed (the prototype's 0.5× to 8×): v9's drop-down (D-294), its value said on the group for the page's own proof (`data-speed`).
  const setSpeed = (value: string | undefined): void => {
    player.speed = Number(value) || 1;
    group.setAttribute("data-speed", String(player.speed));
  };
  setSpeed(group.querySelector<HTMLSelectElement>('select[name="map-speed"]')?.value);
  group.addEventListener("change", (event) => {
    const input = event.target as HTMLSelectElement;
    if (input.name === "map-speed") setSpeed(input.value);
  });
  select.addEventListener("click", () => {
    selected = selectedOf(lit);
    MAP_MARKS.draw(lit, selected);
    o.report?.setAttribute("data-selected-places", String(selected.length));
    const names = selected.map((i) => o.names[i]).filter((n): n is string => typeof n === "string");
    say(selected.length > 0 ? `${o.words.selected(selected.length)} ${o.words.selectedNames(names.join(", "))}` : o.words.selected(0));
  });
  return player;
}
