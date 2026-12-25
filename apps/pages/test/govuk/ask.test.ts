/**
 * A case's Ask & Chat as a GOV.UK page, read-only (slice GA1a; ADR-152 decisions 1, 4, 5, 6, 7 and 12; FUNCTIONS row `ask-chat`;
 * scenario AC of `spec/08_ACCEPTANCE_SCENARIOS.md`, written first). `tests/glass_trees/test_govuk_ask_scenario.py` holds the scenario
 * and this file in step (each case's id is a row of the scenario), and holds the fixture's answers to the real route's.
 *
 * There is no React-first proof (`spec/08` had no scenario about asking): the proof is the real service started for the GOV.UK tree,
 * the real page list and a fixture Conduit that serves the real route's answers and refusals over a synthetic world (`askConduit.ts`,
 * `askWorld.json`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a question, an answer, its time, its citations, its engine or what it read missing, or out of order       -> AC1
 *  - a proposal without its state, or a proposal drawn among the answer's facts (rule 5)                        -> AC2
 *  - a gap, a count or a sentence about an answer the reader was not sent; the page filtering what it is sent   -> AC3
 *  - the model's unplaced claims not said, or said as hidden answers                                             -> AC4
 *  - a citation with no title said by its id                                                                     -> AC5
 *  - an empty conversation drawn as an empty list                                                                -> AC6
 *  - an engine not recorded left blank, or the local engine not named in the workspace's words                    -> AC7
 *  - a refusal told apart from a path nothing serves, or another route reached through `case`                    -> AC8
 *  - a failed read drawn as an empty conversation, an ended session not said                                     -> AC9
 *  - a missing or misshapen field read as empty, or a null the route's models send refused (an unnamed asker)     -> AC10
 *  - the conversation read twice, a view's conversation asked, the browser's headers sent on, a write           -> AC11
 *  - an internal id on the page, or who asked                                                                    -> AC12
 *  - a form, a control, a skipped heading, a stop out of order                                                   -> AC13
 *  - a script, a handler, an inline style                                                                        -> AC14
 *  - a field neither drawn nor named as left out, a left-out field that changes the page                         -> AC15
 *  - an answer of one of the three kinds drawn or left out other than as the route sends it                      -> AC16
 *  - the page in the Default tree, left out of the lists, words written twice where the package has them         -> AC17
 * Every planted fault is the real page (or the real view, or the real file) with one thing changed, run through the same function that
 * finds nothing in the real one (AC18, rule 15).
 *
 * **0.7.6 P1, the page redesigned** (F6's `askPanel` parts; `ask-page.test.ts` holds what is new). The address with the case alone is now
 * the start page, and each conversation is its own page (`&conversation=<id>`), so a check of every answer reads the start page and then
 * each conversation it lists (`wholeAs`), and a check of one page's structure reads that page. Each case is carried by name; what each
 * now reads is said where it changed.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";
import type * as Real from "@ospreyflow/glass-shared";
import { candidateLabel, candidateSource, utcStampOf } from "@ospreyflow/glass-shared";

import { sharedPackageEntries } from "../../scripts/sharedEntries.mjs";
import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import type * as Stub from "../../server/types/glassShared.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ASK_FORM_WORDS, ASK_WORDS, CENSUS, askView } from "../../server/views/askWords.js";
import { traceOf } from "./askTrace.js";
import { refusalWords } from "../../server/views/studioWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { FOOTER_HREFS } from "../support/footerStops.js";
import { FRAME_READS, GLASS_PLACE_HREFS } from "../support/frameRead.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { UNKNOWN_BEARER, askConduit, askWorld } from "./askConduit.js";
import type { Answer, AskConduit, AskConduitOptions, World } from "./askConduit.js";
import { closedAddress } from "./pageChecks.js";
import { withoutCaseBar } from "../support/caseBar.js";

// The compiled service is checked against `server/types/glassShared.d.ts`; this holds each declaration the page added to the package's
// own, so that a shape the package changes and the stub still has as it was fails `npm run typecheck`.
type Conforms<R, S> = R extends S ? true : never;
export const ASK_STUB_CONFORMS_TO_THE_PACKAGE: [
  Conforms<typeof Real.candidateLabel, typeof Stub.candidateLabel>,
  Conforms<typeof Real.candidateSource, typeof Stub.candidateSource>,
  Conforms<Real.EmailCandidate, Stub.EmailCandidate>,
  Conforms<Stub.EmailCandidate, Real.EmailCandidate>,
] = [true, true, true, true];

const PAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]): string => readFileSync(join(...parts), "utf8");

const PATH = "/cases/ask";
const NOWHERE = "/nothing-is-served-here";
const WORLD: World = askWorld();
const CASE = WORLD.case_id;
const pageOf = (id: string): string => `${PATH}?case=${encodeURIComponent(id)}`;
const THE_PAGE = pageOf(CASE);
const THE_READ = `GET /v1/investigations/${CASE}/questions`;
/** One render's reads, in order (slice GA1b): the conversation (the case's gate), then whether to offer the question's form. */
const THE_READS = [THE_READ, "GET /v1/me/rights", "GET /v1/investigations"];
/** D-157: for a reader the form would be offered to, the case's engines once, to know whether any model is ready yet. */
const ENGINES_READ = "GET /v1/investigations/c-harbour/models/engines";

// ------------------------------------------------------------------------------------------------ the world

const conduits: AskConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface Options extends Partial<Omit<AskConduitOptions, "readers">> {
  /** Which of the world's readers is signed in. */
  as?: string;
  tree?: "govuk";
  conduitUrl?: string;
  unknownBearer?: boolean;
}

interface Signed {
  app: Express;
  conduit: AskConduit;
  token: string;
  cookie: string;
  csrf: string;
}

async function signedIn(options: Options = {}): Promise<Signed> {
  const token = bearer();
  const { as = "senior", tree, conduitUrl, unknownBearer, ...answers } = options;
  const conduit = await askConduit({ ...answers, readers: unknownBearer === true ? [] : [{ token, key: as }] });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: tree ?? "govuk",
    forward: { conduitUrl: conduitUrl ?? conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  if (res.status !== 302) throw new Error(`sign-in answered ${res.status}`);
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, token, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: Signed, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const calls = (c: AskConduit): string[] => c.calls.map((call) => `${call.method} ${call.url}`);

/** 0.7.6 P1: the start page, with every turn of every conversation it lists put into its main landmark, in the order listed (each
 * conversation is its own page now). A page that is not the start page's 200 is returned as it is. */
async function wholeOf(get: (path: string) => Promise<{ status: number; text: string }>): Promise<{ status: number; text: string }> {
  const start = await get(THE_PAGE);
  if (start.status !== 200) return start;
  const hrefs = [...new Set([...mainOf(start.text).matchAll(/href="(\/cases\/ask\?case=[^"]*&amp;conversation=[^"]*)"/g)].map((m) => unescape(m[1] as string)))];
  const turns: string[] = [];
  for (const href of hrefs) {
    const text = (await get(href)).text;
    turns.push(/<ol class="app-ask-panel__turns">[\s\S]*?<\/ol>\s*(?=<div class="app-dense"|<form|<p|<\/section>)/.exec(text)?.[0] ?? "");
    // D-206/D-207: the marking line of each answer's dialog, which draws the classification of what it cites.
    for (const m of text.matchAll(/<p class="govuk-body-s app-send-dossier__marking">[^<]*<\/p>/g)) turns.push(m[0]);
  }
  return { status: 200, text: start.text.replace("</main>", `${turns.join("")}</main>`) };
}

/** The page as one reader is drawn it, from the route's answers to them (or from `sent` in their place): the start page and every
 * conversation's turns (`wholeOf`). */
async function pageAs(key: string, sent?: unknown): Promise<{ status: number; text: string }> {
  const w = await signedIn({ as: key, ...(sent === undefined ? {} : { answer: { status: 200, body: sent } }) });
  return wholeOf(async (path) => {
    const res = await getAs(w, path);
    return { status: res.status, text: res.text };
  });
}

/** One page alone, as one reader is drawn it: the start page, or a conversation's (0.7.6 P1). */
async function onePageAs(key: string, path = THE_PAGE, sent?: unknown): Promise<{ status: number; text: string }> {
  const w = await signedIn({ as: key, ...(sent === undefined ? {} : { answer: { status: 200, body: sent } }) });
  const res = await getAs(w, path);
  return { status: res.status, text: res.text };
}

/** One signed-in senior whose fixture is sent each body in turn: for a check that draws many pages, one sign-in and one fixture. */
async function manyPages(first: unknown): Promise<(sent: unknown) => Promise<{ status: number; text: string }>> {
  const answer = { status: 200, body: first };
  const w = await signedIn({ answer });
  return async (sent) => {
    answer.body = sent;
    return wholeOf(async (path) => {
      const res = await getAs(w, path);
      return { status: res.status, text: res.text };
    });
  };
}

// ------------------------------------------------------------------------------------------------ reading a page

// The case bar is the frame's, as the sign-out is (0.7.5 batch 8): this page's own checks are of its own content.
const strip = (html: string): string => withoutCaseBar(html).replace(/<!--[\s\S]*?-->/g, "");
const attr = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
/** The two things that differ between two renders of the same thing: the script nonce and the session's anti-forgery token. */
const steady = (html: string): string =>
  html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=")[^"]*/g, "$1T").replace(/(name="_csrf" value=")[^"]*/g, "$1T");
