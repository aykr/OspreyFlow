/**
 * The person page, a page of the GOV.UK tree (W2, 0.7.7; hand-off 014; the owner's "wire to a page" of 22 December 2026 for 0.7.6 item
 * S.3's read; *Bring into this case* kept by hand-off 018, D-436; the screen is `prototype_person_077.html`, "A person"):
 *
 *   GET  /cases/person?case=<case>&node=<record>                  `GET /v1/investigations/{case}/people/{node}`, once
 *   GET  /cases/person?case=<case>&node=<record>&bring=<other>    the form for bringing `other` into this case (below)
 *   POST /cases/person?case=<case>&node=<record>&bring=<other>    one `POST …/people/{other}/bring`, then a 303 back to the page
 *
 * Opened from a result of the case's search that is a person (`views/search.njk`: "Records of this person"). It draws the person's
 * records that are probably the same person, across every case the reader may open: what the records say, each record (where it came
 * from, how sure its match is, which case it is in), the cases it is in, and its other links. The words and the reading of the answer are
 * `views/personWords.ts`'s.
 *
 * It reads through the same door a script's call takes (`conduit.ts`), as the person. The Conduit authorises the read and reads the
 * records as the reader across the cases they may open (rules 3 and 4): the page filters nothing after the answer and counts nothing it
 * was not sent.
 *
 * **Bring into this case** (018; ADR-143 Amendment 14; `bring_into_case`): on a record that is not in this case, offered only to someone
 * the route would answer, as its own gates ask: the rights `submit_data` and `investigate` (`_DRAWS`, read from `GET /v1/me/rights`),
 * then Editor or Author of this case (`InvestigationEditorDep`, from the person's own case list). Those two reads are made only when a
 * record of another case is listed; they are the person's own. The form (a plain POST with the anti-forgery token) says, before anything
 * is sent, that this case's readers will see the copy; it takes which of the person's own sketches the copy goes on and its grade, as the
 * graph's *Add to a board* and a drawn item's grade do (`boardsFromGraph.ts`, `boardsDraw.ts`), from `GET /v1/me`, the case's boards and
 * `GET /v1/grading-scheme`. Its post sends one `POST …/bring` with `BringInput`'s fields alone (`anchor_id`: the record the page is open
 * on; `board_id`; `grading`), and is a 303 back to the page, which says what was done once (`req.session.personBroughtSaid`). Each refusal is
 * said in its own words (`BRING_WORDS.refusals`).
 *
 * What the page answers:
 *  - a `case`, a `node` or a `bring` missing (but `bring`), empty, repeated, a dot segment or holding a slash: the page of a path nothing
 *    serves, and nothing is asked; a `bring` naming no record of another case in the read: the same;
 *  - a 403 naming a right (`right_required`): which right, and to ask an administrator (REQ-044), a 403; a Viewer's 403 on Bring: the
 *    level needed;
 *  - the read's 404 (no level on the case, another unit's case, no such case, or a record this case does not let the reader see) and any
 *    other 403: the page of a path nothing serves, so a refusal says nothing of whether the case or the person exists;
 *  - a 401: to sign in again (a 401);
 *  - anything else, no answer, or an answer the page cannot read: could not be read just now (a 502), and nothing of the person; after a
 *    Bring sent, that it is not known whether the record was brought (a 502).
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import { SessionEnded, requestContext } from "./door.js";
import type { Call, Conduit, Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import type { PageModule } from "./pages.js";
import { boardRowsOf, boardsHref, meIdOf } from "./views/boardsWords.js";
import { caseGraphHref } from "./views/casesWords.js";
import { NOT_FOUND } from "./views/notFoundWords.js";
import {
  BRING_WORDS,
  GRADE_PARTS,
  PERSON_PATH,
  PERSON_WORDS,
  bringHref,
  bringRefusal,
  broughtIn,
  broughtOf,
  gradesOf,
  levelIn,
  mayBring,
  named,
  personHref,
  personView,
  readPersonPage,
} from "./views/personWords.js";
import type { ReadPage } from "./views/personWords.js";
import { levelRequired, rightRequired } from "./views/rightNeededWords.js";
import { refusalWords } from "./views/studioWords.js";

declare module "express-session" {
  interface SessionData {
    /** What a Bring did, said once on the person page it returns to (018): the page's address and the record brought. */
    personBroughtSaid?: { at: string; record: string };
  }
}

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

/** A value named once, as a plain value: not a dot segment, which the address's own parser would fold away, and holding no slash. */
const plain = (value: unknown): value is string => typeof value === "string" && value !== "" && value !== "." && value !== ".." && !value.includes("/");
const notFound = (res: Response): void => void res.status(404).render("error", { ...NOT_FOUND });

/** One call, its unreachability as `undefined`; a session the provider ended is thrown on, for the app's answer. */
async function ask(conduit: Conduit, call: Call): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

