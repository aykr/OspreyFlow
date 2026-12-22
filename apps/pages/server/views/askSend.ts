/**
 * Send to a dossier from Ask (0.7.6 item 3.10; the owner's ruling D-199; the frozen v9 prototype's `ask.html`: the drawing's drawbar
 * "Choose for a dossier", `selPanel()`, `dossModal()` and the `sendpick` handler). The chosen boxes of an answer's drawing are added to one
 * of the case's dossiers, or a new one, **as the person**, through the Conduit's own dossier routes and nothing else:
 *
 *   `GET  /v1/investigations/{id}/dossiers`                  the dossiers offered: the route's own list for this reader (rule 3: one they
 *                                                            may not read is not in it), less those closed (a closed dossier is read-only)
 *   `POST /v1/investigations/{id}/dossiers`                  "A new dossier": `hypothesis` alone ("New dossier from Ask AI", v9's title)
 *   `POST /v1/investigations/{id}/dossiers/{d}/items`        each chosen item: `node_id`, `side` ("for", as v9 adds them) and `comment`
 *
 * Each route asks `record_assessment` then `investigate`, then the case at Editor (`_CHANGE_DOSSIERS`, `InvestigationEditorDep`); the
 * item's route reads the item **as the person, in the store** (`GraphPort.get_node`, rule 3): one they may no longer see is the route's
 * `item_not_found`, and the dossier must be one they may read and still open. Each write is audited by the Conduit by id alone
 * (`dossier_start`, `dossier_item_add`: `dossier_id`, `node_id`), never by its words.
 *
 * **Whole answers and the drawing** (D-206, D-207; hand-off 044): "Select" on each of the reader's own answers with the selection bar's
 * "Send to a dossier", "Cite in a dossier" on the quiet line, and "Add this drawing to a dossier" each cite the answer itself through
 * `POST /v1/investigations/{id}/dossiers/{d}/answers` (`question_id`, `side`, `comment`), as the person: the route reads the answer as
 * them at the write (their own, only while they may still see everything it rests on: rule 3), the entry rests on the handlings of all
 * of it, and it is audited by id alone (`dossier_cite_answer`). The marking line says the highest classification of what is sent, each
 * citation's as the route read it for this reader (`classification`, D-207), and the floor only when nothing is cited.
 *
 * **No id is on the page** (rule 7): a box is its place in the answer (`d1` a cited Document, `g1` a graph fact, `s1` a record the search
 * found), as a marker and a revise source are; the server reads the conversation again and works out the ids (`boxesOf`). A graph fact's
 * box sends the items it names; its link is not sent, since the item route takes items alone.
 */
import { ASK_WORDS } from "./askWords.js";
import type { Answer } from "./askWords.js";

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

// ---------------------------------------------------------------------------------------------------- words (v9's, unless said)

export const SEND_WORDS = {
  // v9 `ask.html` line 617, the drawing's drawbar.
  choose: "Choose for a dossier",
  // v9 `selPanel()`, line 542.
  choosing: "Choosing for a dossier.",
  chooseHelp: "Choose the boxes you want.",
  nothingChosen: "Nothing chosen yet.",
  stop: "Stop choosing",
  send: "Send to a dossier",
  // v9's selection bar (`.selbar`, line 750): its Clear, and "<n> chosen" (`selPanel()`).
  clear: "Clear",
  chosenOne: "chosen",
  chosenMany: "chosen",
  // Proposed: the bar's region name (v9 names the answers' bar "Selected answers") and the toggles' words, so a state is never colour alone.
  barLabel: "Chosen for a dossier",
  on: "Chosen",
  off: "Not chosen",
  chooseFor: (question: string): string => `Choose for a dossier from the answer to “${question}”`,
  // v9 `sendpick`, line 880: the dialog's title and what is sent; "with a link back to it" is left out (proposed): the item route keeps no
  // link to the answer.
  title: "Send chosen items to a dossier",
  sentAs: "Sent as items cited from this answer.",
  // v9 `dossModal()`, line 838.
  newTitle: "New dossier from Ask AI",
  // Proposed: v9's note is `Cited from the Ask AI answer to "<question>"`; the question is left out, since a dossier is read by people
  // who may not read the conversation it came from.
  comment: "Cited from an Ask AI answer",
  // v9 `dossModal()` line 840 and `sendpick` line 880; the notification's heading line 746.
  sentHeading: "Sent to a dossier",
  sent: (title: string, n: number): string => `Sent to “${title}”: added ${n} item${n === 1 ? "" : "s"} cited from an Ask AI answer.`,
  open: "Open the dossier",
  // Proposed: a send with nothing chosen (scripts off: the bar is drawn whatever the count), in v9's words.
  chooseFirst: "Nothing chosen yet. Choose the boxes you want.",
  // Proposed, as the page's other writes say it.
  notSentTitle: "Your items may not have been sent to the dossier",
  notSent: "No answer came back from the server, so the items may or may not have been added to the dossier. Look at the case's dossiers before you try again.",
  toDossiers: "Go to the case's dossiers",
  cannotTitle: "You cannot send to a dossier in this case",
} as const;

