/**
 * Operations' sentences about a pipeline join its label to a verb: a label ending in a full stop (a pipeline's label may be a sentence) must
 * not read "… before. is paused" (067, p76 of the picture run). Red with `named` taken out of the joins.                         -> OW1
 */
import { describe, expect, it } from "vitest";

import { ADMIN_OPERATIONS_WORDS as W } from "../../server/views/adminOperationsWords.js";

describe("Operations' words about a pipeline", () => {
  it("OW1: a label that ends in a full stop (or a question or exclamation mark) joins its verb properly, whatever the label", () => {
    for (const label of ["PIN phone first contacts (weekly). One row per call to a number it had not called before.", "Harbour nightly", "Is it? Yes!", "Ends with dots..."]) {
      const said = [W.pausedSaid(label), W.resumed(label), W.ranNow(label), W.changed(label, "every day at 06:00"), W.pausedFor(label, undefined), W.pausedFor(label, "No files for a week")];
      for (const text of said) {
        expect(text, label).not.toMatch(/[.!?] (is|runs|was|now)\b/);
        expect(text.startsWith(label.replace(/[.!?\u2026]+$/, "")), text).toBe(true);
      }
      expect(W.pausedSaid(label).endsWith(" is paused."), label).toBe(true);
    }
    // a label without a closing mark is said whole
    expect(W.pausedSaid("Harbour nightly")).toBe("Harbour nightly is paused.");
  });
});
