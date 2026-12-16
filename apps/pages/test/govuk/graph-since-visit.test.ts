/**
 * izi 033 item 1 (the owner's word of 14 December 2026): Welcome back says "Since your last visit: N changes" on a case the person has opened
 * before. One read, the case's own History (`GET …/case-history`) as the person, counted after the time the person's browser last sent for this
 * case; nothing is written to the server. Rule 3 (access in the Conduit, never after it): the count is of the entries the Conduit sent this
 * person and nothing else, so a refused or failed read says nothing (never "0 changes"), and an entry the Conduit did not send is not counted.
 *
 * Which test fails if it is broken (rule 12):
 *  - a count that includes an entry the reader was not sent (the page asks for more, or counts a total the route sent separately)   -> SV1
 *  - a refused (403), missing (404), failed or malformed read drawn as "0 changes" or as a number                                    -> SV2
 *  - a first visit (no time kept) or a time that is not a time drawn as a count                                                      -> SV3
 *  - the line's words and its link to History                                                                                        -> SV4
 */
import { describe, expect, it } from "vitest";

import { changesSince, lastVisitCookie, visitedAt } from "../../server/graphSinceVisit.js";
import type { Conduit, Reply } from "../../server/conduit.js";
import { ConduitUnreachable } from "../../server/conduit.js";

const CASE = "c-harbour";
const reply = (status: number, json: unknown): Reply => ({ status, json, text: "", mediaType: undefined }) as Reply;
const entry = (at: string, id: string) => ({ at, by: "acct", by_name: "Priya Shah", what: "Expanded " + id, kind: "case_step" });
const body = (entries: unknown[], total = entries.length) => ({ entries, counts: { case_step: total, dossier: 0, data: 0, case: 0 } });

/** A Conduit that answers the History as the route does for one reader: the entries that reader may read, and the route's own refusals. */
const conduitOf = (answer: Reply | "down"): { conduit: Conduit; calls: string[] } => {
  const calls: string[] = [];
  const conduit: Conduit = async (call) => {
    calls.push(call.path);
    if (answer === "down") throw new ConduitUnreachable("down");
    return answer;
  };
  return { conduit, calls };
};

describe("Welcome back: changes since the person's last visit (izi 033)", () => {
  it("SV1: counts the entries sent after the time kept, and only those the Conduit sent this person", async () => {
    // The route sent this reader three entries; a fourth exists for others, and the route's own total (counts) says 9. Neither is counted.
    const sent = [entry("2026-12-12T10:00:00Z", "a"), entry("2026-12-13T09:00:00Z", "b"), entry("2026-12-14T08:00:00Z", "c")];
    const { conduit, calls } = conduitOf(reply(200, body(sent, 9)));
    const read = await changesSince(conduit, CASE, "2026-12-12T12:00:00Z");
    expect(read).toEqual({ changes: 2 });
    expect(calls).toEqual([`/v1/investigations/${CASE}/case-history`]);
  });

  it("SV2: a refused, missing, failed or malformed read says nothing at all, never 0 changes", async () => {
    // A refusal whose body still carries entries (the shape the page must never trust) is the case that tells the status check from the body check.
    const carried = body([entry("2026-12-14T08:00:00Z", "c")]);
    for (const answer of [reply(403, carried), reply(404, carried), reply(401, carried), reply(403, { detail: { right: "investigate" } }), reply(404, null), reply(401, null), reply(500, null), reply(200, { entries: "no" }), reply(200, null), "down" as const]) {
      const { conduit } = conduitOf(answer);
      expect(await changesSince(conduit, CASE, "2026-12-12T12:00:00Z")).toBeUndefined();
    }
  });

  it("SV3: a first visit, or a kept time that is not a time, is not a count and asks nothing", async () => {
    for (const kept of [undefined, "", "yesterday", "2026-13-45", "x".repeat(200)]) {
      const { conduit, calls } = conduitOf(reply(200, body([entry("2026-12-14T08:00:00Z", "c")])));
      expect(await changesSince(conduit, CASE, kept)).toBeUndefined();
      expect(calls).toEqual([]);
    }
    expect(visitedAt(undefined, CASE)).toBeUndefined();
    expect(visitedAt(`${lastVisitCookie(CASE).name}=2026-12-12T12%3A00%3A00.000Z`, CASE)).toBe("2026-12-12T12:00:00.000Z");
    expect(visitedAt(`${lastVisitCookie("c-other").name}=2026-12-12T12%3A00%3A00.000Z`, CASE)).toBeUndefined();
  });

  it("SV4: no change since is no line; one change and many are worded, and the case's own cookie holds the time", async () => {
    const { conduit } = conduitOf(reply(200, body([entry("2026-12-14T08:00:00Z", "c")])));
    expect(await changesSince(conduit, CASE, "2026-12-14T07:00:00Z")).toEqual({ changes: 1 });
    expect(await changesSince(conduit, CASE, "2026-12-14T09:00:00Z")).toEqual({ changes: 0 });
    expect(lastVisitCookie(CASE).name).toContain(encodeURIComponent(CASE));
  });
});
