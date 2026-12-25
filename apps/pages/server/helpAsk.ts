/**
 * Ask AI outside a case (adviser hand-off 053; `06_DECISIONS.md` ADR-098 Amendment 18, PROPOSED, D-218): Ask's start page scoped to the
 * help guides, where the frame's "Ask AI" goes on every page that is not a case's (`views/context-bar.njk`, `places.ts`).
 *
 *   GET  /help/ask   the start page: what it reads, that answers here are not kept, the question box and v9's three starter questions
 *                    (`?q=` puts a starter's words in the box; nothing is asked). It reads the person's rights once: without `ask_model`
 *                    it says the right and offers no box, as the Conduit would refuse it.
 *   POST /help/ask   one `POST /v1/help/questions` with `{question}` alone, under the Ask page's own deadline. The answer is drawn as this
 *                    response (200), with the box beneath for the next question; a refusal is said where the question was asked.
 *
 * **Nothing kept.** The answer is drawn once, in the post's own response, and kept nowhere: not in the session, not in a cookie, not in an
 * address; the Conduit keeps none either (`services/api/help_ask.py`). A later GET draws the start page alone. So there is no
 * conversation, follow-up, revision or "Wrong?" here: those are a case's (`ask.ts`).
 *
 * **No case.** The page names no case, reads none and sends none: the body is the question alone, which the route refuses anything else
 * beside (`extra="forbid"`). What a person may ask is the Conduit's to decide (`ask_model`); this page only says it.
 */
import type { Request, Response } from "express";

import { SessionEnded } from "../areas/shell/server/accessToken.js";
import { ask } from "./cases.js";
import { ConduitDeadline, ConduitUnreachable, conduitFor, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import type { PageModule } from "./pages.js";
import { ASK_DEADLINE_MS, ASK_MODEL, answersOf, conduitWords, needsRightWords, questionProblems, rightRequired } from "./views/askWords.js";
import type { Problem } from "./views/askWords.js";
import { turnOf } from "./views/askPanel.js";
import { HELP_ASK_PATH, HELP_ASK_WORDS } from "./views/helpAskWords.js";
import { refusalWords, rightName } from "./views/studioWords.js";

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

type Deadline = (ms: number) => AbortSignal;
const realDeadline: Deadline = (ms) => AbortSignal.timeout(ms);

/** The Model chip's one choice: help questions are answered on this service whatever is chosen (S.6), so none is offered. */
const MODEL_GROUPS = [{ label: HELP_ASK_WORDS.onService, items: [{ value: "local", text: HELP_ASK_WORDS.thisModel, hint: HELP_ASK_WORDS.stays, selected: true }] }];

interface Drawn {
  status?: number;
  typed?: string;
  problems?: Problem[];
  /** `askAnswer`'s parameters for the answer just given (`turnOf`), drawn once. */
  answer?: Record<string, unknown>;
  /** A refusal drawn in place of the box. */
  refusal?: { title: string; happened: string; todo?: string };
}

function draw(res: Response, drawn: Drawn): void {
  const { status = 200, typed = "", problems = [], answer, refusal } = drawn;
  res.status(status).render("help-ask", {
    title: refusal?.title ?? HELP_ASK_WORDS.title,
    page: "help-ask",
    words: HELP_ASK_WORDS,
    action: HELP_ASK_PATH,
    models: MODEL_GROUPS,
    typed,
    problems,
    beside: problems.find((p) => p.href !== undefined)?.text,
    answer,
    refusal,
    starters: answer === undefined && refusal === undefined ? HELP_ASK_WORDS.starterQuestions.map((s) => ({ ...s, href: `${HELP_ASK_PATH}?q=${encodeURIComponent(s.question)}` })) : [],
  });
}

const notAsked = (res: Response): void => draw(res, { status: 502, refusal: { title: HELP_ASK_WORDS.notAskedTitle, happened: HELP_ASK_WORDS.notAsked } });
const ended = (res: Response): void => draw(res, { status: 401, refusal: { title: HELP_ASK_WORDS.title, happened: refusalWords(401, undefined, "") } });
const needsRight = (res: Response, right: string): void => draw(res, { status: 403, refusal: { title: HELP_ASK_WORDS.rightTitle, ...needsRightWords(right, "ask") } });

async function conduitAs(req: Request): Promise<Conduit | undefined> {
  const settings = req.app.locals["studio"] as Settings;
  const auth = req.session.auth;
  if (!auth || !settings.forward) return undefined;
  try {
    return await conduitFor(settings.forward, auth, settings.log);
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: help ask: the person's access could not be prepared (502)");
    return undefined;
  }
}

/** Whether the rights read hold `ask_model`: `undefined` where they could not be read (the box is then offered, and the route decides). */
function holdsAsk(reply: Reply | undefined): boolean | undefined {
  if (reply?.status !== 200) return undefined;
  const rights = (reply.json as { rights?: unknown } | null)?.rights;
  return Array.isArray(rights) ? rights.includes(ASK_MODEL) : undefined;
}

async function helpAskGet(req: Request, res: Response): Promise<void> {
  const conduit = await conduitAs(req);
  if (conduit === undefined) return notAsked(res);
  const rights = await ask(conduit, { path: v1("me", "rights") });
  if (rights?.status === 401) return ended(res);
  if (holdsAsk(rights) === false) return needsRight(res, rightName(ASK_MODEL));
  // A starter's words in the box (v9's "Or ask how to use OspreyFlow"): only put there, never asked.
  const q = req.query["q"];
  const typed = typeof q === "string" && [...q].length <= 500 ? q : "";
  draw(res, { typed });
}

async function helpAskPost(req: Request, res: Response): Promise<void> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const question = typeof body["question"] === "string" ? body["question"] : "";
  const problems = questionProblems(question);
  if (problems.length > 0) return draw(res, { status: 422, typed: question, problems });
  const conduit = await conduitAs(req);
  if (conduit === undefined) return notAsked(res);
  const deadline = (req.app.locals["askDeadline"] as Deadline | undefined) ?? realDeadline;
  let reply: Reply;
  try {
    // The question alone: no case, scope, engine or conversation goes with it.
    reply = await conduit({ method: "POST", path: v1("help", "questions"), json: { question }, deadline: deadline(ASK_DEADLINE_MS) });
  } catch (error) {
    if (error instanceof ConduitDeadline) return draw(res, { status: 504, refusal: { title: HELP_ASK_WORDS.deadlineTitle, happened: HELP_ASK_WORDS.deadline } });
    if (error instanceof ConduitUnreachable) return notAsked(res);
    throw error;
  }
  if (reply.status === 200) {
    const [answer] = answersOf([reply.json]) ?? [];
    if (answer === undefined) return notAsked(res);
    // Drawn once, here, and kept nowhere: the box beneath is empty for the next question.
    return draw(res, { answer: turnOf(answer, 1, undefined).panel });
  }
  if (reply.status === 401) return ended(res);
  const right = reply.status === 403 ? rightRequired(reply.json) : undefined;
  if (right !== undefined) return needsRight(res, right);
  // AS-14's limit, the guides saying nothing, a planted instruction refused, the watch unavailable: said in the Conduit's own words.
  const said = conduitWords(reply.json);
  if (said !== undefined) return draw(res, { status: reply.status, typed: question, problems: [{ ...(reply.status === 429 ? { href: "#ask-question" } : {}), text: said }] });
  notAsked(res);
}

export const helpAsk: PageModule = {
  id: "help-ask",
  path: HELP_ASK_PATH,
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await helpAskPost(req, res);
    else await helpAskGet(req, res);
  },
};
