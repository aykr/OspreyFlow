/**
 * Batch 8 (0.7.5; the owner's ruling R50 F): the AI mark, and every answer on the Ask page labelled "Suggested by AI".
 *
 * What the built Ask page labelled before this slice (read at d4b06cb82: `server/ask.ts`, `views/ask.njk`, `server/views/askWords.ts`):
 * each answer says which engine answered ("Answered by …", or that it was not recorded) and what was read, and the model's proposals are
 * "Proposed by the model" with the note that a proposal is a suggestion, not a fact. Nothing said that an answer is suggested by AI, and
 * there was no AI mark anywhere. So this slice builds the mark (a placeholder pack component, `ui/aiMark.njk`, with its contract) and the
 * label on each answer; the mark on the Ask control is drawn by the case bar (R50 B, `case-bar.test.ts`).
 *
 * Which test fails if it is broken (rule 12):
 *  - the mark drawn alone, with no words beside it (REQ-012)                                          -> B8F1
 *  - the mark hidden from a screen reader where the words beside it do not say AI, or read out twice
 *    where they do                                                                                     -> B8F2
 *  - an answer on the Ask page not labelled "Suggested by AI" with the line to check it                -> B8F3
 *  - the words not exported for the graph page to reuse                                                -> B8F4
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import nunjucks from "nunjucks";

import { DEFAULT_PACK, packTemplateFolders } from "../../server/pack.js";
import * as askWords from "../../server/views/askWords.js";
import { closeAll, openPage } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";

afterEach(closeAll);
vi.setConfig({ testTimeout: 30_000 });

/** One component of the default pack, rendered as a page calls it (as `test/kit/pack.test.ts` renders each). */
function renderComponent(pack: typeof DEFAULT_PACK, name: string, params: unknown): string {
  const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders(pack)), { autoescape: true });
  return env.renderString(`{% from "ui/${name}.njk" import ${name} %}{{ ${name}(p) }}`, { p: params });
}

const dom = (html: string): Document => new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window.document;
/** The words a screen reader is given: the text, leaving out what is hidden from it. */
const spoken = (el: Element): string => {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of Array.from(copy.querySelectorAll("[aria-hidden='true']"))) hidden.remove();
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
};

describe("the AI mark, a pack component (R50 F; REQ-012)", () => {
  it("B8F1: the mark says AI, always with its words beside it; given no words it draws nothing", () => {
    const d = dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "Suggested by AI" }));
    const mark = d.querySelector("[data-ai-mark]");
    expect(mark?.textContent?.trim()).toBe("AI");
    expect((mark?.parentElement?.textContent ?? "").replace(/\s+/g, " ").trim()).toBe("AI Suggested by AI");
    // Never alone: a mark with no words is no mark.
    expect(dom(renderComponent(DEFAULT_PACK, "aiMark", {})).querySelector("[data-ai-mark]")).toBeNull();
    expect(dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "" })).querySelector("[data-ai-mark]")).toBeNull();
  });

  it("B8F2: hidden from a screen reader only where the words already say AI; a link drawn as a button keeps its words", () => {
    const says = dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "Ask AI about this case" }));
    expect(says.querySelector("[data-ai-mark]")?.getAttribute("aria-hidden")).toBe("true");
    expect(spoken(says.body)).toBe("Ask AI about this case");
    const silent = dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "Suggested answer" }));
    expect(silent.querySelector("[data-ai-mark]")?.getAttribute("aria-hidden")).toBeNull();
    expect(spoken(silent.body)).toBe("AI Suggested answer");
    // "AI" inside another word ("AIRPORT", "Kaiser") is not the words saying AI.
    expect(dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "Airport notes" })).querySelector("[data-ai-mark]")?.getAttribute("aria-hidden")).toBeNull();
    const link = dom(renderComponent(DEFAULT_PACK, "aiMark", { words: "Ask AI about this case", href: "/cases/ask?case=c-quay" })).querySelector("a");
    expect(link?.getAttribute("href")).toBe("/cases/ask?case=c-quay");
    expect(link?.querySelector("[data-ai-mark]")).not.toBeNull();
    expect(link?.className).toContain("govuk-button--secondary");
    expect(spoken(link as Element)).toBe("Ask AI about this case");
  });
});

describe("every answer on the Ask page is labelled (R50 F)", () => {
  // 0.7.6 P1 (the Ask page redesigned, F6's `askAnswer`): each answer is on its conversation's page, and its "Suggested by AI" with the mark
  // is the first thing on its one quiet line (v9's `.quiet`; F6 draws R50 F's label there), after the answer's words and before Sources.
  // v9 draws no line under each answer to check it: the page says it once, as every case page does, in the words the Ask link is
  // described by ("Answers are suggested by AI. Check them against the case before you rely on them."; proposed, P1).
  it("B8F3: each answer of the conversation says Suggested by AI, with the mark, and to check it against the case", async () => {
    const start = await openPage("/cases/ask?case=c-harbour", { recording: "ask-editor" });
    expect(start.status).toBe(200);
    const links = Array.from(new JSDOM(start.html).window.document.querySelectorAll("main a")).map((a) => a.getAttribute("href") ?? "").filter((h) => h.includes("&conversation="));
    expect(links).toHaveLength(5);
    for (const href of links) {
      const page = await openPage(href, { recording: "ask-editor" });
      expect(page.status, href).toBe(200);
      const d = new JSDOM(page.html).window.document;
      const answers = Array.from(d.querySelectorAll("main li.app-ask-panel__turn"));
      expect(answers, href).toHaveLength(1);
      const answer = answers[0] as Element;
      const label = answer.querySelector("[data-ask-quiet] .app-ai-label");
      expect(label, href).not.toBeNull();
      expect(spoken(label as Element)).toBe("Suggested by AI");
      expect(label?.querySelector("[data-ai-mark]")?.textContent?.trim()).toBe("AI");
      // After the answer's own words, before its Sources.
      const order = Array.from(answer.querySelectorAll("[data-ask-text], [data-ask-quiet], [data-ask-sources]"));
      expect(order.map((el) => (el.hasAttribute("data-ask-text") ? "text" : el.hasAttribute("data-ask-quiet") ? "quiet" : "sources"))).toEqual(["text", "quiet", "sources"]);
      expect(spoken(d.querySelector("#ask-ai-said") as Element)).toBe("Answers are suggested by AI. Check them against the case before you rely on them.");
      await checkPage(page);
    }
  }, 60_000);

  it("B8F4: the words are exported from askWords.ts, for the graph page to reuse", () => {
    const words = askWords as unknown as Record<string, unknown>;
    expect(words["suggestedByAi"]).toBe("Suggested by AI");
    expect(words["checkAgainstCase"]).toBe("Check it against the case before you rely on it.");
  });
});
