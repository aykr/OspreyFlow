/**
 * A case's Ask & Chat, a page of the GOV.UK tree (slices GA1a and GA1b; ADR-152 decisions 1, 4, 5, 6, 7 and 12; ADR-135 Amendment 13
 * (a); FUNCTIONS row `ask-chat`, its first two parts; scenario AC):
 *
 *   GET  /cases/ask?case=<id>    the case's own conversation (`GET /v1/investigations/{id}/questions`), oldest first, as sent; then the
 *                                person's rights (`GET /v1/me/rights`) and their cases (`GET /v1/investigations`, for their level on
 *                                this one), each once: the question's form when they hold `ask_model` at Editor or Author; then, for
 *                                such a person, the case's engines (`GET .../models/engines`) once: while they say no AI model is ready
 *                                yet (`no_model_ready`, D-157), that plain sentence in place of the form, with nothing to pick
 *   POST /cases/ask?case=<id>    the question's form (slice GA1b), `action` `check` or `ask`: one call of the Conduit each, over the
 *                                whole case. *Check what will be read* is `POST .../questions/will-read`, which asks no model, and the
 *                                page again with what it would read; *Ask* is `POST .../questions`, waited for, then a `303` to the page
 *   POST /cases/ask?case=<id>    a proposal's review (slice GA1c), `action` `accept` or `reject`, with `candidate` (a hidden field) and
 *                                `answer` (its answer's position): one `POST .../questions/candidates/{id}/accept` or `/reject`, then a
 *                                `303` to `#answer-<n>`, said once from the session. A reader who holds `extract_files` at Editor or
 *                                Author is offered the two buttons on each pending proposal; accepted reads "accepted, inferred", never
 *                                confirmed (rule 5). Reviewed meanwhile (the route's 409) is said in words and the conversation read
 *                                again; the route's 403 is "You cannot review the model's proposals in this case"; its 404 (another
 *                                unit's candidate, or none) the page of a path nothing serves; no answer a 502 that says the review may
 *                                or may not have been made
 *
 * The address is the cases page's query form (`cases.ts`; the owner's ruling of 26 November 2026), not `/cases/{case_id}/ask`: a
 * page's path is a plain path and one page is one row in a tree (`pages.ts`, decision 6). The form has no address of its own: it posts
 * to the page's, so the case's id is on the page once, in the link back to the case (AC12).
 *
 * It reads and writes through the same door a script's call takes (`conduit.ts`), as the person, with their bearer and nothing of the
 * browser's. The Conduit authorises every call and chooses what the reader is shown (rules 3 and 4): an answer that read a Document they
 * may not see, or drawn from graph facts outside their view, is left out by the route without a word, as in the workspace (the owner's
 * question 2 (b)). This page filters nothing after the answer, counts nothing, and names no view. Whether the form is offered is words
 * only: the routes refuse a post all the same, in their order (the right, the case's gate and level, the body), and a refusal is said.
 *
 * **Asking** (the owner's answers of 26 November 2026 on GA1b: Editor; Q3 (a); the rest the brief's (a)). Each post sends exactly the
 * question and `read_from: "case"`, built here (`askBody`): never the form, its anti-forgery token or anything of the browser's. The ask
 * waits: its call has its own bound, the shared package's 16 minutes (`MODEL_DEADLINE_MS`), in place of the page service's upstream
 * setting, and is sent so that nothing of the page service's own cuts it sooner (`conduit.ts`, `Call.deadline`); the Conduit's own bounds
 * (120 seconds for a hosted engine, 900 for the deployment's own model) are inside it and are said in the Conduit's words. A test may set
 * `app.locals["askDeadline"]` to its own clock: the page asks it for the signal, with the same 16 minutes. One press is one post, and a
 * `303` means a reload of the result sends nothing; a second press while the first waits is the browser's own second request, which a
 * page with no script cannot stop, so the form says to press Ask once (the brief's (a): no one-time token).
 *
 * What it answers:
 *  - no `case`, or one that is not a plain value named once (`plain`, the cases page's own check), or a post that is not the question's
 *    form (another field, a field twice, another action): the 404 page of a path nothing serves, and nothing is asked;
 *  - the conversation's read refused (any 4xx but a 401: no level, another unit and no such case are the route's one 404): the same 404
 *    page, with none of the Conduit's words, and nothing more is asked; its 403 for want of the right to investigate names that right
 *    (0.7.5 slice A2, below);
 *  - a 401 from any call: the Studio's words, to sign in again;
 *  - the conversation failing, not answering, or answering what the page cannot draw from (the strict reader, `views/askWords.ts`):
 *    could not be read (a 502), never as an empty conversation (rule 2);
 *  - rights or cases that cannot be read: the conversation, no form, and why;
 *  - a question that is empty, spaces alone or over 2,000 characters: the page again (a 422) with the error summary and the words
 *    kept, and nothing sent;
 *  - a post refused for the right or the level (the routes' 403): "You cannot ask questions in this case" (a 403); for the case's gate
 *    (a 404): the 404 page; with the Conduit's own words (an engine refused or at its bound, material that may not leave, nothing to
 *    read): the page again with those words in the error summary, at the Conduit's status, the question kept; any other 4xx: the page
 *    again (a 422) in its own words, nothing sent to the model;
 *  - an ask not answered, or answered by a fault with no words: a 502 that says it may or may not have been asked and to look at the
 *    conversation first; its own bound reached: a 504 in the shared package's words, with the way to the conversation; a check not
 *    answered: a 502 saying nothing was sent to the model.
 *
 * **A saved view's own conversation** (slice GA1d) went with FC1 (the owner's R96; the conductor's ruling C-0154, Q1 (a)): nothing links to
 * it since the case's page lists no view, so `view` in the address, on a read or a post, is the page of a path nothing serves, and nothing
 * is asked. A stored view's conversation stays where it is, unread: the page never sends `view_id`.
 *
 * **An answer's actions** (slice GA1e; v0.6.0 #5 and ADR-145 Amendment 17 as the workspace built them). Under each answer of the case's own
 * conversation whose markers stand for any item, *Show all on graph* (to a reader holding `investigate` at Editor or Author), a form posting
 * to the page's own address with `answer_id` alone, the answer's own id. FC1 (C-0154, Q1 (a)) took *Save as a view* from under each answer:
 * it is offered on the cap's refusal page alone, the cap's held option (Q2), and posts as below:
 *
 *   POST /cases/ask?case=<id>    `action` `show`, `answer_id`: the conversation read again (`GET .../questions`, once), the answer found
 *                                in it and its items worked out by the shared package's `answerIds`, then one `POST .../working-set/
 *                                add-by-ids` of exactly those `node_ids` and `link_ids`, and a `303` to the live graph,
 *                                `/cases/graph?case=<id>&answer=<id>`, whose banner (held in the session, so a link cannot forge it) says
 *                                how many are on the graph and, when the route counts any it could not show, how many, never which. Past
 *                                the cap (the route's `409 limit_exceeded`): the cap's sentence, nothing added, and the way back (R146: no
 *                                saved views in 0.7.5, so no *Save as a view* and no *Save a smaller view…*). The route's 403
 *                                (a Viewer's) is said in the add-by-list page's words.
 *   `action` `save` (*Save as a view*) went with R146 (C-0154 Q2): a post of it is not one of this page's, and nothing is asked.
 *
 * **A marker chosen** (0.7.5 slice A3; REQ-004, REQ-025, REQ-028, REQ-032, REQ-070). Where *Show all on graph* is offered, each marker of
 * an answer (a graph fact, a record the search found) is a link:
 *
 *   GET  /cases/ask?case=<id>&answer=<id>&marker=<g1|s1…>   the page, with what that marker stands for drawn at its answer, what *Show on
 *                                the graph* would change, that button and *Close*; nothing is written. A marker not in the reader's
 *                                answer, standing for no item, in a saved view, for a reader not offered *Show all on graph*, or either
 *                                value named badly or alone: the page of a path nothing serves
 *   POST /cases/ask?case=<id>    `action` `show`, `answer_id`, `marker`: as *Show all on graph*, but with that marker's items alone, and
 *                                a `303` to the live graph with no answer named, whose message names the marker and how many were put
 *
 * **A refusal for want of a right** (0.7.5 slice A2; REQ-044): a 403 `right_required` from any of these calls is a 403 page naming the
 * right in words and saying to ask an administrator, never the page of a path nothing serves; the routes check the right before the case's
 * gate, so it reveals nothing of the case. Every other refusal is as above.
 *
 * No node's or link's id is ever on the page, so none can be forged into a write (rule 7). An answer not in this reader's conversation (one
 * the route leaves out for them included), one with no item, an id that is not a plain value named once, and a post naming a saved view (the
 * same actions inside a view are a later part) are the page of a path nothing serves, with nothing written. No answer from a write is a 502
 * that says it may or may not have been done and where to look first.
 *
 * It is the GOV.UK tree's alone for now, answers GET and POST alone, and has no script. Its id is the `ask-chat` row's, whose route stays
 * empty until the function is whole (the actions inside a saved view's conversation are a later part's).
 */
import type { Request, Response } from "express";

import { screenMarking } from "@ospreyflow/glass-shared";

