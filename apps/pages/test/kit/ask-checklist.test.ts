/**
 * The library's `askChecklist` pattern (UX foundations 1.8.0; 0.7.6 F6, item 3.11; the frozen v8 prototype's `ask.html` `checkList()`):
 * "Safeguards on this answer", a fold closed until opened, its summary the three counts, then each safeguard the caller passes, flagged
 * first, then met, then not for this answer, each with its state in a mark and in words, its number and name, the caller's note and an
 * About link to the guide; then the line on what Flagged means. Until F9's register lands the caller passes every safeguard and its
 * state; the pattern draws those and nothing else.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the fold open at first, or its summary not the name and the counts                                     -> AK1
 *  - a passed safeguard missing, out of the order flagged, met, not for this answer, or its note missing   -> AK2
 *  - a state shown by colour alone (its words missing, or hidden from a screen reader)                     -> AK3
 *  - a safeguard drawn that the caller did not pass                                                        -> AK4
 *  - the About link not saying which safeguard, the Flagged line or the guide's link missing               -> AK5
 *  - a caller's words drawn as markup, or the drawing not accessible                                       -> AK6
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn, scriptsOff, serialised } from "./atomDom.js";

interface Safeguard {
  code: string;
  name: string;
  state: string;
  note: string;
  about?: string;
}
const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "askChecklist.json"), "utf8")) as { params: { id: string; safeguards: Safeguard[]; guide?: string } }).params;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** What a screen reader is given: the words, less anything hidden from it. */
const said = (el: Element | null | undefined): string => {
  if (!el) return "";
  const copy = el.cloneNode(true) as Element;
  for (const hidden of Array.from(copy.querySelectorAll("[aria-hidden=true]"))) hidden.remove();
  return words(copy);
};
const off = (params: Record<string, unknown> = SAMPLE) => scriptsOff(drawn("askChecklist", params));
const rows = (doc: Document) => Array.from(doc.querySelectorAll("[data-ask-safeguard]"));

describe("askChecklist", () => {
  it("AK1: a fold closed until opened, named Safeguards on this answer, its summary the counts in marks and words", () => {
    const doc = off();
    const fold = doc.querySelector("details");
    expect(fold?.hasAttribute("open")).toBe(false);
    expect(words(fold?.querySelector("summary"))).toBe("Safeguards on this answer ✓ 12 met · ! 2 flagged · – 3 not for this answer");
    const none = off({ ...SAMPLE, safeguards: SAMPLE.safeguards.filter((s) => s.state !== "flagged") });
    expect(words(none.querySelector("summary"))).toBe("Safeguards on this answer ✓ 12 met · – 3 not for this answer");
  });

  it("AK2: every safeguard passed, flagged first, then met, then not for this answer, each with its number, name and note", () => {
    const doc = off();
    const drawnRows = rows(doc).map((r) => [r.getAttribute("data-ask-safeguard"), words(r.querySelector("[data-ask-safeguard-name]")), words(r.querySelector("[data-ask-safeguard-note]"))]);
    const order = { flagged: 0, met: 1, na: 2 } as Record<string, number>;
    const expected = [...SAMPLE.safeguards]
      .map((s, i) => ({ s, i }))
      .sort((a, b) => (order[a.s.state] ?? 9) - (order[b.s.state] ?? 9) || a.i - b.i)
      .map(({ s }) => [s.code, `${s.code} ${s.name}`, `${s.note} About ${s.code} ${s.name}`]);
    expect(drawnRows).toEqual(expected);
    expect(drawnRows.slice(0, 2).map((r) => r[0])).toEqual(["AS-12", "AS-13"]);
  });

  it("AK3: each state is said in words, to the eye and to a screen reader, beside its mark; never colour alone", () => {
    const doc = off();
    const states = rows(doc).map((r) => r.querySelector("[data-ask-safeguard-state]"));
    const byCode = new Map(rows(doc).map((r, i) => [r.getAttribute("data-ask-safeguard"), states[i]]));
    expect(words(byCode.get("AS-12"))).toBe("! Flagged");
    expect(words(byCode.get("AS-01"))).toBe("✓ Met");
    expect(words(byCode.get("AS-16"))).toBe("– Not for this answer");
    expect(said(byCode.get("AS-12"))).toBe("Flagged");
    expect(said(byCode.get("AS-01"))).toBe("Met");
    expect(said(byCode.get("AS-16"))).toBe("Not for this answer");
    for (const s of states) expect(s?.closest("[hidden], [aria-hidden=true]")).toBeNull();
  });

  it("AK4: draws only the safeguards the caller passes, and nothing when passed none", () => {
    const two = SAMPLE.safeguards.filter((s) => s.code === "AS-07" || s.code === "AS-10");
    const doc = off({ ...SAMPLE, safeguards: two });
    expect(rows(doc).map((r) => r.getAttribute("data-ask-safeguard"))).toEqual(["AS-07", "AS-10"]);
    expect(words(doc.body)).not.toContain("AS-17");
    expect(words(doc.body)).not.toContain("Reader's eyes only");
    expect(words(doc.querySelector("summary"))).toBe("Safeguards on this answer ✓ 2 met");
    const empty = off({ ...SAMPLE, safeguards: [] });
    expect(empty.querySelector("details")).toBeNull();
  });

  it("AK5: About names its safeguard to a screen reader; the Flagged line and How to read this list are drawn, the link only when given", () => {
    const doc = off();
    const about = rows(doc)[0]?.querySelector("a");
    expect(about?.getAttribute("href")).toBe("/sample/ask-safeguards-guide#AS-12");
    expect(words(about)).toBe("About AS-12 Material is data");
    expect(about?.querySelector(".govuk-visually-hidden, [class*=visually-hidden]")).not.toBeNull();
    const foot = doc.querySelector("[data-ask-checklist-foot]");
    expect(words(foot)).toBe("Flagged means the safeguard worked and found something for you to check. It does not mean the answer is wrong. How to read this list");
    expect(foot?.querySelector("a")?.getAttribute("href")).toBe("/sample/ask-safeguards-guide");
    const bare = off({ ...SAMPLE, guide: undefined, safeguards: SAMPLE.safeguards.map((s) => ({ ...s, about: undefined })) });
    expect(bare.querySelector("details a")).toBeNull();
    expect(words(bare.querySelector("[data-ask-checklist-foot]"))).toBe("Flagged means the safeguard worked and found something for you to check. It does not mean the answer is wrong.");
  });

  it("AK6: a caller's words are drawn as text, and the drawing is accessible", async () => {
    const doc = off({ ...SAMPLE, safeguards: [{ code: "AS-99", name: "<b>x</b>", state: "met", note: "<img src=x>" }] });
    expect(doc.querySelector("[data-ask-safeguard] b, [data-ask-safeguard] img")).toBeNull();
    expect(words(doc.querySelector("[data-ask-safeguard-name]"))).toBe("AS-99 <b>x</b>");
    expect((await accessibilityProblems(serialised(off()))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});
