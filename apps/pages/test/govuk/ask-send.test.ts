/**
 * Send to a dossier from Ask (0.7.6 item 3.10; the owner's ruling D-199; the frozen v9 prototype's `ask.html`: the drawing's "Choose for a
 * dossier", `selPanel()`, `dossModal()`, the success notification). The chosen boxes of an answer are added to one of the case's dossiers, or
 * a new one, as the person, through the Conduit's own dossier routes alone. The fixture is `askConduit.ts`'s, whose dossier routes refuse
 * as the real ones do, in their order (`tests/glass_trees/test_govuk_ask_send_scenario.py` holds each refusal to the real routes).
 *
 * The access checklist (rules 3 and 4), and the case that fails without each:
 *  - a reader without the dossier right (or below Editor) is offered nothing to choose, the choosing address is not there for them, and a
 *    send posted by hand is refused at the route, the right named, nothing added                                          -> SD2, SD3
 *  - a dossier they may not write to (not listed for them, or closed) is neither offered nor written: the same page as one not there,
 *    and no item's write is sent                                                                                           -> SD4
 *  - an item the answer cites that they can no longer see is not added: the route reads it as the person, in the store, at the
 *    write, and its refusal is the page of a path nothing serves; nothing is said to be sent                               -> SD5
 *  - no id from the browser: only the answer's id, the boxes' places and the dossier; the items are worked out from the reader's own
 *    conversation read again; a box or an answer not theirs is not there                                                  -> SD6
 *  - the anti-forgery token missing: refused before anything is read or written                                            -> SD7
 *  - each write is the route's own, exactly its fields (`SEND_SENT`); the Conduit audits it by id (the Python half)        -> SD1, SD8
 *  - a refusal without a right named, a write not answered                                                                 -> SD9
 *
 * Whole answers and the drawing (D-206, D-207; hand-off 044): Select with the answers' bar, Cite in a dossier and Add this drawing, each
 * through `POST .../dossiers/{d}/answers` as the person:
 *  - each way end to end, as the person, said once (the bar's send page; the dialog and its plain page; the drawing's)    -> SA1, SA2, SA3
 *  - the marking line is the highest classification of what is sent, as the route read each citation for this reader    -> SA4
 *  - no right or below Editor: none offered, the addresses not there, a hand-made post refused at the route              -> SA5
 *  - only the reader's own answers in the conversation shown are sent; anything else is not there, nothing written      -> SA6
 *  - an answer resting on what the person can no longer see: the route refuses it as them, nothing said sent            -> SA7
 *  - a dossier not theirs, or closed, is not written; no token, nothing read; nothing selected; refusals in words      -> SA8 to SA11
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
import { traceOf } from "./askTrace.js";
import type { AskConduit, AskConduitOptions } from "./askConduit.js";

const WORLD = askWorld();
const CASE = WORLD.case_id;
const conversationPage = (id: string): string => `/cases/ask?case=${CASE}&conversation=${id}`;
const choosePage = (conversation: string, answer: string, boxes: string[] = [], send = false): string =>
  `${conversationPage(conversation)}&choose=${answer}${boxes.map((b) => `&box=${b}`).join("")}${send ? "&send=1" : ""}`;
const DOSSIERS = `/v1/investigations/${CASE}/dossiers`;
const itemsOf = (dossier: string): string => `${DOSSIERS}/${dossier}/items`;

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
const postAs = (w: Signed, path: string, form: Record<string, string | string[]>, csrf = true) =>
  request(w.app).post(path).set("Cookie", w.cookie).type("form").send({ ...(csrf ? { _csrf: w.csrf } : {}), ...form });
const unescape = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
const mainText = (html: string): string => unescape(textOf(mainOf(html)));
/** The dossier writes the page sent, each with its body. */
const writes = (w: Signed): { url: string; body: unknown }[] =>
  w.conduit.calls.filter((c) => c.method === "POST" && c.url.startsWith(DOSSIERS)).map((c) => ({ url: c.url, body: JSON.parse(c.body) as unknown }));

const SENT_BOX = { action: "send", answer_id: "q-documents" };

