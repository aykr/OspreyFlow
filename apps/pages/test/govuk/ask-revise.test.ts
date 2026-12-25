/**
 * Revise, then ask again (0.7.6 P1b; item 3.6, the owner's ruling of 6 December; the frozen v9 prototype's `ask.html` `revPanel()`): each of the
 * reader's own answers offers Revise in its quiet line; it leads to a form drawn by the server from the library's `toggleButton`, `radios`,
 * `textarea` and `button`, which posts to the page and so to `POST .../questions/{id}/revise` as the person, sending only what the route takes;
 * the new version is a tab beside the old. The fixture (`askConduit.ts`) refuses a revision as the real route does, in its order.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - Revise offered on another person's answer, or to a reader without the route's rights or level                            -> RV1
 *  - the form missing a part (toggles per source, model radios disabled with reason, the note, Ask again), or carrying an id    -> RV2
 *  - the post missing the anti-forgery token or a field, or sending a field the route does not take                            -> RV3
 *  - a source left out still sent, or one kept sent as left out                                                                -> RV3
 *  - the new version not shown beside the old, or not named "Revised by you"                                                   -> RV4
 *  - nothing changed sent anyway                                                                                               -> RV5
 *  - a refusal not said in words                                                                                               -> RV6
 *  - the model radio: the one that answered not chosen, a disabled one with no reason, a chosen other not sent                  -> RV7
 *  - Revise unusable with scripts off (the page has no script of its own here; the specs walk it)                              -> RV8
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
import { askConduit, askWorld, LOCAL_ENGINE } from "./askConduit.js";
import type { Answer, AskConduit, AskConduitOptions } from "./askConduit.js";

const WORLD = askWorld();
const CASE = WORLD.case_id;
const START = `/cases/ask?case=${CASE}`;
const conversationPage = (id: string): string => `${START}&conversation=${id}`;
/** The second answer: two Documents cited (one with a title), its own conversation. */
const ANSWER = "q-documents";
const revisePage = (id = ANSWER): string => `${conversationPage(id)}&revise=${id}`;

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
const revisePosts = (w: Signed) => w.conduit.calls.filter((c) => c.method === "POST" && /\/revise$/.test(c.url));
/** The revise form's own markup. */
const formOf = (html: string): string => /<section id="revise"[\s\S]*?<\/section>/.exec(mainOf(html))?.[0] ?? "";

const ENGINES = {
  engines: [
    LOCAL_ENGINE,
    { name: "anthropic", label: "Claude", roles: ["extraction"], default_for: [], privacy_contract: true, available: true, reason: null },
    { name: "openai", label: "GPT", roles: ["extraction"], default_for: [], privacy_contract: false, available: false, reason: "Not allowed for this case's data." },
  ],
};
const engines = { engines_answer: { status: 200, body: ENGINES } };

/** The world's answers with the second a question of the reader's own that cites two Documents, flagged, and the local engine. */
function sent(change: (answers: Answer[]) => void = () => undefined): Answer[] {
  const answers = askWorld().sent.senior;
  change(answers);
  return answers;
}