const unescape = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function mainOf(html: string): string {
  const found = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html));
  return found ? (found[1] as string) : "";
}
const mainText = (html: string): string => unescape(textOf(mainOf(html)));

/** Each question's own part of the page: the turns of the conversations (0.7.6 P1: `askPanel`'s list of turns). */
function entriesOf(html: string): string[] {
  return mainOf(html).split(/<li class="app-ask-panel__turn">/).slice(1);
}
const entryText = (html: string): string => unescape(textOf(html));

interface Stop {
  tag: string;
  href: string | undefined;
  text: string;
}

function focusable(html: string): Stop[] {
  const stops: Stop[] = [];
  for (const m of strip(html).matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>|<(input|select|textarea)\b([^>]*)>/g)) {
    const tag = (m[1] ?? m[4]) as string;
    const attrs = (m[2] ?? m[5]) as string;
    if (tag === "input" && /\stype="hidden"/.test(attrs)) continue;
    if (tag === "a" && attr(attrs, "href") === undefined) continue;
    if (attr(attrs, "tabindex") === "-1") continue;
    const href = attr(attrs, "href");
    // As a screen reader names it: its own label for one that carries it (0.7.5 slice A1: the pack's button takes its words as text, so a
    // control's question is in its `aria-label`, where a visually hidden part of its words was before).
    const named = attr(attrs, "aria-label");
    stops.push({ tag, href: href === undefined ? undefined : unescape(href), text: unescape(named ?? textOf(m[3] ?? "")) });
  }
  return stops;
}

const headings = (html: string): { level: number; text: string }[] =>
  [...strip(html).matchAll(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g)].map((m) => ({ level: Number(m[1]), text: unescape(textOf(m[3] as string)) }));

/** Every fault in a page's structure, in words (AC13). */
function structureProblems(html: string): string[] {
  const page = strip(html);
  const found: string[] = [];
  if (!/<html\b[^>]*\slang="en-GB"/.test(page)) found.push('the page is not lang="en-GB"');
  if (!/<title>[^<]+<\/title>/.test(page)) found.push("the page has no title");
  const mains = [...page.matchAll(/<main\b([^>]*)>/g)];
  if (mains.length !== 1) found.push(`the page has ${mains.length} main landmarks, not one`);
  const mainId = attr((mains[0]?.[1] as string | undefined) ?? "", "id");
  if ([...page.matchAll(/<header\b/g)].length !== 1) found.push("the page has not exactly one header (banner) landmark");
  const first = focusable(page)[0];
  if (!first || first.href !== `#${mainId}` || !/skip to main content/i.test(first.text)) found.push(`the first stop is not the skip link (it is ${JSON.stringify(first)})`);
  const h = headings(mainOf(page));
  if (h.filter((x) => x.level === 1).length !== 1) found.push(`the main landmark has ${h.filter((x) => x.level === 1).length} headings of the first level, not one`);
  h.forEach((x, i) => {
    const before = h[i - 1]?.level ?? 0;
    if (x.level > before + 1) found.push(`the heading ${JSON.stringify(x.text)} skips from level ${before} to ${x.level}`);
  });
  // An answer's actions (slice GA1e: a Viewer's *Save as a view*) are AC70's, not this read-only page's controls.
  const actionless = page.replace(/<form\b[^>]*>(?:(?!<\/form>)[\s\S])*name="answer_id"[\s\S]*?<\/form>/g, "");
  const forms = [...actionless.matchAll(/<form\b([^>]*)>/g)].map((f) => `${attr(f[1] as string, "method") ?? ""} ${attr(f[1] as string, "action") ?? ""}`);
  if (forms.some((f) => f !== "post /session/sign-out")) found.push(`a form that is not the sign-out: ${forms.join("; ")}`);
  if (/<(form|button|input|select|textarea)\b/.test(mainOf(actionless))) found.push("the main landmark holds a control or a form");
  if (/<(ol|ul)\b[^>]*>\s*<\/\1>/.test(mainOf(page))) found.push("the page draws an empty list");
  return found;
}

/** The page's stops, in order: the skip link, the frame's sign-out and account link, the way back to the case, the way back to Home,
 * the frame's footer (AC13). */
const STOPS = ["#main", "/", ...GLASS_PLACE_HREFS, "/account", "Sign out", `/cases?case=${CASE}`, "/", ...FOOTER_HREFS];
/** The Viewer's stops on the world's conversation (slice GA1e): each answer with items carries *Save as a view*, its name and its button,
 * between the frame's account link and the way back. A pin added to, not rewritten (the owner's rule 5 widening). */
// 0.7.5 slice A1: the view's name is named for a screen reader by its question too (the pack's field, its `aria-label`).
// FC1 (C-0154, Q1 (a)): a Viewer is offered no action under an answer (Save as a view is the cap page's alone).
// 0.7.6 P1: the start page lists the reader's conversation, a link before the ways back.
const VIEWER_STOPS = ["#main", "/", ...GLASS_PLACE_HREFS, "/account", "Sign out", `/cases/ask?case=${CASE}&conversation=q-junior`, `/cases?case=${CASE}`, "/", ...FOOTER_HREFS];
/** The Viewer's conversation page (0.7.6 P1): the conversation said (not a link), New conversation, then its one turn's links (none: its
 * graph fact stands for an item, but a Viewer is offered no *Show on the graph*) but its source number, the ways back. */
const VIEWER_CONVERSATION_STOPS = ["#main", "/", ...GLASS_PLACE_HREFS, "/account", "Sign out", `/cases/ask?case=${CASE}`, `/help/ask-safeguards?case=${CASE}`, "#answer-1-v1-src-1", "Wrong?", `/cases?case=${CASE}`, "/", ...FOOTER_HREFS];
const stopProblems = (html: string, want: string[] = STOPS): string[] => {
  const made = focusable(html).map((s) => s.href ?? s.text);
  return JSON.stringify(made) === JSON.stringify(want) ? [] : [`the page's stops are ${JSON.stringify(made)}, not ${JSON.stringify(want)}`];
};

/** Every thing in a page that needs a script, an inline rule or a tab stop out of order (AC14). */
function scriptsOffProblems(html: string): string[] {
  const page = strip(html);
  const found: string[] = [];
  for (const s of page.matchAll(/<script\b([^>]*)>/g)) {
    if (attr(s[1] as string, "type") !== "application/json") found.push(`a script element that is not a data block: <script${s[1] as string}>`);
  }
  if (/\son[a-z]+\s*=/i.test(page)) found.push("an event-handler attribute");
  if (/\sstyle\s*=/i.test(page)) found.push("an inline style attribute");
  if (/<style\b/i.test(page)) found.push("a style element");
  if (/javascript:/i.test(page)) found.push("a javascript: address");
  if (/<[a-z][a-z0-9]*\b[^>]*\shidden(?=[\s=>])(?![^>]*type="hidden")/i.test(page)) found.push("something hidden that only a script could show");
  for (const t of page.matchAll(/\stabindex="(-?\d+)"/g)) if (Number(t[1]) > 0) found.push(`a tab stop of ${t[1] as string}`);
  return found;
}

/** What the refusal must be: the unknown path's page, byte for byte but for the script nonce. */
const refusalProblems = (refused: { status: number; text: string }, unknown: { status: number; text: string }): string[] =>
  refused.status === unknown.status && steady(refused.text) === steady(unknown.text) ? [] : ["the refusal is not the page of a path nothing serves"];

function inOrderProblems(text: string, words: string[]): string[] {
  let at = 0;
  for (const word of words) {
    const next = text.indexOf(word, at);
    if (next === -1) return [`${JSON.stringify(word)} is not on the page after ${JSON.stringify(text.slice(Math.max(0, at - 60), at))}`];
    at = next + word.length;
  }
  return [];
}

// ------------------------------------------------------------------------------------------------ what the page should draw

const ASKED = (when: string): string => `Asked on ${utcStampOf(when)}`;
/** 0.7.6 P1: who asked, said as v9 says it of the reader's own question ("You, 10:05"), never by name. */
const YOU = (when: string): string => `You, ${utcStampOf(when)}`;
// An accepted proposal is inferred, never confirmed (rule 5): slice GA1c says so in its state.
const STATE = { pending: "proposed by the model, not yet reviewed", accepted: "accepted, inferred", rejected: "rejected", placed: "placed on a board" };
const PROPOSED = "Proposed by the model";
const PROPOSAL_NOTE = "A proposal is the model's suggestion, not a fact. Accepting one adds it to the case as inferred, not as confirmed.";

/** What each answer of the world must say, in order, written out here: not made by the page's own words. 0.7.6 P1: each sentence's source
 * numbers follow it; the quiet line says the model and whether it stayed on this service; Sources lists what is cited; an answer kept before
 * AS-17 says, under it, the model not recorded and what was read, as before. */