import { ask, notFound, plain, refused } from "./cases.js";
import { ConduitDeadline, ConduitUnreachable, v1 } from "./conduit.js";
import { SessionEnded, requestContext } from "./door.js";
import type { Conduit, Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import type { PageModule } from "./pages.js";
import { ACTION_WORDS, ASK_DEADLINE_MS, ASK_FORM_WORDS, ASK_WORDS, MARKER_CODE, MARKER_WORDS, REVIEW_WORDS, RIGHT_WORDS, actionFields, answerNamed, answersOf, askBody, askFields, askView, conduitWords, entryOf, markerNamed, needsRightWords, notShownOf, offers, QUESTION_FIELD, questionProblems, reviewFields, reviseFields, rightRequired, willReadLines, WRONG_WORDS, wrongFields } from "./views/askWords.js";
import type { ActionKind, Answer, AskView, Chosen, Entry, Problem, RefusedFor } from "./views/askWords.js";
import { MAX_NOTE, REVISE_WORDS, modelRadios, reviseBase, reviseItems, reviseSections } from "./views/askRevise.js";
import type { ReviseView } from "./views/askRevise.js";
import { askGuideHref } from "./askSafeguards.js";
import { PANEL_WORDS, conversationsOf, modelGroups, olderLines, readGroups, turnOf } from "./views/askPanel.js";
import type { Conversation, Turn } from "./views/askPanel.js";
import { CITE_WORDS, SEND_WORDS, answerIds, boxCodes, boxesOf, chosenOf, citeFields, citedLines, citedMarkings, citedSaid, itemsOfBoxes, openDossiersOf, sendFields, startedOf } from "./views/askSend.js";
import type { CiteWhat, Offered, SendBox } from "./views/askSend.js";
import { capOf } from "./views/batchWords.js";
import { DOSSIERS_WORDS, dossierHref, dossiersHref, routeSentence } from "./views/dossiersWords.js";
import { caseGraphHref, caseHref } from "./views/casesWords.js";
import { refusalWords } from "./views/studioWords.js";

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

/** The ask's signal for a bound in milliseconds: the runtime's own timer, or a test's clock (`app.locals["askDeadline"]`). */
type Deadline = (ms: number) => AbortSignal;
const realDeadline: Deadline = (ms) => AbortSignal.timeout(ms);

/** Where the page is: the case (FC1: never a saved view's conversation). */
interface At {
  caseId: string;
  /** A marker chosen in an answer (slice A3): the answer's own id and the marker's place in it, from the address of a read alone. */
  marker?: { answerId: string; code: string };
  /** 0.7.6 P1 (item 3.2): the conversation shown (`&conversation=<id>`); none is the start page. */
  conversation?: string;
  /** 0.7.6 P1b (item 3.6): the revise form open under this answer (`&revise=<the answer's own id>`), with a source preselected as left out
   * (`&leave=<its place>`, from a flag line's "Leave it out and ask again"). */
  revise?: { answerId: string; leave?: string };
  /** 0.7.6 item 3.10: an answer's boxes being chosen for a dossier (`&choose=<the answer's own id>`), the boxes chosen (`&box=<its place>`,
   * each once) and whether the send itself is asked for (`&send=1`, the selection bar's Send to a dossier). */
  choose?: { answerId: string; boxes: string[]; send: boolean };
  /** D-206: the reader's own answers selected (`&selecting=1&select=<an answer's own id>`, each once), and whether the send is asked for
   * (`&send=1`, the answers' selection bar's Send to a dossier). */
  select?: { answerIds: string[]; send: boolean };
  /** D-206: one answer cited, or its drawing added, on its send page (`&cite=<the answer's own id>` or `&drawing=<...>`): the plain page of
   * the dialog "Cite in a dossier" and "Add this drawing to a dossier" open with scripts on. */
  cite?: { answerId: string; what: CiteWhat };
}

const askHrefOf = (caseId: string): string => `/cases/ask?case=${encodeURIComponent(caseId)}`;
const askHref = (at: At): string => askHrefOf(at.caseId);
/** A conversation's own page (0.7.6 P1): the page's address with the conversation's id, its first turn's (ADR-098 Amendment 11). */
const conversationHref = (caseId: string, conversation: string): string => `${askHrefOf(caseId)}&conversation=${encodeURIComponent(conversation)}`;
/** 0.7.6 item 3.10: choosing an answer's boxes for a dossier, with these chosen. */
const chooseHref = (caseId: string, conversation: string, answerId: string, boxes: readonly string[] = []): string =>
  `${conversationHref(caseId, conversation)}&choose=${encodeURIComponent(answerId)}${boxes.map((b) => `&box=${b}`).join("")}`;
/** D-206: one answer's send page, citing it or adding its drawing. */
const citeHref = (caseId: string, conversation: string, answerId: string, what: CiteWhat): string =>
  `${conversationHref(caseId, conversation)}&${what === "drawing" ? "drawing" : "cite"}=${encodeURIComponent(answerId)}`;
/** Where the page is drawn: the conversation's page, or the start page. */
const hereHref = (at: At): string => (at.conversation === undefined ? askHref(at) : conversationHref(at.caseId, at.conversation));

/** What the form is drawn with: offered, with what was typed, its problems and what a check said; or not offered, and why. */
type Offer =
  | { kind: "form"; typed: string; problems: Problem[]; beside: string | undefined; will: string[] | undefined }
  | { kind: "unread" }
  /** D-157 (ADR-135 Amendment 20): not offered, because no AI model is ready yet; said plainly, nothing to pick. */
  | { kind: "notReady" }
  /** Not offered, and what it needs (slice A2, REQ-044): the right, the level, or both. */
  | { kind: "none"; needs: string[] };

interface Over {
  status?: number;
  typed?: string;
  /** 0.7.6 P1: the chips as posted, kept with the words after a refusal. */
  chosen?: Chosen;
  problems?: Problem[];
  will?: string[];
  /** A problem with the whole page, said in the error summary with no field to link to (slice GA1c: reviewed meanwhile). */
  alert?: string;
  /** 0.7.6 P1b: the revise form as posted, kept with the words after a refusal. */
  revised?: { keep: string[]; engine?: string; note: string };
}

/** What a review did, said once on the conversation the reader is sent back to (the session's, never the address's: a link cannot
 * forge it; slice GA1c). */
type Reviewed = "accepted" | "rejected";

declare module "express-session" {
  interface SessionData {
    askReviewed?: { caseId: string; done: Reviewed };
    /** An answer's items put on the case's graph (slice GA1e), said once on the live graph's page (`liveGraph.ts`). */
    answerShown?: { caseId: string; says: string };
    /** 0.7.6 item 3.10: what a send to a dossier did, said once on the conversation it was sent from, with the way to the dossier. */
    askSent?: { caseId: string; says: string; href: string };
  }
}

interface Extra {
  offer?: Offer;
  ended?: string;
  /** Whether the review forms are drawn on a pending proposal (slice GA1c). */
  review?: boolean;
  /** The error summary's items: a form's problems, or a problem with the whole page. */
  summary?: Problem[];
  banner?: string;
  /** Whether *Show all on graph* is offered under an answer (slice GA1e). */
  actions?: { show: boolean };
  /** A marker chosen (slice A3): its answer's position and id, its place, its label and what it stands for. While it is open every form
   * posts to the page's own address without it (`formAction`), so any other action closes it (REQ-032). */
  marker?: { at: number; answerId: string; code: string; label: string; says: string };
  formAction?: string;
  /** "Back to the case": About this case unless said otherwise (the graph, on a refusal for want of a right). */
  caseHref?: string;
  /** 0.7.6 P1: the page drawn from F6's `askPanel` parts (`views/askPanel.ts`). */
  panel?: PanelView;
  /** 0.7.6 item 3.10: the boxes being chosen under an answer, and what a send did (v9's success notification). */
  choosing?: Choosing;
  sent?: { says: string; href: string };
  /** D-206: Select's form and the answers' selection bar, and the dialogs the page's Cite in a dossier and Add this drawing open. */
  selecting?: Selecting;
  dialogs?: CiteDialog[];
}

/** D-206: v9's Select on each of the reader's own answers (an `askAnswer` select, sent with a GET form drawn before the turns) and its
 * selection bar ("<n> answers selected", Send to a dossier, Clear). */
interface Selecting {
  hidden: { name: string; value: string }[];
  count: number;
  actions: { text: string; button: { form: string; name: string; value: string } }[];
  clearHref: string;
}

/** D-206: one answer's `sendToDossier` dialog (v9's `dossModal()`), opened by the quiet line's Cite in a dossier or Add this drawing. */
interface CiteDialog {
  id: string;
  title: string;
  /** Its plain page, the opener's address with scripts off. */
  href: string;
  hidden: { name: string; value: string }[];
  sent: { strong: string; text: string }[];
  marking: string;
  dossiers: { value: string; text: string }[];
}

/** v9's `selPanel()` in its choosing state, drawn by the server under the answer it is for: a GET form of `toggleButton`s (one a box), F8's
 * selection bar (Send to a dossier, Clear) and Stop choosing. */
interface Choosing {
  at: number;
  question: string;
  hidden: { name: string; value: string }[];
  boxes: { code: string; text: string; pressed: boolean }[];
  count: number;
  /** The bar's one action: Send to a dossier, the choosing form's submit with `send=1` (F8's `button` shape). */
  actions: { text: string; button: { form: string; name: string; value: string } }[];
  clearHref: string;
  stopHref: string;
}

/** What the redesigned page draws (0.7.6 P1): the start page or one conversation, the reader's conversations and others', and the
 * composer's chips and limit line. */
interface PanelView {
  start: boolean;
  /** The conversation shown, and whether it is the reader's own (only theirs takes a follow-up: v9's side note). */
  current?: { id: string; title: string; mine: boolean };
  yours: (Conversation & { href: string; current: boolean })[];
  others: (Conversation & { href: string; current: boolean })[];
  /** Each turn with its versions' own extras (0.7.6 P1b: a revision is a version of the answer revised, a tab beside it). */
  turns: { turn: Turn; parts: { at: number; entry: Entry; older: string[]; first: boolean; choose?: string; drawing?: { href: string; dialog: string } }[] }[];
  /** The revise form, drawn under the turn it is for. */
  revise?: ReviseView;
  /** The side column's groups, as the pack's sideNav takes them: the reader's conversations, then others' (only those it has). */
  side: { heading: string; items: { text: string; href: string; current: boolean; line: string }[] }[];
  chips: { model: unknown; reads: unknown };
  limit?: { used: number; of: number };
  newHref: string;
  /** The Ask safeguards guide (P2), with this case for its way back. */
  guideHref: string;
}

function render(res: Response, at: At, status: number, heading: string, view: AskView | { kind: string }, extra: Extra = {}): void {
  // A page with problems: its title says so first (the GOV.UK pattern).
  const failed = (extra.summary ?? []).length > 0;
  res.status(status).render("ask", {
    title: failed ? `${ASK_FORM_WORDS.errorPrefix} ${heading}` : heading,
    heading,
    page: "ask",
    words: ASK_WORDS,
    formWords: ASK_FORM_WORDS,
    reviewWords: REVIEW_WORDS,
    actionWords: ACTION_WORDS,
    markerWords: MARKER_WORDS,
    summary: [],
    caseHref: caseHref(at.caseId),
    askHref: askHref(at),
    hereHref: hereHref(at),
    panelWords: PANEL_WORDS,
    reviseWords: REVISE_WORDS,
    sendWords: SEND_WORDS,
    citeWords: CITE_WORDS,
    wrongWords: WRONG_WORDS,
    view,
    ...extra,
  });
}

const unreadable = (res: Response, at: At, status = 502): void => render(res, at, status, ASK_WORDS.title, { kind: "unreadable" });
const ended = (res: Response, at: At): void => render(res, at, 401, ASK_WORDS.title, { kind: "ended" }, { ended: refusalWords(401, undefined, "") });
const cannot = (res: Response, at: At): void => render(res, at, 403, ASK_FORM_WORDS.cannot, { kind: "cannot" });
const notAsked = (res: Response, at: At): void => render(res, at, 502, ASK_FORM_WORDS.notAskedTitle, { kind: "not-asked" });
const checkFailed = (res: Response, at: At): void => render(res, at, 502, ASK_FORM_WORDS.checkFailedTitle, { kind: "check-failed" });
const deadlineReached = (res: Response, at: At): void => render(res, at, 504, ASK_FORM_WORDS.deadlineTitle, { kind: "deadline" });
const cannotReview = (res: Response, at: At): void => render(res, at, 403, REVIEW_WORDS.cannot, { kind: "cannot-review" });
const notReviewed = (res: Response, at: At): void => render(res, at, 502, REVIEW_WORDS.notMadeTitle, { kind: "not-reviewed" });
const notMarked = (res: Response, at: At): void => render(res, at, 502, WRONG_WORDS.notMarkedTitle, { kind: "not-marked" });
// Slice GA1e: what an answer's two writes say when they are not done.
const liveHref = (caseId: string): string => `/cases/graph?case=${encodeURIComponent(caseId)}`;
const notAdded = (res: Response, at: At): void => render(res, at, 502, ACTION_WORDS.notAddedTitle, { kind: "not-added", toGraph: liveHref(at.caseId) } as { kind: string });
const cannotAdd = (res: Response, at: At): void => render(res, at, 403, ACTION_WORDS.cannotAddTitle, { kind: "cannot-add" });
// 0.7.6 item 3.10: what a send to a dossier says when it is not done.
const notSent = (res: Response, at: At): void => render(res, at, 502, SEND_WORDS.notSentTitle, { kind: "not-sent", toDossiers: dossiersHref(at.caseId) } as { kind: string });
const cannotSend = (res: Response, at: At): void => render(res, at, 403, SEND_WORDS.cannotTitle, { kind: "cannot-send", says: DOSSIERS_WORDS.cannotChange } as { kind: string });
/** A refusal for want of a right (slice A2; REQ-044): the right by its name and who gives it, never "Page not found". The routes check the
 * right before the case's gate, so this says nothing of whether the case exists. */
const needsRight = (res: Response, at: At, refused: RefusedFor, right: string): void =>
  // "Back to the case" opens the case's graph: About this case needs the right to investigate, often the one wanted here (the R54
  // fixes' review, N3).
  render(res, at, 403, RIGHT_WORDS[refused].title, { kind: "needs-right", ...needsRightWords(right, refused) } as { kind: string }, { caseHref: caseGraphHref(at.caseId) });
/** The right a reply's 403 names, in words, or `undefined`. */
const rightOf = (reply: Reply): string | undefined => (reply.status === 403 ? rightRequired(reply.json) : undefined);

/** The Conduit, asked as the person; `undefined` when the page has already answered that it cannot ask it. */
async function conduitAs(req: Request, fail: () => void): Promise<Conduit | undefined> {
  const settings = req.app.locals["studio"] as Settings;
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) {
    fail();
    return undefined;
  }
  try {
    return await door.conduit({ log: settings.log });
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: ask: the person's access could not be prepared (502)");
    fail();
    return undefined;
  }
}

