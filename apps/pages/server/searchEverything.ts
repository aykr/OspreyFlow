/**
 * Search results' "Everything you can open" (W15, hand-off 024; 0.7.6 item S.1; scenario SP19 to SP25): the case search page's
 * `everything` scope, which needs no case. The second tab of a case's search and Home's search box open it:
 *
 *   GET /cases/search?scope=everything&q=<words>[&type=…][&strictness=strict|none][&page=][&case=<the case the tab came from>]
 *
 * One such request is **exactly one** `POST /v1/search` (`services/api/app.py`, `everything_search_route`), as the person, through the
 * shell's door (`requestContext`, ADR-163 step 2) and the same Conduit door a script's call takes (`conduit.ts`): the route reads the cases the person may open (`list_for`) and the records of those
 * cases' datasets as them, so nothing of a case they may not open is found, named or counted (rules 3 and 7). This page checks no right
 * of its own, filters nothing after the answer, and counts nothing (decision 5). The `case` is only In this case's way back: nothing is
 * asked of it.
 *
 * What the page answers:
 *  - no words given, a field given twice, a grouping that is none of the route's three, a `case` that is empty, a dot segment or holds
 *    a slash: the page of a path nothing serves, and nothing is asked (addresses nothing writes);
 *  - the route's 403 `right_required`: the right in words, and whom to ask (REQ-044), a 403;
 *  - the route's 422: what was refused, in the page's words, in the error summary linked to the frame's bar, which searches
 *    everything again on this page and says the refusal beside the words kept (a 422; hand-off 032); never as none found;
 *  - a 401: the Studio's words, to sign in again;
 *  - anything else, no answer, or an answer the strict reader cannot read (`views/everythingWords.ts`): could not be read (a 502).
 *
 * The words, the reader and the view are `views/everythingWords.ts`'s; the template is `views/search-everything.njk`.
 */
import type { Request, Response } from "express";

import { withParts } from "@ospreyflow/glass-shared";

import { SessionEnded, requestContext } from "./door.js";
import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import { refusalWords } from "./views/studioWords.js";
import { rightRequired } from "./views/searchWords.js";
import { EVERYTHING_WORDS, STRICTNESS, everythingBody, everythingForm, everythingRefusal, everythingView, readEverything } from "./views/everythingWords.js";
import type { EverythingChosen, EverythingForm, EverythingView, Strictness } from "./views/everythingWords.js";

/** A guide the help index found: what the page draws of it (as the case search draws them). */
interface HelpGuide {
  title: string;
  audience: string;
  summary: string;
  link: string;
}

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

const PERSON_PAGE = "/cases/person";

const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

/** One value of the query, given at most once: absent is `null`; given twice (or not as text) is `undefined`. */
function once(value: unknown): string | null | undefined {
  if (value === undefined) return null;
  return typeof value === "string" ? value : undefined;
}

/** What the address asks for, or `undefined` when it is not an address of this search. */
function chosenOf(query: Request["query"]): EverythingChosen | undefined {
  const q = once(query["q"]);
  const strictness = once(query["strictness"]);
  const page = once(query["page"]);
  const caseId = once(query["case"]);
  const type: unknown = query["type"] ?? [];
  const types: unknown[] = Array.isArray(type) ? (type as unknown[]) : [type];
  if (q === undefined || q === null || strictness === undefined || page === undefined || caseId === undefined) return undefined;
  if (strictness !== null && !STRICTNESS.some((known) => known === strictness)) return undefined;
  if (caseId !== null && (caseId === "" || caseId === "." || caseId === ".." || caseId.includes("/"))) return undefined;
  if (!types.every((each): each is string => typeof each === "string")) return undefined;
  return { q, types, strictness: (strictness ?? "balanced") as Strictness, page: page ?? "", caseId: caseId ?? undefined };
}

