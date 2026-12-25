/**
 * Ask AI outside a case, `/help/ask` (adviser hand-off 053; ADR-098 Amendment 18, PROPOSED, D-218): Ask's start page scoped to the help
 * guides, where the frame's "Ask AI" goes on every page that is not a case's.
 *
 *   GET  /help/ask   the start page: what it reads (the help guides alone, no case data), that answers here are not kept, the question box
 *                    and v9's three starter questions; nothing of an earlier question, ever
 *   POST /help/ask   one `POST /v1/help/questions` with the question alone; the answer drawn as the page's own response (200), with the
 *                    question box beneath for the next; nothing kept, in the session, a cookie or the Conduit
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the page sending anything but the question (a case, a scope, a conversation)                                     -> HA2
 *  - the answer kept: in the session, a cookie, or drawn again on a later GET                                         -> HA3
 *  - the page saying it reads a case, or not saying answers are not kept                                               -> HA1, HA2
 *  - a refusal not said: the right (403), the guides saying nothing (422), the question left empty                     -> HA4
 *  - a person without ask_model offered the box                                                                         -> HA4
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { closeAll, openPage, recording } from "../kit/page.js";
import type { OpenedPage, Recording } from "../kit/page.js";
import { submit } from "../kit/scriptsOff.js";
import { testClock } from "../support/clock.js";
import { request } from "../support/http.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

afterEach(closeAll);

const QUESTION = "How do I confirm a probable match?";
const ANSWER_WORDS = "choose the dashed link and then Confirm";

const doc = (page: OpenedPage): Document => new JSDOM(page.html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

function withRights(rights: string[]): Recording {
  const base = recording("help-ask");
  return { answers: [{ request: "GET /v1/me/rights", status: 200, body: { rights } }, ...base.answers.filter((a) => a.request !== "GET /v1/me/rights")] };
}

/** What the session store holds, as text: every session's data. */
const held = (store: MemorySessionStore): string => JSON.stringify([...((store as unknown as { entries: Map<string, unknown> }).entries.values())]);

describe("Ask AI outside a case, /help/ask (hand-off 053)", () => {
  it("HA1: the start page says it reads the help guides alone, that answers are not kept, and offers the box and v9's starters", async () => {
    const page = await openPage("/help/ask", { recording: "help-ask" });
    expect(page.status).toBe(200);
    const d = doc(page);
    expect(words(d.querySelector("main h1"))).toBe("Ask AI");
    const main = words(d.querySelector("main"));
    expect(main).toContain("reads only the help guides");
    expect(main).toContain("No case data is read");
    expect(main).toContain("Answers here are not kept");
    // Not the case's lines, which say the answer will be there and the words are kept.
    expect(main).not.toContain("the answer will be here");
    expect(main).not.toContain("Questions and answers are recorded");
    const form = d.querySelector("main form[method=post]");
    expect(form?.getAttribute("action")).toBe("/help/ask");
    // The question alone: no case, scope or conversation goes with it.
    const names = Array.from(form?.querySelectorAll("[name]") ?? []).map((e) => e.getAttribute("name"));
    // (`action` is the Ask button's own name, `engine` the one Model chip's: neither names a case.)
    expect(names.filter((n) => n !== "_csrf" && n !== "engine" && n !== "action")).toEqual(["question"]);
    expect(Array.from(d.querySelectorAll("main a")).map((a) => a.getAttribute("href")).filter((h) => h?.startsWith("/help/ask?q="))).toHaveLength(3);
    // The page asked the Conduit nothing but the rights (its own and the frame's) and the frame's marking order: no case, nothing kept.
    expect([...new Set(page.calls)].sort()).toEqual(["GET /v1/handling-scheme", "GET /v1/me/rights"]);
  });

  it("HA2: a question is sent alone, and its answer is the post's own page, with its sources and the box beneath", async () => {
    const page = await openPage("/help/ask", { recording: "help-ask" });
    const answered = await submit(page, { button: "Ask" }, { question: QUESTION });
    expect(answered.status).toBe(200);
    expect(answered.url).toBe("/help/ask");
    const sent = page.conduit.calls.filter((c) => c.startsWith("POST"));
    expect(sent).toEqual(["POST /v1/help/questions"]);
    expect(JSON.parse(page.conduit.sent.at(-1)?.body ?? "{}")).toEqual({ question: QUESTION });
    const d = doc(answered);
    const main = words(d.querySelector("main"));
    expect(main).toContain(QUESTION);
    expect(main).toContain(ANSWER_WORDS);
    expect(main).toContain("User guide");
    expect(main).toContain("Answers here are not kept");
    // The box beneath the answer, empty, for the next question.
    const box = d.querySelector("main textarea[name=question]");
    expect(box).not.toBeNull();
    expect((box as HTMLTextAreaElement).value).toBe("");
    expect(box?.compareDocumentPosition(d.querySelector("[data-ask-version]") as Element)).toBe(2);
  });

  it("HA3: nothing is kept: a later GET shows no trace of the question or the answer, and the session and cookie gained nothing", async () => {
    const store = new MemorySessionStore({ clock: testClock() });
    const page = await openPage("/help/ask", { recording: "help-ask", app: { store } });
    const before = held(store);
    const answered = await submit(page, { button: "Ask" }, { question: QUESTION });
    expect(words(doc(answered).querySelector("main"))).toContain(ANSWER_WORDS);
    // No cookie of its own: the post sets none but the session's own, renewed as every response renews it (`rolling`), the same value.
    const set = (answered.res.headers["set-cookie"] as unknown as string[] | undefined) ?? [];
    expect(set.map((c) => c.split(";")[0])).toEqual(set.length === 0 ? [] : [page.cookie]);
    const after = held(store);
    expect(after).not.toContain("probable match");
    expect(after).not.toContain("dashed link");
    expect(after).not.toContain("help-answer-1");
    expect(after.length).toBe(before.length);
    const again = await request(page.app).get("/help/ask").set("Cookie", page.cookie);
    expect(again.status).toBe(200);
    expect(again.text).not.toContain("dashed link");
    expect(again.text).not.toContain("help-answer-1");
    expect(again.text).not.toMatch(/How do I confirm a probable match\?<\/(h2|h3|p)/);
    // Its question box is empty.
    expect((new JSDOM(again.text).window.document.querySelector("main textarea[name=question]") as HTMLTextAreaElement).value).toBe("");
  });

  it("HA4: refusals are said: the guides say nothing, an empty question, and a person without ask_model is told the right", async () => {
    const page = await openPage("/help/ask", { recording: "help-ask" });
    const nothing = await submit(page, { button: "Ask" }, { question: "Xylophone quintessence?" });
    expect(nothing.status).toBe(422);
    expect(words(doc(nothing).querySelector(".govuk-error-summary"))).toContain("The help guides say nothing about those words");
    // Outside a case its words offer no case to ask about instead.
    expect(words(doc(nothing).querySelector(".govuk-error-summary"))).not.toContain("this case");
    const empty = await submit(page, { button: "Ask" }, { question: "   " });
    expect(empty.status).toBe(422);
    expect(page.conduit.calls.filter((c) => c.startsWith("POST"))).toEqual(["POST /v1/help/questions"]);
    const engineer = await openPage("/help/ask", { recording: withRights([...INVESTIGATE_PARTS, "edit_pipelines"]) });
    expect(engineer.status).toBe(403);
    expect(engineer.text).toContain("“Ask model”");
    expect(doc(engineer).querySelector("main textarea[name=question]")).toBeNull();
  });
});