/** D-157: whether the case's engines (`GET /v1/investigations/{id}/models/engines`) say no AI model is ready yet. A reply that is not the
 * route's is `false`: the form stays, as before. 0.7.6 P1: the same one read fills the composer's Model chip (item 3.1); no second read. */
async function noModelReady(conduit: Conduit, caseId: string): Promise<{ notReady: boolean; engines: unknown } | "ended"> {
  const read = await ask(conduit, { path: v1("investigations", caseId, "models", "engines") });
  if (read?.status === 401) return "ended";
  const ok = read?.status === 200 && typeof read.json === "object" && read.json !== null;
  return { notReady: ok && (read.json as { no_model_ready?: unknown }).no_model_ready === true, engines: ok ? read.json : undefined };
}

/** The page: the conversation (the case's gate) first; then the rights and the cases, each once, to know what to offer. */
async function drawPage(req: Request, res: Response, conduit: Conduit, at: At, over: Over = {}): Promise<void> {
  const { caseId } = at;
  const reply = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (reply === undefined) return unreadable(res, at);
  if (reply.status === 401) return ended(res, at);
  // Slice A2: a 403 for want of a right says the right; every other refusal is the page of a path nothing serves (rule 3).
  const readRight = rightOf(reply);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(reply)) return notFound(res);
  const view = reply.status === 200 ? askView(reply.json) : undefined;
  const answers = reply.status === 200 ? answersOf(reply.json) : undefined;
  if (view === undefined || answers === undefined) return unreadable(res, at);
  // 0.7.6 P1 (item 3.2): the conversations, worked out from this one read. A conversation not among them (another's the route does not
  // send this reader, or none) is the page of a path nothing serves, before anything more is read, as an answer not theirs is (rule 3).
  const conversations = conversationsOf(answers);
  if (at.conversation !== undefined && !conversations.some((c) => c.id === at.conversation)) return notFound(res);

  const rights = await ask(conduit, { path: v1("me", "rights") });
  if (rights?.status === 401) return ended(res, at);
  const cases = await ask(conduit, { path: v1("investigations") });
  if (cases?.status === 401) return ended(res, at);
  const offered = rights?.status === 200 && cases?.status === 200 ? offers(rights.json, cases.json, caseId) : undefined;
  const may = offered?.ask;
  const problems = over.problems ?? [];
  // A post's problems are said on the form: a reader who is offered none (the routes would refuse them) is told they cannot ask.
  if (problems.length > 0 && (may !== true || (at.revise !== undefined && offered?.revise !== true))) return cannot(res, at);
  // D-157: where the form would be offered, the case's engines say whether any model is ready yet; one not read leaves the form as it
  // was (the route still decides each question).
  const engines = may === true ? await noModelReady(conduit, caseId) : undefined;
  if (engines === "ended") return ended(res, at);
  const waiting = engines?.notReady === true;
  const offer: Offer =
    may === undefined
      ? { kind: "unread" }
      : may && waiting
        ? { kind: "notReady" }
        : may
        ? { kind: "form", typed: over.typed ?? "", problems, beside: problems.length > 0 && problems[0]?.href !== undefined ? problems[0].text : undefined, will: over.will }
        : { kind: "none", needs: offered?.askNeeds ?? [] };
  // What a review did, said once: taken from the session as the page is drawn (slice GA1c), on the page it was made on alone.
  const done = requestContext(req).pageState.get("askReviewed");
  let banner: string | undefined;
  if (req.method === "GET" && done !== undefined && done.caseId === caseId) {
    banner = REVIEW_WORDS[done.done];
    requestContext(req).pageState.clear("askReviewed");
  }
  const summary = over.alert !== undefined ? [{ text: over.alert }] : problems;
  // FC1 (C-0154, Q1 (a)) and R146: *Show all on graph* alone under an answer; no answer is saved as a view.
  const actions = offered !== undefined ? { show: offered.show } : undefined;
  // A marker chosen (slice A3), on a read alone: found in the conversation just read, by the answer's id and the marker's place. One not in
  // this reader's answer, standing for no item, or that this reader may not put on the graph (its link is not drawn for them) is not there.
  let marker: Extra["marker"];
  let shownAt: string | undefined = at.conversation;
  if (req.method === "GET" && at.marker !== undefined) {
    const found = markerNamed(reply.json, at.marker.answerId, at.marker.code);
    if (!found || actions?.show !== true) return notFound(res);
    marker = { at: found.at, answerId: at.marker.answerId, code: at.marker.code, label: found.label, says: found.says };
    // The marker's answer is drawn in its own conversation.
    const of = answers[found.at - 1];
    shownAt = of?.conversation_id ?? of?.id;
  }
  // 0.7.7 W3: *Wrong?* on the reader's own answers, where the route would take it, posted with the page's anti-forgery token.
  const csrf = res.locals["csrfToken"] as string | undefined;
  const wrong = offered?.wrong === true && csrf !== undefined ? { csrf } : undefined;
  const panel = panelOf(at, answers, conversations, shownAt, actions?.show === true, over, engines === undefined ? undefined : engines.engines, offered?.revise === true && offer.kind === "form", offered?.send === true, wrong);
  // 0.7.6 P1b: a revise form asked for where it is not offered (another's answer, no right, an answer not in this conversation) is the page of
  // a path nothing serves, as a marker is.
  if (at.revise !== undefined && panel.revise === undefined) return notFound(res);
  // 0.7.6 item 3.10: choosing an answer's boxes, offered only where the dossier writes are (`offers().send`) and for an answer of the conversation
  // shown that has a box; anything else, a box not the answer's included, is the page of a path nothing serves, as a marker is.
  let choosing: Choosing | undefined;
  let sentSummary: Problem[] = [];
  if (at.choose !== undefined) {
    let place = -1;
    answers.forEach((a, i) => {
      if (a.id === at.choose?.answerId) place = i;
    });
    const answer = answers[place];
    if (answer === undefined || offered?.send !== true || (answer.conversation_id ?? answer.id) !== at.conversation) return notFound(res);
    const chosen = chosenOf(answer, at.choose.boxes);
    if (chosen === undefined || boxesOf(answer).length === 0) return notFound(res);
    if (req.method === "GET" && at.choose.send && chosen.length > 0) return sendPage(res, conduit, at, answer, chosen);
    choosing = choosingOf(at, answer, place + 1, at.choose.boxes);
    // Send to a dossier with nothing chosen (scripts off: the bar is drawn whatever the count): said, and nothing is read.
    if (at.choose.send) sentSummary = [{ href: `#choose-${choosing.boxes[0]?.code ?? ""}`, text: SEND_WORDS.chooseFirst }];
  }
  // D-206: one answer's send page (Cite in a dossier, Add this drawing), and Select's send; only the reader's own answers in the conversation
  // shown, where the dossier writes are offered; anything else is the page of a path nothing serves.
  const own = (id: string): Answer | undefined => answers[placeOfOwn(answers, id, at.conversation)];
  if (at.cite !== undefined) {
    const answer = own(at.cite.answerId);
    if (answer === undefined || offered?.send !== true || (at.cite.what === "drawing" && answer.trace === null)) return notFound(res);
    return citePage(res, conduit, at, [answer], at.cite.what);
  }
  if (at.select !== undefined) {
    const chosen = at.select.answerIds.map(own);
    if (offered?.send !== true || chosen.some((a) => a === undefined)) return notFound(res);
    if (req.method === "GET" && at.select.send && chosen.length > 0) return citePage(res, conduit, at, chosen as Answer[], "answer");
    let first: number | undefined;
    for (const t of panel.turns) if (first === undefined && t.turn.panel["select"] !== undefined) first = t.turn.at;
    if (at.select.send) sentSummary = [{ href: `#${first === undefined ? "ask-panel" : `answer-${first}-select`}`, text: CITE_WORDS.selectFirst }];
  }
  // D-206: Select and its bar, and the dialogs, where the dossier writes are offered and nothing else is open under an answer.
  let selecting: Selecting | undefined;
  let dialogs: CiteDialog[] | undefined;
  const quiet = choosing === undefined && marker === undefined && panel.revise === undefined;
  if (quiet && offered?.send === true && at.conversation !== undefined && panel.turns.some((t) => t.turn.panel["select"] !== undefined)) {
    selecting = {
      hidden: [{ name: "case", value: caseId }, { name: "conversation", value: at.conversation }, { name: "selecting", value: "1" }],
      count: at.select?.answerIds.length ?? 0,
      actions: [{ text: CITE_WORDS.send, button: { form: "select-form", name: "send", value: "1" } }],
      clearHref: `${conversationHref(caseId, at.conversation)}#ask-panel`,
    };
    dialogs = await citeDialogs(res, conduit, at, answers, panel);
  } else {
    unselect(panel);
  }
  // What a send did (0.7.6 item 3.10), said once: taken from the session as the page is drawn, on its case alone.
  const sentDone = requestContext(req).pageState.get("askSent");
  let sent: Extra["sent"];
  if (req.method === "GET" && sentDone !== undefined && sentDone.caseId === caseId) {
    sent = { says: sentDone.says, href: sentDone.href };
    requestContext(req).pageState.clear("askSent");
  }
  const failed = sentSummary.length > 0;
  render(res, at, failed ? 422 : (over.status ?? 200), PANEL_WORDS.heading, view, { offer, review: offered?.review === true, summary: failed ? sentSummary : summary, banner, panel, ...(actions ? { actions } : {}), ...(marker ? { marker, formAction: conversationHref(at.caseId, shownAt ?? "") } : {}), ...(choosing ? { choosing } : {}), ...(sent ? { sent } : {}), ...(selecting ? { selecting } : {}), ...(dialogs && dialogs.length > 0 ? { dialogs } : {}) });
}

