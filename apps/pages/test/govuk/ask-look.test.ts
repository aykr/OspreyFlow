/**
 * The case's Ask page through the pack (0.7.5 batch 3, slice A1; UX rows REQ-002, REQ-005, REQ-024, REQ-028 and REQ-034 for Ask),
 * run with the kit against recorded answers (`test/recorded/ask-*.json`, drawn from `askWorld.json`'s synthetic world).
 *
 * Which test fails if it is broken (rule 12):
 *  - a button that is not the pack's, or a form with no main action or two of them (REQ-002)                      -> A1a (shown red by its
 *    plants: a second main action in the question's form, and a raw button of the shape the page wrote before the move)
 *  - the question's or a view name's field not the pack's form group: its label, its hint, its own error (REQ-005)  -> A1b
 *  - instructions not needed on every use left in the form, not in the help (REQ-034); the time it may take not
 *    said beside the Ask button (REQ-024)                                                                         -> A1c
 *  - a review's or a save's message not the pack's notification, sitting over the work, or said twice (REQ-028)  -> A1d
 *  - any state of the page breaking an every-page rule (the kit's `checkPage`)                                    -> A1a to A1d
 *  - the page drawn from a template that names a design system's class (`views/ask.njk`)                         -> seam.test.ts S2e
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { ASK_FORM_WORDS, REVIEW_WORDS } from "../../server/views/askWords.js";
import { closeAll, openPage, recording } from "../kit/page.js";
import { askWorld } from "./askConduit.js";
import { announced, checkPage } from "../kit/pageRules.js";
import { submit } from "../kit/scriptsOff.js";
import { request } from "../support/http.js";

afterEach(closeAll);

const ASK = "/cases/ask?case=c-harbour";
// 0.7.6 P1: each answer, with its review and its actions, is on its conversation's own page.
const DOCS = `${ASK}&conversation=q-documents`;
const GRAPH_IN = `${ASK}&conversation=q-graph-in`;
/** The composer's start form's hint (`askComposer.njk`, v9's placeholder made a hint). */
/** The composer's own line on the time (`askComposer.njk`; v9's `composer()`). */
const WAIT = "A local model can take a few minutes: you can leave and the answer will be here.";

const domOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

type Kind = "main" | "secondary" | "not the pack's";
/** A button's kind as the pack draws it: the main action is the pack's button with no modifier, a secondary one carries its modifier. */
function kindOf(button: Element): Kind {
  const classes = (button.getAttribute("class") ?? "").split(/\s+/);
  if (!classes.includes("govuk-button")) return "not the pack's";
  return classes.includes("govuk-button--secondary") || classes.includes("govuk-button--warning") ? "secondary" : "main";
}

/** Every form of the main landmark, as its buttons: each button's words (or its name for a screen reader) and kind. */
function formsOf(html: string): { buttons: { says: string; kind: Kind }[] }[] {
  const doc = domOf(html);
  return Array.from(doc.querySelectorAll("main form")).map((form) => ({
    buttons: Array.from(form.querySelectorAll("button")).map((b) => ({ says: b.getAttribute("aria-label") ?? words(b), kind: kindOf(b) })),
  }));
}

/** REQ-002: every button is the pack's; each form has exactly one main action, or none where its one button is a secondary action
 * of the page (a review's or an answer's), and never two. */
function buttonProblems(html: string, secondaryOnly: RegExp): string[] {
  const found: string[] = [];
  for (const form of formsOf(html)) {
    for (const b of form.buttons) if (b.kind === "not the pack's") found.push(`"${b.says}" is not the pack's button`);
    const main = form.buttons.filter((b) => b.kind === "main");
    if (main.length > 1) found.push(`a form has ${main.length} main actions: ${main.map((b) => b.says).join(", ")}`);
    for (const b of main) if (secondaryOnly.test(b.says)) found.push(`"${b.says}" is drawn as a main action`);
  }
  return found;
}

