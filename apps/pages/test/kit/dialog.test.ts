/**
 * The library's `dialog` (0.7.6 F3; the frozen v8 prototype's `.ofmodal`, `map.html` and `timeline.html`): a modal named by its heading. With
 * scripts off the opener is a link to a plain page that holds the same thing (the adopting page serves it) and the dialog is never shown;
 * with scripts on (`modules/dialog.ts`) the link is replaced by a button that opens the dialog, the focus is kept inside it, Esc closes it, and
 * the focus returns to the button that opened it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: no link to the plain page, the dialog shown, unnamed or not modal                          -> DG1
 *  - scripts on: the link left beside the button, or the button not saying it opens a dialog                -> DG2
 *  - opening not showing it, or the focus not put inside it                                                 -> DG3
 *  - Tab or Shift+Tab leaving it at its ends, or a focus that lands outside not brought back                -> DG4
 *  - Esc not closing it, or the focus not returned to the opener                                            -> DG5
 *  - its own close button not closing it, or the focus not returned                                         -> DG6
 *  - the open dialog not accessible                                                                         -> DG7
 *  - a reopened dialog shut by the browser's late `close` event for the earlier close (found in Chromium)    -> DG8
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { contractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { click, drawn, key, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(contractFolder(), "dialog.json"), "utf8")) as { params: Record<string, unknown> }).params;
/** The sample with a field in it, so the dialog has a first and a last control. */
const WITH_FIELD = { ...SAMPLE, html: '<label for="note">Note</label><textarea id="note" name="note"></textarea>' };
const load = () => import("../../modules/dialog.js");

afterEach(() => {
  vi.unstubAllGlobals();
});

async function opened(params: Record<string, unknown> = WITH_FIELD) {
  const { doc } = await scriptsOn(drawn("dialog", params), load);
  const opener = doc.querySelector<HTMLButtonElement>("button[aria-haspopup=dialog]");
  const dialog = doc.querySelector<HTMLElement>("dialog");
  if (opener === null || dialog === null) throw new Error("no opener or no dialog");
  opener.focus();
  click(doc, opener);
  return { doc, opener, dialog, isOpen: () => dialog.hasAttribute("open") };
}

describe("dialog with scripts off", () => {
  it("DG1: the opener is a link to the plain page; the dialog is not shown, and is named by its heading and modal", () => {
    const doc = scriptsOff(drawn("dialog", SAMPLE));
    const link = doc.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/sample/send-to-dossier");
    expect(link?.textContent?.trim()).toBe("Send to a dossier");
    const dialog = doc.querySelector("dialog");
    expect(dialog?.hasAttribute("open")).toBe(false);
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(doc.getElementById(dialog?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("Send to a dossier");
    expect(doc.querySelector("button[aria-haspopup]")).toBeNull();
  });
});

describe("dialog with scripts on", () => {
  it("DG2: a button that says it opens a dialog replaces the link", async () => {
    const { doc } = await scriptsOn(drawn("dialog", SAMPLE), load);
    expect(doc.querySelector("a[href='/sample/send-to-dossier']")).toBeNull();
    const opener = doc.querySelector("button[aria-haspopup=dialog]");
    expect(opener?.getAttribute("type")).toBe("button");
    expect(opener?.textContent?.trim()).toBe("Send to a dossier");
    expect(doc.querySelector("dialog")?.hasAttribute("open")).toBe(false);
  });

  it("DG3: the opener shows the dialog, labelled and modal, and puts the focus on its first control", async () => {
    const { doc, dialog, isOpen } = await opened();
    expect(isOpen()).toBe(true);
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(doc.getElementById(dialog.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("Send to a dossier");
    expect(doc.activeElement).toBe(doc.getElementById("note"));
  });

  it("DG4: Tab and Shift+Tab wrap at its ends, and a focus that lands outside is brought back", async () => {
    const { doc, dialog } = await opened();
    const note = doc.getElementById("note") as HTMLElement;
    const close = dialog.querySelector<HTMLElement>("button") as HTMLElement;
    close.focus();
    expect(key(doc, "Tab").defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(note);
    expect(key(doc, "Tab", { shift: true }).defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(close);
    // Inside, between its ends, Tab is the browser's own.
    note.focus();
    expect(key(doc, "Tab").defaultPrevented).toBe(false);
    (doc.getElementById("after") as HTMLElement).focus();
    expect(dialog.contains(doc.activeElement)).toBe(true);
  });

  it("DG5: Esc closes it and the focus returns to the opener", async () => {
    const { doc, opener, isOpen } = await opened();
    key(doc, "Escape");
    expect(isOpen()).toBe(false);
    expect(doc.activeElement).toBe(opener);
    // Closed, the page's focus is free again.
    (doc.getElementById("after") as HTMLElement).focus();
    expect(doc.activeElement?.id).toBe("after");
  });

  it("DG6: its close button closes it and the focus returns to the opener", async () => {
    const { doc, opener, dialog, isOpen } = await opened(SAMPLE);
    const close = dialog.querySelector<HTMLElement>("button") as HTMLElement;
    expect(close.textContent?.trim()).toBe("Cancel");
    expect(doc.activeElement).toBe(close);
    click(doc, close);
    expect(isOpen()).toBe(false);
    expect(doc.activeElement).toBe(opener);
  });

  it("DG8: opened again straight after Esc, it stays open when the browser's late close event for the first time arrives", async () => {
    const { doc, opener, dialog, isOpen } = await opened();
    key(doc, "Escape");
    click(doc, opener);
    expect(isOpen()).toBe(true);
    const view = doc.defaultView as Window & typeof globalThis;
    dialog.dispatchEvent(new view.Event("close"));
    expect(isOpen()).toBe(true);
    expect(dialog.contains(doc.activeElement)).toBe(true);
  });

  it("DG7: the open dialog is accessible", async () => {
    const { doc } = await opened();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
