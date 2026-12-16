/**
 * Play and Select what is shown on the map's timeline dock (the owner's ruling of 12 December 2026: in 0.7.5, with no new read).
 *
 *  - **Play** steps the dates a day at a time through the case: from the dates chosen, or the case's first week when none are. At each step
 *    it asks the map's own read for those dates (`GET /cases/map?…&from&to&answer=dates`, `server/caseMap.ts` step 9: the read the page
 *    draws from, as the person) and **waits for its answer before the next step**; the answer lights the places with events in the dates
 *    and dims the rest, on the map, in the dock's chart and in its status line. A failed or refused read stops Play and says so (rule 2:
 *    never drawn as "no events"). Pause stops after the step in hand; the address keeps the dates shown, so a reload shows the same.
 *  - **Select what is shown** selects the places lit now (the last answer's, or the page's own): ringed on the map, and named in the live
 *    line under it.
 *
 * Keyboard: both are buttons in the dock's row (rule 13, `keyboard/case-map-strip.spec.ts`). The stepping is `mapPlayer`, a plain object with
 * its reads, waits and drawing handed in, so its order is tested without a page (`test/batch7/map-play.test.ts`).
 */

export interface DatesAnswer {
  from: string;
  to: string;
  /** The indices of the places the page draws that have events in the dates. */
  lit: number[];
  places: number;
  dimmed: number;
  problem?: string;
}

export interface Window {
  from: string;
  to: string;
}

const DAY = 86_400_000;
const day = (iso: string, by: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + by * DAY).toISOString().slice(0, 10);
const span = (w: Window): number => Math.round((Date.parse(`${w.to}T00:00:00Z`) - Date.parse(`${w.from}T00:00:00Z`)) / DAY);

/** Where Play starts: the dates chosen, unless they already end on the case's last day; else the case's first week (seven days). */
export function startWindow(chosen: Window | null, first: string, last: string): Window {
  if (chosen !== null && chosen.to < last) return chosen;
  const width = chosen !== null ? span(chosen) : 6;
  const to = day(first, width) < last ? day(first, width) : last;
  return { from: first, to };
}

/** The next step: the window a day later, or null once its last day is the case's last day. */
/** The next step: the window moved on by `step` days, a day where the dock draws days and a week where it draws weeks (a case over a year,
 * the owner's ruling of 12 December 2026: one step a week, so a two-year case plays in about a hundred steps, not seven hundred). */
export function nextWindow(w: Window, last: string, step = 1): Window | null {
  if (w.to >= last) return null;
  return { from: day(w.from, step), to: day(w.to, step) };
}

export interface PlayerDeps {
  /** The map's read for these dates; `undefined` when it failed or was refused. */
  read: (w: Window) => Promise<DatesAnswer | undefined>;
  /** Draws one answer: the places lit, the chart's span, the status line. */
  apply: (answer: DatesAnswer) => void;
  /** Waits between steps (a timer on the page, nothing in a test). */
  wait: (ms: number) => Promise<void>;
  /** Says a sentence in the live line. */
  say: (words: string) => void;
  /** Called when Play stops by itself or by Pause, with the dates last shown. */
  stopped: (shown: Window | null) => void;
  words: { failed: string; end: string; at: (from: string, to: string) => string };
}

export interface MapPlayer {
  play(): Promise<void>;
  pause(): void;
  readonly playing: boolean;
  speed: number;
  /** The dates last shown, or null before the first answer. */
  readonly shown: Window | null;
}

/** The step's length at speed 1, as the graph's dock (the prototype's 700ms). */
export const STEP_MS = 700;

export function mapPlayer(days: { first: string; last: string; step?: number }, chosen: Window | null, deps: PlayerDeps): MapPlayer {
  const step = days.step ?? 1;
  let playing = false;
  let shown: Window | null = null;
  let at: Window | null = null;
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
      at = at === null || nextWindow(at, days.last, step) === null ? startWindow(shown ?? chosen, days.first, days.last) : nextWindow(at, days.last, step);
      while (playing && at !== null) {
        const answer = await deps.read(at);
        if (answer === undefined) {
          deps.say(deps.words.failed);
          playing = false;
          break;
        }
        deps.apply(answer);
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

/** The map's own read for these dates, as the page asks it: this page's address with the dates and `answer=dates`. */
export async function readDates(w: Window, fetcher: typeof fetch = fetch): Promise<DatesAnswer | undefined> {
  const url = new URL(window.location.href);
  url.searchParams.set("from", w.from);
  url.searchParams.set("to", w.to);
  url.searchParams.set("answer", "dates");
  url.hash = "";
  try {
    const reply = await fetcher(url.toString(), { headers: { Accept: "application/json" }, credentials: "same-origin" });
    if (!reply.ok) return undefined;
    const body = (await reply.json()) as Partial<DatesAnswer>;
    if (!Array.isArray(body.lit) || typeof body.from !== "string" || typeof body.to !== "string" || body.problem !== undefined) return undefined;
    return { from: body.from, to: body.to, lit: body.lit.filter((i) => Number.isInteger(i)), places: Number(body.places) || 0, dimmed: Number(body.dimmed) || 0 };
  } catch {
    return undefined;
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
    read: (w) => readDates(w, o.fetcher),
    apply: (a) => {
      lit = a.lit;
      o.setSpan({ from: a.from, to: a.to });
      MAP_MARKS.draw(lit, selected);
      o.report?.setAttribute("data-lit-places", String(a.lit.length));
      if (shownSays) shownSays.textContent = `${o.words.shown} ${o.words.range(o.words.dateWords(a.from), o.words.dateWords(a.to))}`;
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
    words: { failed: o.words.failed, end: o.words.end, at: (from, to) => o.words.at(o.words.dateWords(from), o.words.dateWords(to)) },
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
  group.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === "map-speed") player.speed = Number(input.value) || 1;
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