/** D-206: where the reader's own answer `id` is among those the route sent, in the conversation `conversation`; -1 when it is not there (another's,
 * another conversation's, or none). */
function placeOfOwn(answers: readonly Answer[], id: string, conversation: string | undefined): number {
  let place = -1;
  answers.forEach((a, i) => {
    if (a.id === id && a.author !== null && (a.conversation_id ?? a.id) === conversation) place = i;
  });
  return place;
}

/** D-206: a page drawn with something open under an answer (boxes being chosen, a marker, the revise form) draws no Select, no Cite in a
 * dossier and no Add this drawing: each would post or open beside it. */
function unselect(panel: PanelView): void {
  for (const t of panel.turns) {
    delete t.turn.panel["select"];
    for (const v of t.turn.panel["versions"] as Record<string, unknown>[]) {
      const acts = v["actions"] as Record<string, unknown> | undefined;
      if (acts !== undefined) {
        delete acts["cite"];
        delete acts["citeDialog"];
      }
    }
    for (const part of t.parts) delete part.drawing;
  }
}

/** D-206: each own answer's dialogs (Cite in a dossier; Add this drawing, for an answer with its drawing), F7's `sendToDossier` with the
 * route's own list of dossiers for this person (open ones) and the marking of what each cites as the route read it for them (D-207), by the
 * deployment's order (`GET /v1/handling-scheme`, as the strip reads it). With either read not answered as the route's, no dialog is drawn:
 * each opener is then the link to its plain page, which reads again and says why. */
async function citeDialogs(res: Response, conduit: Conduit, at: At, answers: Answer[], panel: PanelView): Promise<CiteDialog[]> {
  const conversation = at.conversation as string;
  const wanted: { id: string; answer: Answer; what: CiteWhat }[] = [];
  for (const t of panel.turns) {
    for (const v of t.turn.panel["versions"] as Record<string, unknown>[]) {
      const acts = v["actions"] as { citeDialog?: string } | undefined;
      const answer = acts?.citeDialog === undefined ? undefined : answers[Number(acts.citeDialog.replace("cite-", "")) - 1];
      if (acts?.citeDialog !== undefined && answer !== undefined) wanted.push({ id: acts.citeDialog, answer, what: "answer" });
    }
    for (const part of t.parts) {
      const answer = answers[part.at - 1];
      if (part.drawing !== undefined && answer !== undefined) wanted.push({ id: part.drawing.dialog, answer, what: "drawing" });
    }
  }
  if (wanted.length === 0) return [];
  const [list, scheme] = await Promise.all([ask(conduit, { path: v1("investigations", at.caseId, "dossiers") }), ask(conduit, { path: v1("handling-scheme") })]);
  const listed = list?.status === 200 ? openDossiersOf(list.json) : undefined;
  const order = scheme?.status === 200 ? (scheme.json as { classification?: unknown } | null)?.classification : undefined;
  if (listed === undefined || !Array.isArray(order) || !order.every((c) => typeof c === "string")) return [];
  const floor = (res.locals["frame"] as { markingFloor?: string | null } | undefined)?.markingFloor ?? null;
  return wanted.map(({ id, answer, what }) => ({
    id,
    title: what === "drawing" ? CITE_WORDS.drawingTitle : CITE_WORDS.title,
    href: citeHref(at.caseId, conversation, answer.id, what),
    hidden: [{ name: "action", value: "cite" }, { name: "what", value: what }, { name: "answer_id", value: answer.id }],
    sent: citedLines([answer], what),
    marking: screenMarking(citedMarkings([answer]), order as string[], floor),
    dossiers: listed.map((d) => ({ value: d.id, text: d.hypothesis })),
  }));
}

/** D-206: the send page of whole answers (v9's `dossModal()` from `sendAnswers()`, or the drawing's), F7's plain page: what is sent, which
 * dossier, the marking line (the highest of what the answers cite, as the route read it for this reader: D-207; the strip's rule, so the
 * floor when they cite nothing), Send and Cancel back to the conversation. */
async function citePage(res: Response, conduit: Conduit, at: At, chosen: Answer[], what: CiteWhat): Promise<void> {
  const listed = await dossiersOffered(res, conduit, at);
  if (listed === undefined) return;
  const conversation = at.conversation as string;
  render(res, at, 200, what === "drawing" ? CITE_WORDS.drawingTitle : CITE_WORDS.title, {
    kind: "send",
    // D-207: the classifications of what is sent, for the strip and the marking line (`frameMarking`).
    markings: citedMarkings(chosen),
    send: {
      title: what === "drawing" ? CITE_WORDS.drawingTitle : CITE_WORDS.title,
      action: conversationHref(at.caseId, conversation),
      hidden: [{ name: "action", value: "cite" }, { name: "what", value: what }, ...chosen.map((a) => ({ name: "answer_id", value: a.id }))],
      sent: citedLines(chosen, what),
      dossiers: listed.map((d) => ({ value: d.id, text: d.hypothesis })),
      back: `${conversationHref(at.caseId, conversation)}#ask-panel`,
    },
  } as { kind: string });
}