describe("Revise, then ask again (0.7.6 P1b, item 3.6)", () => {
  it("RV1: Revise is offered on the reader's own answer, to a reader the route lets revise, and on no one else's", async () => {
    const w = await signedIn("senior", engines);
    const page = await getAs(w, conversationPage(ANSWER));
    expect(page.status).toBe(200);
    const quiet = /<div class="app-ask-answer__quiet" data-ask-quiet>([\s\S]*?)<\/div>/.exec(mainOf(page.text))?.[1] ?? "";
    expect(quiet).toContain(`<a class="govuk-link" href="${START}&amp;conversation=${ANSWER}&amp;revise=${ANSWER}#revise">Revise</a>`);
    // Another person's answer (the route sends no author for it): no Revise, and its revise address is the page of a path nothing serves.
    const others = sent((a) => void ((a[1] as Answer)["author"] = null));
    const other = await signedIn("senior", { ...engines, answer: { status: 200, body: others } });
    const theirs = await getAs(other, conversationPage(ANSWER));
    expect(theirs.status).toBe(200);
    expect(theirs.text).not.toContain("revise=");
    expect(mainText(theirs.text)).not.toContain("Revise");
    expect((await getAs(other, revisePage())).status).toBe(404);
    // Without the right to investigate (the route asks `ask_model` and `investigate`): the question's form is offered, Revise is not.
    const noInvestigate = await signedIn("senior", { ...engines, rights_answer: { status: 200, body: { rights: ["ask_model", "extract_files"] } } });
    const without = await getAs(noInvestigate, conversationPage(ANSWER));
    expect(without.status).toBe(200);
    expect(without.text).not.toContain("revise=");
    expect((await getAs(noInvestigate, revisePage())).status).toBe(404);
    // Without the right to ask the model, or at Viewer's level: not offered either.
    const noAsk = await signedIn("senior", { ...engines, rights_answer: { status: 200, body: { rights: ["investigate"] } } });
    expect((await getAs(noAsk, conversationPage(ANSWER))).text).not.toContain("revise=");
    const viewer = await signedIn("senior", { ...engines, list_answer: { status: 200, body: [{ id: CASE, name: "Harbour watch", level: "viewer", created_at: "2026-08-01T09:00:00Z", created_by: "acct-senior", created_by_name: null, domains: [], tab_hidden: false, datasets: [], dataset_ids: [] }] } });
    expect((await getAs(viewer, conversationPage(ANSWER))).text).not.toContain("revise=");
    // An answer not in this conversation, or an address that names the answer twice, is not a page either.
    expect((await getAs(w, `${conversationPage("q-old")}&revise=${ANSWER}`)).status).toBe(404);
    expect((await getAs(w, `${revisePage()}&revise=q-old`)).status).toBe(404);
    expect((await getAs(w, `${conversationPage(ANSWER)}&leave=d1`)).status).toBe(404);
  });

  it("RV2: the form is built from toggles per source, the model's radios, the note and Ask again, and holds no id", async () => {
    const w = await signedIn("senior", engines);
    const page = await getAs(w, revisePage());
    expect(page.status).toBe(200);
    const form = formOf(page.text);
    expect(form).not.toBe("");
    expect(unescape(textOf(form)).replace(/\s+/g, " ")).toContain("Revise, then ask again");
    expect(mainText(page.text)).toContain("The earlier answer is kept as version 1. What you change is recorded and shown with the new version.");
    expect(form).toContain('<input type="hidden" name="_csrf"');
    expect(form).toContain('<input type="hidden" name="action" value="revise">');
    expect(form).toContain(`<input type="hidden" name="answer_id" value="${ANSWER}">`);
    // Each Document the answer cites is a toggle, kept (ticked) to begin with; with scripts off it is a native checkbox that sends `keep`.
    expect([...form.matchAll(/<input class="govuk-checkboxes__input" id="revise-(d\d)" name="keep" type="checkbox" value="(d\d)" checked>/g)].map((m) => m[2])).toEqual(["d1", "d2"]);
    expect(form).toContain("Quay ledger, March");
    expect(form).toContain("Choose a source to leave it out.");
    expect(form).toContain('data-word-on="Read" data-word-off="Left out"');
    // The model: radios, the one that answered chosen, one the case's data may not reach disabled with the route's reason.
    expect(form).toMatch(/<input class="govuk-radios__input" id="revise-engine" name="engine" type="radio" value="local" checked/);
    expect(form).toMatch(/<input class="govuk-radios__input" id="revise-engine-3" name="engine" type="radio" value="openai" disabled/);
    expect(unescape(textOf(form))).toContain("Not allowed for this case's data.");
    // What was wrong: a textarea with its label; the one main button.
    expect(form).toMatch(/<label class="govuk-label" for="revise-note">\s*What was wrong\s*<\/label>/);
    expect(form).toContain('<textarea class="govuk-textarea" id="revise-note" name="note"');
    expect(form).toMatch(/<button[^>]*>\s*Ask again\s*<\/button>/);
    expect(mainText(page.text)).toContain("A revision is one of your questions. It can never reach beyond your access.");
    // No id of a source: a source is its place in the answer.
    for (const id of ["doc-ledger", "doc-untitled", "n-vance"]) expect(form, id).not.toContain(id);
    // Nothing v9 shows that the route cannot take: "Also read" is not drawn.
    expect(mainText(page.text)).not.toContain("Also read");
    // The flag line's "Leave it out and ask again" opens it with that source already left out.
    const flagged = sent((a) => void ((a[1] as Answer)["flagged"] = [{ document_id: "doc-untitled", question_id: null, source: null, node_ids: [], title: "Gate report", signs: ["override"] }]));
    const f = await signedIn("senior", { ...engines, answer: { status: 200, body: flagged } });
    const flagPage = await getAs(f, conversationPage(ANSWER));
    expect(flagPage.text).toContain(`href="${START}&amp;conversation=${ANSWER}&amp;revise=${ANSWER}&amp;leave=d2#revise">Leave it out and ask again</a>`);
    const left = formOf((await getAs(f, `${revisePage()}&leave=d2`)).text);
    expect(left).toMatch(/value="d1" checked>/);
    expect(left).not.toMatch(/value="d2" checked>/);
    expect(unescape(textOf(left))).toContain("flagged");
  });

  it("RV3: the post sends the route only what it takes: the sources left out, a model not the one that answered, and the note; as the person", async () => {
    const w = await signedIn("senior", engines);
    const res = await postAs(w, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], engine: "local", note: " Wrong berth. " });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(conversationPage(ANSWER));
    const posts = revisePosts(w);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe(`/v1/investigations/${CASE}/questions/${ANSWER}/revise`);
    // d2 (the untitled Document) was not kept: it is the one left out, by its id, which the page never showed. Local is the model that answered.
    expect(JSON.parse(posts[0]?.body ?? "")).toEqual({ left_out: ["doc-untitled"], note: "Wrong berth." });
    expect(posts[0]?.headers["authorization"]).toMatch(/^Bearer /);
    // Another model, nothing left out, no note.
    const w2 = await signedIn("senior", engines);
    await postAs(w2, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1", "d2"], engine: "anthropic" });
    expect(JSON.parse(revisePosts(w2)[0]?.body ?? "")).toEqual({ engine: "anthropic" });
    // A source kept is never sent as left out; every one left out is.
    const w3 = await signedIn("senior", engines);
    await postAs(w3, revisePage(), { action: "revise", answer_id: ANSWER, keep: "d2", note: "x" });
    expect(JSON.parse(revisePosts(w3)[0]?.body ?? "")).toEqual({ left_out: ["doc-ledger"], note: "x" });
    // The anti-forgery token, the answer's id and the action are required: nothing is sent without them.
    const w4 = await signedIn("senior", engines);
    expect((await postAs(w4, revisePage(), { action: "revise", answer_id: ANSWER, keep: "d1", note: "x" }, null)).status).toBe(403);
    expect((await postAs(w4, revisePage(), { action: "revise", keep: "d1", note: "x" })).status).toBe(404);
    expect((await postAs(w4, revisePage(), { answer_id: ANSWER, keep: "d1", note: "x" })).status).toBe(404);
    // A field this page does not draw, a source place it did not draw, and another person's answer: not the form's, and nothing is sent.
    expect((await postAs(w4, revisePage(), { action: "revise", answer_id: ANSWER, keep: "d1", note: "x", left_out: "doc-ledger" })).status).toBe(404);
    expect((await postAs(w4, revisePage(), { action: "revise", answer_id: ANSWER, keep: "d9", note: "x" })).status).toBe(404);
    expect((await postAs(w4, revisePage(), { action: "revise", answer_id: "q-junior", note: "x" })).status).toBe(404);
    expect(revisePosts(w4)).toHaveLength(0);
  });

  it("RV4: the new version is a tab beside the old, named Revised by you with what changed, and the old is kept", async () => {
    const w = await signedIn("senior", engines);
    await postAs(w, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], engine: "anthropic", note: "Wrong berth." });
    w.conduit.calls.splice(0);
    const page = await getAs(w, conversationPage(ANSWER));
    expect(page.status).toBe(200);
    const main = mainOf(page.text);
    // One turn, two versions: the tabs, then each version's own panel.
    expect([...main.matchAll(/class="app-ask-panel__turn"/g)]).toHaveLength(1);
    expect(main).toContain('data-ask-versions');
    expect(unescape(textOf(main)).replace(/\s+/g, " ")).toContain("Versions of this answer Version 1 Version 2 (revised)");
    expect([...main.matchAll(/data-ask-version="(\d)"/g)].map((m) => m[1])).toEqual(["1", "2"]);
    const text = mainText(page.text);
    expect(text).toContain("Revised by you. You left out a document with no title; chose granite4-test; noted: “Wrong berth.”.");
    // The earlier version keeps both Documents; the new one only the Document kept.
    const [first, second] = main.split('data-ask-version="2"') as [string, string];
    expect((first.match(/Quay ledger, March/g) ?? []).length).toBeGreaterThan(0);
    expect(first).toContain("a document with no title");
    expect(first).toContain("Sources (2)");
    expect(second).toContain("Sources (1)");
    // Revise is on each version, each to its own answer; the new version's opens the form for it ("kept as version 2").
    expect(main).toContain(`revise=${ANSWER}#revise`);
    expect(main).toContain(`revise=${ANSWER}-v2#revise`);
    const again = await getAs(w, `${conversationPage(ANSWER)}&revise=${ANSWER}-v2`);
    expect(again.status).toBe(200);
    expect(mainText(again.text)).toContain("The earlier answer is kept as version 2.");
    // The questions count is of questions, not of versions.
    const start = await getAs(w, START);
    expect(mainText(start.text)).not.toContain("2 questions");
  });

  it("RV4b: revision_of and version are what group an answer's versions: another root is another turn", async () => {
    const pair = (root: string, version: number): Answer[] => {
      const a = askWorld().sent.senior;
      const base = a[1] as Answer;
      const next = structuredClone(base);
      next.id = "q-documents-v2";
      next["revision_of"] = root;
      next["version"] = version;
      next["revision"] = { revises: "q-documents", note: "Wrong berth.", left_out: [], engine: null, changed: ["note"] };
      return [base, next];
    };
    const draw = async (answers: Answer[]): Promise<string> => mainOf((await getAs(await signedIn("senior", { ...engines, answer: { status: 200, body: answers } }), conversationPage(ANSWER))).text);
    const grouped = await draw(pair("q-documents", 2));
    expect([...grouped.matchAll(/class="app-ask-panel__turn"/g)]).toHaveLength(1);
    expect(grouped).toContain('data-ask-version="2"');
    const other = await draw(pair("q-elsewhere", 2));
    expect([...other.matchAll(/class="app-ask-panel__turn"/g)]).toHaveLength(2);
    // A version number that is not the route's (not a count) is a body the page does not draw from.
    const bad = pair("q-documents", -1);
    expect((await getAs(await signedIn("senior", { ...engines, answer: { status: 200, body: bad } }), conversationPage(ANSWER))).status).toBe(502);
  });

  it("RV5: nothing changed is said, and nothing is sent; a note over the route's length is said at its field", async () => {
    const w = await signedIn("senior", engines);
    const res = await postAs(w, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1", "d2"], engine: "local", note: "  " });
    expect(res.status).toBe(422);
    expect(mainText(res.text)).toContain("Nothing is changed yet. Leave something out, choose another model or say what was wrong.");
    expect(unescape(textOf(res.text))).toMatch(/Error:/);
    // The form again, with what was typed kept.
    expect(formOf(res.text)).toContain('name="keep"');
    expect(revisePosts(w)).toHaveLength(0);
    const long = await postAs(w, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], note: "x".repeat(1001) });
    expect(long.status).toBe(422);
    expect(mainText(long.text)).toContain("What was wrong must be 1,000 characters or fewer");
    expect(formOf(long.text)).toContain("govuk-error-message");
    expect(formOf(long.text)).toMatch(/value="d1" checked>/);
    expect(formOf(long.text)).not.toMatch(/value="d2" checked>/);
    expect(revisePosts(w)).toHaveLength(0);
  });

  it("RV6: a refusal is said in words: the personal limit at the form, a missing right by its name, another person's question as a page not found", async () => {
    const limited = { status: 429, body: { error: "personal_limit_reached", per: "hour", limit: 40, again_at: "2026-12-19T11:00:00Z", detail: "You have asked 40 questions this hour, your limit. You can ask again at 11:00. Nothing was sent to the model." } };
    const w = await signedIn("senior", { ...engines, revise_answer: limited });
    const res = await postAs(w, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], note: "x" });
    expect(res.status).toBe(429);
    expect(mainText(res.text)).toContain("You have asked 40 questions this hour, your limit.");
    expect(formOf(res.text)).toContain('>x</textarea>');
    // The route's own gates: an engineer holds `investigate` but not `ask_model`: its 403 is said by the right's name.
    const engineer = await signedIn("engineer", { ...engines, answer: { status: 200, body: askWorld().sent.senior } });
    const refused = await postAs(engineer, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], note: "x" });
    expect(refused.status).toBe(403);
    expect(mainText(refused.text)).toContain("You need the right");
    // The route's 404 for a question that is not the reader's (here the page believes it is): the page of a path nothing serves.
    const gone = await signedIn("senior", { ...engines, revise_answer: { status: 404, body: { error: "question_not_found", detail: "No question of yours by that name is in this case." } } });
    expect((await postAs(gone, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], note: "x" })).status).toBe(404);
    // A fault with no words: it may or may not have been asked, said so.
    const down = await signedIn("senior", { ...engines, revise_no_answer: true });
    const lost = await postAs(down, revisePage(), { action: "revise", answer_id: ANSWER, keep: ["d1"], note: "x" });
    expect(lost.status).toBe(502);
  });

  it("RV7: the model radios: the one that answered is chosen, no engine is sent for it, another is; with no engines read, no radios are drawn", async () => {
    const w = await signedIn("senior", { engines_answer: { status: 200, body: ENGINES } });
    const form = formOf((await getAs(w, revisePage())).text);
    expect([...form.matchAll(/type="radio" value="([a-z]+)"( checked)?( disabled)?/g)].map((m) => `${m[1]}${m[2] ?? ""}${m[3] ?? ""}`)).toEqual(["local checked", "anthropic", "openai disabled"]);
    const unread = await signedIn("senior", { engines_answer: { status: 500, body: { detail: "down" } } });
    expect(formOf((await getAs(unread, revisePage())).text)).not.toContain('type="radio"');
  });

  it("RV8: with scripts off the form is a link and a form: no script, no inline style, the form's stops in order", async () => {
    const w = await signedIn("senior", engines);
    const page = await getAs(w, revisePage());
    const form = formOf(page.text);
    expect(/<script\b/.test(form) || /\son[a-z]+\s*=/i.test(form) || /\sstyle\s*=/i.test(form)).toBe(false);
    // The checkboxes, the radios, the note and the button, in the page's order, then Cancel.
    const order = [...form.matchAll(/<(input class="govuk-checkboxes__input"|input class="govuk-radios__input"|textarea|button|a )/g)].map((m) => (m[1] as string).split(" ")[0] === "input" ? ((m[1] as string).includes("checkboxes") ? "toggle" : "radio") : (m[1] as string).trim());
    expect(order).toEqual(["toggle", "toggle", "radio", "radio", "radio", "textarea", "button", "a"]);
    expect(form).toContain(`href="${conversationPage(ANSWER).replace("&", "&amp;")}#answer-2"`);
  });
});
