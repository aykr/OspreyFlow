/**
 * *Submit a direct link…*, under a found route on the graph's Analyse panel, How are these connected? (0.7.7 W7; hand-off 010, the
 * already-drawn control that goes with control 5; FC5; R96; C-0853; `02_GLASS_FRONTEND.md` "From an analysis"):
 *
 *   GET  /cases/graph?case=<id>&analyse=connected&source=<item>&target=<item>&steps=<n>&submit=1   the step: which of the person's own
 *        sketches, the kind of link (or *Same as*), the marking and the grade, under the found route
 *   POST /cases/graph?case=<id>   submit_link=1, source, target, steps, route, board, type, marking, grade.*, scheme   one
 *        `POST …/boards/{board}/analysis-links`
 *
 * The step is read as the person: their own sketches (`GET …/boards`, the ones they made: `GET /v1/me`), one of them for the case's link
 * types, markings and the deployment's grades (the same read a sketch's own drawing form uses), and `GET /v1/markings`. The post asks
 * the paths route again and sends *that* route's items and links (the shown route's check must match, as Add them to the case's does),
 * never ids from the form: the Conduit reads each again as the submitter and decides (rule 3). The two differences from the 0.7.6
 * drawing, which asks only the kind of link, are the spec's own (C-0853 Q3): the marking is at least the path's, and the grade is asked.
 *
 * Offered only to a person the route would answer: the rights `submit_data` and `work_boards`, at the case's Editor level. The route
 * decides all the same. What each answer is said as, every refusal in its own words, is `submitSaid`.
 */
import type { Call, Reply } from "./conduit.js";
import { v1 } from "./conduit.js";
import { ANALYSE_WORDS } from "./views/analyseWords.js";
import { BOARDS_WORDS, boardRowsOf, boardView, meIdOf } from "./views/boardsWords.js";
import { MARKINGS_PATH, markingChoicesOf } from "./views/markingChoiceWords.js";
import type { MarkingChoice } from "./views/markingChoiceWords.js";

/** The rights the analysis-links route asks (`_DRAWS`: `submit_data`, and `investigate`, read since S1 as its part `work_boards`, as the
 * live graph reads the board writes' rights). */
export const SUBMIT_RIGHTS = ["submit_data", "work_boards"] as const;

/** The step's form, drawn by `tree-govuk/analyse-panel.njk`. */
export interface SubmitForm {
  boards: { value: string; text: string; checked: boolean }[];
  types: { value: string; text: string; checked: boolean }[];
  choices: MarkingChoice[];
  /** The marking chosen before a refusal, where still offered. */
  marking: string | undefined;
  scheme: string;
  grades: { id: string; name: string; label: string; chosen: string; options: { value: string; text: string }[] }[];
}

export type SubmitStep = { form: SubmitForm } | { said: string } | "ended";

type Ask = (call: Call) => Promise<Reply | undefined>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The step: everything the form offers, read as the person; one part that cannot be read says so and offers no form (rule 2). */
export async function submitStep(ask: Ask, caseId: string, kept: Record<string, string> = {}): Promise<SubmitStep> {
  const unread = { said: ANALYSE_WORDS.submitUnread };
  const listed = await ask({ path: v1("investigations", caseId, "boards") });
  const me = await ask({ path: v1("me") });
  if (listed?.status === 401 || me?.status === 401) return "ended";
  const boards = listed?.status === 200 ? boardRowsOf(caseId, listed.json) : undefined;
  const mine = me?.status === 200 ? meIdOf(me.json) : undefined;
  if (boards === undefined || mine === undefined) return unread;
  const own = boards.filter((b) => b.createdBy === mine);
  const first = own[0];
  if (first === undefined) return { said: ANALYSE_WORDS.submitNoSketch };
  // The case's link types, the board's own markings and the deployment's grades are not one sketch's: one of the person's own gives them.
  const opened = await ask({ path: v1("investigations", caseId, "boards", first.id) });
  const offered = await ask({ path: MARKINGS_PATH });
  if (opened?.status === 401 || offered?.status === 401) return "ended";
  const view = opened?.status === 200 ? boardView(caseId, first.id, opened.json) : undefined;
  const marks = offered?.status === 200 ? markingChoicesOf(offered.json) : undefined;
  const draw = view?.draw;
  if (draw === undefined || draw.grades === undefined || marks === undefined) return unread;
  const grades = draw.grades;
  // 075 item 9: with no marking of the reader's among the sketch's the form would carry no marking field, and every press of Submit
  // would reach the 404 page; say so in words instead and draw no form.
  if (!marks.some((m) => draw.markings.includes(m.code))) return { said: ANALYSE_WORDS.submitNoMarking };
  return {
    form: {
      // What the person had chosen before a refusal is chosen again where it is still offered; otherwise the first of each.
      boards: own.map((b, at) => ({ value: b.id, text: b.name, checked: own.some((o) => o.id === kept["board"]) ? b.id === kept["board"] : at === 0 })),
      types: (() => {
        const all = [...draw.linkTypes.map((t) => ({ value: t, text: t })), { value: "SAME_AS", text: ANALYSE_WORDS.submitSameAs }];
        return all.map((t, at) => ({ ...t, checked: all.some((o) => o.value === kept["type"]) ? t.value === kept["type"] : at === 0 }));
      })(),
      choices: marks.filter((m) => draw.markings.includes(m.code)),
      marking: marks.some((m) => m.code === kept["marking"] && draw.markings.includes(m.code)) ? (kept["marking"] as string) : undefined,
      scheme: grades.scheme,
      grades: (["source", "intelligence", "handling"] as const).map((part) => ({
        id: `analyse-submit-grade-${part}`,
        name: `grade.${part}`,
        label: BOARDS_WORDS.gradeParts[part],
        options: [{ value: "", text: BOARDS_WORDS.chooseGrade }, ...grades[part].map((g) => ({ value: g, text: g }))],
        chosen: grades[part].includes(kept[`grade.${part}`] ?? "") ? (kept[`grade.${part}`] as string) : "",
      })),
    },
  };
}

