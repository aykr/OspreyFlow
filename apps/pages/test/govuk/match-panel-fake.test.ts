// 008 point 2 (INT 015; rule 15): the match panel's fake Conduit answers `…/matches/decisions` as `read_match_decisions` does: only pairs
// both of whose ends the reader may see (another pair is not named or counted), and `yours` only on the reader's own decision.
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { matchPanelFixture } from "./matchPanelConduit.js";

function ask(handle: (req: IncomingMessage, res: ServerResponse) => boolean, token: string): { status: number; body: { decisions: Record<string, unknown>[] } } {
  const req = { url: "/v1/investigations/k-1/matches/decisions", method: "GET", headers: { authorization: `Bearer ${token}` } } as unknown as IncomingMessage;
  const out = { status: 0, text: "" };
  const res = { statusCode: 0, setHeader: () => undefined, end: (text: string) => { out.text = text; out.status = res.statusCode; } } as unknown as ServerResponse & { statusCode: number };
  expect(handle(req, res)).toBe(true);
  return { status: out.status, body: JSON.parse(out.text) as { decisions: Record<string, unknown>[] } };
}

const decided = (a: string, b: string, by: string) => ({ node_a: a, node_b: b, decision: "not_same", reason: "r", decided_by: by, decided_by_name: by, score_changed: false });

describe("the match panel's fake Conduit keeps to read_match_decisions", () => {
  const fake = matchPanelFixture({
    caseId: "k-1",
    readers: [
      { token: "t-alex", id: "alex", level: "viewer", rights: ["investigate"], hidden: ["h"] },
      { token: "t-sam", id: "sam", level: "viewer", rights: ["investigate"] },
    ],
    world: { threshold: 0.9, links: {}, decisions: [decided("a", "b", "sam"), decided("a", "h", "sam"), decided("h", "c", "alex"), decided("b", "c", "alex")] },
  });

  it("drops a decision with an end the reader may not see, either end", () => {
    const alex = ask(fake.handle, "t-alex");
    expect(alex.status).toBe(200);
    expect(alex.body.decisions.map((d) => `${String(d["node_a"])}-${String(d["node_b"])}`)).toEqual(["a-b", "b-c"]);
    const sam = ask(fake.handle, "t-sam");
    expect(sam.body.decisions).toHaveLength(4);
  });

  it("says yours on the reader's own alone", () => {
    expect(ask(fake.handle, "t-alex").body.decisions.map((d) => d["yours"])).toEqual([false, true]);
    expect(ask(fake.handle, "t-sam").body.decisions.map((d) => d["yours"])).toEqual([true, true, false, false]);
  });
});
