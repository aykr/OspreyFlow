/**
 * The library's `sendToDossier` pattern (UX foundations 1.4.0; 0.7.6 F7; the frozen v8 prototype's `ask.html` `dossModal()`): what is sent,
 * which dossier, the marking line, Send and Cancel, built on the `dialog` atom. With scripts off the opener is the dialog's link to a plain
 * page, and the pattern draws that page's content (`plain`), the same form; with scripts on (`modules/dialog.ts`) it is a modal. The form
 * posts to the caller's action with the anti-forgery token; the dossiers and the marking word are the caller's: the pattern adds no read,
 * no route and no marking of its own.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the opener not a link to the plain page, the dialog shown, or the form not a POST to the caller's action          -> SD1
 *  - the anti-forgery token or the caller's hidden fields missing from what the form sends                              -> SD1, SD6
 *  - a dossier missing, no "A new dossier", or the wrong one chosen at first (first dossier; the new one when none)     -> SD2, SD3
 *  - what is sent not said, or the marking line missing or not the caller's word                                       -> SD4
 *  - the plain page's content not the same form, or no Send in it, or Cancel not a way back                            -> SD5
 *  - scripts on: the focus not on the chosen dossier, Send not the form's submit, Cancel not closing and returning   -> SD6, SD7
 *  - Tab and Shift+Tab at the dialog's ends landing on a radio that is not the chosen one                              -> SD8
 *  - a caller's words not escaped                                                                                      -> SD9
 *  - the plain page or the open dialog not accessible                                                                  -> SD10
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { barePage, click, drawn, key, scriptsOff, scriptsOn, sent, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "sendToDossier.json"), "utf8")) as { params: Record<string, unknown> }).params;
const PLAIN = { ...SAMPLE, plain: { back: "/sample" } };
const MARKING_LINE = "The dossier takes at least the highest marking of what it cites: OFFICIAL. Nothing is added to the case's data.";
const load = () => import("../../modules/dialog.js");
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const off = (params: Record<string, unknown> = SAMPLE) => scriptsOff(drawn("sendToDossier", params), barePage);

afterEach(() => {
  vi.unstubAllGlobals();
});

async function opened(params: Record<string, unknown> = SAMPLE) {
  const { doc } = await scriptsOn(drawn("sendToDossier", params), load, barePage);
  const opener = doc.querySelector<HTMLButtonElement>("button[aria-haspopup=dialog]");
  const dialog = doc.querySelector<HTMLElement>("dialog");
  if (opener === null || dialog === null) throw new Error("no opener or no dialog");
  opener.focus();
  click(doc, opener);
  return { doc, opener, dialog, isOpen: () => dialog.hasAttribute("open") };
}

describe("sendToDossier with scripts off", () => {
  it("SD1: the opener is the dialog's link to the plain page; the dialog is not shown; its form posts to the caller's action with the token", () => {
    const doc = off();
    const link = doc.querySelector("a[data-dialog-opener]");
    expect(link?.getAttribute("href")).toBe("/sample/send-to-dossier");
    expect(words(link)).toBe("Send to a dossier");
    const dialog = doc.querySelector("dialog");
    expect(dialog?.hasAttribute("open")).toBe(false);
    expect(words(doc.getElementById(dialog?.getAttribute("aria-labelledby") ?? ""))).toBe("Send to a dossier");
    const form = dialog?.querySelector("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/sample/send-to-dossier");
    expect(sent(doc, form?.id)).toEqual([
      ["_csrf", "sample-anti-forgery-token"],
      ["answer", "turn-2"],
      ["dossier", "dossier-3"],
    ]);
  });

  it("SD2: one radio per dossier and A new dossier, in a group named Which dossier, the first dossier chosen", () => {
    const doc = off();
    const group = doc.querySelector("fieldset");
    expect(words(group?.querySelector("legend"))).toBe("Which dossier");
    const radios = Array.from(group?.querySelectorAll<HTMLInputElement>("input[type=radio]") ?? []);
    expect(radios.map((r) => [r.name, r.value, words(doc.querySelector(`label[for="${r.id}"]`)), r.checked])).toEqual([
      ["dossier", "dossier-3", "A family network on Wing F organises the throw-overs", true],
      ["dossier", "dossier-1", "Ryan Vance runs the handset supply on Wing F", false],
      ["dossier", "new", "A new dossier", false],
    ]);
  });

  it("SD3: with no dossier the caller may write to, A new dossier alone, and chosen", () => {
    const doc = off({ ...SAMPLE, dossiers: [] });
    const radios = Array.from(doc.querySelectorAll<HTMLInputElement>("fieldset input[type=radio]"));
    expect(radios.map((r) => [r.value, r.checked])).toEqual([["new", true]]);
  });

  it("SD4: what is sent is said in bold and words, and the marking line carries the caller's word", () => {
    const doc = off();
    const what = doc.querySelector(".app-send-dossier__sent");
    expect(words(what?.querySelector("b"))).toBe("How is Vance, Ryan linked to the seized handset?");
    // The bold words, a line break, then the words (textContent says no line break, so the break is looked for itself).
    expect(what?.querySelector("p > b + br")).not.toBeNull();
    expect(words(what)).toBe("How is Vance, Ryan linked to the seized handset?The answer, version 2, its sources and how it was answered.");
    const lines = Array.from(doc.querySelectorAll("form p")).map(words);
    expect(lines).toContain(MARKING_LINE);
    const secret = off({ ...SAMPLE, marking: "SECRET" });
    expect(Array.from(secret.querySelectorAll("form p")).map(words)).toContain(MARKING_LINE.replace("OFFICIAL", "SECRET"));
  });

  it("SD5: drawn as the plain page's content, it is the same form with Send in it and Cancel a link back, and no dialog", () => {
    const doc = off(PLAIN);
    expect(doc.querySelector("dialog")).toBeNull();
    expect(doc.querySelector("a[data-dialog-opener]")).toBeNull();
    expect(words(doc.querySelector("main h1 + h1, main h1:nth-of-type(2)"))).toBe("Send to a dossier");
    const form = doc.querySelector("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/sample/send-to-dossier");
    expect(sent(doc, form?.id)).toEqual([
      ["_csrf", "sample-anti-forgery-token"],
      ["answer", "turn-2"],
      ["dossier", "dossier-3"],
    ]);
    const send = form?.querySelector<HTMLButtonElement>("button[type=submit]");
    expect(words(send)).toBe("Send");
    const cancel = form?.querySelector("a[href='/sample']");
    expect(words(cancel)).toBe("Cancel");
    expect(Array.from(doc.querySelectorAll("form p")).map(words)).toContain(MARKING_LINE);
  });
});

describe("sendToDossier with scripts on", () => {
  it("SD6: the opener shows the dialog with the focus on the chosen dossier; Send is the form's own submit, and it sends the token", async () => {
    const { doc, dialog, isOpen } = await opened();
    expect(isOpen()).toBe(true);
    expect(doc.activeElement).toBe(doc.querySelector("input[type=radio][value='dossier-3']"));
    const send = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button")).find((b) => words(b) === "Send");
    const form = dialog.querySelector("form");
    expect(send?.type).toBe("submit");
    expect(send?.form).toBe(form);
    (doc.querySelector("input[type=radio][value='new']") as HTMLInputElement).checked = true;
    expect(sent(doc, form?.id)).toEqual([
      ["_csrf", "sample-anti-forgery-token"],
      ["answer", "turn-2"],
      ["dossier", "new"],
    ]);
  });

  it("SD7: Cancel closes it and the focus returns to the opener; Esc does too", async () => {
    const { doc, opener, dialog, isOpen } = await opened();
    const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button")).map(words);
    expect(buttons).toEqual(["Send", "Cancel"]);
    const cancel = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button")).find((b) => words(b) === "Cancel") as HTMLElement;
    click(doc, cancel);
    expect(isOpen()).toBe(false);
    expect(doc.activeElement).toBe(opener);
    click(doc, opener);
    expect(isOpen()).toBe(true);
    key(doc, "Escape");
    expect(isOpen()).toBe(false);
    expect(doc.activeElement).toBe(opener);
  });

  it("SD8: Tab from Cancel goes to the chosen dossier, and Shift+Tab from it to Cancel, when another than the first is chosen", async () => {
    const { doc, dialog } = await opened();
    const second = doc.querySelector("input[type=radio][value='dossier-1']") as HTMLInputElement;
    second.checked = true;
    second.focus();
    const cancel = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button")).find((b) => words(b) === "Cancel") as HTMLElement;
    expect(key(doc, "Tab", { shift: true }).defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(cancel);
    expect(key(doc, "Tab").defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(second);
  });
});

describe("sendToDossier, the caller's words", () => {
  it("SD9: a dossier's title, what is sent and the marking are drawn as text, never as markup", () => {
    const doc = off({ ...SAMPLE, dossiers: [{ value: "d", text: "<b>loud</b>" }], sent: [{ strong: "<i>q</i>", text: "<img src=x>" }], marking: "<u>M</u>" });
    expect(doc.querySelector("form b b, form i, form img, form u")).toBeNull();
    expect(words(doc.querySelector("label"))).toBe("<b>loud</b>");
  });

  it("SD10: the plain page's content and the open dialog are accessible", async () => {
    expect((await accessibilityProblems(serialised(off(PLAIN)))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    const { doc } = await opened();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