/** What the page asked of the route: the body, from the form's named fields and the path the paths route found now. */
export function submitBody(form: Record<string, unknown>, path: { nodes: string[]; edges: string[] }): Record<string, unknown> | undefined {
  const text = (name: string): string => (typeof form[name] === "string" ? (form[name] as string) : "");
  const [type, marking, scheme] = [text("type"), text("marking"), text("scheme")];
  const grading = { scheme, source: text("grade.source"), intelligence: text("grade.intelligence"), handling: text("grade.handling") };
  if (type === "" || marking === "" || scheme === "" || grading.source === "" || grading.intelligence === "" || grading.handling === "") return undefined;
  return { source: text("source"), target: text("target"), type, marking, grading, path };
}

/** The route's answer, said: `{ says }` for the panel to say once, "ended" for a 401, "notFound" for the page of a path nothing serves. */
export function submitSaid(reply: Reply | undefined): { says: string; done: boolean } | "ended" | "notFound" {
  const no = (says: string): { says: string; done: false } => ({ says, done: false });
  if (reply === undefined) return no(ANALYSE_WORDS.submitFailed);
  const body = reply.json;
  const code = isObject(body) && typeof body["error"] === "string" ? body["error"] : undefined;
  if (reply.status === 401) return "ended";
  if (reply.status === 201) return isObject(body) && typeof body["item_id"] === "string" ? { says: ANALYSE_WORDS.submitted, done: true } : no(ANALYSE_WORDS.submitFailed);
  if (reply.status === 403) {
    const detail = isObject(body) && isObject(body["detail"]) ? body["detail"] : undefined;
    if (detail?.["error"] === "right_required" && typeof detail["right"] === "string" && /^[a-z_]+$/.test(detail["right"])) {
      // The words the sketches' own pages use for a missing right, then that nothing was submitted.
      return no(`${BOARDS_WORDS.needsRight(detail["right"])} Nothing was submitted.`);
    }
    return no(code === "not_the_boards_creator" ? ANALYSE_WORDS.submitNotYours : ANALYSE_WORDS.submitNeedsEditor);
  }
  if (reply.status === 404) {
    if (code === "board_not_found") return no(ANALYSE_WORDS.submitSketchGone);
    if (code === "item_not_found") return no(ANALYSE_WORDS.submitPathGone);
    return "notFound";
  }
  const said: Record<string, string> = {
    not_a_path: ANALYSE_WORDS.submitNotAPath,
    not_in_the_model: ANALYSE_WORDS.submitNotInModel,
    wrong_ends: ANALYSE_WORDS.submitWrongEnds,
    below_the_path: ANALYSE_WORDS.submitBelowPath,
  };
  if (code !== undefined && said[code] !== undefined) return no(said[code] as string);
  // The marking's and the grade's own refusals (above the ceiling, above the clearance, not in the scheme…): the sketches' own words.
  if (code !== undefined && BOARDS_WORDS.refusals[code] !== undefined) return no(`${BOARDS_WORDS.refusals[code] as string}. Nothing was submitted.`);
  return no(ANALYSE_WORDS.submitFailed);
}
