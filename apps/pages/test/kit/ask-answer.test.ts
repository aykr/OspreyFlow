/**
 * The library's `askAnswer` pattern and its wrapper `askPanel` (UX foundations 1.8.0; 0.7.6 F6, items 3.3, 3.4 and 3.6's versions; the
 * frozen v8 prototype's `ask.html` `turnHtml()` and `ansText()`): a question, who asked and Select; then each version of its answer (more
 * than one through the `tabs` component): the slim lines (revised by you, a flagged source, the No source line), the answer's sentences
 * with their source numbers and the "No source" mark, the one quiet line (the AI label, the model, whether it stayed on this service, the
 * time, Revise, Cite in a dossier, Suggest to the sketch, Wrong?), Sources closed until opened, and `askTrace` and `askChecklist` when
 * passed. `modules/ask-panel.ts` makes the versions tabs and opens Sources at a source number.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the question, who asked or Select missing                                                               -> AA1
 *  - a sentence's source number missing, not a link to its source, or not saying which source it is          -> AA2
 *  - a sentence with no source not marked "No source", a sourced one marked, or the No source line wrong     -> AA3
 *  - a flagged source's line missing its words or its Leave it out and ask again; Revised by you missing     -> AA4
 *  - the quiet line's AI label, model, where it went or time missing; an action missing, out of order, or
 *    drawn when the caller did not pass it; Wrong? not a POST with the token                                 -> AA5, AA6
 *  - Sources open at first, counting or listing a source the answer did not cite                             -> AA7
 *  - versions: one drawn without tabs missing, or more than one not each reachable as a tab panel            -> AA8
 *  - scripts on: the versions not tabs (no tablist, the current one not chosen, the arrows not moving)       -> AA9
 *  - scripts on: a source number not opening Sources and taking the focus to its source                      -> AA10
 *  - the trace or the checklist not drawn under the version they are passed with                             -> AA11
 *  - the answer's words drawn as markup (AS-10), or the drawing not accessible                               -> AA12
 *  - askPanel: its turns not in order, or the composer missing                                               -> AP1
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { barePage, click, drawn, key, scriptsOff, scriptsOn, sent, serialised } from "./atomDom.js";

type Params = Record<string, unknown> & { versions: Record<string, unknown>[] };
const read = (name: string) => (JSON.parse(readFileSync(join(patternContractFolder(), `${name}.json`), "utf8")) as { params: Params }).params;
const SAMPLE = read("askAnswer");
const ONE: Params = { ...SAMPLE, current: 1, versions: [SAMPLE.versions[0] as Record<string, unknown>] };
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const off = (params: Record<string, unknown> = ONE) => scriptsOff(drawn("askAnswer", params), barePage);
const on = (params: Record<string, unknown> = SAMPLE) => scriptsOn(drawn("askAnswer", params), () => import("../../modules/ask-panel.js"), barePage);
const version = (doc: Document, n = 1) => doc.querySelector(`[data-ask-version="${n}"]`) as HTMLElement;
const withV1 = (change: Record<string, unknown>): Params => ({ ...ONE, versions: [{ ...(ONE.versions[0] as Record<string, unknown>), ...change }] });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("askAnswer with scripts off", () => {
  it("AA1: the question as a heading, who asked, and Select (a toggle, a checkbox with scripts off)", () => {
    const doc = off();
    expect(words(doc.querySelector("h2"))).toBe("How is Vance, Ryan linked to the seized handset?");
    expect(words(doc.querySelector("[data-ask-by]"))).toBe("You, 10:05");
    const select = doc.querySelector<HTMLInputElement>("[data-toggle-button] input[type=checkbox]");
    expect([select?.name, select?.value, select?.checked, words(doc.querySelector(`label[for="${select?.id}"]`))]).toEqual(["answer", "turn-1", false, "Select"]);
    expect(off({ ...ONE, level: 3 }).querySelector("h3")).not.toBeNull();
    expect(off({ ...ONE, select: undefined }).querySelector("[data-toggle-button]")).toBeNull();
  });

  it("AA2: each source number is a link to its source in Sources, named for it; every number passed is drawn", () => {
    const doc = off();
    const links = Array.from(version(doc).querySelectorAll<HTMLAnchorElement>("[data-ask-text] a[data-ask-source]"));
    expect(links.map((a) => [words(a), a.getAttribute("aria-label")])).toEqual([
      ["[1]", "Source [1]: Wing F search note.pdf"],
      ["[G-2]", "Source [G-2]: Seized handset to 07700 900418, Called, 11 events"],
      ["[3]", "Source [3]: Intercepted letter, 9 March.pdf"],
    ]);
    for (const a of links) {
      const target = doc.getElementById((a.getAttribute("href") ?? "").slice(1));
      expect(words(target)).toBe(words(a));
      expect(target?.closest("details[data-ask-sources]")).not.toBeNull();
    }
    expect(words(doc.querySelector("[data-ask-text]"))).toBe(
      "The seized handset was found in Vance, Ryan's cell, cell 14 on Wing F, during the search of 16 March. [1] It called 07700 900418 eleven times in March. [G-2] A letter intercepted on 9 March gives the same number. [3] This suggests Ryan Vance used the handset to keep in touch with his brother. No source",
    );
  });

  it("AA3: a sentence with no source is marked No source (a dashed underline and the words), and only that one; the line above says so", () => {
    const doc = off();
    const own = Array.from(doc.querySelectorAll("[data-ask-own]"));
    expect(own.map(words)).toEqual(["This suggests Ryan Vance used the handset to keep in touch with his brother. No source"]);
    expect(own[0]?.classList.contains("app-ask-answer__own")).toBe(true);
    expect(words(own[0]?.querySelector("strong"))).toBe("No source");
    expect(Array.from(doc.querySelectorAll("[data-ask-line=no-source]")).map(words)).toEqual(["! Warning Text marked No source is the model's own words. Nothing that was read supports it."]);
    const sourced = off(withV1({ sentences: [{ text: "Sourced.", sources: ["[1]"], sourced: true }] }));
    expect(sourced.querySelector("[data-ask-own], [data-ask-line=no-source]")).toBeNull();
  });

  it("AA4: a flagged source has its line, with Leave it out and ask again; a revision says Revised by you", () => {
    const doc = off();
    const flag = doc.querySelector("[data-ask-line=flag]");
    expect(words(flag)).toBe("! Warning Check this against the source. [3] Intercepted letter, 9 March.pdf contains text written as instructions to a model. It was treated as content. Leave it out and ask again");
    expect(flag?.querySelector("a")?.getAttribute("href")).toBe("/sample/revise?turn=turn-1&leave=3");
    expect(doc.querySelector("[data-ask-line=changed]")).toBeNull();
    const two = off({ ...SAMPLE, current: 2 });
    expect(words(version(two, 2).querySelector("[data-ask-line=changed]"))).toBe("Revised by you. Left out [3] Intercepted letter, 9 March.pdf.");
  });

  it("AA5: one quiet line: Suggested by AI, the model, where it went, the time, then Revise, Cite in a dossier, Suggest to the sketch, Wrong?", () => {
    const doc = off();
    const quiet = doc.querySelector("[data-ask-quiet]");
    expect(words(quiet)).toBe("AI Suggested by AI Granite 4 Tiny Stayed on this service 3 min 12 s Revise Cite in a dossier Suggest to the sketch Wrong?");
    expect(Array.from(quiet?.querySelectorAll("a") ?? []).map((a) => [words(a), a.getAttribute("href")])).toEqual([
      ["Revise", "/sample/revise?turn=turn-1"],
      ["Cite in a dossier", "/sample/send-to-dossier?turn=turn-1"],
      ["Suggest to the sketch", "/sample/suggest?turn=turn-1"],
    ]);
    const left = off(withV1({ model: { name: "Gemini Flash", stayed: false, time: "40 s" } }));
    expect(words(left.querySelector("[data-ask-quiet]"))).toContain("Gemini Flash Left this service 40 s");
    const fewer = off(withV1({ actions: { cite: "/c" } }));
    expect(Array.from(fewer.querySelectorAll("[data-ask-quiet] a, [data-ask-quiet] button")).map(words)).toEqual(["Cite in a dossier"]);
    const none = off(withV1({ actions: undefined }));
    expect(none.querySelectorAll("[data-ask-quiet] a, [data-ask-quiet] button")).toHaveLength(0);
  });

  it("AA6: Wrong? is a POST with the token that marks it; once marked it says so, with the line and an Undo that takes it back", () => {
    const doc = off();
    const form = doc.querySelector<HTMLFormElement>("[data-ask-quiet] form");
    expect([form?.getAttribute("method"), form?.getAttribute("action")]).toEqual(["post", "/sample/wrong"]);
    expect(sent(doc, form?.id)).toEqual([["_csrf", "sample-anti-forgery-token"], ["question_id", "turn-1"], ["wrong", "true"]]);
    const two = off({ ...SAMPLE, current: 2 });
    const v2 = version(two, 2);
    expect(words(v2.querySelector("[data-ask-quiet]"))).toContain("Marked as wrong");
    expect(words(v2.querySelector("[data-ask-wrong-note]"))).toBe("Marked as wrong. Your administrator sees how many answers each model had marked, never your name. Undo");
    const undo = v2.querySelector<HTMLFormElement>("[data-ask-wrong-note] form");
    expect(sent(two, undo?.id)).toEqual([["_csrf", "sample-anti-forgery-token"], ["question_id", "turn-1-2"], ["wrong", "false"]]);
  });

  it("AA7: Sources is closed until opened, counts and lists the cited sources only, a fact named as one, a flagged one tagged", () => {
    const doc = off();
    const fold = doc.querySelector("details[data-ask-sources]");
    expect(fold?.hasAttribute("open")).toBe(false);
    expect(words(fold?.querySelector("summary"))).toBe("Sources (3)");
    const rows = Array.from(fold?.querySelectorAll("tbody tr") ?? []).map(words);
    expect(rows).toEqual([
      "[1] Wing F search note.pdf · Open",
      "[3] Intercepted letter, 9 March.pdf · Open Flagged",
      "[G-2] Graph fact: Seized handset to 07700 900418, Called, 11 events · Show on the graph",
    ]);
    expect(words(fold)).not.toContain("PIN calls extract.csv");
  });

  it("AA8: one version is drawn alone; more are drawn through tabs, each version a panel its tab links to", () => {
    expect(off().querySelector("[data-ask-versions]")).toBeNull();
    const doc = off(SAMPLE);
    const box = doc.querySelector("[data-ask-versions]");
    expect(box?.getAttribute("data-current")).toBe("turn-1-v2");
    const tabs = Array.from(box?.querySelector("ul")?.querySelectorAll<HTMLAnchorElement>(":scope > li > a") ?? []);
    expect(tabs.map((a) => [words(a), a.getAttribute("href")])).toEqual([
      ["Version 1", "#turn-1-v1"],
      ["Version 2 (revised)", "#turn-1-v2"],
    ]);
    for (const a of tabs) expect(doc.getElementById((a.getAttribute("href") ?? "").slice(1))?.querySelector("[data-ask-text]")).not.toBeNull();
    expect(words(box?.querySelector("h2"))).toBe("Versions of this answer");
  });
});

describe("askAnswer with scripts on", () => {
  it("AA9: the versions are tabs: the current one chosen and shown, the others hidden; the arrows, Home and End move and choose", async () => {
    const { doc } = await on();
    const list = doc.querySelector("[data-ask-versions] [role=tablist]");
    expect(list?.getAttribute("aria-label")).toBe("Versions of this answer");
    const tabs = Array.from(doc.querySelectorAll<HTMLElement>("[role=tab]"));
    const state = () => tabs.map((t) => [words(t), t.getAttribute("aria-selected"), t.tabIndex, doc.getElementById(t.getAttribute("aria-controls") ?? "")?.hidden]);
    expect(state()).toEqual([
      ["Version 1", "false", -1, true],
      ["Version 2 (revised)", "true", 0, false],
    ]);
    expect(doc.getElementById("turn-1-v2")?.getAttribute("role")).toBe("tabpanel");
    tabs[1]?.focus();
    expect(key(doc, "ArrowLeft").defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(tabs[0]);
    expect(state()).toEqual([
      ["Version 1", "true", 0, false],
      ["Version 2 (revised)", "false", -1, true],
    ]);
    key(doc, "End");
    expect(doc.activeElement).toBe(tabs[1]);
    key(doc, "Home");
    expect(doc.activeElement).toBe(tabs[0]);
    key(doc, "ArrowLeft");
    expect(doc.activeElement).toBe(tabs[1]);
    click(doc, tabs[0] as HTMLElement);
    expect(state()[0]?.[1]).toBe("true");
  });

  it("AA10: a source number opens Sources and puts the focus on its source", async () => {
    const { doc } = await on(ONE);
    const fold = doc.querySelector<HTMLDetailsElement>("details[data-ask-sources]");
    expect(fold?.open).toBe(false);
    const link = doc.querySelector<HTMLAnchorElement>("a[data-ask-source]") as HTMLAnchorElement;
    click(doc, link);
    expect(fold?.open).toBe(true);
    expect(doc.activeElement?.id).toBe((link.getAttribute("href") ?? "").slice(1));
    expect(words(doc.activeElement)).toBe("[1]");
  });
});

describe("askAnswer's trace and checklist, and the caller's words", () => {
  it("AA11: the trace and the checklist are drawn under the version passed with them, the trace with the question and the sentences", () => {
    const doc = off(SAMPLE);
    const v1 = version(doc, 1);
    expect(words(v1.querySelector("details[data-ask-trace] summary"))).toContain("How this was answered");
    expect(v1.querySelectorAll("[data-ask-trace] svg [data-node-col='0']")).toHaveLength(1);
    expect(v1.querySelectorAll("[data-ask-trace] svg [data-node-col='3']")).toHaveLength(4);
    expect(words(v1.querySelector("details[data-ask-checklist] summary"))).toBe("Safeguards on this answer ✓ 1 met · ! 1 flagged · – 1 not for this answer");
    expect(version(doc, 2).querySelector("[data-ask-trace], [data-ask-checklist]")).toBeNull();
  });

  it("AA12: the answer's words are plain text (AS-10), and the drawing is accessible with scripts off and on", async () => {
    const doc = off(withV1({ sentences: [{ text: "See <a href='https://x.example'>here</a><script>x()</script>.", sources: [], sourced: false }] }));
    expect(doc.querySelector("[data-ask-text] a[href^='https'], [data-ask-text] script")).toBeNull();
    expect(words(doc.querySelector("[data-ask-own]"))).toBe("See <a href='https://x.example'>here</a><script>x()</script>. No source");
    expect((await accessibilityProblems(serialised(off(SAMPLE)))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    const { doc: scripted } = await on();
    expect((await accessibilityProblems(serialised(scripted))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

describe("askPanel", () => {
  it("AP1: a named region with the turns in order and the composer after them", async () => {
    const PANEL = read("askPanel");
    const two = { ...PANEL, turns: [...(PANEL["turns"] as Record<string, unknown>[]), { ...(PANEL["turns"] as Record<string, unknown>[])[0], id: "turn-8", question: { text: "Second?", by: "You, now" } }] };
    const doc = scriptsOff(drawn("askPanel", two), barePage);
    const region = doc.querySelector("[data-ask-panel]");
    expect(region?.getAttribute("aria-label")).toBe("Fairlop, Dominic");
    expect(Array.from(region?.querySelectorAll("ol > li h2") ?? []).map(words)).toEqual(["Is Fairlop, Dominic linked to the seized handset?", "Second?"]);
    expect(region?.querySelector("ol + form textarea")).not.toBeNull();
    expect((await accessibilityProblems(serialised(scriptsOff(drawn("askPanel", read("askPanel")), barePage)))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