/** v9's `selPanel()` choosing, for the answer at `place`: each of its boxes a toggle (pressed when in the address), the count, and the ways
 * out. The form is a GET to the page's own path: it carries the case, the conversation and the answer, and the boxes chosen. */
function choosingOf(at: At, answer: Answer, place: number, pressed: readonly string[]): Choosing {
  const conversation = at.conversation as string;
  const boxes = boxesOf(answer).map((b) => ({ code: b.code, text: `${b.name} · ${b.type}`, pressed: pressed.includes(b.code) }));
  return {
    at: place,
    question: answer.question,
    hidden: [{ name: "case", value: at.caseId }, { name: "conversation", value: conversation }, { name: "choose", value: answer.id }],
    boxes,
    count: pressed.length,
    actions: [{ text: SEND_WORDS.send, button: { form: "choose-form", name: "send", value: "1" } }],
    clearHref: `${chooseHref(at.caseId, conversation, answer.id)}#choose`,
    stopHref: `${conversationHref(at.caseId, conversation)}#answer-${place}`,
  };
}

/** The send itself (0.7.6 item 3.10; v9's `dossModal()`), drawn as F7's plain page: what is sent, which dossier, the marking line, Send and
 * Cancel. The dossiers offered are the route's own list for this reader (`GET .../dossiers`, as the person: one they may not read is not in
 * it), less those closed; nothing else is read. */
async function sendPage(res: Response, conduit: Conduit, at: At, answer: Answer, chosen: SendBox[]): Promise<void> {
  const listed = await dossiersOffered(res, conduit, at);
  if (listed === undefined) return;
  const conversation = at.conversation as string;
  render(res, at, 200, SEND_WORDS.title, {
    kind: "send",
    // D-207: the chosen boxes' classifications, for the strip and the marking line (`frameMarking`).
    markings: chosen.flatMap((b) => (b.classification === null ? [] : [b.classification])),
    send: {
      title: SEND_WORDS.title,
      action: conversationHref(at.caseId, conversation),
      hidden: [{ name: "action", value: "send" }, { name: "answer_id", value: answer.id }, ...chosen.map((b) => ({ name: "box", value: b.code }))],
      sent: [...chosen.map((b) => ({ strong: b.name, text: b.type })), { text: SEND_WORDS.sentAs }],
      dossiers: listed.map((d) => ({ value: d.id, text: d.hypothesis })),
      back: `${chooseHref(at.caseId, conversation, answer.id, chosen.map((b) => b.code))}#choose`,
    },
  } as { kind: string });
}

/** The case's dossiers this person may add to: the route's list as the person, those still open. `undefined` once the page has answered a
 * refusal or a failure (the route's own right named; any other refusal the page of a path nothing serves). */
async function dossiersOffered(res: Response, conduit: Conduit, at: At): Promise<Offered[] | undefined> {
  const list = await ask(conduit, { path: v1("investigations", at.caseId, "dossiers") });
  if (list === undefined) return void unreadable(res, at);
  if (list.status === 401) return void ended(res, at);
  const right = rightOf(list);
  if (right !== undefined) return void needsRight(res, at, "send", right);
  if (refused(list)) return void notFound(res);
  const offered = list.status === 200 ? openDossiersOf(list.json) : undefined;
  if (offered === undefined) return void unreadable(res, at);
  return offered;
}

/** The page's view from the one read (0.7.6 P1): the start page, or the conversation `shownAt` with its turns, each as `askAnswer` draws it
 * and with what the page itself draws under it (its proposals, *Show all on graph*, what an older answer still says). Nothing is left out:
 * every answer sent is a turn of the conversation it names. */
function panelOf(at: At, answers: Answer[], conversations: Conversation[], shownAt: string | undefined, show: boolean, over: Over, engines: unknown, mayRevise: boolean, mayChoose: boolean, wrong?: { csrf: string }): PanelView {
  const { caseId } = at;
  const current = shownAt !== undefined && conversations.some((c) => c.id === shownAt) ? shownAt : undefined;
  const yours: PanelView["yours"] = [];
  const others: PanelView["others"] = [];
  for (const c of conversations) (c.mine ? yours : others).push({ ...c, href: conversationHref(caseId, c.id), current: c.id === current });
  const turns: PanelView["turns"] = [];
  let limit: PanelView["limit"];
  // 0.7.6 P1b: a revision is a version of the answer it revises (`revision_of`, the first version's id): one turn, its versions side by side.
  const groups = new Map<string, number>();
  const byId = new Map(answers.map((a) => [a.id, a]));
  let revising: { group: number; answer: Answer; version: number; items: ReturnType<typeof reviseItems> } | undefined;
  answers.forEach((answer, i) => {
    const marker = show ? (code: string): string => `${askHrefOf(caseId)}&answer=${encodeURIComponent(answer.id)}&marker=${code}#marker` : undefined;
    // Revise is the reader's own answer's, where the page offers it (`offers().revise`: the route's right and level).
    const base = mayRevise && answer.author !== null ? reviseBase(conversationHref(caseId, answer.conversation_id ?? answer.id), answer.id) : undefined;
    const turn = turnOf(answer, i + 1, marker, { base, from: answer.revision === null ? undefined : byId.get(answer.revision.revises) }, caseId);
    // D-206: Cite in a dossier on the quiet line of each of the reader's own answers, where the dossier writes are offered: its dialog with
    // scripts on, its send page with them off.
    const cites = mayChoose && answer.author !== null;
    if (cites) Object.assign((turn.panel["versions"] as Record<string, unknown>[])[0]?.["actions"] as Record<string, unknown>, { cite: citeHref(caseId, turn.conversation, answer.id, "answer"), citeDialog: `cite-${i + 1}` });
    // 0.7.7 W3 (the chat concept's 3.3 rule 4): *Wrong?* on each of the reader's own answers, or *Marked as wrong* with its *Undo*; a POST
    // to the conversation's own address with the answer's own id. Never on another's answer: the route would refuse it as none (N1).
    if (wrong !== undefined && answer.author !== null) {
      const marking = { action: conversationHref(caseId, turn.conversation), csrf: wrong.csrf, hidden: [{ name: "answer_id", value: answer.id }], marked: answer.marked_wrong };
      Object.assign((turn.panel["versions"] as Record<string, unknown>[])[0]?.["actions"] as Record<string, unknown>, { wrong: marking });
    }
    // The limit line (item 3.8): from the newest of the reader's own turns that kept its AS-14 count; otherwise none is drawn.
    if (turn.limit !== undefined) limit = turn.limit;
    if (turn.conversation !== current) return;
    const key = `${turn.conversation}:${answer.revision_of ?? answer.id}`;
    const held = groups.get(key);
    // 0.7.6 item 3.10: *Choose for a dossier*, where the dossier writes are offered, under an answer that has a box to choose, and not while
    // its boxes are being chosen.
    const chooses = mayChoose && at.choose?.answerId !== answer.id && boxesOf(answer).length > 0;
    const part = { at: i + 1, entry: entryOf(answer), older: olderLines(answer), first: held === undefined, ...(chooses ? { choose: `${chooseHref(caseId, turn.conversation, answer.id)}#choose` } : {}), ...(cites && answer.trace !== null ? { drawing: { href: citeHref(caseId, turn.conversation, answer.id, "drawing"), dialog: `drawing-${i + 1}` } } : {}) };
    let group = held;
    if (held === undefined) {
      group = turns.length;
      groups.set(key, group);
      turns.push({ turn, parts: [part] });
    } else {
      const into = turns[held] as PanelView["turns"][number];
      (into.turn.panel["versions"] as unknown[]).push((turn.panel["versions"] as unknown[])[0]);
      into.parts.push(part);
    }
    const into = turns[group as number] as PanelView["turns"][number];
    // D-206: Select on the turn, for its newest version (the one shown first), sent with the form before the turns.
    if (cites) into.turn.panel["select"] = { name: "select", value: answer.id, pressed: at.select?.answerIds.includes(answer.id) === true, form: "select-form" };
    if (base !== undefined && at.revise?.answerId === answer.id) revising = { group: into.turn.at, answer, version: into.parts.length, items: reviseItems(answer) };
  });
  const side: PanelView["side"] = [];
  if (yours.length > 0) side.push({ heading: PANEL_WORDS.yours, items: yours.map((c) => ({ text: c.title, href: c.href, current: c.current, line: c.line })) });
  if (others.length > 0) side.push({ heading: PANEL_WORDS.others, items: others.map((c) => ({ text: c.title, href: c.href, current: c.current, line: c.line })) });
  let title: PanelView["current"];
  for (const c of conversations) if (c.id === current) title = { id: c.id, title: c.title, mine: c.mine };
  return {
    start: current === undefined,
    ...(title !== undefined ? { current: title } : {}),
    yours,
    others,
    turns,
    side,
    chips: { model: modelGroups(engines, over.chosen?.engine), reads: readGroups(over.chosen?.readFrom) },
    ...(revising !== undefined ? { revise: reviseOf(revising, at, over, engines, limit) } : {}),
    ...(limit !== undefined ? { limit } : {}),
    newHref: askHrefOf(caseId),
    guideHref: askGuideHref(caseId),
  };
}

/** The revise form's view (0.7.6 P1b): v9's `revPanel()` from what the route takes, the sources as kept unless the reader's own post (kept with
 * the words after a refusal) or the flag line's address says otherwise. */
