// W1 (0.7.7): the match panel's calls, readings and arithmetic, with no browser (`modules/graph/liveMatch.ts`). Synthetic throughout.
import Graph from "graphology";
import { describe, expect, it } from "vitest";

import type { WorkingSetGraph } from "@ospreyflow/glass-shared";

import { MATCH_WORDS, clusterOf, matchCalls, matchOf, reasonProblem, saidBefore, valueOn, weightSaid, weightsOf } from "../../modules/graph/liveMatch.js";

const PROVENANCE = {
  link_id: "l-1",
  where: "resolution_engine",
  where_words: "The resolution engine, across the store",
  score: 0.97,
  fields: [
    { name: "family_name", agreed: "exactly", weight: 4.1 },
    { name: "date_of_birth", agreed: "exactly", weight: 6.8 },
    { name: "address", agreed: "not", weight: -1.2 },
  ],
  library: "Splink 4.0.0",
  weights: "default",
  trained_version: null,
  rules: "the ontology's rules",
  words: "…",
};

type Sent = { url: string; init: RequestInit };
const fetcherOf = (answers: Record<string, { status: number; body: unknown }>, sent: Sent[]) => async (url: string, init: RequestInit): Promise<Response> => {
  sent.push({ url, init });
  const found = answers[url] ?? { status: 404, body: { detail: "not_found" } };
  return new Response(JSON.stringify(found.body), { status: found.status, headers: { "Content-Type": "application/json" } });
};

describe("the match panel's readings (W1)", () => {
  it("MP1: a match's provenance is read strictly, for the link asked about alone", () => {
    const read = matchOf(PROVENANCE, "l-1");
    expect(read?.score).toBe(0.97);
    expect(read?.fields.map((f) => f.name)).toEqual(["family_name", "date_of_birth", "address"]);
    expect(matchOf(PROVENANCE, "l-2")).toBeUndefined();
    expect(matchOf({ ...PROVENANCE, fields: [{ name: "x", agreed: "exactly", weight: "high" }] }, "l-1")).toBeUndefined();
  });

  it("MP2: the starting point is the score's total less every field's weight, and none is guessed when a weight is missing", () => {
    const read = matchOf(PROVENANCE, "l-1");
    if (!read) throw new Error("unread");
    const weights = weightsOf(read);
    expect(weights).not.toBeNull();
    // 0.97 is log2(0.97 / 0.03) = 5.01 in total; the fields add to 9.7, so the starting point is -4.69.
    expect(weights?.total.toFixed(2)).toBe("5.01");
    expect(weights?.start.toFixed(2)).toBe("-4.69");
    expect(weightsOf({ ...read, fields: [...read.fields, { name: "phone", agreed: "no value", weight: null }] })).toBeNull();
    expect(weightsOf({ ...read, score: null })).toBeNull();
    expect([weightSaid(4.1), weightSaid(-1.2), weightSaid(0)]).toEqual(["+4.1", "-1.2", "0.0"]);
  });

  it("MP3: a field's value is the page's own item's, never the route's; an item or a field not held is said so", () => {
    const graph = new Graph() as unknown as WorkingSetGraph;
    graph.addNode("a", { data: { id: "a", type: "Person", properties: { family_name: "Vance" } } } as never);
    expect(valueOn(graph, "a", "family_name")).toBe("Vance");
    expect(valueOn(graph, "a", "phone")).toBe(MATCH_WORDS.notHeld);
    expect(valueOn(graph, "gone", "family_name")).toBe(MATCH_WORDS.notHeld);
  });

  it("MP4: what was said before is the decision in force for the pair, and none once a later run changed the score", () => {
    const body = { decisions: [{ node_a: "a", node_b: "b", reason: "Twins.", score_changed: false, yours: true }, { node_a: "a", node_b: "c", reason: "No.", score_changed: true, yours: true }] };
    expect(saidBefore(body, "b", "a")).toEqual({ who: "You said:", words: "Not the same: Twins." });
    expect(saidBefore(body, "a", "c")).toBeNull();
    expect(saidBefore({}, "a", "b")).toBeNull();
    // 008 point 1: only the reader's own is "You said:"; another's is named, or another analyst's where no name came. A missing
    // `yours` is never read as the reader's.
    const theirs = (more: Record<string, unknown>) => ({ decisions: [{ node_a: "a", node_b: "b", reason: "Twins.", score_changed: false, ...more }] });
    expect(saidBefore(theirs({ yours: false, decided_by_name: "Sam Example" }), "a", "b")).toEqual({ who: "Sam Example said:", words: "Not the same: Twins." });
    expect(saidBefore(theirs({ yours: false, decided_by_name: null }), "a", "b")).toEqual({ who: "Another analyst said:", words: "Not the same: Twins." });
    expect(saidBefore(theirs({ decided_by_name: "Sam Example" }), "a", "b")?.who).toBe("Sam Example said:");
    expect(saidBefore(theirs({ yours: "true", decided_by_name: " " }), "a", "b")?.who).toBe("Another analyst said:");
  });

  it("MP5: a cluster's records are read strictly, and a reason is required and at most 1,000 characters", () => {
    const body = { cluster_id: "k", plain_words: "All three share a surname.", records: [{ number: 1, label: "R-1", node_id: "a", type: "Person", name: "Vance, Ryan", sources: ["Prison records"], score: null }] };
    expect(clusterOf(body, "k")?.records[0]?.sources).toEqual(["Prison records"]);
    expect(clusterOf(body, "other")).toBeUndefined();
    expect([reasonProblem("  "), reasonProblem("x".repeat(1001)), reasonProblem(" Twins. ")]).toEqual([MATCH_WORDS.enterReason, MATCH_WORDS.tooLong, null]);
  });
});