describe("send to a dossier from Ask (0.7.6 item 3.10)", () => {
  it("SD1: Choose for a dossier → the boxes as toggles and the bar → Send to a dossier → the send page → Send adds each item as the person, said once", async () => {
    const w = await signedIn();
    const page = await getAs(w, conversationPage("q-documents"));
    expect(page.status).toBe(200);
    // v9's drawbar "Choose for a dossier", named for a screen reader by its question.
    expect(unescape(mainOf(page.text))).toContain(`<a href="${choosePage("q-documents", "q-documents")}#choose" aria-label="Choose for a dossier from the answer to “Which berths does the ledger name?”">Choose for a dossier</a>`);

    // Choosing (v9 `selPanel()`): each box a toggle, by its place, never an id (rule 7); the selection bar; Stop choosing.
    // D-206: the conversation's own page reads the dossiers for its answers' dialogs; choosing reads none.
    w.conduit.calls.splice(0);
    const choosing = await getAs(w, choosePage("q-documents", "q-documents"));
    expect(choosing.status).toBe(200);
    const main = unescape(mainOf(choosing.text));
    expect(mainText(choosing.text)).toContain("Choosing for a dossier. Choose the boxes you want.");
    expect(main).toMatch(/<form method="get" action="\/cases\/ask" id="choose-form" novalidate>/);
    expect(main).toContain('<input class="govuk-checkboxes__input" id="choose-d1" name="box" type="checkbox" value="d1">');
    expect(main).toContain('<input class="govuk-checkboxes__input" id="choose-d2" name="box" type="checkbox" value="d2">');
    expect(mainText(choosing.text)).toContain("Quay ledger, March · Document");
    expect(main).toMatch(/data-selection-bar data-selection-for="choose-boxes" data-word-one="chosen" data-word-many="chosen"/);
    expect(main).toContain('<button type="submit" class="app-selection-bar__button" form="choose-form" name="send" value="1">Send to a dossier</button>');
    expect(mainText(choosing.text)).toContain("Stop choosing");
    for (const id of ["doc-ledger", "doc-untitled"]) expect(choosing.text, id).not.toContain(id);
    // Nothing is read for the dossiers while choosing, and nothing written.
    expect(w.conduit.calls.filter((c) => c.url.startsWith(DOSSIERS))).toEqual([]);

    // The bar's Send (a GET of the form): the send page, F7's plain page, its dossiers the route's own list for this person, open ones.
    const sendPage = await getAs(w, choosePage("q-documents", "q-documents", ["d1", "d2"], true));
    expect(sendPage.status).toBe(200);
    const said = mainText(sendPage.text);
    expect(said).toContain("Send chosen items to a dossier");
    expect(said).toContain("Quay ledger, March");
    expect(said).toContain("Sent as items cited from this answer.");
    expect(said).toContain("Which dossier");
    expect(said).toContain("Vance runs the handset supply on the quay");
    expect(said).toContain("A new dossier");
    expect(said).toMatch(/The dossier takes at least the highest marking of what it cites: [^.]*\. Nothing is added to the case's data\./);
    // A closed dossier is not offered.
    expect(said).not.toContain("Marchbank paid the night shift");
    const form = unescape(mainOf(sendPage.text));
    expect(form).toContain(`<form method="post" action="${conversationPage("q-documents")}" id="send-to-dossier-form"`);
    expect(form).toMatch(/<input type="hidden" name="_csrf" value="[^"]+">/);
    for (const [name, value] of [["action", "send"], ["answer_id", "q-documents"], ["box", "d1"], ["box", "d2"]]) expect(form).toContain(`<input type="hidden" name="${name}" value="${value}">`);
    expect(form).toContain('value="d-wing" checked');
    expect(form).toContain(`href="${choosePage("q-documents", "q-documents", ["d1", "d2"])}#choose"`);
    expect(w.conduit.calls.map((c) => `${c.method} ${c.url}`)).toContain(`GET ${DOSSIERS}`);

    // Send: one write an item, as the person, exactly the route's fields; then back to the answer, said once.
    w.conduit.calls.splice(0);
    const sent = await postAs(w, conversationPage("q-documents"), { ...SENT_BOX, box: ["d1", "d2"], dossier: "d-wing" });
    expect(sent.status).toBe(303);
    expect(sent.headers["location"]).toBe(`${conversationPage("q-documents")}#answer-2`);
    expect(writes(w)).toEqual([
      { url: itemsOf("d-wing"), body: { node_id: "doc-ledger", side: "for", comment: "Cited from an Ask AI answer" } },
      { url: itemsOf("d-wing"), body: { node_id: "doc-untitled", side: "for", comment: "Cited from an Ask AI answer" } },
    ]);
    for (const c of w.conduit.calls) expect(c.headers["authorization"]).toMatch(/^Bearer /);
    const back = await getAs(w, conversationPage("q-documents"));
    expect(mainText(back.text)).toContain("Sent to a dossier");
    expect(mainText(back.text)).toContain("Sent to “Vance runs the handset supply on the quay”: added 2 items cited from an Ask AI answer. Open the dossier");
    expect(unescape(mainOf(back.text))).toContain(`href="/cases/dossiers?case=${CASE}&dossier=d-wing"`);
    const again = await getAs(w, conversationPage("q-documents"));
    expect(mainText(again.text)).not.toContain("Sent to a dossier");
  });

  it("SD1b: A new dossier is started as the person with v9's title alone, then the items added to it", async () => {
    const w = await signedIn();
    const sent = await postAs(w, conversationPage("q-graph-in"), { action: "send", answer_id: "q-graph-in", box: "g1", dossier: "new" });
    expect(sent.status).toBe(303);
    // A graph fact's box sends the items it names; its link is not an item, and is not sent.
    expect(writes(w)).toEqual([
      { url: DOSSIERS, body: { hypothesis: "New dossier from Ask AI" } },
      { url: itemsOf("d-new"), body: { node_id: "n-vance", side: "for", comment: "Cited from an Ask AI answer" } },
      { url: itemsOf("d-new"), body: { node_id: "n-marchbank", side: "for", comment: "Cited from an Ask AI answer" } },
    ]);
    const back = await getAs(w, conversationPage("q-graph-in"));
    expect(mainText(back.text)).toContain("Sent to “New dossier from Ask AI”: added 2 items cited from an Ask AI answer.");
  });

  it("SD2: a reader without the dossier right, or below Editor, is offered nothing to choose and the choosing address is not there", async () => {
    // The engineer: an Editor holding `investigate` but not `record_assessment`. The junior: a Viewer.
    for (const [as, conversation] of [["engineer", "q-documents"], ["junior", "q-junior"]] as const) {
      const w = await signedIn(as, as === "engineer" ? { answer: { status: 200, body: askWorld().sent.senior } } : {});
      const page = await getAs(w, conversationPage(conversation));
      expect(page.status, as).toBe(200);
      expect(mainText(page.text), as).not.toContain("Choose for a dossier");
      for (const path of [choosePage(conversation, conversation), choosePage(conversation, conversation, ["d1"], true)]) {
        const res = await getAs(w, path);
        expect(res.status, `${as} ${path}`).toBe(404);
      }
      expect(w.conduit.calls.filter((c) => c.url.startsWith(DOSSIERS)), as).toEqual([]);
    }
  });

  it("SD3: a send posted by hand without the right is refused at the route, the right named, and nothing is added", async () => {
    const w = await signedIn("engineer", { answer: { status: 200, body: askWorld().sent.senior } });
    for (const dossier of ["d-wing", "new"]) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier });
      expect(res.status, dossier).toBe(403);
      expect(mainText(res.text), dossier).toContain("You cannot send to a dossier in this case");
      expect(mainText(res.text), dossier).toMatch(/You need the right “[^”]+” to add to a case's dossiers\. Nothing was sent\./);
      expect(mainText(res.text), dossier).not.toContain("Page not found");
      // The route was asked, and refused: the first write is the only one sent.
      expect(writes(w).length, dossier).toBe(1);
    }
  });

  it("SD4: a dossier the person may not write to is neither offered nor written: one not listed for them, or closed, is not there", async () => {
    const w = await signedIn();
    const sendPage = await getAs(w, choosePage("q-documents", "q-documents", ["d1"], true));
    for (const hidden of ["d-hidden", "Marchbank paid the night shift", "d-shift"]) expect(sendPage.text, hidden).not.toContain(hidden);
    const notThere = await getAs(w, "/cases/no-such-page");
    for (const dossier of ["d-hidden", "d-shift", "d-nowhere"]) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier });
      expect(res.status, dossier).toBe(404);
      expect(mainText(res.text), dossier).toBe(mainText(notThere.text));
      expect(writes(w), dossier).toEqual([]);
    }
  });

  it("SD5: an item the answer cites that the person can no longer see is not added: the store refuses it as them, and nothing is said sent", async () => {
    const w = await signedIn("senior", { dossier_hidden_items: ["doc-untitled"] });
    const notThere = await getAs(w, "/cases/no-such-page");
    const res = await postAs(w, conversationPage("q-documents"), { ...SENT_BOX, box: ["d2"], dossier: "d-wing" });
    expect(res.status).toBe(404);
    expect(mainText(res.text)).toBe(mainText(notThere.text));
    expect(writes(w)).toEqual([{ url: itemsOf("d-wing"), body: { node_id: "doc-untitled", side: "for", comment: "Cited from an Ask AI answer" } }]);
    const back = await getAs(w, conversationPage("q-documents"));
    expect(mainText(back.text)).not.toContain("Sent to a dossier");
    // An answer the route no longer sends this reader (it cites what they may not see) is not there: nothing read for a dossier, nothing sent.
    const gone = await signedIn("senior", { answer: { status: 200, body: askWorld().sent.senior.filter((a) => a.id !== "q-documents") } });
    const refused = await postAs(gone, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier: "d-wing" });
    expect(refused.status).toBe(404);
    expect(gone.conduit.calls.filter((c) => c.url.startsWith(DOSSIERS))).toEqual([]);
  });

  it("SD6: only the answer's id, the boxes' places and the dossier are taken from the browser; anything else is not there and nothing is sent", async () => {
    const w = await signedIn();
    const cases: Record<string, string | string[]>[] = [
      { ...SENT_BOX, box: "d9", dossier: "d-wing" },
      { ...SENT_BOX, box: "g1", dossier: "d-wing" },
      { ...SENT_BOX, answer_id: "q-junior", box: "g1", dossier: "d-wing" },
      { ...SENT_BOX, answer_id: "q-graph-in", box: "g1", dossier: "d-wing" },
      { ...SENT_BOX, box: ["d1", "d1"], dossier: "d-wing" },
      { ...SENT_BOX, box: "d1", dossier: "d-wing", node_id: "n-secret" },
      { ...SENT_BOX, box: "doc-ledger", dossier: "d-wing" },
      { ...SENT_BOX, dossier: "d-wing" },
      { ...SENT_BOX, box: "d1", dossier: "../d-wing" },
    ];
    for (const form of cases) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, conversationPage("q-documents"), form);
      expect(res.status, JSON.stringify(form)).toBe(404);
      expect(writes(w), JSON.stringify(form)).toEqual([]);
    }
    // A box not the answer's, or a box named twice, in the choosing address: not there either.
    for (const path of [choosePage("q-documents", "q-documents", ["d9"]), choosePage("q-documents", "q-documents", ["d1", "d1"]), choosePage("q-documents", "q-graph-in"), choosePage("q-documents", "q-documents", ["s1"], true)]) {
      expect((await getAs(w, path)).status, path).toBe(404);
    }
  });

  it("SD7: a send without the anti-forgery token is refused before anything is read or written", async () => {
    const w = await signedIn();
    const res = await postAs(w, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier: "d-wing" }, false);
    expect(res.status).toBe(403);
    expect(w.conduit.calls).toEqual([]);
  });

  it("SD8: Send to a dossier with nothing chosen says so, in v9's words, and reads nothing for a dossier", async () => {
    const w = await signedIn();
    const res = await getAs(w, choosePage("q-documents", "q-documents", [], true));
    expect(res.status).toBe(422);
    expect(mainText(res.text)).toContain("Nothing chosen yet. Choose the boxes you want.");
    expect(unescape(mainOf(res.text))).toContain('href="#choose-d1"');
    expect(w.conduit.calls.filter((c) => c.url.startsWith(DOSSIERS))).toEqual([]);
  });

  it("SD9: below the Editor's level the dossiers' own words; a write not answered may or may not have been made", async () => {
    const level = await signedIn("senior", { dossier_write_answer: { status: 403, body: { detail: "editor needed" } } });
    const refused = await postAs(level, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier: "d-wing" });
    expect(refused.status).toBe(403);
    expect(mainText(refused.text)).toContain("You cannot change this case's dossiers. You need to be an editor of the case with the right to record assessments.");
    const silent = await signedIn("senior", { dossier_write_no_answer: true });
    const lost = await postAs(silent, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier: "d-wing" });
    expect(lost.status).toBe(502);
    expect(mainText(lost.text)).toContain("the items may or may not have been added to the dossier");
    // A dossier closed meanwhile: the route's own sentence, on the conversation.
    const closed = await signedIn("senior", { dossier_write_answer: { status: 409, body: { error: "dossier_closed", detail: "This dossier is closed, so it cannot be changed." } } });
    const late = await postAs(closed, conversationPage("q-documents"), { ...SENT_BOX, box: "d1", dossier: "d-wing" });
    expect(late.status).toBe(409);
    expect(mainText(late.text)).toContain("This dossier is closed, so it cannot be changed.");
  });
});

