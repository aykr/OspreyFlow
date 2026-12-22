import { expect, type Locator, type Page } from "@playwright/test";

// A choice from a closed `<select>` by keyboard, the same on every platform (0.7.6 item 8.29).
//
// An arrow key on a focused, closed select moves the choice on Windows and Linux, but on macOS it opens the list instead, so a walk that
// pressed ArrowDown passed in CI and failed on the Mac. Typing an option's words (the select's typeahead) chooses it on every platform, with
// the list left closed, and a person on any of them can do it. The arrow-key walks of `live-graph.spec.ts`'s LG5 and
// `studioMakeLiveWalk.ts`'s file choice were moved to typing first; this is that one way, for every walk.
//
// It types the shortest start of the option's words that no other option shares, so the choice cannot depend on where the selection
// stood. Where none is unique (one option's words begin another's), it types the first letter as many times as the typeahead must step
// from the chosen option (`cycleTo`). The select's typeahead forgets what was typed after about a second: a walk that types into the same
// select twice waits that long between, as LG5 does.

/** Each option's value and the words a typeahead matches (its label, spaces folded). */
async function optionsOf(select: Locator): Promise<[string, string][]> {
  return select.locator("option").evaluateAll((options) =>
    options.map((o) => {
      const option = o as HTMLOptionElement;
      return [option.value, option.label.replace(/\s+/g, " ").trim()] as [string, string];
    }),
  );
}

/** The shortest start of option `at`'s words that no other option's words begin with; `null` when another's begin with all of them.
 *  The words are trimmed, so what is typed never begins with a space (a space with no typeahead under way opens the list). */
export function uniqueStart(labels: readonly string[], at: number): string | null {
  const label = labels[at] ?? "";
  const others = labels.filter((_l, i) => i !== at).map((l) => l.toLowerCase());
  for (let n = 1; n <= label.length; n += 1) {
    const start = label.slice(0, n).toLowerCase();
    if (!others.some((l) => l.startsWith(start))) return label.slice(0, n);
  }
  return null;
}

/** Choose the option whose value is `value` from the focused select by typing its words, and check the select took it. */
export async function chooseByTyping(page: Page, select: Locator, value: string): Promise<void> {
  await expect(select).toBeFocused();
  const options = await optionsOf(select);
  const at = options.findIndex(([v]) => v === value);
  if (at < 0) throw new Error(`the select offers no option with the value ${JSON.stringify(value)}`);
  const labels = options.map(([, l]) => l);
  const chosen = await select.inputValue();
  const typed = uniqueStart(labels, at) ?? cycleTo(labels, options.findIndex(([v]) => v === chosen), at);
  if (typed === null) throw new Error(`no typing chooses ${JSON.stringify(options[at]?.[1])}: its words are empty`);
  await page.keyboard.type(typed);
  await expect(select).toHaveValue(value);
}

/** Where one option's words are the whole start of another's ("OFFICIAL" and "OFFICIAL-SENSITIVE"), no start names it alone. The
 *  typeahead then steps: one letter typed again and again moves, each time, to the next option after the chosen one whose words begin
 *  with it, round the end. So the first letter is typed as many times as the steps from the chosen option to the one wanted. */
export function cycleTo(labels: readonly string[], from: number, at: number): string | null {
  const letter = (labels[at] ?? "").slice(0, 1).toLowerCase();
  if (letter === "") return null;
  let steps = 0;
  for (let i = 1; i <= labels.length; i += 1) {
    const j = (from + i) % labels.length;
    if ((labels[j] ?? "").toLowerCase().startsWith(letter)) steps += 1;
    if (j === at) return (labels[at] ?? "").slice(0, 1).repeat(steps);
  }
  return null;
}

/** The value of the first option after the chosen one, for a walk that only needs the choice to change. */
export async function nextValueOf(select: Locator): Promise<string> {
  const options = await optionsOf(select);
  const now = await select.inputValue();
  const at = options.findIndex(([v]) => v === now);
  const next = options[at + 1];
  if (next === undefined) throw new Error("the chosen option is the last one");
  return next[0];
}

/** The value of the first option whose value matches `like`. */
export async function firstValueLike(select: Locator, like: RegExp): Promise<string> {
  const found = (await optionsOf(select)).find(([v]) => like.test(v));
  if (found === undefined) throw new Error(`the select offers no option whose value matches ${String(like)}`);
  return found[0];
}
