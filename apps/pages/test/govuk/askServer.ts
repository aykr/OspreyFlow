/**
 * The pages server started for the GOV.UK tree for the Ask & Chat page's keyboard and scripts-off specs (slice GA1a; scenario AC13 and
 * AC14). Its Conduit is the two fixtures that refuse what the real routes refuse, behind one address: a case's conversation is
 * `askConduit.ts`'s (the real route's answers over the synthetic world), and every other read of a case is `casesConduit.ts`'s, so that
 * "Back to the case" is followed to the case's own page. The signed-in person is the world's senior reader.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";

import { askConduit, askWorld } from "./askConduit.js";
import type { AskConduit, AskConduitOptions } from "./askConduit.js";
import { byRole, casesConduit } from "./casesConduit.js";
import type { CasesConduit } from "./casesConduit.js";
import type { Assets } from "./helpServer.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { FOOTER_TAB_STOPS } from "../support/footerStops.js";
import { GLASS_PLACE_STOPS } from "../support/frameRead.js";
import { bearer } from "../support/studioWorld.js";
import { CASE_BAR_STOPS, NAV_SEARCH_STOPS, caseNavStops } from "../support/caseBar.js";

const WORLD = askWorld();
export const CASE_PATH = `/cases?case=${WORLD.case_id}`;
export const ASK_PATH = `/cases/ask?case=${WORLD.case_id}`;

/** 0.7.6 P1 (the Ask page redesigned): the start page and each conversation's own page (`&conversation=<id>`, its first question's id). */
export const conversationPath = (id: string): string => `${ASK_PATH}&conversation=${id}`;
export const SHOWN_QUESTION = "Who is Vance linked to?";
export const FOUND_QUESTION = "Where is the Kestrel mentioned?";
/** The senior's five conversations, oldest first, as the start page and each conversation's side column list them. */
export const SENIOR_QUESTIONS = ["What did we hold before the summer?", "Which berths does the ledger name?", SHOWN_QUESTION, "What did the debrief say?", FOUND_QUESTION];
// FC1 (C-0154, Q1 (a)): *Show all on graph* alone under an answer; *Save as a view* is the cap page's (held with Q2).
export const ACTION_STOPS = (question: string): string[] => [`button: Show all on graph for “${question}”`];
/** A graph fact's marker: its words, as the live graph's message names it after Show on the graph. */
export const SHOWN_MARKER = "[G-1] VANCE, Callum, associate of, MARCHBANK, Lewis";
/** Its link in its answer's Sources (0.7.5 slice A3, REQ-004; 0.7.6 P1: v9's "Show on the graph", naming the marker). */
export const SHOWN_MARKER_LINK = "Show [G-1] on the graph";
/** The composer's stops with scripts on (`chip-select` makes each chip a button saying its label and its choice), then without. */
// The chip's words as its text says them: the label, its choice and the turned mark (`chip-select.ts`).
export const COMPOSER_STOPS = ["button: Model: Recommended (The deployment’s own model)▾", "button: Reading: The whole case▾", "textarea: ", "button: Ask", "a: How Ask AI is kept safe"];
// With scripts off a select's stop is said by all its options' words (the walk reads its text).
const READS_OFF = "select: Everything on the graph – Every item, link and document on your graph. The whole case – Finds things by their names and words, then reads what it finds. OspreyFlow help – The help guides for analysts, data engineers and administrators. No case data is read.";
export const COMPOSER_STOPS_OFF = ["select: Recommended (The deployment’s own model) – Chosen by your administrator. The deployment’s own model – Stays on this service", READS_OFF, "textarea: ", "button: Ask", "a: How Ask AI is kept safe"];
const FRAME_STOPS = ["a: Skip to main content", "a: Home", ...GLASS_PLACE_STOPS, ...NAV_SEARCH_STOPS, "a: Your account", "button: Sign out", ...CASE_BAR_STOPS, ...caseNavStops(null, { submitted: true })];
const BACK_STOPS = ["a: Back to the case", "a: Back to Home", ...FOOTER_TAB_STOPS];
/** The start page's stops for the senior reader, an Editor who may ask: the frame's, the composer's, the reader's conversations, the ways back. */
export const ASK_TAB_ORDER = [...FRAME_STOPS, ...COMPOSER_STOPS, ...SENIOR_QUESTIONS.map((q) => `a: ${q}`), ...BACK_STOPS];
export const ASK_TAB_ORDER_OFF = [...FRAME_STOPS, ...COMPOSER_STOPS_OFF, ...SENIOR_QUESTIONS.map((q) => `a: ${q}`), ...BACK_STOPS];
/** The graph fact's conversation page: the other conversations and New conversation, the answer's source number, Show all on graph (its
 * marker's link is in Sources, closed until opened), the follow-up's composer, the ways back. */
// 0.7.6 item 3.10: Choose for a dossier under the answer, before its action.
export const CHOOSE_STOP = (question: string): string => `a: Choose for a dossier from the answer to “${question}”`;
export const SHOWN_TAB_ORDER = [...FRAME_STOPS, "a: New conversation", ...SENIOR_QUESTIONS.filter((q) => q !== SHOWN_QUESTION).map((q) => `a: ${q}`), "a: [G-1]", CHOOSE_STOP(SHOWN_QUESTION), ...ACTION_STOPS(SHOWN_QUESTION), ...COMPOSER_STOPS, ...BACK_STOPS];

/** Tab through the page once and say each stop as `helpServer.ts`'s `tabOrder` says it, stopping when focus leaves the page or comes back
 * to a stop already seen, told apart by the element and not by its words (slice GA1e, as `patternsServer.ts`'s walk of slice GA1f): two
 * answers' view names are both "input: ", which the shared walk would take for the walk coming round again. */
