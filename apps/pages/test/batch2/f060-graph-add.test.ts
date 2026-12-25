/**
 * Adviser hand-off 060 fix 4, on the graph page: "Add items from a list" (the Case menu's, and the graph's own Where to start links) is drawn
 * only to a person holding `work_graph` (S1: the part of the retired whole it asks) at the Editor level or above, as `addByList.ts` itself asks; absent (not disabled) otherwise.
 *
 * Which test fails if it is broken (rule 12): a Viewer, or a person without `work_graph`, drawn either link -> F060-4g
 */
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage, recording } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

afterEach(closeAll);

const GRAPH = "/cases/graph?case=c-harbour";
const ADD = "/cases/graph/add?case=c-harbour";

const as = (level: string, ...held: string[]): Recording => {
  const base = recording("graph");
  return {
    ...base,
    answers: base.answers.map((a) =>
      a.request === "GET /v1/me/rights" ? { ...a, body: { rights: held } } : a.request === "GET /v1/investigations" ? { ...a, body: [{ id: "c-harbour", name: "Harbour inquiry", level }] } : a,
    ),
  };
};

describe("F060-4g: the graph page draws Add items from a list by right and level", () => {
  it("an Editor and an Author holding work_graph are offered it, in the Case menu and under Where to start", async () => {
    for (const level of ["editor", "author"]) {
      const page = await openPage(GRAPH, { recording: as(level, "work_graph", "edit_graph") });
      expect(page.html.split('href="' + ADD).length - 1, level).toBeGreaterThanOrEqual(2);
    }
  });
  it("a Viewer, and a person without work_graph (every other part held), are offered it nowhere on the page", async () => {
    for (const [level, held] of [
      ["viewer", [...INVESTIGATE_PARTS, "edit_graph"]],
      ["editor", ["edit_graph"]],
      ["editor", [...INVESTIGATE_PARTS.filter((p) => p !== "work_graph"), "edit_graph"]],
    ] as const) {
      const page = await openPage(GRAPH, { recording: as(level, ...held) });
      expect(page.html, level + " " + held.join(",")).not.toContain("/cases/graph/add");
      expect(page.html).not.toContain("Add items from a list");
    }
  });
});