interface Ctx {
  req: Request;
  res: Response;
  caseId: string;
  nodeId: string;
  conduit: Conduit;
  draw: (status: number, title: string, view: unknown, extra?: Record<string, unknown>) => void;
  unreadable: (status?: number) => void;
}

/** The person read, answered: the read page, or `undefined` when the page has already answered (a refusal, a fault). */
async function readPerson(ctx: Ctx): Promise<ReadPage | undefined> {
  const W = PERSON_WORDS;
  // The one read of the person, as the person. No `strictness`: the case's own, as the route reads it.
  const reply = await ask(ctx.conduit, { path: v1("investigations", ctx.caseId, "people", ctx.nodeId) });
  if (reply === undefined) return void ctx.unreadable();
  if (reply.status === 401) return void ctx.draw(401, W.about, { kind: "ended", said: refusalWords(401, reply.json, "") });
  if (reply.status === 403) {
    const right = rightRequired(403, reply.json);
    if (right !== undefined) return void ctx.draw(403, W.rightTitle, { kind: "right", said: W.rightNeeded(right) });
    return void notFound(ctx.res);
  }
  if (reply.status === 404) return void notFound(ctx.res);
  const read = reply.status === 200 ? readPersonPage(reply.json) : undefined;
  if (read === undefined) return void ctx.unreadable();
  return read;
}

/** Whether the person may bring a record into this case, as the route's gates ask: `"may"`, what is wanting, or `undefined` (unread). */
async function bringGate(ctx: Ctx): Promise<ReturnType<typeof mayBring> | "ended"> {
  const [rights, list] = await Promise.all([ask(ctx.conduit, { path: v1("me", "rights") }), ask(ctx.conduit, { path: v1("investigations") })]);
  if (rights?.status === 401 || list?.status === 401) return "ended";
  if (rights?.status !== 200 || list?.status !== 200) return undefined;
  return mayBring(rights.json, levelIn(list.json, ctx.caseId));
}

async function personGet(ctx: Ctx): Promise<void> {
  const read = await readPerson(ctx);
  if (read === undefined) return;
  // 018: only where a record of another case is listed are the person's rights and level read, to offer Bring as the route would answer.
  const gate = read.records.some((r) => !r.in_this_case) ? await bringGate(ctx) : undefined;
  if (gate === "ended") return ctx.draw(401, PERSON_WORDS.about, { kind: "ended", said: refusalWords(401, undefined, "") });
  const view = personView(ctx.caseId, read, gate === "may");
  // What a Bring did, said once, on the page it returned to.
  const here = personHref(ctx.caseId, ctx.nodeId);
  const done = requestContext(ctx.req).pageState.get("personBroughtSaid");
  let banner: string | undefined;
  if (done !== undefined && done.at === here) {
    const record = read.records.find((r) => r.node_id === done.record);
    banner = BRING_WORDS.brought(record === undefined ? BRING_WORDS.theRecord : named(record.type, record.properties));
    requestContext(ctx.req).pageState.clear("personBroughtSaid");
  }
  ctx.draw(200, view.name, { kind: "person", ...view }, { whereHere: view.name, ...(banner ? { banner } : {}) });
}

interface Kept {
  board: string;
  grades: Record<string, string>;
}

/** A refusal on the Bring form's own page, with the case's frame (020: a failed form keeps the page it was on). */
function refusedHere(ctx: Ctx, status: number, said: string, todo: string, form?: string): void {
  ctx.draw(status, BRING_WORDS.refusedTitle, { kind: "refused", said, todo, back: personHref(ctx.caseId, ctx.nodeId), ...(form ? { form } : {}) }, { keepCaseBar: true });
}

/**
 * The Bring form for `recordId`, drawn from the person read `read` (made here when not given). `problems` are said in the error summary
 * and beside their fields, at `status` (a 422 for the form's own, the route's status for its refusal); none is a 200. A record not of
 * another case in the read is the page of a path nothing serves; one already brought (its copy among the case's records) is refused in
 * words, before anything is sent (020).
 */
