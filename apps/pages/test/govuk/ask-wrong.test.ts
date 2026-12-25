/**
 * "Wrong?" on the reader's own answer (0.7.7 W3, the adviser's 012; 3.13, the chat concept's 3.3 rule 4; the frozen v9 prototype's `ask.html`,
 * `turnHtml()`): each of the reader's own answers offers *Wrong?* in its quiet line, a plain form drawn by the library's `askAnswer` that posts to
 * the page and so to `POST .../questions/{id}/wrong` as the person, with `wrong` alone. A marked answer says *Marked as wrong*, the line on who
 * sees the marks, and *Undo*, which posts `wrong` false. The fixture (`askConduit.ts`) refuses a mark as `mark_answer_wrong_route` does, in its
 * order (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Wrong? offered on another person's answer, or to a reader the route would refuse (no `ask_model`, no `investigate`)        -> WR1
 *  - Wrong? not offered to a reader the route would answer (a Viewer of the case with both rights)                            -> WR1
 *  - the form not a plain POST with the anti-forgery token and the answer's own id (so not usable by keyboard with scripts off) -> WR1
 *  - the post sending anything but `wrong`, or as someone else, or not landing back on the answer                             -> WR2
 *  - the mark not drawn as Marked as wrong with its line and Undo, or Undo not taking it back                                 -> WR2
 *  - a post that is not the form's (a field it does not draw, no token, another's answer) sending anything                    -> WR3
 *  - a refusal of the route (the right, the question gone, no answer, a fault) not said in its own words                     -> WR4
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { askConduit, askWorld } from "./askConduit.js";
import type { Answer, AskConduit, AskConduitOptions } from "./askConduit.js";

const WORLD = askWorld();
const CASE = WORLD.case_id;
const START = `/cases/ask?case=${CASE}`;
const conversationPage = (id: string): string => `${START}&conversation=${id}`;
/** The second answer: the reader's own, its own conversation, drawn as the turn `answer-2`. */
const ANSWER = "q-documents";

const conduits: AskConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface Signed {
  app: Express;
  conduit: AskConduit;
  cookie: string;
  csrf: string;
}

async function signedIn(as = "senior", options: Partial<Omit<AskConduitOptions, "readers">> = {}): Promise<Signed> {
  const token = bearer();
  const conduit = await askConduit({ ...options, readers: [{ token, key: as }] });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}