export async function askTabOrder(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el.hasAttribute("data-tab-walked")) return null;
      el.setAttribute("data-tab-walked", "");
      const label = el.getAttribute("aria-label") ?? el.textContent ?? "";
      return `${el.tagName.toLowerCase()}: ${label.replace(/\s+/g, " ").trim()}`;
    });
    if (stop === null) break;
    seen.push(stop);
  }
  return seen;
}

/** Slice GA1d: the senior's own private saved view, and the address its conversation had (FC1 took it away). */
export const VIEW_NAME = "Berth four watch";
export const VIEW_PATH = `/cases/ask?case=${WORLD.case_id}&view=v-berths`;
// FC1 (C-0154, Q1 (a)): a view's conversation is the page of a path nothing serves; AK5 and AO5 open its old address to prove it.
export const ASK_ABOUT = `Ask about this view ${VIEW_NAME}`;

/** A question asked in the specs (synthetic), and what the fixture's will-read says of it (slice GA1b). */
export const ASKED = "Who rented the unit in March?";
export const WILL_READ = "Will read: 2 matches found in the case: 1 document whole and 1 other record";

/** One address over the two fixtures: the conversation's routes (reading and asking) and the person's rights to one, everything else to
 * the other, with the method, the bearer, the body and its type as sent. */
// Slice GA1e: so are an answer's two writes, `POST .../working-set/add-by-ids` and `POST .../views` (a save of a view), which the ask
// fixture refuses as the real routes do over the same world; the live graph page the add lands on reads the case from the cases fixture.
async function oneConduit(conversation: string, rest: string): Promise<{ url: string; stop(): Promise<void> }> {
  const server = createServer((req, res) => {
    const url = req.url ?? "/";
    // The conversation, asking, will-read and a proposal's review (slice GA1c) are the ask fixture's, and so are the rights; and so is
    // the list of the case's saved views (slice GA1d), so that the case's page lists the views whose conversations the ask fixture holds.
    const views = (req.method === "GET" || req.method === "POST") && /^\/v1\/investigations\/[^/?]+\/views(\?|$)/.test(url);
    const adds = /^\/v1\/investigations\/[^/?]+\/working-set\/add-by-ids(\?|$)/.test(url);
    // 0.7.6 P1b: a revision (`POST .../questions/{id}/revise`) is the ask fixture's too.
    // 0.7.6 P1: the case's engines (`GET .../models/engines`, D-157's one read) fill the composer's Model chip: the ask fixture's too.
    const engines = /^\/v1\/investigations\/[^/?]+\/models\/engines(\?|$)/.test(url);
    // 0.7.6 item 3.10: the case's dossiers and a dossier's items (send to a dossier) are the ask fixture's too.
    // D-206: a dossier's cited answers, and the deployment's order of markings (D-207: the dialogs' and the send page's marking line).
    const dossiers = /^\/v1\/investigations\/[^/?]+\/dossiers(\/[^/?]+\/(items|answers))?(\?|$)/.test(url) || /^\/v1\/handling-scheme(\?|$)/.test(url);
    const target = views || adds || engines || dossiers || /\/questions(\/will-read|\/candidates\/[^/?]+\/(accept|reject)|\/[^/?]+\/revise)?(\?|$)|^\/v1\/me\/rights(\?|$)/.test(url) ? conversation : rest;
    const headers: Record<string, string> = {};
    for (const name of ["authorization", "content-type"]) {
      const value = req.headers[name];
      if (typeof value === "string") headers[name] = value;
    }
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      void fetch(`${target}${url}`, { method: req.method ?? "GET", headers, ...(body.length > 0 ? { body } : {}) }).then(
        async (answer) => {
          res.statusCode = answer.status;
          res.setHeader("Content-Type", answer.headers.get("content-type") ?? "application/json");
          res.end(await answer.text());
        },
        () => req.socket.destroy(),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

/** The two fixtures behind one address, for the world's reader `key` signed in with `token` (slice GA1e: the vitest cases of an answer's
 * actions use it too, so the live graph page the add lands on is drawn): the ask fixture with `options`, and the cases fixture holding the
 * case at that reader's level. */
export async function askConduits(token: string, key = "senior", options: Omit<AskConduitOptions, "readers"> = {}): Promise<{ url: string; ask: AskConduit; cases: CasesConduit; stop(): Promise<void> }> {
  const reader = WORLD.readers[key];
  const conversation = await askConduit({ ...options, readers: [{ token, key }] });
  const cases = await casesConduit(byRole({
    // The reader's own account, so that the case's page offers share and delete on their own saved views (slice GA1d).
    readers: [{ token, unit: reader?.unit ?? WORLD.unit, rights: ["investigate"], levels: reader?.level ? { [WORLD.case_id]: reader.level } : {}, account: reader?.id ?? "" }],
    cases: [
      { id: WORLD.case_id, name: "Harbour watch", created_at: "2026-08-01T09:00:00Z", created_by: "acct-senior", owning_unit: WORLD.unit, domains: [], datasets: [], brief: { priority: "", requirements: [] } },
    ],
  }));
  const one = await oneConduit(conversation.url, cases.url);
  return {
    url: one.url,
    ask: conversation,
    cases,
    stop: async () => {
      await one.stop();
      await conversation.stop();
      await cases.stop();
    },
  };
}

export async function withAsk(assets: Assets, run: (base: string) => Promise<void>, options: Omit<AskConduitOptions, "readers"> = {}): Promise<void> {
  const token = bearer();
  const conduit = await askConduits(token, "senior", options);
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

export async function openAsk(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${ASK_PATH}`);
}