async function bringForm(ctx: Ctx, recordId: string, kept: Kept, problems: { field: string; text: string }[], given?: ReadPage, status = 422): Promise<void> {
  const read = given ?? (await readPerson(ctx));
  if (read === undefined) return;
  const record = read.records.find((r) => r.node_id === recordId);
  if (record === undefined) return notFound(ctx.res);
  const W = BRING_WORDS;
  const name = named(record.type, record.properties);
  // 039 (e): in the route's own order (`bring_into_case`): its rights and the case's level first, then a record of this case,
  // then one brought already (its claim). Nothing is sent from the form's page.
  const gate = await bringGate(ctx);
  if (gate === "ended") return ctx.draw(401, PERSON_WORDS.about, { kind: "ended", said: refusalWords(401, undefined, "") });
  if (gate === undefined) return ctx.unreadable();
  if (gate !== "may") return refusedGate(ctx, gate);
  if (record.in_this_case) return refusedHere(ctx, 409, W.refusals["already_in_this_case"] as string, W.refusedNext);
  if (broughtIn(record)) return refusedHere(ctx, 409, W.alreadyBrought(name), W.refusedNext);
  const lead = read.records.find((r) => r.anchor) ?? (read.records[0] as ReadPage["records"][number]);
  const [me, boards, scheme] = await Promise.all([
    ask(ctx.conduit, { path: v1("me") }),
    ask(ctx.conduit, { path: v1("investigations", ctx.caseId, "boards") }),
    ask(ctx.conduit, { path: v1("grading-scheme") }),
  ]);
  if ([me, boards, scheme].some((r) => r?.status === 401)) return ctx.draw(401, PERSON_WORDS.about, { kind: "ended", said: refusalWords(401, undefined, "") });
  const id = me?.status === 200 ? meIdOf(me.json) : undefined;
  const rows = boards?.status === 200 ? boardRowsOf(ctx.caseId, boards.json) : undefined;
  const grades = scheme?.status === 200 ? gradesOf(scheme.json) : undefined;
  if (id === undefined || rows === undefined || grades === undefined) return ctx.unreadable();
  // The person's own sketches alone: only a board's creator adds to it (`own_board`), as the graph's chooser offers them.
  const own = rows.filter((b) => b.createdBy === id);
  const said = (field: string): string | undefined => problems.find((p) => p.field === field)?.text;
  const hrefOf = (field: string): string => (field === "board" ? "#bring-board" : "#bring-grade-source");
  const failed = problems.length > 0;
  ctx.draw(
    failed ? status : 200,
    failed ? `Error: ${W.title(name)}` : W.title(name),
    {
      kind: "bring",
      title: W.title(name),
      hint: W.hint(named(lead.type, lead.properties)),
      action: bringHref(ctx.caseId, ctx.nodeId, recordId),
      noSketch: own.length === 0 ? { text: W.noSketch, link: { text: W.makeSketch, href: boardsHref(ctx.caseId) } } : undefined,
      boards: own.map((b) => ({ value: b.id, text: b.name, checked: kept.board === b.id })),
      boardError: said("board"),
      scheme: grades.scheme,
      grades: {
        kind: "grades",
        legend: W.gradingLegend(grades.scheme),
        error: said("grade"),
        selects: GRADE_PARTS.map((part) => ({
          id: `bring-grade-${part}`,
          name: `grade.${part}`,
          label: W.gradeParts[part],
          options: [{ value: "", text: W.chooseGrade, selected: (kept.grades[part] ?? "") === "" }, ...grades[part].map((g) => ({ value: g, text: g, selected: kept.grades[part] === g }))],
        })),
      },
      errors: problems.map((p) => ({ text: p.text, href: hrefOf(p.field) })),
      back: personHref(ctx.caseId, ctx.nodeId),
    },
    // 020: the form, and its refusals, keep the case's frame.
    { keepCaseBar: true },
  );
}

/** The route's gate refused before anything else (a right, the level): said in its words, a 403. */
function refusedGate(ctx: Ctx, gate: { right: string } | { level: "viewer" | "editor" | "author" }): void {
  const W = BRING_WORDS;
  if ("right" in gate) return refusedHere(ctx, 403, W.rightNeeded(gate.right), PERSON_WORDS.rightNext);
  refusedHere(ctx, 403, W.levelNeeded(gate.level), W.levelNext(gate.level));
}

const field = (body: unknown, name: string): string => {
  const value = typeof body === "object" && body !== null ? (body as Record<string, unknown>)[name] : undefined;
  return typeof value === "string" ? value : "";
};

/** Which of the form's fields a refusal of the route belongs to: the sketch, the grade, or the form as a whole. */
function fieldOfRefusal(body: unknown): string {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const code = b["error"];
  if (code === "board_not_found" || code === "not_the_boards_creator") return "board";
  if (code === "grading_scheme" || (Array.isArray(b["detail"]) && bringRefusal(body) === BRING_WORDS.refusals["grading_scheme"])) return "grade";
  return "form";
}