function reviseOf(r: { group: number; answer: Answer; version: number; items: ReturnType<typeof reviseItems> }, at: At, over: Over, engines: unknown, limit: PanelView["limit"]): ReviseView {
  const sections = reviseSections(r.items, over.revised?.keep, at.revise?.leave);
  const problem = over.problems?.[0];
  return {
    group: r.group,
    answerId: r.answer.id,
    version: r.version,
    action: hereHref(at),
    cancel: `${conversationHref(at.caseId, r.answer.conversation_id ?? r.answer.id)}#answer-${r.group}`,
    items: sections.sources,
    read: sections.read,
    model: modelRadios(engines, over.revised?.engine ?? r.answer.engine),
    note: over.revised?.note ?? "",
    ...(problem?.href === "#revise-note" ? { noteError: problem.text } : {}),
    used: limit === undefined ? REVISE_WORDS.usedNoCount : REVISE_WORDS.used(limit.used, limit.of),
  };
}

/** A review of one proposal (slice GA1c): one call, then a `303` back to its answer, by position (never an id). In a view, the view's
 * id is the call's query (slice GA1d). */
async function reviewPost(req: Request, res: Response, at: At, fields: { action: "accept" | "reject"; candidate: string; answer: number; conversation?: string }): Promise<void> {
  const conduit = await conduitAs(req, () => notReviewed(res, at));
  if (conduit === undefined) return;
  const reply = await ask(conduit, { method: "POST", path: v1("investigations", at.caseId, "questions", "candidates", fields.candidate, fields.action) });
  if (reply === undefined) return notReviewed(res, at);
  if (reply.status === 200) {
    requestContext(req).pageState.set("askReviewed", { caseId: at.caseId, done: fields.action === "accept" ? "accepted" : "rejected" });
    // 0.7.6 P1: back to the answer in its conversation's page.
    return void res.redirect(303, `${fields.conversation === undefined ? askHref(at) : conversationHref(at.caseId, fields.conversation)}#answer-${fields.answer}`);
  }
  if (reply.status === 401) return ended(res, at);
  const reviewRight = rightOf(reply);
  if (reviewRight !== undefined) return needsRight(res, at, "review", reviewRight);
  if (reply.status === 403) return cannotReview(res, at);
  // Another unit's candidate is the route's same 404 as a missing one, and the page's the same as a path nothing serves; so is a view the
  // reader may not see, and a view's proposal reviewed without that view named (slice GA1d).
  if (reply.status === 404) return notFound(res);
  // Reviewed meanwhile: said in the page's words, and the conversation read again to show its state now.
  const there: At = fields.conversation === undefined ? at : { ...at, conversation: fields.conversation };
  if (reply.status === 409) return drawPage(req, res, conduit, there, { status: 409, alert: REVIEW_WORDS.already });
  const words = conduitWords(reply.json);
  if (words !== undefined) return drawPage(req, res, conduit, there, { status: reply.status, alert: words });
  notReviewed(res, at);
}

/**
 * One of an answer's two actions (slice GA1e): the conversation read again, the answer found in it by its id and its items worked out by
 * the shared package, then one write, built here field by field. Never an id from the form but the answer's own.
 */
async function actionPost(req: Request, res: Response, at: At, fields: { action: ActionKind; answerId: string; name?: string; marker?: string; back?: "graph" }): Promise<void> {
  const failed = (): void => notAdded(res, at);
  const conduit = await conduitAs(req, failed);
  if (conduit === undefined) return;
  const { caseId } = at;
  const read = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (read === undefined) return unreadable(res, at);
  if (read.status === 401) return ended(res, at);
  const readRight = rightOf(read);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(read)) return notFound(res);
  const found = read.status === 200 ? answerNamed(read.json, fields.answerId) : undefined;
  if (found === undefined) return unreadable(res, at);
  // Not in this reader's conversation (one the route leaves out for them, another case's, none at all), or an answer with no item:
  // not there, and nothing is written.
  if (found === null || found.ids.nodeIds.length + found.ids.linkIds.length === 0) return notFound(res);
  // Slice A3: one marker's items alone, worked out from the same read; a marker not in the answer, or standing for no item, is not there.
  const chosen = fields.marker === undefined ? undefined : markerNamed(read.json, fields.answerId, fields.marker);
  if (fields.marker !== undefined && !chosen) return notFound(res);
  const { nodeIds, linkIds } = chosen ? chosen.ids : found.ids;

  {
    const reply = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "working-set", "add-by-ids"), json: { node_ids: nodeIds, link_ids: linkIds } });
    if (reply === undefined || reply.status >= 500) return notAdded(res, at);
    if (reply.status === 401) return ended(res, at);
    const notShown = reply.status === 200 ? notShownOf(reply.json) : undefined;
    if (notShown !== undefined) {
      const put = nodeIds.length + linkIds.length - notShown;
      // 0.7.6 item 3b.1: brought in beside the graph, back to the graph with Ask open; what was put is said, and nothing of what was not
      // (an item the reader cannot see is neither named nor counted there: rule 7).
      if (chosen && fields.back === "graph") {
        requestContext(req).pageState.set("answerShown", { caseId, says: MARKER_WORDS.put(chosen.link, put) });
        return void res.redirect(303, `${liveHref(caseId)}&ask=open`);
      }
      // REQ-025: a marker's message names the marker and what it stands for, then how many items were put on the graph.
      const said = chosen ? MARKER_WORDS.put(chosen.link, put) : ACTION_WORDS.put(put);
      requestContext(req).pageState.set("answerShown", { caseId, says: notShown === 0 ? said : `${said} ${ACTION_WORDS.notShown(notShown)}` });
      // A marker's items are not the answer's: the live graph's module selects an answer's items by `answer=`, so a marker's lands with
      // none named, and its message says what changed.
      return void res.redirect(303, chosen ? liveHref(caseId) : `${liveHref(caseId)}&answer=${encodeURIComponent(fields.answerId)}`);
    }
    if (reply.status === 200) return notAdded(res, at);
    // Past the working set's cap: nothing added, and the cap's sentence (R146: no view is offered to keep them).
    const cap = reply.status === 409 ? capOf(reply.json) : undefined;
    if (cap !== undefined) return render(res, at, 409, ACTION_WORDS.capTitle, { kind: "cap", says: cap } as { kind: string });
    const showRight = rightOf(reply);
    if (showRight !== undefined) return needsRight(res, at, "show", showRight);
    if (reply.status === 403) return cannotAdd(res, at);
    if (reply.status === 404) return notFound(res);
    return drawPage(req, res, conduit, at, { status: 422, alert: ACTION_WORDS.notAddedAsIs });
  }
}

/** AS-14's refusal (`PersonalLimitReached`, `services/api/personal_limits.py`): a 429 naming `personal_limit_reached`. */
const personalLimit = (reply: Reply): boolean =>
  reply.status === 429 && typeof reply.json === "object" && reply.json !== null && (reply.json as { error?: unknown }).error === "personal_limit_reached";

/** A post the Conduit refused, said as the page says it; `false` when it is a fault with no words, which the caller says. */
async function saidRefusal(res: Response, reply: Reply, at: At, again: (over: Over) => Promise<void>, typed: string): Promise<boolean> {
  if (reply.status === 401) ended(res, at);
  else if (rightOf(reply) !== undefined) needsRight(res, at, "ask", rightOf(reply) as string);
  else if (reply.status === 403) cannot(res, at);
  else if (reply.status === 404) notFound(res);
  // AS-14 (item 3.8): the personal limit's refusal is the question's own error, beside the field and in the summary; every other refusal
  // in the Conduit's words is the summary's, as before.
  else if (conduitWords(reply.json) !== undefined) await again({ status: reply.status, typed, problems: [{ ...(personalLimit(reply) ? { href: QUESTION_FIELD } : {}), text: conduitWords(reply.json) as string }] });
  else if (refused(reply)) await again({ status: 422, typed, problems: [{ text: ASK_FORM_WORDS.notAskedAsIs }] });
  else return false;
  return true;
}

/** Where the address says the page is: the case; `undefined` for an address that names it as anything but a plain value named once, and
 * for one naming a saved view (FC1, C-0154 Q1 (a): a view's conversation is no page's now), which is no page's. */
function atOf(req: Request): At | undefined {
  const wanted = req.query["case"];
  if (!plain(wanted)) return undefined;
  if (req.query["view"] !== undefined) return undefined;
  // Slice A3: a marker chosen, named by its answer and its place, both once. One without the other, or either named badly, is no page's.
  const answer = req.query["answer"];
  const marker = req.query["marker"];
  // 0.7.6 P1 (item 3.2): one conversation, named once by its id; with a marker, the marker's answer names its conversation.
  const conversation = req.query["conversation"];
  if (conversation !== undefined && (!plain(conversation) || answer !== undefined || marker !== undefined)) return undefined;
  // 0.7.6 P1b (item 3.6): the revise form, named by the answer's own id (once) in a conversation, and one source preselected (`leave`).
  const revise = req.query["revise"];
  const leave = req.query["leave"];
  // 0.7.6 item 3.10: an answer's boxes chosen for a dossier, named by the answer's own id (once) in a conversation, each box by its place
  // (once), and the send asked for by `send=1` alone; with nothing else of the page's.
  const choose = req.query["choose"];
  const box = req.query["box"];
  const send = req.query["send"];
  // D-206: Select's form (`selecting=1`, each `select` an answer's own id, once, and `send=1` from the bar), or one answer's send page
  // (`cite` or `drawing`, its own id, once); each in a conversation, with nothing else of the page's.
  const selecting = req.query["selecting"];
  const cite = req.query["cite"];
  const drawing = req.query["drawing"];
  if (selecting !== undefined || req.query["select"] !== undefined || cite !== undefined || drawing !== undefined) {
    if (conversation === undefined || choose !== undefined || box !== undefined || revise !== undefined || leave !== undefined) return undefined;
    if (selecting !== undefined) {
      const ids = answerIds(req.query["select"]);
      if (selecting !== "1" || ids === undefined || cite !== undefined || drawing !== undefined || (send !== undefined && send !== "1")) return undefined;
      return { caseId: wanted, conversation, select: { answerIds: ids, send: send === "1" } };
    }
    if (send !== undefined || req.query["select"] !== undefined || (cite !== undefined) === (drawing !== undefined)) return undefined;
    const named = cite ?? drawing;
    return plain(named) ? { caseId: wanted, conversation, cite: { answerId: named, what: cite !== undefined ? "answer" : "drawing" } } : undefined;
  }
  if (choose !== undefined || box !== undefined || send !== undefined) {
    const boxes = boxCodes(box);
    if (conversation === undefined || revise !== undefined || leave !== undefined || !plain(choose) || boxes === undefined || (send !== undefined && send !== "1")) return undefined;
    return { caseId: wanted, conversation, choose: { answerId: choose, boxes, send: send === "1" } };
  }
  if (revise !== undefined || leave !== undefined) {
    if (conversation === undefined || !plain(revise) || (leave !== undefined && (typeof leave !== "string" || !/^[ds][1-9][0-9]{0,3}$/.test(leave)))) return undefined;
    return { caseId: wanted, conversation, revise: { answerId: revise, ...(typeof leave === "string" ? { leave } : {}) } };
  }
  if (answer !== undefined || marker !== undefined) {
    if (!plain(answer) || typeof marker !== "string" || !MARKER_CODE.test(marker)) return undefined;
    return { caseId: wanted, marker: { answerId: answer, code: marker } };
  }
  return conversation === undefined ? { caseId: wanted } : { caseId: wanted, conversation };
}