// ---------------------------------------------------------------------------------------------------- the boxes an answer offers

/** A box's place in the answer: `d` a cited Document, `g` a graph fact, `s` a record the search found, then its position from 1. */
export const BOX_CODE = /^[dgs][1-9][0-9]{0,3}$/;
/** The most boxes one send names (proposed): more than any answer cites; past it the post is no page's. */
export const BOX_MOST = 200;

export interface SendBox {
  code: string;
  /** What the box says, as the drawing's Sources stage says it. */
  name: string;
  type: string;
  /** The items it stands for, as the route sent them to this reader: never on the page. */
  ids: string[];
  /** D-207: its citation's classification, as the route read it for this reader; `null` when it read none. */
  classification: string | null;
}

/** The boxes of an answer's drawing that stand for an item: its Documents, its graph facts and its records, each with the items the route
 * sent for it. A graph fact or a record that stands for no item is not a box to choose. A help guide's section is no item. */
export function boxesOf(answer: Answer): SendBox[] {
  const out: SendBox[] = [];
  answer.citations.forEach((c, i) => {
    out.push({ code: `d${i + 1}`, name: c.title?.trim() ? c.title : ASK_WORDS.untitled, type: "Document", ids: [c.document_id], classification: c.classification });
  });
  answer.graph_citations.forEach((g, i) => {
    if (g.node_ids.length > 0) out.push({ code: `g${i + 1}`, name: g.about === "" ? g.label : g.about, type: "Graph fact", ids: [...new Set(g.node_ids)], classification: g.classification });
  });
  answer.search_citations.forEach((s, i) => {
    if (s.node_ids.length > 0) out.push({ code: `s${i + 1}`, name: s.name, type: s.type, ids: [...new Set(s.node_ids)], classification: s.classification });
  });
  return out;
}

/** The boxes named, in the answer's order, or `undefined` when one is not a box of the answer. */
export function chosenOf(answer: Answer, codes: readonly string[]): SendBox[] | undefined {
  const all = boxesOf(answer);
  if (!codes.every((c) => all.some((b) => b.code === c))) return undefined;
  return all.filter((b) => codes.includes(b.code));
}

/** The items to add, each once, in the order chosen. */
export const itemsOfBoxes = (boxes: readonly SendBox[]): string[] => [...new Set(boxes.flatMap((b) => b.ids))];

/** A list of box codes from the address or a form: none, one, or many, each a box code, none twice, at most `BOX_MOST`; `undefined` for
 * anything else. */
export function boxCodes(value: unknown): string[] | undefined {
  const list = value === undefined ? [] : typeof value === "string" ? [value] : Array.isArray(value) ? (value as unknown[]) : undefined;
  if (list === undefined || list.length > BOX_MOST || !list.every((c) => typeof c === "string" && BOX_CODE.test(c))) return undefined;
  return new Set(list).size === list.length ? (list as string[]) : undefined;
}