async function bringPost(ctx: Ctx, recordId: string): Promise<void> {
  const W = BRING_WORDS;
  const { req, res } = ctx;
  // The person first (one read, as on the form): a record not in the read is a path nothing serves. Every other refusal is the
  // route's, in its own order (039 (b), (e)): its rights, the case's level, the sketch, the grade, a record of this case, one
  // brought already (024: its claim). The page sends the post and says what the route answers.
  const read = await readPerson(ctx);
  if (read === undefined) return;
  const record = read.records.find((r) => r.node_id === recordId);
  if (record === undefined) return notFound(res);
  const board = field(req.body, "board");
  const grades = Object.fromEntries(GRADE_PARTS.map((part) => [part, field(req.body, `grade.${part}`)]));
  const scheme = field(req.body, "scheme");
  const kept = { board, grades };
  const problems: { field: string; text: string }[] = [];
  if (board === "") problems.push({ field: "board", text: W.needsBoard });
  else if (!plain(board)) return notFound(res);
  if (GRADE_PARTS.some((part) => grades[part] === "") || scheme === "") problems.push({ field: "grade", text: W.needsGrade });
  if (problems.length > 0) return bringForm(ctx, recordId, kept, problems, read);

  // The one write: `BringInput`'s fields alone, as the person.
  const body = { anchor_id: ctx.nodeId, board_id: board, grading: { scheme, source: grades["source"], intelligence: grades["intelligence"], handling: grades["handling"] } };
  const reply = await ask(ctx.conduit, { method: "POST", path: v1("investigations", ctx.caseId, "people", recordId, "bring"), json: body });
  const back = personHref(ctx.caseId, ctx.nodeId);
  const unsure = (): void => ctx.draw(502, W.unsureTitle, { kind: "unsure", said: W.unsure, back }, { keepCaseBar: true });
  if (reply === undefined) return unsure();
  if (reply.status === 401) return ctx.draw(401, PERSON_WORDS.about, { kind: "ended", said: refusalWords(401, reply.json, "") });
  if (reply.status === 201) {
    if (!broughtOf(reply.json)) return unsure();
    requestContext(req).pageState.set("personBroughtSaid", { at: back, record: recordId });
    return void res.redirect(303, back);
  }
  if (reply.status === 403) {
    const right = rightRequired(403, reply.json);
    if (right !== undefined) return refusedGate(ctx, { right });
    const level = levelRequired(403, reply.json);
    if (level !== undefined) return refusedGate(ctx, { level: "editor" });
  }
  // No level, another unit's case, no case: the page of a path nothing serves (rule 3).
  if (reply.status === 404 && (reply.json as Record<string, unknown> | null)?.["error"] === "investigation_not_found") return notFound(res);
  if (reply.status >= 500) return unsure();
  const said = bringRefusal(reply.json) ?? (reply.status >= 400 && reply.status < 500 ? W.refusedOther : undefined);
  if (said === undefined) return unsure();
  // 020: a refusal of a field (the sketch, the grade): the form again, on its own page with its frame, said in its error summary and
  // beside the field. A refusal of the record itself (already in this case, no longer seen, the drawing's): said with the same frame,
  // with the way back to the form.
  const at = fieldOfRefusal(reply.json);
  if (at === "form") return refusedHere(ctx, reply.status, said, W.refusedNext, bringHref(ctx.caseId, ctx.nodeId, recordId));
  return bringForm(ctx, recordId, kept, [{ field: at, text: said }], read, reply.status);
}

/** One value of the query given at most once: `undefined` when absent, `null` when given but not a plain value. */
function once(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  return plain(value) ? value : null;
}

async function personHandler(req: Request, res: Response): Promise<void> {
  const caseId = req.query["case"];
  const nodeId = req.query["node"];
  const bring = once(req.query["bring"]);
  if (!plain(caseId) || !plain(nodeId) || bring === null) return notFound(res);
  if (req.method === "POST" && bring === undefined) return notFound(res);
  const W = PERSON_WORDS;
  const links = { caseHref: caseGraphHref(caseId), searchHref: `/cases/search?case=${encodeURIComponent(caseId)}` };
  const draw = (status: number, title: string, view: unknown, extra: Record<string, unknown> = {}): void =>
    void res.status(status).render("person", { title, page: "person", words: W, bringWords: BRING_WORDS, view, ...links, ...extra });
  const unreadable = (status = 502): void => draw(status, W.unreadableTitle, { kind: "unreadable" });

  const settings = req.app.locals["studio"] as Settings;
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) return unreadable(503);
  let conduit: Conduit | undefined;
  try {
    conduit = await door.conduit({ log: settings.log });
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: person: the person's access could not be prepared (502)");
    return unreadable();
  }
  // Signed in and a Conduit set: checked above, with nothing awaited since.
  if (conduit === undefined) return unreadable(503);
  const ctx: Ctx = { req, res, caseId, nodeId, conduit, draw, unreadable };
  if (bring === undefined) return personGet(ctx);
  if (req.method === "POST") return bringPost(ctx, bring);
  return bringForm(ctx, bring, { board: "", grades: {} }, []);
}

export const personPage: PageModule = {
  id: "person",
  path: PERSON_PATH,
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: (req, res, next) => {
    personHandler(req, res).catch(next);
  },
};