const getAs = (w: Signed, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const postAs = (w: Signed, path: string, form: Record<string, string | string[]>, token: string | null = w.csrf) =>
  request(w.app).post(path).set("Cookie", w.cookie).type("form").send({ ...(token === null ? {} : { _csrf: token }), ...form });
const unescape = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
const mainText = (html: string): string => unescape(textOf(mainOf(html))).replace(/\s+/g, " ");
const wrongPosts = (w: Signed) => w.conduit.calls.filter((c) => c.method === "POST" && /\/wrong$/.test(c.url));
/** Every *Wrong?* and *Undo* form on the page. */
const markForms = (html: string): string[] => [...mainOf(html).matchAll(/<form method="post" action="[^"]*" id="[^"]*-(?:wrong|undo)"[\s\S]*?<\/form>/g)].map((m) => m[0]);
const WRONG_LINE = "Marked as wrong. Your administrator sees how many answers each model had marked, never your name.";

/** The senior reader's answers, changed. */
function sent(change: (answers: Answer[]) => void = () => undefined): Answer[] {
  const answers = askWorld().sent.senior;
  change(answers);
  return answers;
}

describe('"Wrong?" on the reader\'s own answer (0.7.7 W3)', () => {
  it("WR1: Wrong? is offered on the reader's own answer, to a reader the route answers, as a plain form; on no one else's", async () => {
    const w = await signedIn("senior");
    const page = await getAs(w, conversationPage(ANSWER));
    expect(page.status).toBe(200);
    const forms = markForms(page.text);
    expect(forms).toHaveLength(1);
    const form = forms[0] as string;
    // A plain POST to the conversation's own address: the token, the answer's own id, `wrong` true and one submit button. No script needed.
    expect(form).toContain(`action="${START}&amp;conversation=${ANSWER}" id="answer-2-v1-wrong"`);
    expect(form).toContain(`<input type="hidden" name="_csrf" value="${w.csrf}">`);
    expect(form).toContain(`<input type="hidden" name="answer_id" value="${ANSWER}">`);
    expect(form).toContain('<input type="hidden" name="wrong" value="true">');
    expect(form).toMatch(/<button type="submit" class="app-ask-answer__act">Wrong\?<\/button><\/form>$/);
    expect(mainText(page.text)).not.toContain("Marked as wrong");
    // Another person's answer (the route sends no author for it): no Wrong?.
    const theirs = await signedIn("senior", { answer: { status: 200, body: sent((a) => void ((a[1] as Answer)["author"] = null)) } });
    const other = await getAs(theirs, conversationPage(ANSWER));
    expect(other.status).toBe(200);
    expect(markForms(other.text)).toEqual([]);
    expect(mainText(other.text)).not.toContain("Wrong?");
    // Without `investigate`, or without `ask_model` (the route asks both): not offered.
    const noInvestigate = await signedIn("senior", { rights_answer: { status: 200, body: { rights: ["ask_model", "extract_files"] } } });
    expect(markForms((await getAs(noInvestigate, conversationPage(ANSWER))).text)).toEqual([]);
    const noAsk = await signedIn("senior", { rights_answer: { status: 200, body: { rights: ["investigate"] } } });
    const without = await getAs(noAsk, conversationPage(ANSWER));
    expect(without.status).toBe(200);
    expect(markForms(without.text)).toEqual([]);
    // A Viewer of the case with both rights: the route answers them (`InvestigationViewerDep`), so their own answer offers it.
    const viewer = await signedIn("junior");
    const theirOwn = await getAs(viewer, conversationPage("q-junior"));
    expect(theirOwn.status).toBe(200);
    expect(markForms(theirOwn.text)).toHaveLength(1);
    expect(markForms(theirOwn.text)[0]).toContain('<input type="hidden" name="answer_id" value="q-junior">');
  });

  it("WR2: Wrong? sends `wrong` alone as the person and lands on the answer, Marked as wrong with its line and Undo; Undo takes it back", async () => {
    const w = await signedIn("senior");
    const res = await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`${conversationPage(ANSWER)}#answer-2`);
    const posts = wrongPosts(w);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe(`/v1/investigations/${CASE}/questions/${ANSWER}/wrong`);
    expect(JSON.parse(posts[0]?.body ?? "")).toEqual({ wrong: true });
    expect(posts[0]?.headers["authorization"]).toMatch(/^Bearer /);
    // The answer now says so, with who sees the marks, and offers Undo in place of Wrong?.
    const marked = await getAs(w, conversationPage(ANSWER));
    expect(marked.status).toBe(200);
    expect(mainText(marked.text)).toContain("Marked as wrong");
    expect(mainText(marked.text)).toContain(WRONG_LINE);
    const forms = markForms(marked.text);
    expect(forms).toHaveLength(1);
    expect(forms[0]).toContain('id="answer-2-v1-undo"');
    expect(forms[0]).toContain('<input type="hidden" name="wrong" value="false">');
    expect(forms[0]).toMatch(/<button type="submit" class="app-ask-answer__act">Undo<\/button><\/form>$/);
    // Undo: `wrong` false, and Wrong? is offered again.
    const undo = await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "false" });
    expect(undo.status).toBe(303);
    expect(JSON.parse(wrongPosts(w)[1]?.body ?? "")).toEqual({ wrong: false });
    const again = await getAs(w, conversationPage(ANSWER));
    expect(mainText(again.text)).not.toContain("Marked as wrong");
    expect(markForms(again.text)[0]).toContain('id="answer-2-v1-wrong"');
  });

  it("WR3: a post that is not the form's, or for an answer not the reader's own in this conversation, sends nothing", async () => {
    const w = await signedIn("senior");
    // The anti-forgery token is required.
    expect((await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" }, null)).status).toBe(403);
    // A value of `wrong` the form does not draw, a field it does not draw, or no answer.
    expect((await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "yes" })).status).toBe(404);
    expect((await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true", note: "x" })).status).toBe(404);
    expect((await postAs(w, conversationPage(ANSWER), { wrong: "true" })).status).toBe(404);
    // From the start page (no conversation), or with something else open under an answer.
    expect((await postAs(w, START, { answer_id: ANSWER, wrong: "true" })).status).toBe(404);
    expect((await postAs(w, `${conversationPage(ANSWER)}&revise=${ANSWER}`, { answer_id: ANSWER, wrong: "true" })).status).toBe(404);
    // Another person's answer, and an answer of another conversation: not there.
    expect((await postAs(w, conversationPage("q-junior"), { answer_id: "q-junior", wrong: "true" })).status).toBe(404);
    expect((await postAs(w, conversationPage("q-old"), { answer_id: ANSWER, wrong: "true" })).status).toBe(404);
    const theirs = await signedIn("senior", { answer: { status: 200, body: sent((a) => void ((a[1] as Answer)["author"] = null)) } });
    expect((await postAs(theirs, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" })).status).toBe(404);
    expect(wrongPosts(w)).toHaveLength(0);
    expect(wrongPosts(theirs)).toHaveLength(0);
  });

  it("WR4: each refusal of the route is said in its own words: the right named, the question gone, no answer and a fault", async () => {
    // The right: a reader without `ask_model` who posts anyway (the page did not offer it). Their conversation is read as the senior's.
    const engineer = await signedIn("engineer", { answer: { status: 200, body: sent() } });
    const right = await postAs(engineer, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" });
    expect(right.status).toBe(403);
    expect(mainText(right.text)).toContain("You cannot mark answers as wrong in this case");
    expect(mainText(right.text)).toMatch(/You need the right “[^”]+” to mark an answer as wrong\. Nothing was changed\./);
    expect(wrongPosts(engineer)).toHaveLength(1);
    // The question gone meanwhile (the route's one 404 `question_not_found`): the page of a path nothing serves.
    const gone = await signedIn("junior", { answer: { status: 200, body: sent() } });
    const notThere = await postAs(gone, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" });
    expect(notThere.status).toBe(404);
    expect(wrongPosts(gone)).toHaveLength(1);
    // No answer at all, and a fault: the mark may or may not have been made, said so, with the way back.
    for (const options of [{ wrong_no_answer: true }, { wrong_answer: { status: 500, body: { detail: "Internal Server Error" } } }]) {
      const w = await signedIn("senior", options);
      const page = await postAs(w, conversationPage(ANSWER), { answer_id: ANSWER, wrong: "true" });
      expect(page.status).toBe(502);
      expect(mainText(page.text)).toContain("Your mark may not have been saved");
      expect(mainText(page.text)).toContain("No answer came back from the server, so the answer may or may not be marked as wrong. Look at the case's conversation before you try again.");
      expect(mainOf(page.text)).toContain(`href="${START}&amp;conversation=${ANSWER}"`);
    }
  });
});