/** The send's form as posted: exactly `action` `send`, `answer_id`, one or more `box` and `dossier` (a dossier's id, or `new`), each but
 * `box` once (and the anti-forgery token, checked before); `undefined` for anything else. Whether the ids are plain values is the page's. */
export function sendFields(posted: unknown): { answerId: string; boxes: string[]; dossier: string } | undefined {
  if (!isObject(posted)) return undefined;
  const { action, answer_id: answerId, box, dossier, ...rest } = posted;
  if (action !== "send" || typeof answerId !== "string" || typeof dossier !== "string" || Object.keys(rest).some((key) => key !== "_csrf")) return undefined;
  const boxes = boxCodes(box);
  if (boxes === undefined || boxes.length === 0) return undefined;
  return { answerId, boxes, dossier };
}

// ---------------------------------------------------------------------------------------------------- what is sent, by field name

/** What the send sends of each request model (`services/api/dossier_service.py`), and what it leaves out. */
export const SEND_SENT = {
  StartDossierBody: { sent: ["hypothesis"], left: ["question_id"] },
  AddItemBody: { sent: ["node_id", "side", "comment"], left: [] },
  CiteAnswerBody: { sent: ["question_id", "side", "comment"], left: [] },
} as const;

/** A dossier the reader may be offered: its id and hypothesis (its title), from the route's list. */
export interface Offered {
  id: string;
  hypothesis: string;
}

/** `DossierList` read strictly: the dossiers still open, in the order sent; `undefined` when it is not the route's. */
export function openDossiersOf(body: unknown): Offered[] | undefined {
  if (!isObject(body) || !Array.isArray(body["dossiers"])) return undefined;
  const out: Offered[] = [];
  for (const d of body["dossiers"] as unknown[]) {
    if (!isObject(d) || typeof d["id"] !== "string" || d["id"] === "" || typeof d["hypothesis"] !== "string" || typeof d["status"] !== "string") return undefined;
    if (d["status"] === "working") out.push({ id: d["id"], hypothesis: d["hypothesis"] });
  }
  return out;
}

/** A started dossier's id and hypothesis (`DossierView`), or `undefined`. */
export function startedOf(body: unknown): Offered | undefined {
  return isObject(body) && typeof body["id"] === "string" && body["id"] !== "" && typeof body["hypothesis"] === "string" ? { id: body["id"], hypothesis: body["hypothesis"] } : undefined;
}

// ---------------------------------------------------------------------------------------------------- whole answers and the drawing (D-206)

/** v9's words for sending whole answers (`ask.html`: Select line 598, the bar line 750, `sendAnswers()` lines 843 to 847, the quiet line's
 * "Cite in a dossier" line 607, the drawbar's "Add this drawing to a dossier" line 617 and its handler line 882), unless said. */
export const CITE_WORDS = {
  // v9's bar (line 750) and its region's name (line 670).
  barLabel: "Selected answers",
  selectedOne: "answer selected",
  selectedMany: "answers selected",
  send: "Send to a dossier",
  clear: "Clear",
  cite: "Cite in a dossier",
  drawing: "Add this drawing to a dossier",
  // Proposed: the drawbar's link named for a screen reader by its question, as "Choose for a dossier" is.
  drawingFor: (question: string): string => `Add the drawing of the answer to “${question}” to a dossier`,
  // `sendAnswers()` (line 844) and the drawing's dialog (line 882): their titles.
  title: "Send to a dossier",
  drawingTitle: "Add this drawing to a dossier",
  // Line 845, less "and how it was answered" (proposed: the dossier keeps the answer's words, its version and the names of its sources;
  // not the steps of how it was answered).
  sentAnswer: (version: number | null): string => `The answer${version === null ? "" : `, version ${version}`}, with the names of its sources.`,
  // Line 882, less "with its key (looked up, read from text) and a link back to this answer" (proposed: the dossier draws the drawing's
  // boxes as the names of the answer's sources, and keeps no link back: nobody but its asker may open the conversation).
  sentDrawing: (question: string): string => `The drawing of how “${question}” was answered: the answer, with the names of its sources.`,
  // Line 846 and line 882: what was done, said in the notification as v9's `dossModal()` says it (its first letter made small).
  citedOne: "cited an Ask AI answer",
  citedMany: (n: number): string => `cited ${n} Ask AI answers`,
  citedDrawing: "cited the drawing of an Ask AI answer",
  sent: (title: string, what: string): string => `Sent to “${title}”: ${what}.`,
  // `resOf()`'s `from` (line 842), the entry's comment: "with how it was answered" is left out, as above.
  commentAnswer: (version: number): string => `From Ask AI, version ${version}`,
  commentDrawing: "From Ask AI, the drawing of how it was answered",
  // Proposed: a send with nothing selected (scripts off: the bar is drawn whatever the count), as "Choose for a dossier" says it.
  selectFirst: "Nothing selected yet. Select the answers you want to send.",
} as const;

