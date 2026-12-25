// The door's held release folders (ADR-163 step 2; the adviser's 045, point 5): Load data's Studio reaches the folder the frame
// holds for the session through `heldFolders()`, never the session's record or the store.
//
// What a mistake would do, and the case that catches it (rule 12):
// - a signed-out request given a place to hold a folder                       -> DH1
// - the door holding the folder somewhere other than the frame's own store,
//   or for a session other than the request's own                              -> DH2 (and its plant: another session's request)
// - the folder's text kept past the session, or in the session's store        -> held by `studioSweep.test.ts` and
//                                                                                 `studioStaging.test.ts`, on the same `heldBy`
import type { Request } from "express";
import { describe, expect, it } from "vitest";

import { requestContext } from "../../server/door.js";
import { newRecord } from "../../areas/shell/server/sessionPolicy.js";
import { MemorySessionStore, STAGED_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";

function requestOf(session: object, studio: object): Request {
  return { session, app: { locals: { studio } } } as unknown as Request;
}

function signedIn(subject: string, clock: () => number): { auth: ReturnType<typeof newRecord>; staged: string[] } {
  const provided = { subject, displayName: "Alex", accessToken: "a", refreshToken: "r", idpSessionExpiresAt: clock() + 10 * 3600 * 1000 };
  return { auth: newRecord(provided, clock()), staged: [] };
}

describe("the door's held folders (ADR-163 step 2)", () => {
  it("DH1: signed out, or with no folder store set, the door gives no place to hold a folder", () => {
    const clock = testClock();
    const store = new MemorySessionStore({ clock });
    expect(requestContext(requestOf({}, { store, clock })).heldFolders()).toBeUndefined();
    expect(requestContext(requestOf(signedIn("sub-a", clock), {})).heldFolders()).toBeUndefined();
    store.close();
  });

  it("DH2: a folder put through the door is in the frame's own store under the request's own session, and no other session reads it", async () => {
    const clock = testClock();
    const store = new MemorySessionStore({ clock });
    const mine = signedIn("sub-a", clock);
    const held = requestContext(requestOf(mine, { store, clock })).heldFolders();
    expect(held).toBeDefined();
    const token = await held!.put({ v: 1, subject: "sub-a", datasetId: "d", files: { "release.yaml": "x" } });
    expect(mine.staged).toEqual([token]);
    expect(await store.get(`${STAGED_KEY_PREFIX}${token}`)).not.toBeNull();
    // The same session, a later request: the folder is read back.
    expect((await requestContext(requestOf(mine, { store, clock })).heldFolders()!.get(token))?.datasetId).toBe("d");
    // The plant: another person's session, given the token, reads nothing.
    const theirs = { ...signedIn("sub-b", clock), staged: [token] };
    expect(await requestContext(requestOf(theirs, { store, clock })).heldFolders()!.get(token)).toBeNull();
    store.close();
  });
});