const EXPECTED: Record<string, string[]> = {
  "q-old": [
    YOU("2026-08-14T08:05:00Z"),
    "What did we hold before the summer?",
    "Only the ledger.",
    "[1]",
    "Suggested by AI",
    "Sources (1)",
    "Quay ledger, March",
    "The model that answered was not recorded",
    "What was read was not recorded",
  ],
  "q-documents": [
    YOU("2026-09-02T09:30:00Z"),
    "Which berths does the ledger name?",
    "The ledger names berth four.",
    "[1]",
    "It does not say who used it.",
    "[2]",
    "Suggested by AI",
    "granite4-test",
    "Stayed on this service",
    "Sources (2)",
    "Quay ledger, March",
    "a document with no title",
    "Read: 2 documents, 0 items and 0 links; 1 document has no text to read.",
    PROPOSED,
    PROPOSAL_NOTE,
    "Person · MERCER, Dana · 82%",
    STATE.pending,
    "Organisation · Harbour Holdings · 74%",
    STATE.accepted,
    "Location · Berth four · 31%",
    STATE.rejected,
    "2 of the model's claims could not be matched to what it read",
  ],
  "q-graph-in": [
    YOU("2026-09-20T14:00:00Z"),
    "Who is Vance linked to?",
    "Vance is an associate of Marchbank.",
    "[G-1]",
    "Suggested by AI",
    "claude-test",
    "Left this service",
    "Sources (1)",
    "[G-1]",
    "Graph fact: VANCE, Callum, associate of, MARCHBANK, Lewis",
    "No documents were read: the answer comes from the links and events (read: 0 documents, 2 items, 1 link and 3 events).",
  ],
  // ADR-098 Amendment 11 (0.7.6 item 2.2): the junior's own turn, over the same graph facts as q-graph-in, its engine not recorded.
  "q-junior": [
    YOU("2026-11-20T09:00:00Z"),
    "Is Vance linked to anyone?",
    "Vance is linked to Marchbank.",
    "[G-1]",
    "Suggested by AI",
    "Sources (1)",
    "Graph fact: VANCE, Callum, associate of, MARCHBANK, Lewis",
    "The model that answered was not recorded",
    "No documents were read: the answer comes from the links and events (read: 0 documents, 2 items, 1 link and 3 events).",
  ],
  "q-secret": [
    YOU("2026-10-03T07:10:00Z"),
    "What did the debrief say?",
    "The debrief names the night shift.",
    "[1]",
    "Suggested by AI",
    "granite4-test",
    "Stayed on this service",
    "Sources (1)",
    "Harbour master's debrief",
    "Read: 1 document, 0 items and 0 links.",
  ],
  "q-case": [
    YOU("2026-11-04T18:20:00Z"),
    "Where is the Kestrel mentioned?",
    "The Kestrel is in the ledger.",
    "[S-1]",
    "Suggested by AI",
    "granite4-case-test",
    "Stayed on this service",
    "Sources (1)",
    "[S-1]",
    "Person: VANCE, Callum · Sounds like 'Kestrel'",
    "Read from the whole case: 3 matches found in the case: 1 document whole, 1 document by the passage found and 1 other record. Whole case finds things by their names and words, not by what they mean.",
  ],
};

/** Every fault in the conversation as drawn against what was sent: the same function reads the real page and each planted one. */
function conversationProblems(html: string, sent: { id: string }[]): string[] {
  const entries = entriesOf(html);
  const found: string[] = [];
  if (entries.length !== sent.length) found.push(`${entries.length} answers were drawn for ${sent.length} sent`);
  sent.forEach((answer, i) => {
    const text = entryText(entries[i] ?? "");
    found.push(...inOrderProblems(text, EXPECTED[answer.id] as string[]).map((p) => `${answer.id}: ${p}`));
  });
  return found;
}

/** The proposals' own part of an answer, and the rest of it (the question, the answer and its facts). */
function split(entry: string): { rest: string; proposals: string } {
  const at = entry.indexOf(`<h3>${PROPOSED}</h3>`);
  return at === -1 ? { rest: entry, proposals: "" } : { rest: entry.slice(0, at), proposals: entry.slice(at) };
}

/** Rule 5: each proposal is under its own heading with its state in words, and is said nowhere else on the page (AC2). */
function proposalProblems(html: string, sent: Answer[]): string[] {
  const found: string[] = [];
  sent.forEach((answer, i) => {
    const { proposals } = split(entriesOf(html)[i] ?? "");
    // A pending proposal's review forms (slice GA1c) are not its words.
    const items = [...proposals.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => entryText((m[1] as string).replace(/<form\b[\s\S]*?<\/form>/g, "")).trim());
    const want = (answer.candidates as unknown as Real.EmailCandidate[]).map((c) => `${candidateLabel(c)} · ${candidateSource(c)} ${STATE[c.status]}`);
    if (JSON.stringify(items) !== JSON.stringify(want)) found.push(`${answer.id}: the proposals are ${JSON.stringify(items)}, not ${JSON.stringify(want)}`);
    for (const candidate of answer.candidates as unknown as Real.EmailCandidate[]) {
      const named = candidateLabel(candidate).split(" · ")[1] as string;
      const outside = mainText(html.replace(proposals, ""));
      // "Berth four" is also in an answer's own words in lower case; the proposal's name is matched as it is written.
      if (outside.includes(named)) found.push(`${answer.id}: the proposal ${JSON.stringify(named)} is also drawn outside the proposals`);
    }
  });
  return found;
}

/** Words that would say, or count, what the reader was not sent (rule 3; AC3 and AC4). */
const ABOUT_HIDDEN = /\bhidden\b|\bwithheld\b|\bnot shown\b|\bleft out\b|\bmay not see\b|\bnot available to you\b|\bother answers?\b|\bsome answers?\b|\banswers? (?:are|is) missing\b|\bshowing \d+\b|\b\d+ (?:questions?|answers?)\b/i;
const hiddenProblems = (html: string): string[] => {
  // 0.7.6 P1: the conversations list's second line counts each listed conversation's own questions, as sent (v9's "Today · 2 questions"),
  // and the composer's limit line the reader's own; neither says anything of what was not sent.
  const own = html.replace(/<ul class="app-ask-conversations"[\s\S]*?<\/ul>/g, "").replace(/<p class="app-ask-composer__note" data-ask-composer-note>[\s\S]*?<\/p>/g, "");
  const said = ABOUT_HIDDEN.exec(mainText(own));
  return said ? [`the page says ${JSON.stringify(said[0])}`] : [];
};