export async function everythingGet(req: Request, res: Response): Promise<void> {
  const chosen = chosenOf(req.query);
  if (chosen === undefined) return notFound(res);
  const form = everythingForm(chosen);
  const tabs = chosen.caseId === undefined ? undefined : { here: `/cases/search?${new URLSearchParams({ case: chosen.caseId, q: chosen.q }).toString()}` };
  const draw = (status: number, view: { kind: string; happened?: string; todo?: string; errors?: { text: string; href: string }[] } | EverythingView, shownForm: EverythingForm = form, extra: Record<string, unknown> = {}): void => {
    const title = view.kind === "refused" ? EVERYTHING_WORDS.errorTitle : EVERYTHING_WORDS.title;
    const find = res.app.locals["findHelp"] as ((words: string) => HelpGuide[]) | undefined;
    const helpGuides = view.kind === "results" && find ? find(chosen.q) : [];
    // Hand-off 032 (answer 7): on this page the frame's bar searches everything again (`views/frame-search.njk`'s `everythingBar`), its
    // words kept, a case it came from kept for the way back, and a refusal of the words said beside them.
    const hidden = [{ name: "scope", value: "everything" }, ...(chosen.caseId === undefined ? [] : [{ name: "case", value: chosen.caseId }])];
    const everythingBar = { ...EVERYTHING_WORDS.bar, hidden, q: chosen.q, error: extra["barError"] };
    res.status(status).render("search-everything", { title, page: "search", words: EVERYTHING_WORDS, view, form: shownForm, tabs, helpGuides, whereHere: EVERYTHING_WORDS.title, everythingBar, ...extra });
  };
  const unreadable = (status = 502): void => draw(status, { kind: "unreadable" });
  const settings = req.app.locals["studio"] as Settings;
  // ADR-163 step 2: the session and the person's Conduit client through the shell's door alone, as the case's search reaches them.
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) return unreadable(503);
  let reply: Reply;
  let rightsReply: Reply | undefined;
  try {
    const conduit = await door.conduit({ log: settings.log });
    // Signed in and a Conduit set: checked above, with nothing awaited since.
    if (conduit === undefined) return unreadable(503);
    // The one search of this request.
    reply = await conduit({ method: "POST", path: v1("search"), json: everythingBody(chosen) });
    // INT's read of W15 (low 3; R54): the reader's rights, so that no name or case is a link to a page that would refuse them. Asked only
    // for an answer that is drawn; a read that fails leaves the links as they are, as the frame's menu does.
    if (reply.status === 200) rightsReply = await conduit({ path: v1("me", "rights") }).catch((error: unknown) => {
      if (error instanceof SessionEnded) throw error;
      return undefined;
    });
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    if (!(error instanceof ConduitUnreachable)) settings.log("pages: search everything: the person's access could not be prepared (502)");
    return unreadable();
  }
  if (reply.status === 401) return draw(401, { kind: "ended" }, form, { ended: refusalWords(401, undefined, "") });
  // Hand-off 032 (answers 7 and 12): a refusal is the error summary, its line linked to the frame's bar, which says it beside the words.
  if (reply.status === 422) {
    const said = everythingRefusal(reply.json);
    return draw(422, { kind: "refused", errors: [{ text: said, href: "#" + EVERYTHING_WORDS.bar.id }] }, form, { barError: said });
  }
  const right = reply.status === 403 ? rightRequired(reply.json) : undefined;
  // INT's read of W15 (low 2): a reader the route has just refused is not offered the everything search again: the frame's own search of
  // their cases stands in the bar, as on Home for a reader without the right.
  if (right !== undefined) return draw(403, { kind: "needsRight", happened: EVERYTHING_WORDS.needsRight(right), todo: EVERYTHING_WORDS.askForRight(right) }, form, { everythingBar: undefined });
  const response = reply.status === 200 ? readEverything(reply.json) : undefined;
  if (response === undefined) return unreadable();
  const pagePaths = req.app.locals["pagePaths"] as ReadonlySet<string> | undefined;
  const personPage = pagePaths?.has(PERSON_PAGE) ? PERSON_PAGE : undefined;
  const held = rightsReply?.status === 200 ? (rightsReply.json as { rights?: unknown } | null)?.rights : undefined;
  const mayGraph = !Array.isArray(held) || !held.every((r) => typeof r === "string") || withParts(held as string[]).includes("work_graph");
  draw(200, everythingView(chosen, response, personPage, mayGraph), everythingForm(chosen, response));
}