/** The most answers one send names (proposed): more than any conversation holds; past it the address or the post is no page's. */
export const ANSWER_MOST = 200;

/** A list of answers' ids from the address or a form: none, one or many, each a plain value, none twice, at most `ANSWER_MOST`; `undefined`
 * for anything else. Whether each is the reader's own, in the conversation shown, is the page's (it reads the conversation again). */
export function answerIds(value: unknown): string[] | undefined {
  const list = value === undefined ? [] : typeof value === "string" ? [value] : Array.isArray(value) ? (value as unknown[]) : undefined;
  if (list === undefined || list.length > ANSWER_MOST || !list.every((c) => typeof c === "string" && /^[A-Za-z0-9._:-]{1,64}$/.test(c))) return undefined;
  return new Set(list).size === list.length ? (list as string[]) : undefined;
}

export type CiteWhat = "answer" | "drawing";

/** The cite's form as posted: exactly `action` `cite`, one or more `answer_id`, `what` (`answer`, or `drawing` with one answer alone) and
 * `dossier` (a dossier's id, or `new`), each but `answer_id` once (and the anti-forgery token, checked before); `undefined` for anything
 * else. */
export function citeFields(posted: unknown): { answerIds: string[]; what: CiteWhat; dossier: string } | undefined {
  if (!isObject(posted)) return undefined;
  const { action, answer_id: answerId, what, dossier, ...rest } = posted;
  if (action !== "cite" || (what !== "answer" && what !== "drawing") || typeof dossier !== "string" || Object.keys(rest).some((key) => key !== "_csrf")) return undefined;
  const ids = answerIds(answerId);
  if (ids === undefined || ids.length === 0 || (what === "drawing" && ids.length !== 1)) return undefined;
  return { answerIds: ids, what, dossier };
}

/** D-207: the classifications of everything these answers cite, as the route read them for this reader (the marking line's, and the
 * strip's); none for what it read none of. */
export function citedMarkings(answers: readonly Answer[]): string[] {
  const out: string[] = [];
  for (const a of answers) {
    for (const c of [...a.citations, ...a.graph_citations, ...a.search_citations]) if (c.classification !== null && c.classification !== "") out.push(c.classification);
  }
  return out;
}

/** What each answer is said to send, on the send page and in its dialog. */
export function citedLines(answers: readonly Answer[], what: CiteWhat): { strong: string; text: string }[] {
  return answers.map((a) => ({ strong: a.question, text: what === "drawing" ? CITE_WORDS.sentDrawing(a.question) : CITE_WORDS.sentAnswer(a.version > 1 || a.revision_of !== null ? a.version : null) }));
}

/** What a send did, in v9's words. */
export const citedSaid = (n: number, what: CiteWhat): string => (what === "drawing" ? CITE_WORDS.citedDrawing : n === 1 ? CITE_WORDS.citedOne : CITE_WORDS.citedMany(n));