/** Every identifier of the world: none may be on the page, but the case's own id in the one link back to it (AC12). */
function identifiers(world: World): string[] {
  const ids = new Set<string>();
  const add = (value: unknown): void => {
    if (typeof value === "string" && value !== "") ids.add(value);
  };
  for (const r of Object.values(world.readers)) add(r.id);
  for (const name of Object.values(world.names)) add(name);
  for (const item of [...world.view.nodes, ...world.view.links, ...world.outside_the_view, ...world.candidates, ...world.entries]) add(item.id);
  add(world.unit);
  add("n-accepted");
  add("a".repeat(64));
  add("char span");
  return [...ids];
}
const idProblems = (html: string): string[] => {
  // A proposal's id is a review form's hidden value (slice GA1c, AC43), never the page's words.
  // An answer's id is its actions' hidden value (slice GA1e, AC67), never the page's words.
  // A marker's link (0.7.5 slice A3, REQ-004) is the page's own address with the answer's id and the marker's place, never an item's id.
  const page = strip(html)
    .replace(/<input type="hidden" name="candidate" value="[^"]*">/g, "")
    .replace(/<input type="hidden" name="answer_id" value="[^"]*">/g, "")
    .replace(/ href="\/cases\/ask\?case=[^"&]*&amp;answer=[^"&]*&amp;marker=[gs][0-9]+#marker"/g, "")
    // 0.7.6 P1: a conversation is named by its first question's id (ADR-098 Amendment 11), in its page's address, in a follow-up's hidden
    // field and in a review's (for the way back), never in the page's words.
    // 0.7.6 item 3.10: *Choose for a dossier* names the answer's own id in the conversation's address, as Revise does.
    // D-206: Cite in a dossier and Add this drawing name the answer's own id in the conversation's address too, and Select is its value.
    .replace(/ (?:href|action)="\/cases\/ask\?case=[^"&]*&amp;conversation=[^"&#]*(?:&amp;revise=[^"&#]*(?:&amp;leave=[ds][0-9]+)?|&amp;choose=[^"&#]*(?:&amp;box=[dgs][0-9]+)*|&amp;(?:cite|drawing)=[^"&#]*)?(?:#[^"]*)?"/g, "")
    .replace(/ name="select" type="checkbox" value="[^"]*"/g, "")
    .replace(/<input type="hidden" name="(?:conversation|conversation_id)" value="[^"]*">/g, "");
  const found = identifiers(WORLD).filter((id) => page.includes(id)).map((id) => `the page holds ${JSON.stringify(id)}`);
  // 0.7.6 P1: the page's own address (the composer posts to it; New conversation and each conversation link to it) carries the case too.
  const caseElsewhere = page.split(`href="/cases?case=${CASE}"`).join("").replace(/ (?:href|action)="\/cases\/ask\?case=[^"]*"/g, "")
    // 0.7.6 P2 and F4: the Ask safeguards guide's links (the heading's, the composer's; the row's left it, adviser 051, each checklist row's About) carry the case
    // for the guide's way back to Ask AI.
    .replace(/ href="\/help\/ask-safeguards\?[^"]*case=[^"&]*[^"]*"/g, "");
  if (caseElsewhere.includes(CASE)) found.push("the case's id is on the page outside the link back to it");
  return found;
};

const emptyProblems = (html: string): string[] => {
  const found: string[] = [];
  if (!mainText(html).includes("Nobody has asked a question in this case yet")) found.push("no question is not said in words");
  if (/<(ol|ul|li|table)\b/.test(mainOf(html))) found.push("no question is drawn as a list");
  return found;
};

const failedProblems = (res: { status: number; text: string }): string[] => {
  const found: string[] = [];
  if (res.status !== 502) found.push(`a failed read answered ${res.status}`);
  if (!/<p role="alert">[^<]*could not be read/.test(mainOf(res.text))) found.push("the failure is not said as an alert");
  if (/<(ol|ul|li|table|h2)\b/.test(mainOf(res.text))) found.push("a failed read draws a conversation or part of one");
  if (mainText(res.text).includes("Nobody has asked")) found.push("a failed read is said as no question");
  return found;
};

const callProblems = (made: string[], want: string[]): string[] => (JSON.stringify(made) === JSON.stringify(want) ? [] : [`the page asked ${JSON.stringify(made)}, not ${JSON.stringify(want)}`]);

// ------------------------------------------------------------------------------------------------ the sources

// 0.7.5 slice A1: the template moved to `views/`, on the pack's components.
// 0.7.6 P1: the conversations and the parts' parameters are worked out in `server/views/askPanel.ts`, held to the same checks.
const SOURCES = ["server/ask.ts", "server/views/askWords.ts", "server/views/askPanel.ts", "server/views/askRevise.ts", "views/ask.njk"];
const sourcesOfThePage = (): { name: string; text: string }[] => SOURCES.map((name) => ({ name, text: read(PAGES_DIR, name) }));
const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$|\{#[\s\S]*?#\}/gm, "");
/** The page does not choose what is drawn: no call in its code removes, cuts, sorts or turns a row round (decision 5; rule 3). */
const CHOOSING = /\.(?:filter|slice|splice|sort|toSorted|reverse|toReversed|shift|pop|find|findIndex)\s*\(|\b(?:continue|break)\s*;|\|\s*(?:sort|reverse|first|last|batch|slice|reject|select|selectattr|rejectattr)\b|\{%-?\s*if\s+(?:candidate|proposal)\.status/;
const choosingProblems = (sources: { name: string; text: string }[]): string[] =>
  sources
    .map((s) => ({ ...s, text: withoutComments(s.text) }))
    .filter((s) => CHOOSING.test(s.text))
    .map((s) => `${s.name} chooses what is drawn: ${CHOOSING.exec(s.text)?.[0] ?? ""}`);
const AMERICAN = /\b(?:color|colors|organization|organizations|center|centers|authorize|authorized|behavior|license|licenses|analyze|favorite|catalog)\b/i;
/** What the shared package already writes and the page must import, never write again: a proposal's name and source, and a moment. */
const SHARED_WRITING = ["found by Stanza", "marked by hand", "(no name)", "family_name", "getUTCHours", "toLocaleDateString"];

// ------------------------------------------------------------------------------------------------ the census and the strict reader

type Model = keyof typeof CENSUS;

/** A different valid value for each field of each model: a drawn field must change the page with it, a left-out field must not. */
const OTHER: Record<Model, Record<string, unknown>> = {
  QuestionAnswer: {
    // 0.7.6 P1: `author` is drawn only as whether the reader asked it ("You"), so another value is none: someone else's question.
    id: "q-renamed", author: null, author_name: "Someone Else", question: "Another question?", answer: "Another answer.",
    citations: [], candidates: [], unplaced: 9, created_at: "2025-01-03T04:05:00Z", graph_citations: [], engine: "openai",
    model: "another-model", read: null, search_citations: [],
    // FC10 (the owner's ruling of 9 December): the world's pending proposal said to be already in the dataset changes its state words.
    in_dataset: ["cand-pending"],
    // ADR-098 Amendment 11 (0.7.6 item 2.2): drawn since P1 (the conversation's address; "Carried forward" in the trace).
    conversation_id: "conv-renamed", carried: 4,
    // ADR-098 Amendment 12 (0.7.6 item 2.3): drawn since P1b (the versions as tabs, "Revised by you"): the two that only group answers are
    // held by `ask-revise.test.ts`, as the world has one answer to a conversation.
    revision_of: "q-first", version: 2, revision: { revises: "q-first", note: "Wrong berth.", left_out: [], engine: null, changed: ["note"] },
    // AS-12 (0.7.6 item 2.1): the flag line, drawn since P1.
    flagged: [{ document_id: "doc-planted", question_id: null, source: null, node_ids: [], title: "Gate report", signs: ["override"] }],
    // AS-13 (0.7.6 item 2.4): the sentences and their "No source" marks, drawn since P1.
    sentences: [{ start: 0, end: 4, sourced: false }],
    // AS-17 (0.7.6 item 2.5): "How this was answered" and the checklist, drawn since P1; another trace, read strictly.
    trace: traceOf({ used: 9, carried: 2 }),
    // S.6: the guide sections a help answer cites, drawn in Sources since P1.
    help_citations: [{ number: 1, label: "[H-1]", guide: "User guide", section: "Another section" }],
    // 3.13: the asker's "Wrong?" mark, left out by P1 and drawn since 0.7.7 W3 (Marked as wrong, and Undo, on the reader's own answer).
    marked_wrong: true,
    // ADR-098 Amendment 16 (proposed): the names in "What it read", drawn for the asker's own answer.
    read_names: { names: [{ id: "n-renamed", name: "Another item", type: "Vessel" }], more: 3 },
  },
  Citation: { document_id: "doc-renamed", title: "Another title", classification: "SECRET" },
  ExtractionCandidateRecord: {
    id: "cand-renamed", document_id: "doc-renamed", entity_type: "Vehicle", properties: { name: "Another name" }, confidence: 0.11,
    model: "stanza:9", locator: "char span 5-9", excerpt_hash: "b".repeat(64), handling: { classification: "TOP SECRET" }, status: "rejected",
    owning_unit: "another-unit", created_by: "acct-other", created_at: "2025-01-03T04:05:00Z", reviewed_by: "acct-other",
    reviewed_at: "2025-01-03T04:05:00Z", node_id: "n-renamed", dataset_id: "ds-renamed", view_id: "v-renamed",
    placed_board_id: "b-renamed", placed_item_id: "i-renamed", review_reason: "another reason",
  },
  GraphCitation: { number: 7, label: "[G-7]", node_ids: ["n-renamed"], link_ids: ["l-renamed"], about: "Something else", classification: "SECRET" },
  SearchCitation: { number: 7, label: "[S-7]", name: "Another record", type: "Vessel", why: "Another reason", node_ids: ["n-renamed"], classification: "SECRET" },
  ReadSummary: {
    read_from: "case", documents: 41, documents_without_text: 7, items: 33, links: 29, events: 17, selected: 99, first_selected: "Another first",
    found: 55, passages: 9, limited_reason: "Searching by names only.", counts_exact: false, more: true,
  },
};

/** The fields each model lets be null, which the route then sends as null (`test_govuk_ask_scenario.py` holds this to the
 * models' own annotations): drawn from when null, and no other field is (AC10). */
const NULLABLE: Record<Model, string[]> = {
  QuestionAnswer: ["author", "author_name", "engine", "model", "read", "conversation_id", "revision_of", "revision", "trace", "read_names"],
  // D-207: a citation's classification is null when the reader is given none of what it stands for.
  Citation: ["title", "classification"],
  ExtractionCandidateRecord: ["created_by", "reviewed_by", "reviewed_at", "node_id", "dataset_id", "view_id", "placed_board_id", "placed_item_id", "review_reason"],
  GraphCitation: ["classification"],
  SearchCitation: ["classification"],
  ReadSummary: ["first_selected", "limited_reason"],
};

/** Every field the strict reader takes as null where the model does not, or refuses as null where the model allows it. */
function nullProblems(reads: (sent: Answer[]) => boolean): string[] {
  const found: string[] = [];
  for (const model of Object.keys(CENSUS) as Model[]) {
    for (const field of [...CENSUS[model].drawn, ...CENSUS[model].left]) {
      const drawn = reads(withField(model, field, null));
      if (NULLABLE[model].includes(field) && !drawn) found.push(`${model}.${field} may be null, and a null is refused`);
      if (!NULLABLE[model].includes(field) && drawn) found.push(`${model}.${field} may not be null, and a null is drawn from`);
    }
  }
  return found;
}

/** Every record of one model in a list of answers: the answers themselves, or what they hold. */
function recordsOf(model: Model, sent: Answer[]): Record<string, unknown>[] {
  if (model === "QuestionAnswer") return sent;
  if (model === "Citation") return sent.flatMap((a) => a.citations);
  if (model === "ExtractionCandidateRecord") return sent.flatMap((a) => a.candidates);
  if (model === "GraphCitation") return sent.flatMap((a) => a.graph_citations);
  if (model === "SearchCitation") return sent.flatMap((a) => a.search_citations);
  return sent.flatMap((a) => (a.read === null ? [] : [a.read]));
}

/** The route's answers with one field changed, in every record of its model (or removed, `value` undefined, from the first). */
function withField(model: Model, field: string, value: unknown): Answer[] {
  const sent = tracedWorld();
  const records = recordsOf(model, sent);
  expect(records.length, model).toBeGreaterThan(0);
  if (value === undefined) delete (records[0] as Record<string, unknown>)[field];
  else if (typeof value === "string" && (field === "id" || field === "document_id")) records.forEach((r, i) => (r[field] = `${value}-${i}`));
  else for (const r of records) r[field] = value;
  return sent;
}

/** The world's senior answers, the third (a graph fact's) carrying a trace (0.7.6 P1): a field drawn only in "How this was answered"
 * (`carried`) is drawn there. The others carry none, as the route sends them, so what an older answer says is drawn too. */
function tracedWorld(): Answer[] {
  const sent = askWorld().sent.senior;
  (sent[2] as Answer)["trace"] = traceOf();
  return sent;
}

type Census = Record<string, { readonly drawn: readonly string[]; readonly left: readonly string[] }>;

/** Every field a census says is drawn that changes nothing, and every field it says is left out that changes the page (AC15). */
async function censusProblems(census: Census, only?: string): Promise<string[]> {
  const found: string[] = [];
  const first = tracedWorld();
  const draw = await manyPages(first);
  const base = await draw(first);
  if (base.status !== 200) return [`the page answered ${base.status}`];
  for (const [model, { drawn, left }] of Object.entries(census)) {
    if (only !== undefined && model !== only) continue;
    const fields = [...drawn, ...left];
    if (JSON.stringify(Object.keys(OTHER[model as Model] ?? {}).sort()) !== JSON.stringify([...fields].sort())) found.push(`the census of ${model} is not the fields the test can change`);
    for (const field of fields) {
      const changed = await draw(withField(model as Model, field, OTHER[model as Model][field]));
      if (changed.status !== 200) found.push(`${model}.${field} changed: the page answered ${changed.status}`);
      const moved = mainOf(changed.text) !== mainOf(base.text);
      // 0.7.6 P1b: `revision_of` and `version` group an answer's versions under one question, as tabs; the world has one answer to each
      // conversation, so no change of theirs alone moves the page. `ask-revise.test.ts` (RV3, RV4) holds that they do, on a revised pair.
      const grouping = model === "QuestionAnswer" && (field === "revision_of" || field === "version");
      if (drawn.includes(field) && !moved && !grouping) found.push(`${model}.${field} is drawn but changes nothing`);
      if (!drawn.includes(field) && moved) found.push(`${model}.${field} is left out but changes the page`);
    }
  }
  return found;
}

// ------------------------------------------------------------------------------------------------ the cases

describe("a case's Ask & Chat on the GOV.UK tree (scenario AC)", () => {
  it("AC1: the conversation is drawn oldest first as the route sends it, each answer with its time, citations by title, engine and what was read", async () => {
    // 0.7.6 P1: the start page lists the conversations, oldest first as sent; each answer is on its conversation's page.
    const res = await pageAs("senior");
    expect(res.status).toBe(200);
    const sent = WORLD.sent.senior;
    expect(sent.map((a) => a.id)).toEqual(["q-old", "q-documents", "q-graph-in", "q-secret", "q-case"]);
    expect(conversationProblems(res.text, sent)).toEqual([]);
    expect(headings(mainOf(res.text))[0]).toEqual({ level: 1, text: "Ask AI about this case" });
    // Each question a heading of the second level on its conversation's page, under that page's one h1.
    const one = await onePageAs("senior", `${THE_PAGE}&conversation=q-documents`);
    expect(headings(mainOf(one.text)).map((h) => `${h.level} ${h.text}`).slice(0, 2)).toEqual(["1 Ask AI about this case", "2 Which berths does the ledger name?"]);
    // An answer's own lines are kept, each sentence in its order.
    expect(entryText(entriesOf(res.text)[1] as string)).toMatch(/berth four\.\s*\[1\]\s*It does not say who used it\.\s*\[2\]/);
  });

  it("AC2: each proposal is under its own heading with its state in words, and a pending one is said nowhere as a fact", async () => {
    const res = await pageAs("senior");
    expect(proposalProblems(res.text, WORLD.sent.senior)).toEqual([]);
    expect(entriesOf(res.text)[1]).toContain(`<h3>${PROPOSED}</h3>`);
    // Only the answer that has proposals has the heading.
    expect(entriesOf(res.text).filter((e) => e.includes(PROPOSED))).toHaveLength(1);
  });

  // ADR-098 Amendment 11 (the owner's ruling N1, 0.7.6 item 2.2): a conversation is its asker's alone. AC3 was "the lower reader's
  // page has one answer fewer" in a conversation two readers shared; that purpose ended with the shared conversation, and the case
  // is retired by name (seat 1's 2.2_ready.md). What stays: another reader's answers leave no trace, and hiding is the route's.
  it("AC3: each reader's page holds their own answers alone, with no gap, no count and no sentence for another's; the page drops nothing of what it is sent", async () => {
    const senior = await pageAs("senior");
    const junior = await pageAs("junior");
    expect(entriesOf(senior.text)).toHaveLength(5);
    expect(entriesOf(junior.text)).toHaveLength(1);
    expect(conversationProblems(junior.text, WORLD.sent.junior)).toEqual([]);
    for (const answer of WORLD.sent.senior) expect(mainText(junior.text)).not.toContain(answer["question"] as string);
    expect(junior.text.toLowerCase()).not.toContain("debrief");
    expect(hiddenProblems(junior.text)).toEqual([]);
    // The page is a function of what was sent and of nothing else: the same bytes as a page sent the junior's own turn alone.
    const own = await pageAs("junior", WORLD.sent.junior);
    expect(steady(junior.text)).toBe(steady(own.text));
    // And the page never filters: were the route to send another reader's answers, they would be drawn. Hiding is the route's.
    const all = await pageAs("junior", [...WORLD.sent.senior, ...WORLD.sent.junior]);
    expect(entriesOf(all.text)).toHaveLength(6);
    expect(mainText(all.text)).toContain("What did the debrief say?");
  });

  it("AC4: the model's unplaced claims are said in words as the model's, once for each answer that has them", async () => {
    const res = await pageAs("senior");
    const said = [...mainText(res.text).matchAll(/\d+ of the model's claims could not be matched to what it read/g)].map((m) => m[0]);
    expect(said).toEqual(["2 of the model's claims could not be matched to what it read"]);
    expect(entryText(entriesOf(res.text)[1] as string)).toContain(said[0]);
    expect(hiddenProblems(res.text)).toEqual([]);
    const one = askWorld().sent.senior.map((a) => ({ ...a, unplaced: 1 }));
    expect(mainText((await pageAs("senior", one)).text)).toContain("1 of the model's claims could not be matched to what it read");
  });

  it("AC4b: a proposal placed on a board from the document's findings (FC10) is said so, by its state, with no board of anyone's (landing C3's re-check)", async () => {
    const sent = askWorld().sent.senior;
    const first = (sent.flatMap((a) => a.candidates) as unknown as Record<string, unknown>[])[0] as Record<string, unknown>;
    first["status"] = "placed";
    const res = await pageAs("senior", sent);
    expect(res.status).toBe(200);
    expect(mainText(res.text)).toContain("placed on a board");
    expect(mainText(res.text)).not.toContain("undefined");
    expect(proposalProblems(res.text, sent)).toEqual([]);
  });

  it("AC5: a citation sent without a title, or with a blank one, is 'a document with no title', never its id", async () => {
    for (const title of [null, "", "   "]) {
      const sent = askWorld().sent.senior;
      for (const citation of sent.flatMap((a) => a.citations)) citation["title"] = title;
      const res = await pageAs("senior", sent);
      expect(res.status).toBe(200);
      // 0.7.6 P1: each in its answer's Sources, a row of its own.
      const items = [...mainOf(res.text).matchAll(/<td class="govuk-table__cell">\s*a document with no title\s*<\/td>/g)];
      expect(items, JSON.stringify(title)).toHaveLength(4);
      expect(idProblems(res.text)).toEqual([]);
    }
  });

  it("AC6: a case with no question the route sends says nobody has asked one, and draws no list", async () => {
    // A Viewer's page, to whom it is read-only (slice GA1b: an Editor's carries the question's form, AC30).
    const res = await pageAs("junior", []);
    expect(res.status).toBe(200);
    expect(emptyProblems(res.text)).toEqual([]);
    expect(headings(mainOf(res.text))).toEqual([{ level: 1, text: "Ask AI about this case" }]);
    expect(structureProblems(res.text)).toEqual([]);
    expect(stopProblems(res.text)).toEqual([]);
  });

  it("AC7: an answer kept before engines were recorded says the model that answered was not recorded, whatever model name is kept", async () => {
    const res = await pageAs("senior");
    const old = entryText(entriesOf(res.text)[0] as string);
    expect(old).toContain("The model that answered was not recorded");
    expect(old).not.toContain("old-model-test");
    // 0.7.6 P1: no model is named on its quiet line, and neither "Stayed" nor "Left this service" is said of it.
    expect(old).not.toMatch(/Stayed on this service|Left this service/);
    // An engine recorded with no model name is named by the engine alone on the quiet line, never as a blank or "null".
    const sent = askWorld().sent.senior.map((a) => ({ ...a, model: null }));
    const text = mainText((await pageAs("senior", sent)).text);
    expect(text).toContain("this deployment's own model Stayed on this service");
    expect(text).toContain("anthropic Left this service");
    expect(text).not.toMatch(/\bnull\b|\bundefined\b|\(\)/);
  });

  it("AC7b: a help answer (S.6) says it read the help guides, how many sections, and nothing of the case; more matched is said", async () => {
    const sent = askWorld().sent.senior;
    const at = sent.findIndex((a) => a["read"] !== null);
    const read = sent[at]?.["read"] as Record<string, unknown>;
    Object.assign(read, { read_from: "help", documents: 0, documents_without_text: 0, items: 0, links: 0, events: 0, selected: 0,
      first_selected: null, found: 3, passages: 0, limited_reason: null, counts_exact: true, more: true });
    const draw = await manyPages(sent);
    const res = await draw(sent);
    expect(res.status).toBe(200);
    const first = entriesOf(res.text)[at];
    expect(first).toContain(ASK_WORDS.readHelp(3));
    expect(first).toContain(ASK_WORDS.helpMore);
    expect(first).not.toContain("0 documents");
    read["more"] = false;
    read["found"] = 1;
    const one = entriesOf((await draw(sent)).text)[at];
    expect(one).toContain(ASK_WORDS.readHelp(1));
    expect(one).not.toContain(ASK_WORDS.helpMore);
  });

  it("AC8: no level, another unit, no such case, no right to investigate: the very page of a path nothing serves, after the one read", async () => {
    // 0.7.5 slice A2 (REQ-044; the F1 look's finding 3): the right to investigate is no longer the not-found page but says the right, a
    // 403. The route checks it before the case's gate, so it is the same for a case that does not exist: it reveals nothing of the case.
    for (const address of [CASE, "c-no-such-case"]) {
      const w = await signedIn({ as: "no-right" });
      const res = await getAs(w, pageOf(address));
      expect(res.status, address).toBe(403);
      expect(mainText(res.text), address).toContain("You need the right “Work brief” to read a case's conversation with the model. Ask an administrator to give it to you.");
      expect(mainText(res.text), address).not.toContain("If you typed the web address, check it is correct");
      // The way back from the refusal is read for (`wayBack.ts`): the person's rights, true whatever the case.
      expect(calls(w.conduit), address).toEqual([`GET /v1/investigations/${address}/questions`, "GET /v1/me/rights"]);
    }
    for (const [as, address, key] of [
      ["unshared", CASE, "unshared"],
      ["elsewhere", CASE, "elsewhere"],
      ["senior", "c-no-such-case", "no_case"],
    ] as const) {
      const w = await signedIn({ as });
      const unknown = await getAs(w, NOWHERE);
      const res = await getAs(w, pageOf(address));
      expect(unknown.status).toBe(404);
      expect(refusalProblems(res, unknown), key).toEqual([]);
      expect(calls(w.conduit), key).toEqual([`GET /v1/investigations/${address}/questions`]);
    }
    for (const status of [403, 404, 409, 422]) {
      const w = await signedIn({ answer: { status, body: { detail: "viewer needed" } } });
      expect(refusalProblems(await getAs(w, THE_PAGE), await getAs(w, NOWHERE)), String(status)).toEqual([]);
    }
  });

  it("AC8: no `case`, an empty or repeated one, a dot segment or a slash however written: the same page, and nothing is asked", async () => {
    const w = await signedIn();
    const unknown = await getAs(w, NOWHERE);
    for (const query of ["", "?case=", `?case=${CASE}&case=c-other`, `?case=${CASE}&case=`, "?case=.", "?case=..", "?case=%2E%2E", `?case=${CASE}%2Fbrief`, `?case=${CASE}/questions`, "?case=..%2Fdatasets", "?case=%2F", `?case[a]=${CASE}`]) {
      w.conduit.calls.splice(0);
      const res = await getAs(w, `${PATH}${query}`);
      expect.soft(calls(w.conduit), query).toEqual([]);
      expect.soft(refusalProblems(res, unknown), query).toEqual([]);
    }
  });

  it("AC9: a failed read says it could not be read (502) and draws no conversation; an ended session says to sign in again (401)", async () => {
    const failures: Options[] = [
      { answer: { status: 500, body: { detail: "boom" } } },
      { answer: { status: 503, body: { detail: "down" } } },
      { answer: { status: 200, body: "not json" } },
      { answer: { status: 200, body: {} } },
      { answer: { status: 204, body: "" } },
      { no_answer: true },
      { conduitUrl: await closedAddress() },
    ];
    for (const options of failures) {
      const w = await signedIn(options);
      const res = await getAs(w, THE_PAGE);
      expect(failedProblems(res), JSON.stringify(options)).toEqual([]);
      expect(mainText(res.text)).toContain(ASK_WORDS.unreadable);
    }
    for (const options of [{ unknownBearer: true }, { answer: { status: 401, body: { detail: UNKNOWN_BEARER } } }] as Options[]) {
      const w = await signedIn(options);
      const res = await getAs(w, THE_PAGE);
      expect(res.status).toBe(401);
      expect(mainText(res.text)).toContain(refusalWords(401, undefined, ""));
      expect(mainText(res.text)).not.toMatch(/Nobody has asked|could not be read|claim/);
    }
  });

  it("AC10: a body missing any field the route's models send, or with one of the wrong shape, is 'could not be read', never empty", async () => {
    expect(askView(askWorld().sent.senior)).toBeDefined();
    let tried = 0;
    // `revision` (ADR-098 Amendment 12) is an object too.
    const objects = new Set(["properties", "handling", "revision", "trace"]);
    for (const model of Object.keys(CENSUS) as Model[]) {
      for (const field of [...CENSUS[model].drawn, ...CENSUS[model].left]) {
        expect(askView(withField(model, field, undefined)), `${model}.${field} removed`).toBeUndefined();
        // A shape the field never has: an object, but for the two fields that are objects.
        const wrong = objects.has(field) ? "wrong" : { wrong: true };
        expect(askView(withField(model, field, wrong)), `${model}.${field} of the wrong shape`).toBeUndefined();
        tried += 1;
      }
    }
    // QuestionAnswer has 25 since ADR-098 Amendments 11 and 12 (0.7.6 items 2.2, 2.3) added `conversation_id`, `carried`, `revision_of`,
    // `version` and `revision`, AS-12 and AS-13 (0.7.6 items 2.1, 2.4) added `flagged` and `sentences`, AS-17 (item 2.5) `trace`,
    // S.6 `help_citations` and 3.13 `marked_wrong`, all left out by this page; 26 since ADR-098 Amendment 16 added `read_names`.
    // D-207: `classification` on each of the three citations.
    expect(tried).toBe(26 + 3 + 21 + 6 + 7 + 13);
    const wrong: [Model, string, unknown][] = [
      ["QuestionAnswer", "created_at", "yesterday"],
      ["QuestionAnswer", "unplaced", 1.5],
      ["QuestionAnswer", "unplaced", -1],
      ["QuestionAnswer", "engine", 4],
      ["QuestionAnswer", "read", []],
      ["QuestionAnswer", "citations", null],
      ["QuestionAnswer", "in_dataset", [1]],
      ["ExtractionCandidateRecord", "status", "confirmed"],
      ["ExtractionCandidateRecord", "confidence", "high"],
      ["ExtractionCandidateRecord", "properties", []],
      ["ExtractionCandidateRecord", "created_at", "soon"],
      ["ExtractionCandidateRecord", "reviewed_at", "soon"],
      ["GraphCitation", "node_ids", [1]],
      ["ReadSummary", "read_from", "board"],
      ["ReadSummary", "documents", "2"],
      ["ReadSummary", "counts_exact", "yes"],
    ];
    for (const [model, field, value] of wrong) expect(askView(withField(model, field, value)), `${model}.${field} = ${JSON.stringify(value)}`).toBeUndefined();
    for (const top of [null, {}, "x", [null], [1]]) expect(askView(top)).toBeUndefined();
    // A null the models send is not a missing field: the route sends `author_name: null` for an asker whose account has no display
    // name (the world's junior has none), and one such question must not make the whole conversation unreadable.
    // ADR-098 Amendment 11: the junior's own turn, read by the junior alone, is the one with no display name.
    expect(WORLD.sent.junior.filter((a) => a["author_name"] === null).map((a) => a.id)).toEqual(["q-junior"]);
    expect(nullProblems((sent) => askView(sent) !== undefined)).toEqual([]);
    // And through the service: one missing field of each model is the 502 page, with no part of a conversation.
    const draw = await manyPages(askWorld().sent.senior);
    for (const [model, field] of [["QuestionAnswer", "unplaced"], ["Citation", "title"], ["ExtractionCandidateRecord", "status"], ["GraphCitation", "about"], ["SearchCitation", "why"], ["ReadSummary", "events"]] as const) {
      expect(failedProblems(await draw(withField(model, field, undefined))), `${model}.${field}`).toEqual([]);
    }
  });

  it("AC11: one render reads the conversation exactly once, the case's own and no view's, as the person; no write, nothing unsigned", async () => {
    const w = await signedIn();
    await getAs(w, THE_PAGE).set("Origin", "http://example.invalid").set("Referer", "http://example.invalid/x");
    expect(callProblems(calls(w.conduit), [...THE_READS, ENGINES_READ, ...FRAME_READS])).toEqual([]);
    for (const call of w.conduit.calls) {
      expect(call.headers["authorization"]).toBe(`Bearer ${w.token}`);
      for (const header of ["cookie", "origin", "referer", "x-csrf-token", "x-forwarded-for"]) expect(call.headers[header], header).toBeUndefined();
    }
    // A view's conversation is not this page's: nothing of the address but the case goes on.
    w.conduit.calls.splice(0);
    await getAs(w, `${THE_PAGE}&view_id=v-quay&limit=1`);
    expect(callProblems(calls(w.conduit), [...THE_READS, ENGINES_READ, ...FRAME_READS])).toEqual([]);
    w.conduit.calls.splice(0);
    const unsigned = await request(w.app).get(THE_PAGE);
    expect(unsigned.status).toBe(302);
    expect(unsigned.headers["location"]).toBe("/session/sign-in");
    const unknown = await getAs(w, NOWHERE);
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const res = await request(w.app)[method](THE_PAGE).set("Cookie", w.cookie).set("X-CSRF-Token", w.csrf).type("form").send({ _csrf: w.csrf, question: "May I ask?" });
      expect(res.status, method).toBe(unknown.status);
    }
    expect(calls(w.conduit)).toEqual([]);
  });

  it("AC12: no id of a question, a proposal, a document, a node or an account is on the page, and who asked is not said", async () => {
    for (const key of ["senior", "junior"]) {
      const res = await pageAs(key);
      expect(idProblems(res.text), key).toEqual([]);
      // The route sends who asked by name (`author_name`): left out for 0.7.0.
      expect(JSON.stringify(WORLD.sent.senior)).toContain("Sam Seniorname");
      expect(mainText(res.text)).not.toMatch(/Seniorname|Juniorname/);
    }
  });

  it("AC13: the page is whole in structure and read-only, and its stops come in order: skip link, sign-out, the case, Home", async () => {
    // A Viewer's page, to whom it is still read-only: an Editor's form is AC30's (slice GA1b).
    const res = await onePageAs("junior");
    expect(structureProblems(res.text)).toEqual([]);
    // Slice GA1e: no action for a Viewer since FC1 (AC59).
    expect(stopProblems(res.text, VIEWER_STOPS)).toEqual([]);
    expect(focusable(res.text).map((s) => s.text).slice(-FOOTER_HREFS.length - 2, -FOOTER_HREFS.length)).toEqual(["Back to the case", "Back to Home"]);
    // 0.7.6 P1: the conversation's own page, as whole: one h1, the turn's question an h2, no control of the reader's.
    const one = await onePageAs("junior", `${THE_PAGE}&conversation=q-junior`);
    expect(structureProblems(one.text)).toEqual([]);
    expect(stopProblems(one.text, VIEWER_CONVERSATION_STOPS)).toEqual([]);
  });

  it("AC14: with scripts off the page is whole: no script but the data block, no handler, no inline style, nothing folded away", async () => {
    const res = await pageAs("senior");
    expect(scriptsOffProblems(res.text)).toEqual([]);
    expect(res.text).toMatch(/<script type="application\/json" id="page-data"[^>]*>\{"page":"ask"\}<\/script>/);
    // 0.7.6 P1: nothing folded that only a script could open. The start page folds nothing (the help beside the old form went: v9 has none);
    // each answer's Sources (item 3.4), "How this was answered" and the checklist are the pack's details component, a native element a
    // browser opens with no script, closed until opened; the answer's own words are never folded.
    expect(mainOf((await onePageAs("senior")).text)).not.toMatch(/<details\b/);
    const folds = [...mainOf(res.text).matchAll(/<details\b([^>]*)>/g)];
    expect(folds.length).toBeGreaterThan(0);
    for (const fold of folds) expect(fold[1] as string).not.toMatch(/\sopen\b/);
    for (const entry of entriesOf(res.text)) expect(/<p class="app-ask-answer__text"[\s\S]*?<\/p>/.exec(entry)?.[0] ?? "").not.toMatch(/<details\b/);
  });

  it("AC15: every field of the six models is drawn or named as left out; a drawn field changes the page and a left-out one does not", async () => {
    expect(await censusProblems(CENSUS)).toEqual([]);
    // 0.7.6 P1: whether the reader asked it is drawn ("You"); who asked by name stays left out.
    expect(CENSUS.QuestionAnswer.drawn).toContain("author");
    expect(CENSUS.QuestionAnswer.left).toContain("author_name");
  }, 60_000);

  it("AC16: documents only and graph facts in the view are drawn as sent; graph facts outside the view are sent to nobody, their asker included", async () => {
    const outside = WORLD.entries.find((e) => e.id === "q-graph-out") as { author: string; question: string };
    expect(outside.author).toBe(WORLD.readers["senior"]?.id);
    // ADR-098 Amendment 11: the senior asked all three, so the senior's page holds the two drawn and not the one outside the view.
    const res = await pageAs("senior");
    expect(mainText(res.text)).toContain("Which berths does the ledger name?");
    expect(mainText(res.text)).toContain("Who is Vance linked to?");
    expect(mainText(res.text)).not.toContain(outside.question);
    expect(mainText(res.text)).not.toContain("QUILL");
    expect(hiddenProblems(res.text)).toEqual([]);
    // Another reader's page holds none of the three (N1), nor anything of the one outside the view.
    const junior = await pageAs("junior");
    for (const words of ["Which berths does the ledger name?", "Who is Vance linked to?", outside.question, "QUILL"]) {
      expect(mainText(junior.text), words).not.toContain(words);
    }
    expect(hiddenProblems(junior.text)).toEqual([]);
  });

  it("AC17: the GOV.UK tree serves the page; the lists name it; its words are British and the shared ones imported", async () => {
    const page = PAGES.find((p) => p.path === PATH);
    expect(page?.id).toBe("ask-chat");
    expect(page?.trees).toEqual(["govuk"]);
    expect(page?.methods).toEqual(["GET", "POST"]);
    expect(read(PAGES_DIR, "tree-govuk", "routes.yaml")).toMatch(/^ {2}- \/cases\/ask$/m);
    const sources = sourcesOfThePage();
    for (const s of sources) {
      expect([...withoutComments(s.text).matchAll(new RegExp(AMERICAN.source, "gi"))].map((m) => m[0]), s.name).toEqual([]);
      for (const written of SHARED_WRITING) expect(s.text.includes(written), `${s.name} writes again ${JSON.stringify(written)}`).toBe(false);
    }
    expect(choosingProblems(sources)).toEqual([]);
    // The build bundles what this finder finds (`apps/pages/scripts/build.mjs`): the page's words are among them, whatever else is.
    expect(sharedPackageEntries(join(PAGES_DIR, "server"))).toContain(join(PAGES_DIR, "server", "views", "askWords.ts"));
  });

  describe("AC18: each check is red against the real page with one thing changed", () => {
    const real = async (): Promise<string> => (await pageAs("senior")).text;
    const planted = (html: string, from: string | RegExp, to: string): string => {
      const next = html.replace(from, to);
      expect(next, `the plant's anchor ${String(from)} is in the page`).not.toBe(html);
      return next;
    };

    it("AC18: the conversation's check fails for the engine left out, an answer skipped or out of order, what was read left out", async () => {
      const html = await real();
      const sent = WORLD.sent.senior;
      expect(conversationProblems(planted(html, "granite4-test", ""), sent)).not.toEqual([]);
      expect(conversationProblems(planted(html, "Read: 1 document, 0 items and 0 links.", ""), sent)).not.toEqual([]);
      const entries = entriesOf(html);
      expect(conversationProblems(planted(html, `<li class="app-ask-panel__turn">${entries[0] as string}`, ""), sent)).not.toEqual([]);
      expect(conversationProblems(html, [...sent].reverse())).not.toEqual([]);
    });

    it("AC18: the proposals' check fails for a pending proposal drawn among the answer's facts, or with no state", async () => {
      const html = await real();
      const asFact = planted(html, "It does not say who used it.", "It does not say who used it.</p><p>Person · MERCER, Dana");
      expect(proposalProblems(asFact, WORLD.sent.senior)).not.toEqual([]);
      expect(proposalProblems(planted(html, STATE.pending, ""), WORLD.sent.senior)).not.toEqual([]);
      expect(proposalProblems(planted(html, `>${STATE.pending}<`, `>${STATE.accepted}<`), WORLD.sent.senior)).not.toEqual([]);
    });

    it("AC18: the checks fail for a sentence or a count of hidden answers, unplaced said as hidden answers, and an id printed", async () => {
      const html = await real();
      expect(hiddenProblems(planted(html, "</main>", "<p>Some answers are hidden.</p></main>"))).not.toEqual([]);
      expect(hiddenProblems(planted(html, "</main>", "<p>Showing 4 of 5.</p></main>"))).not.toEqual([]);
      expect(hiddenProblems(planted(html, "claims could not be matched to what it read", "answers are not shown to you"))).not.toEqual([]);
      expect(idProblems(planted(html, "a document with no title", "doc-untitled"))).not.toEqual([]);
      expect(idProblems(planted(html, '<h2 class="app-ask-answer__heading">', '<h2 class="app-ask-answer__heading" id="q-old">'))).not.toEqual([]);
      // 0.7.6 P1: a conversation's id outside its address and its hidden fields is an id printed.
      expect(idProblems(planted(html, "</main>", "<p>Conversation q-case</p></main>"))).not.toEqual([]);
      expect(idProblems(planted(html, "</main>", `<p>${CASE}</p></main>`))).not.toEqual([]);
    });

    it("AC18: the checks fail for an empty list, a 403 passed through, a failed read drawn empty, a second read", async () => {
      const empty = (await pageAs("senior", [])).text;
      expect(emptyProblems(planted(empty, /<p>Nobody has asked[^<]*<\/p>/, "<ol></ol>"))).not.toEqual([]);
      expect(structureProblems(planted(empty, "</h1>", "</h1><ol>\n</ol>"))).not.toEqual([]);
      const w = await signedIn({ as: "unshared" });
      const unknown = await getAs(w, NOWHERE);
      const refused = await getAs(w, THE_PAGE);
      expect(refusalProblems({ status: 403, text: refused.text }, unknown)).not.toEqual([]);
      expect(refusalProblems({ status: 404, text: refused.text.replace("If you typed the web address, check it is correct.", "You do not have access to this case.") }, unknown)).not.toEqual([]);
      expect(failedProblems({ status: 200, text: empty })).not.toEqual([]);
      expect(callProblems([THE_READ, THE_READ], [THE_READ])).not.toEqual([]);
    });

    it("AC18: the structure fails for a control or a link out of the tab order, scripts off for a script or a fold", async () => {
      // The Viewer's page, which AC13 holds read-only (slice GA1b).
      const html = (await onePageAs("junior")).text;
      expect(structureProblems(planted(html, "</h1>", '</h1><form method="post" action="/cases/ask"><button>Ask</button></form>'))).not.toEqual([]);
      expect(structureProblems(planted(html, "<h2>", "<h4>").replace("</h2>", "</h4>"))).not.toEqual([]);
      expect(stopProblems(planted(html, `<a href="/cases?case=${CASE}"`, `<a tabindex="-1" href="/cases?case=${CASE}"`), VIEWER_STOPS)).not.toEqual([]);
      expect(stopProblems(planted(html, "</h1>", '</h1><a href="/elsewhere">Elsewhere</a>'), VIEWER_STOPS)).not.toEqual([]);
      expect(scriptsOffProblems(planted(html, "</main>", '<script src="/x.js"></script></main>'))).not.toEqual([]);
      expect(scriptsOffProblems(planted(html, "<h2>", "<h2 hidden>"))).not.toEqual([]);
      expect(scriptsOffProblems(planted(html, '<ul class="app-ask-conversations"', '<ul style="list-style: none" class="app-ask-conversations"'))).not.toEqual([]);
    });

    it("AC18: the null check fails for a reader that refuses an unnamed asker, and for one that takes any null", () => {
      const refusing = (sent: Answer[]): boolean => askView(sent) !== undefined && sent.every((a) => a["author_name"] !== null);
      expect(nullProblems(refusing)).toContain("QuestionAnswer.author_name may be null, and a null is refused");
      expect(nullProblems(() => true)).toContain("QuestionAnswer.question may not be null, and a null is drawn from");
    });

    it("AC18: the census fails for a drawn field that changes nothing and a left-out one that changes the page", async () => {
      const moved = (model: Model, field: string, to: "drawn" | "left"): Census => {
        const { drawn, left } = CENSUS[model];
        const without = (list: readonly string[]): string[] => list.filter((f) => f !== field);
        return { ...CENSUS, [model]: to === "drawn" ? { drawn: [...drawn, field], left: without(left) } : { drawn: without(drawn), left: [...left, field] } };
      };
      expect(await censusProblems(moved("QuestionAnswer", "author_name", "drawn"), "QuestionAnswer")).toEqual(["QuestionAnswer.author_name is drawn but changes nothing"]);
      expect(await censusProblems(moved("QuestionAnswer", "engine", "left"), "QuestionAnswer")).toEqual(["QuestionAnswer.engine is left out but changes the page"]);
      expect(await censusProblems(moved("ExtractionCandidateRecord", "status", "left"), "ExtractionCandidateRecord")).toEqual(["ExtractionCandidateRecord.status is left out but changes the page"]);
    }, 60_000);

    it("AC18: the source checks fail for a filter or a cut in the page's code, and for shared writing written again", () => {
      const sources = sourcesOfThePage();
      const change = (name: string, how: (text: string) => string): { name: string; text: string }[] => sources.map((s) => (s.name === name ? { ...s, text: how(s.text) } : s));
      expect(choosingProblems(change("server/views/askWords.ts", (t) => `${t}\nconst x = [1].filter(Boolean);\n`))).not.toEqual([]);
      expect(choosingProblems(change("views/ask.njk", (t) => t.replace("in panel.turns %}", "in panel.turns | reverse %}")))).not.toEqual([]);
      expect(choosingProblems(change("server/views/askPanel.ts", (t) => `${t}\nconst y = [1].slice(1);\n`))).not.toEqual([]);
      expect(choosingProblems(change("views/ask.njk", (t) => `${t}\n{% if proposal.status == "pending" %}{% endif %}`))).not.toEqual([]);
      expect(SHARED_WRITING.some((written) => change("server/views/askWords.ts", (t) => `${t}\nconst s = "marked by hand";`).some((s) => s.text.includes(written)))).toBe(true);
    });

    it("AC18: the fixture Conduit refuses what the real route refuses, in its order", async () => {
      const w = await signedIn({ as: "no-right" });
      const ask = async (path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> => {
        const res = await fetch(`${w.conduit.url}${path}`, init);
        return { status: res.status, body: await res.json() };
      };
      const as = { headers: { Authorization: `Bearer ${w.token}` } };
      const route = `/v1/investigations/${CASE}/questions`;
      expect(await ask(route)).toEqual({ status: 401, body: { detail: "Not authenticated" } });
      expect(await ask(`${route}?access_token=${w.token}`)).toEqual({ status: 401, body: { detail: "Not authenticated" } });
      expect(await ask(route, { headers: { Authorization: "Bearer someone-else" } })).toEqual({ status: 401, body: { detail: UNKNOWN_BEARER } });
      expect(await ask(route, { method: "PUT", ...as })).toEqual({ status: 405, body: { detail: "Method Not Allowed" } });
      expect(await ask(route, as)).toEqual(WORLD.refusals.no_right);
      // The right before the case's gate: no such case is told apart from nothing without it.
      expect(await ask("/v1/investigations/c-no-such-case/questions", as)).toEqual(WORLD.refusals.no_right);
      expect((await ask(`/v1/investigations/${CASE}`, as)).status).toBe(500);
      expect((await ask("/v1/questions", as)).status).toBe(404);
      for (const [who, refusal] of [["unshared", "unshared"], ["elsewhere", "elsewhere"]] as const) {
        const other = await signedIn({ as: who });
        const res = await fetch(`${other.conduit.url}${route}`, { headers: { Authorization: `Bearer ${other.token}` } });
        expect({ status: res.status, body: await res.json() }).toEqual(WORLD.refusals[refusal]);
      }
      const junior = await signedIn({ as: "junior" });
      const post = await fetch(`${junior.conduit.url}${route}`, { method: "POST", headers: { Authorization: `Bearer ${junior.token}` } });
      expect(post.status).toBe(403); // a Viewer, and asking needs Editor
    });
  });
});

// D-157 (the owner, 18 December 2026; ADR-135 Amendment 20): a model is offered only once its whole download has finished and it answers.
// Where the case's engines say no model is ready yet (`no_model_ready`, the Conduit's own judgement: `test_model_ready.py`), the page says
// so plainly in place of the form, with nothing to pick; anything else of that read leaves the form as it was.
describe("no AI model ready yet (D-157)", () => {
  const WAITING = { engines: [{ name: "local", label: "The deployment’s own model", roles: ["extraction"], default_for: ["extraction"], privacy_contract: false, available: true, reason: null }], no_model_ready: true };

  it("D157a: no model ready: the plain sentence, no question box, no button to ask or check, no choice of model", async () => {
    const w = await signedIn({ engines_answer: { status: 200, body: WAITING } });
    const res = await getAs(w, THE_PAGE);
    expect(res.status).toBe(200);
    const main = mainOf(res.text);
    expect(textOf(main)).toContain(ASK_FORM_WORDS.notReady);
    expect(main).not.toMatch(/<(textarea|select)\b/);
    expect(textOf(main)).not.toContain(ASK_FORM_WORDS.check);
    expect(callProblems(calls(w.conduit), [...THE_READS, ENGINES_READ, ...FRAME_READS])).toEqual([]);
  });

  it("D157b: a model ready, or the engines not read: the form as before, and the sentence nowhere", async () => {
    for (const engines_answer of [undefined, { status: 200, body: { ...WAITING, no_model_ready: false } }, { status: 500, body: { detail: "down" } }]) {
      const w = await signedIn(engines_answer === undefined ? {} : { engines_answer });
      const res = await getAs(w, THE_PAGE);
      expect(res.status).toBe(200);
      expect(mainOf(res.text)).toMatch(/<textarea\b/);
      expect(textOf(mainOf(res.text))).not.toContain(ASK_FORM_WORDS.notReady);
    }
  });

  it("D157c: a reader who may not ask is not sent to the engines at all, and is told what they need, as before", async () => {
    const w = await signedIn({ as: "junior", engines_answer: { status: 200, body: WAITING } });
    const res = await getAs(w, THE_PAGE);
    expect(calls(w.conduit)).not.toContain(ENGINES_READ);
    expect(textOf(mainOf(res.text))).not.toContain(ASK_FORM_WORDS.notReady);
  });
});