const SECONDARY = /^(Check what will be read|Accept as inferred|Reject|Show all on graph|Save as a view)\b/;

describe("the case's Ask page through the pack (slice A1)", () => {
  it("A1a (REQ-002): the pack's buttons, Ask the question form's one main action, every other action secondary", async () => {
    const page = await openPage(ASK, { recording: "ask-editor" });
    expect(page.status).toBe(200);
    await checkPage(page);
    expect(buttonProblems(page.html, SECONDARY)).toEqual([]);
    // 0.7.6 P1: the composer's one button is Ask (v9 draws no Check what will be read); the reviews and the actions, each secondary, are on
    // their answers' conversation pages.
    const question = formsOf(page.html).find((f) => f.buttons.some((b) => b.says === ASK_FORM_WORDS.ask));
    expect(question?.buttons).toEqual([{ says: ASK_FORM_WORDS.ask, kind: "main" }]);
    for (const path of [DOCS, GRAPH_IN]) {
      const one = await openPage(path, { recording: "ask-editor" });
      await checkPage(one);
      expect(buttonProblems(one.html, SECONDARY), path).toEqual([]);
      expect(formsOf(one.html).flatMap((f) => f.buttons).filter((b) => b.kind === "secondary").length, path).toBeGreaterThan(0);
    }

    // Rule 15: the check is red for a second main action in the question's form, and for the raw button the page wrote before the move.
    const twoMain = page.html.replace(/(<button\b[^>]*value="ask"[^>]*>\s*Ask\s*<\/button>)/, '<button type="submit" class="govuk-button" data-module="govuk-button">Ask again</button>$1');
    expect(twoMain).not.toBe(page.html);
    expect(buttonProblems(twoMain, SECONDARY)).toContain("a form has 2 main actions: Ask again, Ask");
    const raw = page.html.replace(/<button\b[^>]*>(\s*Ask\s*)<\/button>/, '<button type="submit" class="btn btn--primary" name="action" value="ask">$1</button>');
    expect(raw).not.toBe(page.html);
    expect(buttonProblems(raw, SECONDARY)).toContain('"Ask" is not the pack\'s button');
  }, 30_000);

  it("A1b (REQ-005): the question is the pack's form group: a label, no case's example, and the field's own error; no view's name anywhere (R146)", async () => {
    const page = await openPage(ASK, { recording: "ask-editor" });
    const doc = domOf(page.html);
    // 0.7.6 P1: the composer's field (`askComposer`, id `ask`): v9's label and its placeholder made the hint.
    const group = doc.querySelector("main #ask-question")?.closest(".govuk-form-group");
    expect(words(group?.querySelector("label.govuk-label[for='ask-question']"))).toBe(ASK_FORM_WORDS.label);
    // The prototype's example ("who was on Wing F …") names its own case, so a real case's start form draws no example (seat 1, P1 review).
    expect(group?.querySelector(".govuk-hint#ask-question-hint")).toBeNull();
    expect(group?.querySelector("textarea.govuk-textarea#ask-question[name='question']")?.getAttribute("aria-describedby") ?? "").not.toContain("ask-question-hint");
    // FC1 (C-0154, Q1 (a)): no view's name under an answer on the page as read; the cap page's form is the one (held with Q2).
    expect(doc.querySelectorAll("main input[name='name']").length).toBe(0);
    // The cap page, reached by Show all on graph past the cap (the world's own 409), holds no view's name either (R146: no saved views).
    const base = recording("ask-editor");
    const cap = askWorld().adding.cap as { status: number; body: unknown };
    const beforeCap = await openPage(GRAPH_IN, { recording: { answers: [{ request: "POST /v1/investigations/c-harbour/working-set/add-by-ids", status: cap.status, body: cap.body }, ...base.answers] } });
    const capped = await submit(beforeCap, { button: "Show all on graph" }, {});
    expect(capped.status).toBe(409);
    expect(domOf(capped.html).querySelectorAll("main input[name='name']").length).toBe(0);

    // An empty question: the page again, the summary linking to the field, the field's own message, nothing sent to the model.
    const empty = await submit(page, { button: ASK_FORM_WORDS.ask }, { question: "   " });
    expect(empty.status).toBe(422);
    await checkPage(empty);
    const shown = domOf(empty.html);
    expect(shown.querySelector("main .govuk-error-summary a[href='#ask-question']")?.textContent).toBe(ASK_FORM_WORDS.enterQuestion);
    expect(shown.querySelector("main .govuk-form-group--error #ask-question-error.govuk-error-message")?.textContent).toContain(ASK_FORM_WORDS.enterQuestion);
    expect(page.calls.filter((c) => c.startsWith("POST"))).toEqual([]);
  }, 30_000);

  // 0.7.6 P1: v9 has no help beside the question (its words were the old form's: what is read is now the Reading chip, and Check what
  // will be read is not drawn). What is not needed on every use is folded with the answer: its Sources (item 3.4), "How this was
  // answered" and the checklist, each the pack's details component, closed until opened. The time it may take is said under Ask.
  it("A1c (REQ-034, REQ-024): what is not needed on every use is in the help, folded; the time it may take is said beside Ask", async () => {
    const page = await openPage(ASK, { recording: "ask-editor" });
    const doc = domOf(page.html);
    expect(doc.querySelectorAll("main .app-ask-start details")).toHaveLength(0);
    const form = doc.querySelector("main #ask-question")?.closest("form");
    expect(words(form)).toContain(WAIT);
    expect(words(form)).toContain("Questions and answers are recorded and may be reviewed.");
    const one = domOf((await openPage(DOCS, { recording: "ask-editor" })).html);
    const folds = Array.from(one.querySelectorAll("main .app-ask-panel details"));
    expect(folds.map((d) => words(d.querySelector("summary")))).toEqual(["Sources (2)"]);
    for (const fold of folds) {
      expect(fold.classList.contains("govuk-details")).toBe(true);
      expect(fold.hasAttribute("open")).toBe(false);
    }

    // With scripts off Ask still works: one post, then the answer's conversation (its page holds what the Conduit then sends; the
    // recording holds the conversation as it was before the question, so only the address is read here).
    const asked = await submit(page, { button: ASK_FORM_WORDS.ask }, { question: "Who rented the unit in March?" });
    expect(asked.url).toBe(`${ASK}&conversation=q-asked`);
    expect(page.calls.filter((c) => c.startsWith("POST"))).toEqual(["POST /v1/investigations/c-harbour/questions"]);
  }, 30_000);

  it("A1d (REQ-028): a review's result is the pack's notification above the conversation, said once, gone when the page is read again", async () => {
    const page = await openPage(DOCS, { recording: "ask-editor" });
    const accept = Array.from(domOf(page.html).querySelectorAll("main button")).find((b) => words(b).startsWith(REVIEW_WORDS.accept));
    const reviewed = await submit(page, { button: words(accept) }, {});
    expect(reviewed.url).toBe(DOCS);
    await checkPage(reviewed);
    const doc = domOf(reviewed.html);
    const banner = doc.querySelector("main .govuk-notification-banner--success");
    expect(words(banner)).toContain(REVIEW_WORDS.accepted);
    expect(announced(reviewed.html)).toContain(REVIEW_WORDS.accepted);
    // Not over the work: in the page's flow, before the conversation, and no overlay or fixed position.
    expect(banner?.compareDocumentPosition(doc.querySelector("main ol") as Node)).toBe(4);
    expect(reviewed.html).not.toMatch(/position:\s*fixed|role="dialog"/);
    // Clears itself: the same person's next read of the page says nothing more.
    const again = await request(reviewed.app).get(DOCS).set("Cookie", reviewed.cookie);
    expect(again.status).toBe(200);
    expect(domOf(again.text).querySelector("main ol")).not.toBeNull();
    expect(domOf(again.text).querySelector("main .govuk-notification-banner")).toBeNull();
  }, 30_000);
});
