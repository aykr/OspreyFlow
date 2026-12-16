/**
 * Hand-off sol 007 (p49, p52, p58, p60, p62): a pipeline's whole label, name and sentence, was the link in every list. Which test fails if the
 * invariant is broken (rule 12): a sentence inside a link -> PN1 (the real label as the demo's recipe holds it, through the real function),
 * a name cut where there is no sentence -> PN2.
 */
import { describe, expect, it } from "vitest";

import { pipelineParts } from "../../server/views/pipelineNames.js";

describe("a pipeline's name apart from its sentence", () => {
  it("PN1: the demo's label is split at its first full stop", () => {
    const label = "Establishment plan (estates). One row per place: the establishments, wings, landings, cells, yards, halls";
    expect(pipelineParts(label)).toEqual({ title: "Establishment plan (estates)", blurb: "One row per place: the establishments, wings, landings, cells, yards, halls" });
  });
  it("PN2: a label with no sentence is the name whole", () => {
    expect(pipelineParts("Intelligence reports")).toEqual({ title: "Intelligence reports", blurb: "" });
  });
  it("PN3 (dfl 029): a long name's sentence is still apart from it: the link is the name only, however long the name", () => {
    expect(pipelineParts("Visits logged by the front gate, as the officers write them up. Then more")).toEqual({
      title: "Visits logged by the front gate, as the officers write them up",
      blurb: "Then more",
    });
  });
});
