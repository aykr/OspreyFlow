/**
 * The marking drop-down every GOV.UK form that sets a marking draws (0.7.6 item UX18, M5; `06_DECISIONS.md` ADR-157 decision 7; M8
 * switches the other forms to it). Its choices are the Conduit's alone: `GET /v1/markings` (`markings_route`), the managed list's
 * markings that are not retired, at or below the person's own clearance, lowest first, each a code and a label. The form shows each
 * label and sends its code; it never works out what is offered itself, never falls back to the handling scheme's list, and invents no
 * marking. A body not of the route's shape is no view (rule 2): the form is not drawn and the page says the markings could not be read.
 *
 * How a form uses it (the document form, `server/document.ts`, is the first):
 *   1. read `MARKINGS_PATH` as the person, with the form's other reads;
 *   2. `markingChoicesOf(reply.json)`: `undefined` (or a reply not 200) is `MARKING_CHOICE_WORDS.unreadable` and no form; an empty list
 *      is the form's own words for "none you may use" (or `MARKING_CHOICE_WORDS.none`), and no form;
 *   3. draw `markingSelect` (`views/markingSelect.njk`) with the choices, the field's name and id, the code kept from a post, its hint
 *      and its error;
 *   4. say the Conduit's three refusals of the code (`not_a_marking`, `marking_retired`, `above_your_clearance`) with `markingRefusal`.
 *
 * v8 (the frozen prototype) draws a marking choice as a select labelled "Marking", lowest first, with no empty first choice, so the
 * lowest would show chosen. The drop-down puts an empty "Choose a marking" first, chosen until the person picks one, so no marking is
 * chosen for them (proposed, seat 5: v8's way eases under-marking and waits for the owner's word; `markingSelect.njk`).
 */
/** The route the choices are read from. */
export const MARKINGS_PATH = "/v1/markings";

/** One marking a person may choose: its code, what is sent and stored; its label, what is shown. */
export interface MarkingChoice {
  code: string;
  label: string;
}

export const MARKING_CHOICE_WORDS = {
  /** v8's label for a marking choice. */
  label: "Marking",
  unreadable: "The markings you may choose could not be read, so the form is not shown. Nothing has changed. Try again in a few minutes.",
  none: "None of this deployment's markings is one you may use.",
  notAMarking: "That marking is not one you can choose. Choose one from the list.",
  retired: "That marking is retired. Choose another marking.",
  aboveClearance: "You may not use that marking: choose one at or below your own clearance.",
} as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
/** As the list compares labels: case and spacing ignored (`markings.label_key`). */
const labelKey = (label: string): string => label.split(/\s+/).filter(Boolean).join(" ").toLowerCase();

/** `MarkingChoices`, read strictly: `{markings: [{code, label}]}`, each code and label words, no code or label twice. `undefined` for
 * any other body, never a guessed list. The order is the route's (lowest first) and is kept. */
export function markingChoicesOf(body: unknown): MarkingChoice[] | undefined {
  if (!isObject(body) || !Array.isArray(body["markings"])) return undefined;
  const choices: MarkingChoice[] = [];
  const codes = new Set<string>();
  const labels = new Set<string>();
  for (const entry of body["markings"] as unknown[]) {
    if (!isObject(entry) || !isWords(entry["code"]) || !isWords(entry["label"])) return undefined;
    const { code, label } = entry as { code: string; label: string };
    if (codes.has(code) || labels.has(labelKey(label))) return undefined;
    codes.add(code);
    labels.add(labelKey(label));
    choices.push({ code, label });
  }
  return choices;
}

/** The words for the Conduit's refusal of a chosen code (ADR-157 decision 7), from its status and body; `undefined` for any other answer.
 * Said in these words, not the route's, which name the code sent. */
export function markingRefusal(status: number, body: unknown): string | undefined {
  const error = isObject(body) ? body["error"] : undefined;
  if (status === 422 && error === "not_a_marking") return MARKING_CHOICE_WORDS.notAMarking;
  if (status === 422 && error === "marking_retired") return MARKING_CHOICE_WORDS.retired;
  if (status === 409 && error === "above_your_clearance") return MARKING_CHOICE_WORDS.aboveClearance;
  return undefined;
}