// ---------------------------------------------------------------------------------------------------- whole answers and the drawing (D-206, D-207)

const answersOf = (dossier: string): string => `${DOSSIERS}/${dossier}/answers`;
const selectPage = (conversation: string, answers: string[], send = true): string =>
  `${conversationPage(conversation)}&selecting=1${answers.map((a) => `&select=${a}`).join("")}${send ? "&send=1" : ""}`;
const citePage = (conversation: string, answer: string, what: "cite" | "drawing" = "cite"): string => `${conversationPage(conversation)}&${what}=${answer}`;
const CITED = { action: "cite", what: "answer", answer_id: "q-documents" };
/** The world's senior answers, the debrief's answer moved into the ledger's conversation (two of the reader's own answers in one
 * conversation), and the graph fact's answer carrying its drawing (a trace). */
const twoInOne = (): Record<string, unknown>[] => {
  const sent = askWorld().sent.senior as Record<string, unknown>[];
  for (const a of sent) if (a["id"] === "q-secret") a["conversation_id"] = "q-documents";
  for (const a of sent) if (a["id"] === "q-graph-in") a["trace"] = traceOf();
  return sent;
};
const markingLine = (text: string): string | undefined => /The dossier takes at least the highest marking of what it cites: ([^.]*)\./.exec(text)?.[1];

