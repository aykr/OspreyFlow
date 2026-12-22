/**
 * The Ask safeguards register (0.7.6 F9; ADR-158 and its amendments; the frozen v9 prototype's `REG` in `ask.html`): the seventeen
 * safeguards as one content file, `server/askSafeguards.json`, read by the Ask page's checklist (`server/views/askPanel.ts`), by the
 * Ask safeguards guide (`server/askSafeguardsGuide.ts`) and, as the same file, by Admin's Board. The file holds each safeguard's number,
 * name, stage, status and the guide's words; the page works out each answer's state and note.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a safeguard dropped from, added to, renamed in or reordered in the file (the list below is v9's, written out)     -> SR1
 *  - a safeguard with no words for the guide, a stage outside the four, a status that is not built or new, a repeated number -> SR2
 *  - the checklist's list (`SAFEGUARDS` in `askPanel.ts`) a copy of its own, not the file's                               -> SR3
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ASK_SAFEGUARDS, ASK_STAGES } from "../../server/askSafeguards.js";
import { SAFEGUARDS } from "../../server/views/askPanel.js";

/** v9's seventeen, in its order (`REG`), written out here so that a change to the file is a change to this test. */
const V9: readonly [string, string][] = [
  ["AS-01", "Reader's eyes only"],
  ["AS-04", "No identifiers"],
  ["AS-05", "Whole or refused"],
  ["AS-06", "Local unless allowed"],
  ["AS-09", "Right and level"],
  ["AS-11", "Engine limits"],
  ["AS-12", "Material is data"],
  ["AS-14", "Personal limits"],
  ["AS-02", "No hands"],
  ["AS-03", "Vocabulary only"],
  ["AS-07", "Sources must exist"],
  ["AS-10", "Plain text only"],
  ["AS-13", "Unsourced sentences marked"],
  ["AS-08", "Every call recorded"],
  ["AS-15", "Ask watch"],
  ["AS-16", "The watch is itself controlled"],
  ["AS-17", "How this was answered"],
];

describe("the Ask safeguards register (F9)", () => {
  it("SR1: the seventeen, by number and name, in v9's order", () => {
    expect(ASK_SAFEGUARDS.map((s) => [s.code, s.name])).toEqual(V9);
  });

  it("SR2: each has its words, a stage of the four, a status, and a number once", () => {
    expect(ASK_STAGES).toHaveLength(4);
    expect(new Set(ASK_SAFEGUARDS.map((s) => s.code)).size).toBe(ASK_SAFEGUARDS.length);
    for (const s of ASK_SAFEGUARDS) {
      expect(s.does.trim(), s.code).not.toBe("");
      expect(s.see.trim(), s.code).not.toBe("");
      expect(s.not.trim(), s.code).not.toBe("");
      expect([0, 1, 2, 3], s.code).toContain(s.stage);
      expect(["built", "new"], s.code).toContain(s.status);
    }
    // v9's guide says "Eleven are in the service today. Six are new in 0.7.6."
    expect(ASK_SAFEGUARDS.filter((s) => s.status === "built")).toHaveLength(11);
    expect(ASK_SAFEGUARDS.filter((s) => s.status === "new")).toHaveLength(6);
  });

  it("SR3: the checklist's list is the file's, and the file is plain JSON another reader can take", () => {
    expect(SAFEGUARDS.map((s) => [s.code, s.name])).toEqual(ASK_SAFEGUARDS.map((s) => [s.code, s.name]));
    const raw = JSON.parse(readFileSync(new URL("../../server/askSafeguards.json", import.meta.url), "utf8")) as { safeguards: { code: string }[] };
    expect(raw.safeguards.map((s) => s.code)).toEqual(V9.map(([c]) => c));
  });
});
