/**
 * The case's Board tab opens the board this reader had open last (0.7.5 group 4, B6; the prototype's Board tab), the list one link away.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the tab (`&tab=1`) showing the list when a board was open last, or opening a board that is no longer among the reader's      -> BT1, BT2
 *  - the plain list address (the board's own back link) bouncing to the board, so the list cannot be reached                       -> BT3
 *  - a board a reader never had open being named for them (the last board is the session's own, per case)                          -> BT4
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { boardsConduit } from "./boardsConduit.js";
import type { Board, BoardsConduit, BoardsConduitOptions, Item, Reader } from "./boardsConduit.js";

const CASE = "c-tab";
const UNIT = "tab-unit";
const ME = "acct-pat";
const board = (id: string, name: string): Board => ({
  id, case_id: CASE, name, created_by: ME, created_at: "2026-11-20T09:30:00Z", shared: true, references: [], drawn: [], layout: {}, storedOnly: true,
});  // prettier-ignore
const ITEMS: Item[] = [{ id: "n1", type: "Vessel", properties: { name: "Morning Star" }, marking: "OFFICIAL" }];

const conduits: BoardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  cookie: string;
  options: BoardsConduitOptions;
}

async function world(boards: Board[]): Promise<World> {
  const token = bearer();
  const reader: Reader = { token, id: ME, unit: UNIT, rights: ["investigate"], cases: [CASE], clearance: "OFFICIAL" };
  const options: BoardsConduitOptions = { readers: [reader], cases: [{ id: CASE, owning_unit: UNIT }], boards, items: ITEMS, links: [] };
  const conduit = await boardsConduit(options);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 5 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  return { app, cookie, options };
}

const get = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);

describe("the Board tab opens the last board (group 4, B6)", () => {
  it("BT1: after a board was opened, the tab goes to it; the board is the one the reader had open", async () => {
    const w = await world([board("b-one", "One"), board("b-two", "Two")]);
    expect((await get(w, `/cases/boards?case=${CASE}&board=b-two`)).status).toBe(200);
    const tab = await get(w, `/cases/boards?case=${CASE}&tab=1`);
    expect(tab.status).toBe(303);
    expect(tab.headers["location"]).toBe(`/cases/boards?case=${CASE}&board=b-two`);
  });

  it("BT2: a last board no longer among the reader's is not opened: the list is, and it is forgotten", async () => {
    const w = await world([board("b-one", "One"), board("b-two", "Two")]);
    await get(w, `/cases/boards?case=${CASE}&board=b-two`);
    w.options.boards.splice(1, 1);
    const tab = await get(w, `/cases/boards?case=${CASE}&tab=1`);
    expect(tab.status, "the list, not a 404 of a gone board").toBe(200);
    expect(tab.text).toContain("One");
    expect(tab.text).not.toContain("b-two");
  });

  it("BT3: the plain list address is the list, even with a board open last, so the list is one link away", async () => {
    const w = await world([board("b-one", "One")]);
    await get(w, `/cases/boards?case=${CASE}&board=b-one`);
    const list = await get(w, `/cases/boards?case=${CASE}`);
    expect(list.status).toBe(200);
    expect(list.text).toContain("One");
  });

  it("BT4: a reader who never opened a board gets the list from the tab", async () => {
    const w = await world([board("b-one", "One")]);
    const tab = await get(w, `/cases/boards?case=${CASE}&tab=1`);
    expect(tab.status).toBe(200);
    expect(tab.text).toContain("One");
  });
});