describe("whole answers and the drawing sent to a dossier (D-206, D-207)", () => {
  it("SA1: Select → the answers' bar → Send to a dossier → the send page → Send cites each answer as the person, said once", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: twoInOne() } });
    const page = await getAs(w, conversationPage("q-documents"));
    expect(page.status).toBe(200);
    const main = unescape(mainOf(page.text));
    // v9's Select on each of the reader's own answers (`askAnswer`'s toggle), sent with the GET form drawn after the turns.
    expect(main).toContain('<input class="govuk-checkboxes__input" id="answer-2-select" name="select" type="checkbox" value="q-documents" form="select-form">');
    expect(main).toContain('<input class="govuk-checkboxes__input" id="answer-4-select" name="select" type="checkbox" value="q-secret" form="select-form">');
    expect(main).toMatch(/<form method="get" action="\/cases\/ask" id="select-form" novalidate><input type="hidden" name="case" value="c-harbour"><input type="hidden" name="conversation" value="q-documents"><input type="hidden" name="selecting" value="1"><\/form>/);
    // v9's bar (line 750): "<n> answer(s) selected", Send to a dossier, Clear.
    expect(main).toMatch(/data-selection-bar data-selection-for="ask-panel" data-word-one="answer selected" data-word-many="answers selected"/);
    expect(main).toContain('<button type="submit" class="app-selection-bar__button" form="select-form" name="send" value="1">Send to a dossier</button>');
    expect(mainText(page.text)).toContain("0 answers selected");

    const sendPage = await getAs(w, selectPage("q-documents", ["q-documents", "q-secret"]));
    expect(sendPage.status).toBe(200);
    const said = mainText(sendPage.text);
    expect(said).toContain("Send to a dossier");
    expect(said).toContain("Which berths does the ledger name?");
    expect(said).toContain("What did the debrief say?");
    expect(said).toContain("The answer, with the names of its sources.");
    expect(said).toContain("Vance runs the handset supply on the quay");
    expect(said).not.toContain("Marchbank paid the night shift");
    const form = unescape(mainOf(sendPage.text));
    for (const [name, value] of [["action", "cite"], ["what", "answer"], ["answer_id", "q-documents"], ["answer_id", "q-secret"]]) expect(form).toContain(`<input type="hidden" name="${name}" value="${value}">`);

    w.conduit.calls.splice(0);
    const sent = await postAs(w, conversationPage("q-documents"), { ...CITED, answer_id: ["q-documents", "q-secret"], dossier: "d-wing" });
    expect(sent.status).toBe(303);
    expect(sent.headers["location"]).toBe(`${conversationPage("q-documents")}#answer-2`);
    expect(writes(w)).toEqual([
      { url: answersOf("d-wing"), body: { question_id: "q-documents", side: "for", comment: "From Ask AI, version 1" } },
      { url: answersOf("d-wing"), body: { question_id: "q-secret", side: "for", comment: "From Ask AI, version 1" } },
    ]);
    const back = await getAs(w, conversationPage("q-documents"));
    expect(mainText(back.text)).toContain("Sent to “Vance runs the handset supply on the quay”: cited 2 Ask AI answers. Open the dossier");
    expect(mainText((await getAs(w, conversationPage("q-documents"))).text)).not.toContain("Sent to a dossier");
  });

  it("SA2: Cite in a dossier on the quiet line opens its dialog (its plain page with scripts off), and Send cites the answer", async () => {
    const w = await signedIn();
    const page = await getAs(w, conversationPage("q-documents"));
    const main = unescape(mainOf(page.text));
    expect(main).toContain(`<a class="govuk-link app-ask-answer__act" href="${citePage("q-documents", "q-documents")}" data-dialog-opener="cite-2">Cite in a dossier</a>`);
    // F7's dialog: its form posts to the conversation's page with the token, the answer's own id alone, the reader's open dossiers.
    const dialog = /<dialog class="app-dialog" id="cite-2"[\s\S]*?<\/dialog>/.exec(main)?.[0] ?? "";
    expect(dialog).toContain('<h2 class="govuk-heading-m" id="cite-2-title">Send to a dossier</h2>');
    expect(dialog).toContain(`<form method="post" action="${conversationPage("q-documents")}" id="cite-2-form"`);
    for (const [name, value] of [["action", "cite"], ["what", "answer"], ["answer_id", "q-documents"]]) expect(dialog).toContain(`<input type="hidden" name="${name}" value="${value}">`);
    expect(dialog).toContain("Vance runs the handset supply on the quay");
    expect(dialog).not.toContain("Marchbank paid the night shift");
    expect(markingLine(textOf(dialog))).toBe("OFFICIAL");
    // Scripts off: the same as a page.
    const plainPage = await getAs(w, citePage("q-documents", "q-documents"));
    expect(plainPage.status).toBe(200);
    expect(unescape(mainOf(plainPage.text))).toContain('<h1 class="govuk-heading-l">Send to a dossier</h1>');
    // Send to a new dossier: started as the person with v9's title alone, then the answer cited.
    w.conduit.calls.splice(0);
    const sent = await postAs(w, conversationPage("q-documents"), { ...CITED, dossier: "new" });
    expect(sent.status).toBe(303);
    expect(writes(w)).toEqual([
      { url: DOSSIERS, body: { hypothesis: "New dossier from Ask AI" } },
      { url: answersOf("d-new"), body: { question_id: "q-documents", side: "for", comment: "From Ask AI, version 1" } },
    ]);
    expect(mainText((await getAs(w, conversationPage("q-documents"))).text)).toContain("Sent to “New dossier from Ask AI”: cited an Ask AI answer.");
  });

  it("SA3: Add this drawing to a dossier, under an answer with its drawing: its dialog, its plain page, and Send cites the answer as the drawing", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: twoInOne() } });
    const page = await getAs(w, conversationPage("q-graph-in"));
    const main = unescape(mainOf(page.text));
    expect(main).toContain(`<a class="app-ask-answer__act" href="${citePage("q-graph-in", "q-graph-in", "drawing")}" data-dialog-opener="drawing-3" aria-label="Add the drawing of the answer to “Who is Vance linked to?” to a dossier">Add this drawing to a dossier</a>`);
    const dialog = /<dialog class="app-dialog" id="drawing-3"[\s\S]*?<\/dialog>/.exec(main)?.[0] ?? "";
    expect(dialog).toContain("Add this drawing to a dossier");
    expect(textOf(dialog)).toContain("The drawing of how “Who is Vance linked to?” was answered: the answer, with the names of its sources.");
    expect(dialog).toContain('<input type="hidden" name="what" value="drawing">');
    // An answer with no drawing offers none, and its drawing's address is not there.
    expect(mainText((await getAs(w, conversationPage("q-documents"))).text)).not.toContain("Add this drawing to a dossier");
    expect((await getAs(w, citePage("q-documents", "q-documents", "drawing"))).status).toBe(404);
    expect((await getAs(w, citePage("q-graph-in", "q-graph-in", "drawing"))).status).toBe(200);
    w.conduit.calls.splice(0);
    const sent = await postAs(w, conversationPage("q-graph-in"), { action: "cite", what: "drawing", answer_id: "q-graph-in", dossier: "d-wing" });
    expect(sent.status).toBe(303);
    expect(writes(w)).toEqual([{ url: answersOf("d-wing"), body: { question_id: "q-graph-in", side: "for", comment: "From Ask AI, the drawing of how it was answered" } }]);
    expect(mainText((await getAs(w, conversationPage("q-graph-in"))).text)).toContain("Sent to “Vance runs the handset supply on the quay”: cited the drawing of an Ask AI answer.");
  });

  it("SA4 (D-207): the marking line says the highest classification of what is sent, as the route read each citation for this reader", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: twoInOne() } });
    expect(markingLine(mainText((await getAs(w, citePage("q-documents", "q-documents"))).text))).toBe("OFFICIAL");
    expect(markingLine(mainText((await getAs(w, citePage("q-documents", "q-secret"))).text))).toBe("SECRET");
    // Both selected: the higher of the two, whatever the order.
    expect(markingLine(mainText((await getAs(w, selectPage("q-documents", ["q-documents", "q-secret"]))).text))).toBe("SECRET");
    expect(markingLine(mainText((await getAs(w, selectPage("q-documents", ["q-secret", "q-documents"]))).text))).toBe("SECRET");
    // Each dialog its own answer's.
    const page = unescape(mainOf((await getAs(w, conversationPage("q-documents"))).text));
    expect(markingLine(textOf(/<dialog class="app-dialog" id="cite-2"[\s\S]*?<\/dialog>/.exec(page)?.[0] ?? ""))).toBe("OFFICIAL");
    expect(markingLine(textOf(/<dialog class="app-dialog" id="cite-4"[\s\S]*?<\/dialog>/.exec(page)?.[0] ?? ""))).toBe("SECRET");
    // The chosen boxes' send page (part 1) is held to the same rule.
    expect(markingLine(mainText((await getAs(w, choosePage("q-documents", "q-secret", ["d1"], true))).text))).toBe("SECRET");
  });

  it("SA5: a reader without the dossier right, or below Editor, is offered no Select, no Cite and no drawing; their addresses are not there; a post is refused at the route", async () => {
    for (const [as, conversation] of [["engineer", "q-documents"], ["junior", "q-junior"]] as const) {
      const w = await signedIn(as, as === "engineer" ? { answer: { status: 200, body: twoInOne() } } : {});
      const page = await getAs(w, conversationPage(conversation));
      expect(page.status, as).toBe(200);
      for (const words of ["Cite in a dossier", "Add this drawing to a dossier", "answers selected", "answer selected"]) expect(mainText(page.text), `${as} ${words}`).not.toContain(words);
      expect(page.text, as).not.toContain('name="select"');
      for (const path of [citePage(conversation, conversation), citePage(conversation, conversation, "drawing"), selectPage(conversation, [conversation])]) expect((await getAs(w, path)).status, `${as} ${path}`).toBe(404);
      expect(w.conduit.calls.filter((c) => c.url.startsWith(DOSSIERS)), as).toEqual([]);
    }
    const w = await signedIn("engineer", { answer: { status: 200, body: twoInOne() } });
    const res = await postAs(w, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" });
    expect(res.status).toBe(403);
    expect(mainText(res.text)).toMatch(/You need the right “[^”]+” to add to a case's dossiers\. Nothing was sent\./);
    expect(writes(w)).toEqual([{ url: answersOf("d-wing"), body: { question_id: "q-documents", side: "for", comment: "From Ask AI, version 1" } }]);
  });

  it("SA6: only the reader's own answers in the conversation shown, and the dossier, are taken from the browser; anything else is not there", async () => {
    const w = await signedIn("senior", { answer: { status: 200, body: twoInOne() } });
    for (const form of [
      { ...CITED, answer_id: "q-junior", dossier: "d-wing" },
      { ...CITED, answer_id: "q-graph-in", dossier: "d-wing" },
      { ...CITED, answer_id: "q-nowhere", dossier: "d-wing" },
      { ...CITED, answer_id: ["q-documents", "q-documents"], dossier: "d-wing" },
      { ...CITED, dossier: "d-wing", question_id: "q-junior" },
      { ...CITED, what: "drawing", answer_id: ["q-documents", "q-secret"], dossier: "d-wing" },
      { ...CITED, what: "drawing", dossier: "d-wing" },
      { ...CITED, what: "everything", dossier: "d-wing" },
      { ...CITED, dossier: "../d-wing" },
    ] as Record<string, string | string[]>[]) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, conversationPage("q-documents"), form);
      expect(res.status, JSON.stringify(form)).toBe(404);
      expect(writes(w), JSON.stringify(form)).toEqual([]);
    }
    for (const path of [selectPage("q-documents", ["q-junior"]), selectPage("q-documents", ["q-graph-in"]), citePage("q-documents", "q-junior"), citePage("q-documents", "q-graph-in"), `${citePage("q-documents", "q-documents")}&drawing=q-documents`, `${selectPage("q-documents", ["q-documents"])}&cite=q-documents`]) {
      expect((await getAs(w, path)).status, path).toBe(404);
    }
  });

  it("SA7: an answer that rests on what the person can no longer see is not cited: the route refuses it as them, and nothing is said sent", async () => {
    const w = await signedIn("senior", { dossier_hidden_answers: ["q-documents"] });
    const notThere = await getAs(w, "/cases/no-such-page");
    w.conduit.calls.splice(0);
    const res = await postAs(w, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" });
    expect(res.status).toBe(404);
    expect(mainText(res.text)).toBe(mainText(notThere.text));
    expect(writes(w)).toEqual([{ url: answersOf("d-wing"), body: { question_id: "q-documents", side: "for", comment: "From Ask AI, version 1" } }]);
    expect(mainText((await getAs(w, conversationPage("q-documents"))).text)).not.toContain("Sent to a dossier");
  });

  it("SA8: a dossier the person may not write to is not written: one not listed for them, or closed, is the page of one not there", async () => {
    const w = await signedIn();
    const notThere = await getAs(w, "/cases/no-such-page");
    for (const dossier of ["d-hidden", "d-shift", "d-nowhere"]) {
      w.conduit.calls.splice(0);
      const res = await postAs(w, conversationPage("q-documents"), { ...CITED, dossier });
      expect(res.status, dossier).toBe(404);
      expect(mainText(res.text), dossier).toBe(mainText(notThere.text));
      expect(writes(w), dossier).toEqual([]);
    }
  });

  it("SA9: a cite without the anti-forgery token is refused before anything is read or written", async () => {
    const w = await signedIn();
    const res = await postAs(w, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" }, false);
    expect(res.status).toBe(403);
    expect(w.conduit.calls).toEqual([]);
  });

  it("SA10: Send to a dossier with nothing selected says so and links to the first Select", async () => {
    const w = await signedIn();
    const res = await getAs(w, `${conversationPage("q-documents")}&selecting=1&send=1`);
    expect(res.status).toBe(422);
    expect(mainText(res.text)).toContain("Nothing selected yet. Select the answers you want to send.");
    expect(unescape(mainOf(res.text))).toContain('href="#answer-2-select"');
  });

  it("SA11: below the Editor's level the dossiers' own words; a write not answered may or may not have been made; closed meanwhile, the route's sentence", async () => {
    const level = await signedIn("senior", { dossier_write_answer: { status: 403, body: { detail: "editor needed" } } });
    const refused = await postAs(level, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" });
    expect(refused.status).toBe(403);
    expect(mainText(refused.text)).toContain("You cannot change this case's dossiers. You need to be an editor of the case with the right to record assessments.");
    const silent = await signedIn("senior", { dossier_write_no_answer: true });
    const lost = await postAs(silent, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" });
    expect(lost.status).toBe(502);
    const closed = await signedIn("senior", { dossier_write_answer: { status: 409, body: { error: "dossier_closed", detail: "This dossier is closed, so it cannot be changed." } } });
    const late = await postAs(closed, conversationPage("q-documents"), { ...CITED, dossier: "d-wing" });
    expect(late.status).toBe(409);
    expect(mainText(late.text)).toContain("This dossier is closed, so it cannot be changed.");
  });
});