async function askGet(req: Request, res: Response): Promise<void> {
  const at = atOf(req);
  if (at === undefined) return notFound(res);
  const conduit = await conduitAs(req, () => unreadable(res, at, 503));
  if (conduit === undefined) return;
  await drawPage(req, res, conduit, at);
}

async function askPost(req: Request, res: Response): Promise<void> {
  const at = atOf(req);
  if (at === undefined) return notFound(res);
  const revising = reviseFields(req.body);
  if (revising !== undefined) return plain(revising.answerId) && at.conversation !== undefined ? revisePost(req, res, at, revising) : notFound(res);
  // 0.7.6 item 3.10: the send to a dossier, from a conversation's page alone.
  const sending = sendFields(req.body);
  if (sending !== undefined) return plain(sending.answerId) && (sending.dossier === "new" || plain(sending.dossier)) && at.conversation !== undefined && at.choose === undefined ? sendPost(req, res, at, sending) : notFound(res);
  // D-206: whole answers, or the drawing, cited in a dossier, from a conversation's page alone.
  const citing = citeFields(req.body);
  if (citing !== undefined) return (citing.dossier === "new" || plain(citing.dossier)) && at.conversation !== undefined && at.choose === undefined && at.select === undefined && at.cite === undefined ? citePost(req, res, at, citing) : notFound(res);
  const reviewing = reviewFields(req.body);
  if (reviewing !== undefined) return plain(reviewing.candidate) && (reviewing.conversation === undefined || plain(reviewing.conversation)) ? reviewPost(req, res, at, reviewing) : notFound(res);
  // 0.7.7 W3: *Wrong?* or its *Undo*, from a conversation's page alone (the form posts to its address, with nothing else open).
  const marking = wrongFields(req.body);
  if (marking !== undefined) return plain(marking.answerId) && at.conversation !== undefined && at.choose === undefined && at.select === undefined && at.cite === undefined && at.revise === undefined ? wrongPost(req, res, at, marking) : notFound(res);
  // An answer's actions (slice GA1e).
  const acting = actionFields(req.body);
  if (acting !== undefined) return plain(acting.answerId) ? actionPost(req, res, at, acting) : notFound(res);
  const fields = askFields(req.body);
  // Not the question's form nor a review's: not there, and nothing is asked.
  if (fields === undefined) return notFound(res);
  const { question, action, back, chosen } = fields;
  if (chosen.conversation !== undefined && !plain(chosen.conversation)) return notFound(res);
  const conduit = await conduitAs(req, () => (action === "ask" ? notAsked(res, at) : checkFailed(res, at)));
  if (conduit === undefined) return;
  // A refusal draws the page again where the question was asked: the follow-up's conversation, else the start page.
  const where: At = chosen.conversation === undefined ? at : { caseId: at.caseId, conversation: chosen.conversation };
  const again = (over: Over): Promise<void> => drawPage(req, res, conduit, where, { ...over, chosen });

  // What was typed is wrong: the page again, the problem said against the field, and nothing sent.
  const problems = questionProblems(question);
  if (problems.length > 0) return again({ status: 422, typed: question, problems });

  const { caseId } = at;
  if (action === "check") {
    const reply = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "questions", "will-read"), json: askBody(question, back, chosen) });
    if (reply === undefined) return checkFailed(res, at);
    if (reply.status === 200) {
      const will = willReadLines(reply.json);
      if (will === undefined) return checkFailed(res, at);
      return again({ typed: question, will });
    }
    if (!(await saidRefusal(res, reply, at, again, question))) checkFailed(res, at);
    return;
  }

  const deadline = (req.app.locals["askDeadline"] as Deadline | undefined) ?? realDeadline;
  let reply: Reply;
  try {
    reply = await conduit({ method: "POST", path: v1("investigations", caseId, "questions"), json: askBody(question, back, chosen), deadline: deadline(ASK_DEADLINE_MS) });
  } catch (error) {
    if (error instanceof ConduitDeadline) return deadlineReached(res, at);
    if (error instanceof ConduitUnreachable) return notAsked(res, at);
    throw error;
  }
  // Asked: the conversation has it. Nothing is read back on the post; the page it returns to reads it.
  // Batch 8 (R50 B): asked beside the graph, the page it returns to is the graph, with Ask open there (the case's own conversation only).
  // PV-ASK: no `#graph-ask`: a page opened at a fragment runs no `autofocus`, and the question takes focus there (`graph-ask.njk`).
  // 0.7.6 P1: asked on this page, the page it returns to is the answer's conversation (its id is in the answer the route returned).
  if (reply.status === 200) return void res.redirect(303, back === "graph" ? `/cases/graph?case=${encodeURIComponent(caseId)}&ask=open` : askedHref(at, reply.json));
  if (!(await saidRefusal(res, reply, at, again, question))) notAsked(res, at);
}

/**
 * Revise, then ask again (0.7.6 P1b, item 3.6): the conversation read again, the answer found in it by its own id (the reader's own, else the
 * page of a path nothing serves), what the form left in worked out to the ids the route takes (`left_out`), then one
 * `POST .../questions/{id}/revise` with only the fields the route takes: `left_out`, `engine` (when it is not the one that answered) and `note`.
 * Nothing changed is said, and nothing is sent. The route refuses as it does for a question (the right, the level, the personal limit).
 */
async function revisePost(req: Request, res: Response, at: At, fields: { answerId: string; keep: string[]; engine?: string; note: string }): Promise<void> {
  const conduit = await conduitAs(req, () => notAsked(res, at));
  if (conduit === undefined) return;
  const { caseId } = at;
  const read = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (read === undefined) return unreadable(res, at);
  if (read.status === 401) return ended(res, at);
  const readRight = rightOf(read);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(read)) return notFound(res);
  const answers = read.status === 200 ? answersOf(read.json) : undefined;
  if (answers === undefined) return unreadable(res, at);
  let answer: Answer | undefined;
  for (const a of answers) if (a.id === fields.answerId) answer = a;
  // Not in this reader's conversation, not theirs, or not in the conversation the address names: not there, and nothing is sent.
  if (answer === undefined || answer.author === null || (answer.conversation_id ?? answer.id) !== at.conversation) return notFound(res);
  const items = reviseItems(answer);
  if (!fields.keep.every((k) => items.some((i) => i.key === k))) return notFound(res);
  const left: string[] = [];
  for (const i of items) if (!fields.keep.includes(i.key)) left.push(...i.ids);
  const note = fields.note.trim();
  const engine = fields.engine !== undefined && fields.engine !== answer.engine ? fields.engine : undefined;
  const again = (over: Over): Promise<void> => drawPage(req, res, conduit, at, { ...over, revised: { keep: fields.keep, ...(fields.engine !== undefined ? { engine: fields.engine } : {}), note: fields.note } });
  if ([...note].length > MAX_NOTE) return again({ status: 422, problems: [{ href: "#revise-note", text: REVISE_WORDS.noteTooLong }] });
  if (left.length === 0 && engine === undefined && note === "") return again({ status: 422, problems: [{ href: "#revise", text: REVISE_WORDS.nothing }] });
  const deadline = (req.app.locals["askDeadline"] as Deadline | undefined) ?? realDeadline;
  let reply: Reply;
  try {
    reply = await conduit({
      method: "POST",
      path: v1("investigations", caseId, "questions", answer.id, "revise"),
      json: { ...(left.length > 0 ? { left_out: left } : {}), ...(engine !== undefined ? { engine } : {}), ...(note !== "" ? { note } : {}) },
      deadline: deadline(ASK_DEADLINE_MS),
    });
  } catch (error) {
    if (error instanceof ConduitDeadline) return deadlineReached(res, at);
    if (error instanceof ConduitUnreachable) return notAsked(res, at);
    throw error;
  }
  if (reply.status === 200) return void res.redirect(303, askedHref(at, reply.json));
  if (!(await saidRefusal(res, reply, at, again, ""))) notAsked(res, at);
}

/**
 * *Wrong?* and its *Undo* (0.7.7 W3; 3.13, the chat concept's 3.3 rule 4): the conversation read again as the person, the answer found in it by
 * its own id among the reader's own (another's, another conversation's, or none is the page of a path nothing serves, and nothing is sent);
 * then one `POST .../questions/{id}/wrong` with `wrong` alone. Done, the conversation again at the answer, which says *Marked as wrong* and
 * offers *Undo* (or *Wrong?* again). The route refuses as it does: the right, named; the case or the question not there, one 404.
 */