describe("the match panel's calls (W1)", () => {
  const BASE = "/v1/investigations/case-1";

  it("MP6: each read and write is one call to the kept route, as the person, with the page's token and exactly its body", async () => {
    const sent: Sent[] = [];
    const calls = matchCalls("case-1", "tok", fetcherOf({
      [`${BASE}/links/l-1/match`]: { status: 200, body: PROVENANCE },
      [`${BASE}/matches/confirm`]: { status: 201, body: { edge_id: "e-1" } },
      [`${BASE}/matches/not-the-same`]: { status: 201, body: { kept: false } },
    }, sent));
    expect("ok" in (await calls.match("l-1"))).toBe(true);
    expect(await calls.confirm("a", "b")).toBeNull();
    expect(await calls.notTheSame("a", "b", "  Twins. ")).toEqual({ kept: false });
    expect(sent.map((s) => [s.init.method, s.url, s.init.body ?? null])).toEqual([
      ["GET", `${BASE}/links/l-1/match`, null],
      ["POST", `${BASE}/matches/confirm`, JSON.stringify({ node_a: "a", node_b: "b" })],
      ["POST", `${BASE}/matches/not-the-same`, JSON.stringify({ node_a: "a", node_b: "b", reason: "Twins." })],
    ]);
    expect(sent.every((s) => (s.init.headers as Record<string, string>)["X-CSRF-Token"] === "tok" && s.init.credentials === "same-origin")).toBe(true);
  });

  it("MP7: a refusal is said in words, the AI line is left out when it cannot be had, and a write refused says it could not be done", async () => {
    const calls = matchCalls("case-1", "tok", fetcherOf({
      // S1-P: the match read asks the graph's part, and refuses in its name (rule 15); the panel names it as Admin does.
      [`${BASE}/links/l-1/match`]: { status: 403, body: { detail: { error: "right_required", right: "work_graph" } } },
      [`${BASE}/clusters/k/explained/ai`]: { status: 403, body: { detail: { error: "right_required", right: "ask_model" } } },
      [`${BASE}/matches/confirm`]: { status: 422, body: { detail: { error: "no_match_to_decide" } } },
    }, []));
    expect(await calls.match("l-1")).toEqual({ refused: MATCH_WORDS.noRight("work_graph") });
    expect(MATCH_WORDS.noRight("work_graph")).toBe("You need the right “Work graph” to see why records are matched.");
    expect(await calls.match("l-gone")).toEqual({ refused: MATCH_WORDS.gone });
    expect(await calls.ai("k")).toBeNull();
    expect(await calls.confirm("a", "b")).toBe(MATCH_WORDS.notDone);
  });
});
