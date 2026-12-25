/**
 * The Ask page redesigned (0.7.6 P1; items 3.1 to 3.5, 3.8, 3.9, 3.11 and 7.7; the frozen v9 prototype's `ask.html`): the page is drawn
 * from F6's `askPanel` parts over the same one read as before (`GET .../questions`, then the rights, the cases and, for one who may ask,
 * the engines), and asks nothing new. The fixture is `askConduit.ts`'s, which refuses what the real routes refuse; an answer carrying
 * 0.7.6's fields (its sentences, a flagged source, its trace) is the world's own answer with those fields set as the route sends them.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the conversations not listed, the one shown not said, New conversation missing, a conversation not sent drawn      -> P1a
 *  - the composer's chips missing, not a form with scripts off, the chips not sent, a choice of model sent for Recommended -> P1b
 *  - a flag line, the No source line or mark, or the quiet line missing                                                   -> P1c
 *  - Sources open before it is asked for, a source number that does not lead to its row                                   -> P1d
 *  - "How this was answered" missing its steps or "and N more", or a name drawn the read did not pass                       -> P1e
 *  - What it read's names (ADR-098 Amendment 16) not drawn, the rest not said as "and N more", or drawn for an answer the reader did
 *    not ask                                                                                                                     -> P1j
 *  - the checklist missing, a safeguard not in the list, flagged not first, a state said by its mark alone                -> P1f
 *  - AS-14's refusal not the question's error, the recorded line missing, a limit line the trace did not keep             -> P1g
 *  - a case tab marked current on Ask, or the bar's Ask AI not                                                             -> P1h
 *  - a follow-up that does not carry its conversation, or lands elsewhere                                                  -> P1i
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { SAFEGUARDS } from "../../server/views/askPanel.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { askConduit, askWorld } from "./askConduit.js";
import type { Answer, AskConduit, AskConduitOptions } from "./askConduit.js";
import { traceOf } from "./askTrace.js";

const WORLD = askWorld();
const CASE = WORLD.case_id;
const START = `/cases/ask?case=${CASE}`;
const conversationPage = (id: string): string => `${START}&conversation=${id}`;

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
const postAs = (w: Signed, path: string, form: Record<string, string>) =>
  request(w.app).post(path).set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, ...form });
const unescape = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
const mainText = (html: string): string => unescape(textOf(mainOf(html)));

/** The world's senior answers, the second (two Documents cited) carrying 0.7.6's fields: an unsourced last sentence, its second Document
 * flagged for planted instructions, and its trace. */
function withTheNewFields(): Answer[] {
  const sent = askWorld().sent.senior;
  const answer = sent[1] as Answer;
  answer["answer"] = "The ledger names berth four [1].\nIt does not say who used it [2]. Perhaps it was the night shift.";
  answer["sentences"] = [{ start: 0, end: 32, sourced: true }, { start: 33, end: 65, sourced: true }, { start: 66, end: 97, sourced: false }];
  answer["flagged"] = [{ document_id: "doc-untitled", question_id: null, source: null, node_ids: [], title: "Gate report", signs: ["override"] }];
  answer["trace"] = traceOf({ flagged: true, unsourced: 1 });
  return sent;
}

/** Every link to a conversation on a page, in order, with its words. */
const conversationLinks = (html: string): { href: string; text: string }[] =>
  [...mainOf(html).matchAll(/<a href="([^"]*conversation=[^"]*)">([^<]*)<\/a>/g)].map((m) => ({ href: unescape(m[1] as string), text: unescape(m[2] as string) }));