async function wrongPost(req: Request, res: Response, at: At, fields: { answerId: string; wrong: boolean }): Promise<void> {
  const conduit = await conduitAs(req, () => notMarked(res, at));
  if (conduit === undefined) return;
  const { caseId } = at;
  const read = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (read === undefined) return unreadable(res, at);
  if (read.status === 401) return ended(res, at);
  const readRight = rightOf(read);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(read)) return notFound(res);
  const answers = read.status === 200 ? answersOf(read.json) : undefined;
  if (answers === undefined) return unreadable(res, at);
  const place = placeOfOwn(answers, fields.answerId, at.conversation);
  const answer = answers[place];
  if (answer === undefined) return notFound(res);
  // The turn the answer is drawn in (`panelOf`: a revision is a version of its first), to return to it.
  const root = answer.revision_of ?? answer.id;
  let turn = 0;
  answers.forEach((a, i) => {
    if (turn === 0 && (a.conversation_id ?? a.id) === at.conversation && (a.revision_of ?? a.id) === root) turn = i + 1;
  });
  const reply = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "questions", answer.id, "wrong"), json: { wrong: fields.wrong } });
  if (reply === undefined || reply.status >= 500) return notMarked(res, at);
  if (reply.status === 200) return void res.redirect(303, `${conversationHref(caseId, at.conversation as string)}#answer-${turn}`);
  if (reply.status === 401) return ended(res, at);
  const right = rightOf(reply);
  if (right !== undefined) return needsRight(res, at, "wrong", right);
  // The case, or the question, not there for this reader (the route's one 404 for each): the page of a path nothing serves.
  if (reply.status === 404) return notFound(res);
  return notMarked(res, at);
}

/** A dossier write the route did not do, said as the page says each: `true` when said, `false` for a fault with no words (the caller's). */
async function saidWriteRefusal(req: Request, res: Response, conduit: Conduit, at: At, reply: Reply): Promise<boolean> {
  if (reply.status === 401) ended(res, at);
  else if (rightOf(reply) !== undefined) needsRight(res, at, "send", rightOf(reply) as string);
  // Below the Editor's level: the dossiers page's own words.
  else if (reply.status === 403) cannotSend(res, at);
  // A case, a dossier or an item not there, or not this reader's (rule 3: the routes give one 404 for each): the page of a path nothing serves.
  else if (reply.status === 404) notFound(res);
  // The route's own sentence (a dossier closed meanwhile, say): the conversation again, with it.
  else if (routeSentence(reply.json) !== undefined) await drawPage(req, res, conduit, { caseId: at.caseId, ...(at.conversation !== undefined ? { conversation: at.conversation } : {}) }, { status: reply.status, alert: routeSentence(reply.json)?.detail as string });
  else return false;
  return true;
}

/**
 * Send to a dossier (0.7.6 item 3.10): the conversation read again as the person, the answer found in it by its own id (in the conversation
 * the address names, else the page of a path nothing serves) and the boxes worked out to the items the route sent this reader for them; then
 * the dossier: a new one (`POST .../dossiers`), or one the route's own list offers this person still open (any other is not there, and
 * nothing is written); then each item, once, by `POST .../dossiers/{d}/items` as the person. The Conduit decides each write (its right, the
 * case's level, the dossier's own gate, the item read as the person in the store) and audits it; the first it refuses is said, and none after
 * it is sent. Nothing of the browser's but the answer's id, the boxes' places and the dossier is used.
 */
async function sendPost(req: Request, res: Response, at: At, fields: { answerId: string; boxes: string[]; dossier: string }): Promise<void> {
  const conduit = await conduitAs(req, () => notSent(res, at));
  if (conduit === undefined) return;
  const { caseId } = at;
  const conversation = at.conversation as string;
  const read = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (read === undefined) return unreadable(res, at);
  if (read.status === 401) return ended(res, at);
  const readRight = rightOf(read);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(read)) return notFound(res);
  const answers = read.status === 200 ? answersOf(read.json) : undefined;
  if (answers === undefined) return unreadable(res, at);
  let place = -1;
  answers.forEach((a, i) => {
    if (a.id === fields.answerId) place = i;
  });
  const answer = answers[place];
  // Not in this reader's conversation (the route leaves out an answer citing anything they may not see), or not in the one the address names.
  if (answer === undefined || (answer.conversation_id ?? answer.id) !== conversation) return notFound(res);
  const chosen = chosenOf(answer, fields.boxes);
  if (chosen === undefined) return notFound(res);
  const items = itemsOfBoxes(chosen);

  let target: Offered | undefined;
  if (fields.dossier === "new") {
    const made = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "dossiers"), json: { hypothesis: SEND_WORDS.newTitle } });
    if (made === undefined || made.status >= 500) return notSent(res, at);
    if (made.status !== 201 && made.status !== 200) {
      if (!(await saidWriteRefusal(req, res, conduit, at, made))) notSent(res, at);
      return;
    }
    target = startedOf(made.json);
    if (target === undefined) return notSent(res, at);
  } else {
    // Only a dossier the route lists for this person, and still open, is written to: one not offered is not there (rule 3), and nothing
    // is written.
    const listed = await dossiersOffered(res, conduit, at);
    if (listed === undefined) return;
    for (const d of listed) if (d.id === fields.dossier) target = d;
    if (target === undefined) return notFound(res);
  }

  let added = 0;
  for (const node of items) {
    const reply = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "dossiers", target.id, "items"), json: { node_id: node, side: "for", comment: SEND_WORDS.comment } });
    if (reply === undefined || reply.status >= 500) return notSent(res, at);
    if (reply.status !== 201 && reply.status !== 200) {
      if (!(await saidWriteRefusal(req, res, conduit, at, reply))) notSent(res, at);
      return;
    }
    added += 1;
  }
  requestContext(req).pageState.set("askSent", { caseId, says: SEND_WORDS.sent(target.hypothesis, added), href: dossierHref(caseId, target.id) });
  res.redirect(303, `${conversationHref(caseId, conversation)}#answer-${place + 1}`);
}

/**
 * Whole answers, or an answer's drawing, cited in a dossier (D-206): the conversation read again as the person, each answer found in it by
 * its own id (the reader's own, in the conversation the address names, else the page of a path nothing serves); then the dossier, a new one
 * or one the route's own list offers this person still open (as `sendPost`); then one `POST .../dossiers/{d}/answers` an answer, as the
 * person, with `question_id`, `side` "for" and v9's `comment`. The route reads each answer as the person at the write (their own, only while
 * they may still see everything it rests on: rule 3) and audits it by id; the first it refuses is said, and none after it is sent.
 */
async function citePost(req: Request, res: Response, at: At, fields: { answerIds: string[]; what: CiteWhat; dossier: string }): Promise<void> {
  const conduit = await conduitAs(req, () => notSent(res, at));
  if (conduit === undefined) return;
  const { caseId } = at;
  const conversation = at.conversation as string;
  const read = await ask(conduit, { path: v1("investigations", caseId, "questions") });
  if (read === undefined) return unreadable(res, at);
  if (read.status === 401) return ended(res, at);
  const readRight = rightOf(read);
  if (readRight !== undefined) return needsRight(res, at, "read", readRight);
  if (refused(read)) return notFound(res);
  const answers = read.status === 200 ? answersOf(read.json) : undefined;
  if (answers === undefined) return unreadable(res, at);
  const chosen = fields.answerIds.map((id) => placeOfOwn(answers, id, conversation));
  if (chosen.some((i) => i < 0) || (fields.what === "drawing" && answers[chosen[0] as number]?.trace === null)) return notFound(res);

  let target: Offered | undefined;
  if (fields.dossier === "new") {
    const made = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "dossiers"), json: { hypothesis: SEND_WORDS.newTitle } });
    if (made === undefined || made.status >= 500) return notSent(res, at);
    if (made.status !== 201 && made.status !== 200) {
      if (!(await saidWriteRefusal(req, res, conduit, at, made))) notSent(res, at);
      return;
    }
    target = startedOf(made.json);
    if (target === undefined) return notSent(res, at);
  } else {
    const listed = await dossiersOffered(res, conduit, at);
    if (listed === undefined) return;
    for (const d of listed) if (d.id === fields.dossier) target = d;
    if (target === undefined) return notFound(res);
  }

  for (const i of chosen) {
    const answer = answers[i] as Answer;
    const comment = fields.what === "drawing" ? CITE_WORDS.commentDrawing : CITE_WORDS.commentAnswer(answer.version);
    const reply = await ask(conduit, { method: "POST", path: v1("investigations", caseId, "dossiers", target.id, "answers"), json: { question_id: answer.id, side: "for", comment } });
    if (reply === undefined || reply.status >= 500) return notSent(res, at);
    if (reply.status !== 201 && reply.status !== 200) {
      if (!(await saidWriteRefusal(req, res, conduit, at, reply))) notSent(res, at);
      return;
    }
  }
  requestContext(req).pageState.set("askSent", { caseId, says: CITE_WORDS.sent(target.hypothesis, citedSaid(chosen.length, fields.what)), href: dossierHref(caseId, target.id) });
  res.redirect(303, `${conversationHref(caseId, conversation)}#answer-${(chosen[0] as number) + 1}`);
}

/** The conversation an answer just given is a turn of: its page, or the start page when the answer does not name one. */
function askedHref(at: At, body: unknown): string {
  const named = typeof body === "object" && body !== null ? (body as { conversation_id?: unknown }).conversation_id : undefined;
  return plain(named) ? conversationHref(at.caseId, named) : askHref(at);
}

export const askPage: PageModule = {
  id: "ask-chat",
  path: "/cases/ask",
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await askPost(req, res);
    else await askGet(req, res);
  },
};
