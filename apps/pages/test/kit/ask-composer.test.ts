/**
 * The library's `askComposer` pattern (UX foundations 1.8.0; 0.7.6 F6, items 3.1 and 3.8; the frozen v8 prototype's `ask.html`
 * `composer(start)`, `.comp` and `.comp-start`): the two chips (the model, what it reads), each a `chipSelect`; the question; Ask; the
 * line on time and the limit; and "Questions and answers are recorded and may be reviewed". One POST form to the caller's action with the
 * anti-forgery token. With scripts off the chips are native selects, so the form works whole; with `modules/chip-select.ts` they are
 * chips and the form sends the same thing.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - not a POST to the caller's action, the token or the caller's hidden fields missing                       -> AC1
 *  - unusable with scripts off: a chip not a labelled select, the question not a labelled field, no Ask       -> AC1, AC2
 *  - a model that may not answer choosable, or its reason not said                                           -> AC2
 *  - the follow-up and the start form drawn alike (words, size, which way the chips open)                    -> AC3
 *  - the recorded line missing; the limit or the guide's link drawn when not given                           -> AC4
 *  - the limit's refusal not said at the question                                                            -> AC5
 *  - with scripts on, the form sending something other than with scripts off                                 -> AC6
 *  - a caller's words drawn as markup, or the drawing not accessible                                         -> AC7
 *  - the question not taking focus where the caller asks (1.10.0, Ask beside the graph), or taking it unasked      -> AC8
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { barePage, drawn, scriptsOff, scriptsOn, sent, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "askComposer.json"), "utf8")) as { params: Record<string, unknown> }).params;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const off = (params: Record<string, unknown> = SAMPLE) => scriptsOff(drawn("askComposer", params), barePage);
const RECORDED = "Questions and answers are recorded and may be reviewed.";
const NOTE = "A follow-up carries this conversation with it. A local model can take a few minutes: you can leave and the answer will be here. 6 of your 40 questions this hour.";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("askComposer with scripts off", () => {
  it("AC1: one POST form to the caller's action, with the token and the caller's fields; the chips are labelled selects", () => {
    const doc = off();
    const forms = doc.querySelectorAll("form");
    expect(forms).toHaveLength(1);
    const form = forms[0] as HTMLFormElement;
    expect(form.getAttribute("method")).toBe("post");
    expect(form.getAttribute("action")).toBe("/sample/ask");
    expect(sent(doc, form.id)).toEqual([
      ["_csrf", "sample-anti-forgery-token"],
      ["conversation_id", "conversation-1"],
      ["engine", "recommended"],
      ["read_from", "selection"],
      ["question", ""],
    ]);
    const selects = Array.from(form.querySelectorAll("select"));
    expect(selects.map((s) => [s.name, words(doc.querySelector(`label[for="${s.id}"]`))])).toEqual([
      ["engine", "Model"],
      ["read_from", "Reading"],
    ]);
    expect(Array.from(selects[0]?.querySelectorAll("optgroup") ?? []).map((g) => g.label)).toEqual(["Recommended", "On this service", "Subscriptions"]);
    const question = form.querySelector("textarea");
    expect(question?.name).toBe("question");
    expect(words(doc.querySelector(`label[for="${question?.id}"]`))).toBe("Your question");
    const ask = form.querySelector<HTMLButtonElement>("button");
    expect(words(ask)).toBe("Ask");
    expect(ask?.type).toBe("submit");
  });

  it("AC2: a model that may not answer is drawn, not choosable, with its reason in words", () => {
    const doc = off();
    const gemini = doc.querySelector<HTMLOptionElement>("option[value=gemini]");
    expect(gemini?.disabled).toBe(true);
    expect(words(gemini)).toBe("Gemini Flash – Leaves this service. Not for this case: a dataset in it does not allow data to leave this service.");
  });

  it("AC3: the follow-up form sits at the foot with its chips opening up; the start form is larger, opens down and says no follow-up", () => {
    const doc = off();
    const form = doc.querySelector("form");
    expect(form?.classList.contains("app-ask-composer--start")).toBe(false);
    expect(Array.from(doc.querySelectorAll("[data-chip-select]")).map((c) => c.getAttribute("data-opens"))).toEqual(["up", "up"]);
    expect(words(doc.querySelector(".govuk-hint"))).toBe("Ask a follow-up, or a new question");
    expect(doc.querySelector("textarea")?.getAttribute("rows")).toBe("1");
    expect(words(doc.querySelector("[data-ask-composer-note]"))).toBe(NOTE);
    const start = off({ ...SAMPLE, start: true });
    expect(start.querySelector("form")?.classList.contains("app-ask-composer--start")).toBe(true);
    expect(Array.from(start.querySelectorAll("[data-chip-select]")).map((c) => c.getAttribute("data-opens"))).toEqual([null, null]);
    expect(words(start.querySelector(".govuk-hint"))).toBe("For example: who was on Wing F when the handset was found?");
    expect(start.querySelector("textarea")?.getAttribute("rows")).toBe("3");
    expect(words(start.querySelector("[data-ask-composer-note]"))).toBe(NOTE.replace("A follow-up carries this conversation with it. ", ""));
  });

  // 1.10.0 (0.7.6 item 3b.1): Ask beside the graph opens on the question, scripts off too (the owner's PV-ASK).
  it("AC8: the question takes focus only where the caller asks (question.autofocus); otherwise nothing is marked", () => {
    const question = SAMPLE["question"] as Record<string, unknown>;
    const asked = off({ ...SAMPLE, question: { ...question, autofocus: true } });
    expect(Array.from(asked.querySelectorAll("[autofocus]")).map((el) => el.id)).toEqual(["ask-composer-question"]);
    expect(off().querySelectorAll("[autofocus]")).toHaveLength(0);
  });

  it("AC4: the recorded line is always drawn; the limit and the guide's link only when the caller gives them", () => {
    const doc = off();
    expect(words(doc.querySelector("[data-ask-composer-recorded]"))).toBe(`${RECORDED} How Ask AI is kept safe`);
    expect(doc.querySelector("[data-ask-composer-recorded] a")?.getAttribute("href")).toBe("/sample/ask-safeguards-guide");
    const bare = off({ ...SAMPLE, limit: undefined, guide: undefined });
    expect(words(bare.querySelector("[data-ask-composer-recorded]"))).toBe(RECORDED);
    expect(words(bare.querySelector("[data-ask-composer-note]"))).toBe(NOTE.replace(" 6 of your 40 questions this hour.", ""));
  });

  it("AC5: the limit's refusal is said at the question, as its error, and kept what was typed", () => {
    const refusal = "You have asked 40 questions of the model in the last hour, the most this deployment allows one person. Nothing was sent. You may ask again after 11:00 UTC.";
    const doc = off({ ...SAMPLE, question: { name: "question", value: "Who else called?", error: refusal } });
    const question = doc.querySelector("textarea");
    expect(question?.value).toBe("Who else called?");
    const described = (question?.getAttribute("aria-describedby") ?? "").split(" ").map((id) => words(doc.getElementById(id)));
    expect(described.some((w) => w.endsWith(refusal))).toBe(true);
  });
});

describe("askComposer with scripts on", () => {
  it("AC6: the chips are buttons that say their choice, and the form sends what it sent with scripts off", async () => {
    const { doc } = await scriptsOn(drawn("askComposer", SAMPLE), () => import("../../modules/chip-select.js"), barePage);
    expect(doc.querySelectorAll("select")).toHaveLength(0);
    expect(Array.from(doc.querySelectorAll("button[aria-haspopup=listbox]")).map(words)).toEqual(["Model: Granite 4 Tiny▾", "Reading: Your selection (3 items)▾"]);
    const form = doc.querySelector("form") as HTMLFormElement;
    expect(sent(doc, form.id)).toEqual([
      ["_csrf", "sample-anti-forgery-token"],
      ["conversation_id", "conversation-1"],
      ["engine", "recommended"],
      ["read_from", "selection"],
      ["question", ""],
    ]);
  });
});

describe("askComposer, the caller's words", () => {
  it("AC7: a typed question and the caller's words are text, never markup; the drawing is accessible", async () => {
    const doc = off({ ...SAMPLE, question: { name: "question", value: "</textarea><b>x</b>" } });
    expect(doc.querySelector("form b")).toBeNull();
    expect(doc.querySelector("textarea")?.value).toBe("</textarea><b>x</b>");
    expect((await accessibilityProblems(serialised(off()))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    expect((await accessibilityProblems(serialised(off({ ...SAMPLE, start: true })))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