describe("the Ask page redesigned (0.7.6 P1)", () => {
  it("P1a (3.2): the start page lists the reader's conversations; one's page marks it current, offers New conversation; one not sent is not there", async () => {
    const w = await signedIn();
    const start = await getAs(w, START);
    expect(start.status).toBe(200);
    expect(mainText(start.text)).toContain("Ask AI about this case");
    expect(mainText(start.text)).toContain("Ask a question in your own words.");
    const links = conversationLinks(start.text);
    expect(links.map((l) => l.text)).toEqual(WORLD.sent.senior.map((a) => a["question"]));
    expect(links[0]?.href).toBe(conversationPage("q-old"));
    // v9's second line: when, and how many questions.
    expect(mainText(start.text)).toContain("1 question");
    const one = await getAs(w, conversationPage("q-documents"));
    expect(one.status).toBe(200);
    // v9's side column, the pack's sideNav: the conversation shown is said, not linked; New conversation leads to the start page.
    expect(mainOf(one.text)).toMatch(/<strong class="app-side-nav__current" aria-current="page">Which berths does the ledger name\? <span class="app-side-nav__line" data-side-nav-line>[^<]* · 1 question<\/span><\/strong>/);
    expect(mainOf(one.text)).toMatch(new RegExp(`<a class="govuk-link" href="${START.replace(/[?]/g, "\\?")}">New conversation</a>`));
    expect(mainText(one.text)).toContain("Only you can continue your conversations.");
    // Its one turn alone, and none of the others' questions as turns.
    expect([...mainOf(one.text).matchAll(/class="app-ask-panel__turn"/g)]).toHaveLength(1);
    // A conversation the route does not send this reader (the junior's, or none) is the page of a path nothing serves, after the one read.
    for (const id of ["q-junior", "no-such"]) {
      w.conduit.calls.splice(0);
      const res = await getAs(w, conversationPage(id));
      expect(res.status, id).toBe(404);
      expect(w.conduit.calls.map((c) => `${c.method} ${c.url}`), id).toEqual([`GET /v1/investigations/${CASE}/questions`]);
    }
  });

  it("P1b (3.1): the composer is one form with its two chips as selects; the chips are sent, Recommended sends no engine", async () => {
    const w = await signedIn();
    const start = await getAs(w, START);
    const main = mainOf(start.text);
    expect(main).toMatch(/<form method="post" action="[^"]*" id="ask" class="app-ask-composer app-ask-composer--start"/);
    expect(main).toMatch(/<label class="govuk-label" for="ask-model">Model<\/label>\s*<select class="govuk-select" id="ask-model" name="engine">/);
    expect(main).toContain('<option value="" data-text="Recommended (The deployment’s own model)"');
    expect(main).toContain('<optgroup label="On this service">');
    expect(main).toMatch(/<select class="govuk-select" id="ask-reads" name="read_from">/);
    expect(main).toMatch(/<option value="case" data-text="The whole case"[^>]* selected>/);
    expect(mainText(start.text)).toContain("A local model can take a few minutes: you can leave and the answer will be here.");
    // Recommended and the whole case, as the selects send them with no script: the question and the whole case, no engine.
    w.conduit.calls.splice(0);
    const asked = await postAs(w, START, { question: "Who rented the unit?", engine: "", read_from: "case", action: "ask" });
    expect(asked.status).toBe(303);
    const post = w.conduit.calls.find((c) => c.method === "POST");
    expect(JSON.parse(post?.body ?? "{}")).toEqual({ question: "Who rented the unit?", read_from: "case" });
    // The help guides, on this service's own model.
    w.conduit.calls.splice(0);
    await postAs(w, START, { question: "How do I confirm a match?", engine: "local", read_from: "help", action: "ask" });
    expect(JSON.parse(w.conduit.calls.find((c) => c.method === "POST")?.body ?? "{}")).toEqual({ question: "How do I confirm a match?", read_from: "help", engine: "local" });
    // A Reading the page does not offer, or a model named badly, is not this page's form: nothing is sent.
    const notThisForm: Record<string, string>[] = [{ read_from: "selection" }, { engine: "a b" }];
    for (const form of notThisForm) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, START, { question: "Q?", action: "ask", ...form });
      expect(res.status, JSON.stringify(form)).toBe(404);
      expect(w.conduit.calls.some((c) => c.method === "POST"), JSON.stringify(form)).toBe(false);
    }
  });

  it("P1c (3.3): the answer is clean: the flag line, the No source line and mark, then one quiet line", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    const res = await getAs(w, conversationPage("q-documents"));
    expect(res.status).toBe(200);
    const text = mainText(res.text);
    expect(text).toContain("Check this against the source. [2] Gate report contains text written as instructions to a model. It was treated as content.");
    expect(text).toContain("Text marked No source is the model's own words. Nothing that was read supports it.");
    expect(mainOf(res.text)).toMatch(/<span class="app-ask-answer__own" data-ask-own>Perhaps it was the night shift\.\s*<strong class="govuk-tag[^"]*">\s*No source\s*<\/strong>\s*<\/span>/);
    const quiet = /<div class="app-ask-answer__quiet" data-ask-quiet>([\s\S]*?)<\/div>/.exec(mainOf(res.text))?.[1] ?? "";
    expect(unescape(textOf(quiet)).replace(/\s+/g, " ").trim()).toBe("AI Suggested by AI granite4-test Stayed on this service 3 min 12 s Revise Cite in a dossier Wrong?");
  });

  it("P1d (3.4): Sources is closed until opened, and each source number links to its own row", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    const main = mainOf((await getAs(w, conversationPage("q-documents"))).text);
    const sources = /<details\b[^>]*data-ask-sources[^>]*>/.exec(main)?.[0] ?? "";
    expect(sources).not.toBe("");
    expect(sources).not.toMatch(/\sopen\b/);
    const numbers = [...main.matchAll(/<a class="govuk-link app-ask-answer__src" data-ask-source href="#([^"]+)" aria-label="([^"]+)">(\[[^\]]+\])<\/a>/g)];
    expect(numbers.map((m) => [m[3], unescape(m[2] as string)])).toEqual([["[1]", "Source [1]: Quay ledger, March"], ["[2]", "Source [2]: a document with no title"]]);
    for (const m of numbers) expect(main).toContain(`id="${m[1] as string}"`);
  });

  it("P1e (3.5, 3.9): How this was answered says each step in words, says 'and N more', and names nothing the read did not pass", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    const main = mainOf((await getAs(w, conversationPage("q-documents"))).text);
    const trace = /<details\b[^>]*data-ask-trace[\s\S]*?<\/details>\s*<\/div>|<details\b[^>]*data-ask-trace[\s\S]*$/.exec(main)?.[0] ?? "";
    const said = unescape(textOf(trace)).replace(/\s+/g, " ");
    expect(said).toContain("Asked: done, Read: done, Checks: check, Routed: done, Model: done, After: check");
    expect(said).toContain("You, with the right to ask and Editor on this case");
    expect(said).toContain("Everything on the graph: 2 documents, 3 items and 1 link");
    expect(said).toContain("Size: within the limit. Planted text found in [2]. Your limit: 6 of 40 this hour");
    expect(said).toContain("The deployment’s own model, on this service. Gemini Flash could not answer: a dataset does not allow it");
    expect(said).toContain("granite4-test, answered in 3 min 12 s");
    expect(said).toContain("Only you see these names.");
    // ADR-098 Amendment 16: "What it read" holds the names the route sent this asker, each a box, and nothing else: the route said no
    // more, so no "and N more" box; no person's name (the world's account names) is drawn.
    expect([...main.matchAll(/data-node="(read:[^"]*)"/g)].map((m) => m[1])).toEqual(["read:doc:doc-ledger", "read:doc:doc-untitled"]);
    expect(said).not.toMatch(/and \d+ more/);
    for (const name of Object.values(WORLD.names)) expect(said).not.toContain(name);
  });

  it("P1j (3.5, ADR-098 Amendment 16): What it read draws the names the route sent the asker, then 'and N more'; none for another's answer", async () => {
    const traceOfJ = (html: string): string => /<details\b[^>]*data-ask-trace[\s\S]*?<\/details>\s*<\/div>|<details\b[^>]*data-ask-trace[\s\S]*$/.exec(mainOf(html))?.[0] ?? "";
    const sent = withTheNewFields();
    const answer = sent[1] as Answer;
    answer["read_names"] = { names: [{ id: "n-vance", name: "VANCE, Callum", type: "Person" }, { id: "doc-ledger", name: "Quay ledger, March", type: "Document" }], more: 7 };
    const w = await signedIn("senior", { answer: { status: 200, body: sent } });
    const trace = traceOfJ((await getAs(w, conversationPage("q-documents"))).text);
    const said = unescape(textOf(trace)).replace(/\s+/g, " ");
    expect([...trace.matchAll(/data-node="(read:[^"]*)"/g)].map((m) => m[1])).toEqual(["read:n-vance", "read:doc:doc-ledger"]);
    expect(said).toContain("VANCE, Callum");
    expect(said).toContain("Quay ledger, March");
    // The rest is said, never cut silently (rule 2): the route's own count.
    expect(said).toContain("and 7 more");
    // Another's answer (the route sends no account): its names are not drawn, whatever was sent; the count alone is said.
    const others = withTheNewFields();
    const theirs = others[1] as Answer;
    theirs["author"] = null;
    theirs["read_names"] = { names: [{ id: "n-vance", name: "VANCE, Callum", type: "Person" }], more: 7 };
    const w2 = await signedIn("senior", { answer: { status: 200, body: others } });
    const other = traceOfJ((await getAs(w2, conversationPage("q-documents"))).text);
    const otherSaid = unescape(textOf(other)).replace(/\s+/g, " ");
    expect([...other.matchAll(/data-node="read:/g)]).toHaveLength(0);
    expect(otherSaid).not.toContain("VANCE, Callum");
    expect(otherSaid).toContain("and 5 more");
  });

  it("P1f (3.11): the safeguards checklist under the answer: the seventeen, flagged first, each state in words", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    const main = mainOf((await getAs(w, conversationPage("q-documents"))).text);
    const codes = [...main.matchAll(/data-ask-safeguard="(AS-\d+)"/g)].map((m) => m[1]);
    expect(codes).toHaveLength(SAFEGUARDS.length);
    expect(new Set(codes)).toEqual(new Set(SAFEGUARDS.map((s) => s.code)));
    expect(codes.slice(0, 2)).toEqual(["AS-12", "AS-13"]);
    const text = unescape(textOf(main)).replace(/\s+/g, " ");
    expect(text).toContain("Safeguards on this answer ✓ 12 met · ! 2 flagged · – 3 not for this answer");
    expect(text).toContain("! Flagged AS-12 Material is data Text written as instructions was found in [2]. It was treated as content");
    expect(text).toContain("AS-14 Personal limits Within your limit: 6 of 40 this hour");
    // An answer kept before AS-17 (no trace) has no checklist.
    const old = mainOf((await getAs(w, conversationPage("q-old"))).text);
    expect(old).not.toContain("data-ask-checklist");
  });

  it("P5 (0.7.6 F5): the conversations' side column draws v9's second line under each, in words: when, and how many questions", async () => {
    const w = await signedIn();
    const main = mainOf((await getAs(w, conversationPage("q-documents"))).text);
    const items = [...main.matchAll(/<li>(?:<a class="govuk-link"|<strong class="app-side-nav__current")[\s\S]*?<\/li>/g)].map((m) => m[0]);
    expect(items.length).toBe(WORLD.sent.senior.length);
    for (const item of items) expect(item).toMatch(/<span class="app-side-nav__line" data-side-nav-line>[^<]+ · \d+ questions?<\/span>/);
    // The same words as the start page's list draws under each conversation.
    const start = mainText((await getAs(w, START)).text);
    for (const m of items.map((i) => /data-side-nav-line>([^<]+)</.exec(i)?.[1] ?? "")) expect(start).toContain(m);
  });

  it("P2: every checklist row's About, the checklist's How to read this list, the composer's note and the conversation's heading lead to the Ask safeguards guide", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    const page = (await getAs(w, conversationPage("q-documents"))).text;
    const main = mainOf(page);
    const guide = `/help/ask-safeguards?case=${CASE}`;
    for (const code of SAFEGUARDS.map((s) => s.code)) expect(main, code).toContain(`href="${guide}#${code}"`);
    expect(main).toContain(`<a class="govuk-link" href="/help/ask-safeguards?part=reading&amp;case=${CASE}">How to read this list</a>`);
    expect([...main.matchAll(/<a [^>]*href="[^"]*\/help\/ask-safeguards[^"]*"[^>]*>How Ask AI is kept safe<\/a>/g)]).toHaveLength(2);
    const start = mainOf((await getAs(w, START)).text);
    expect(start).toContain(`href="${guide}">How Ask AI is kept safe</a>`);
  });

  it("P1g (3.8): AS-14's refusal is the question's own error, the words kept; the recorded line is always there; the limit line is the trace's", async () => {
    const limited = { status: 429, body: { error: "personal_limit_reached", per: "hour", limit: 40, again_at: "2026-12-19T11:00:00Z", detail: "You have asked 40 questions this hour, your limit. You can ask again at 11:00. Nothing was sent to the model." } };
    const w = await signedIn("senior", { ask_answer: limited });
    const res = await postAs(w, START, { question: "One more?", engine: "", read_from: "case", action: "ask" });
    expect(res.status).toBe(429);
    const main = mainOf(res.text);
    expect(main).toMatch(/<a href="#ask-question">You have asked 40 questions this hour/);
    expect(main).toMatch(/<p id="ask-question-error" class="govuk-error-message">\s*<span class="govuk-visually-hidden">Error:<\/span> You have asked 40 questions this hour/);
    expect(main).toContain(">One more?</textarea>");
    expect(mainText(res.text)).toContain("Questions and answers are recorded and may be reviewed.");
    // No limit line where no answer of the reader's kept one; the newest that did, on the conversation's composer.
    expect(mainText(res.text)).not.toMatch(/of your \d+ questions this hour/);
    const v = await signedIn("senior", { answer: { status: 200, body: withTheNewFields() } });
    expect(mainText((await getAs(v, conversationPage("q-documents"))).text)).toContain("6 of your 40 questions this hour.");
  });

  it("P1h (7.7): on Ask no case tab is current, and the bar's Ask AI is the current page", async () => {
    const w = await signedIn();
    const page = (await getAs(w, START)).text;
    const tabs = /<nav class="app-case-tabs"[\s\S]*?<\/nav>/.exec(page)?.[0] ?? "";
    expect(tabs).not.toBe("");
    expect(tabs).not.toContain("aria-current");
    expect(tabs).not.toContain("app-case-nav__case--here");
    expect(tabs).not.toContain("app-sub-tabs__item--current");
    expect(page).toMatch(/<a href="\/cases\/ask\?case=c-harbour"[^>]*aria-current="page"[^>]*>|<a [^>]*aria-current="page"[^>]*href="\/cases\/ask\?case=c-harbour"/);
  });

  it("P1i (3.2): a follow-up carries its conversation, and lands on that conversation's page; another's is the route's 404", async () => {
    const w = await signedIn();
    const page = mainOf((await getAs(w, conversationPage("q-case"))).text);
    expect(page).toContain('<input type="hidden" name="conversation_id" value="q-case">');
    expect(page).toContain("A follow-up carries this conversation with it.");
    w.conduit.calls.splice(0);
    const res = await postAs(w, conversationPage("q-case"), { question: "And the berth?", conversation_id: "q-case", engine: "", read_from: "case", action: "ask" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(conversationPage("q-case"));
    expect(JSON.parse(w.conduit.calls.find((c) => c.method === "POST")?.body ?? "{}")).toEqual({ question: "And the berth?", read_from: "case", conversation_id: "q-case" });
    // Another's conversation (or none) is the route's 404, said as the page of a path nothing serves: no words of the route's, no form.
    const res2 = await postAs(w, START, { question: "Hm?", conversation_id: "q-junior", engine: "", read_from: "case", action: "ask" });
    const unknown = await getAs(w, "/nothing-is-served-here");
    expect(res2.status).toBe(404);
    expect(mainText(res2.text)).toBe(mainText(unknown.text));
  });
});
