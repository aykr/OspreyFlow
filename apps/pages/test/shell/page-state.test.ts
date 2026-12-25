/**
 * ADR-163 Q4 (a), the door's page-state store: the same session keys, the stored shape unchanged, nobody signed out at the upgrade.
 *
 * - A session record stored in 0.7.6's shape (written out here as 0.7.6's code stores it: `express-session`'s cookie, the sign-in record
 *   `auth`, and a page's own keys beside them at the top level; the session's code, `sessionPolicy.ts`, `sessionStore.ts` and
 *   `expressStore.ts`, is unchanged since the v0.7.6 tag) is read by the door: the person stays signed in, the pending banner is said, and
 *   what is stored after is the same record less the banner said once.
 * - What the door writes is what today's page writes: the same key, the same value, the same stored JSON; and each reads what the other
 *   wrote.
 * - The frame's keys are not page state.
 *
 * The real app against the fake Keycloak and the in-memory store that refuses what Valkey refuses (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the store keeps a page's state anywhere but at its own key (a space for each area, a prefix, a wrapper: Q4 (b)) -> PS1, PS2
 *    (shown red with `pageStateOver` planted to read and write `session["page:" + key]`);
 *  - a banner is not removed once said, or the rest of the record is changed by reading it                             -> PS1
 *  - the fixture is not the shape the real code stores                                                                 -> PS0
 *  - the store gives a page the sign-in record or the staged list                                                      -> PS3
 */
import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NotPageState, requestContext } from "../../areas/shell/server/door.js";
import type { PageModule } from "../../server/pages.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { request, signedCookie } from "../support/http.js";
import { rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

const BANNER = { board: "c1\nb1", words: "The picture was added." };

const readPage: PageModule = {
  id: "page-state-read",
  path: "/_test/state-read",
  methods: ["GET"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    const context = requestContext(req);
    const said = context.pageState.take("boardSaid");
    res.status(200).json({ signedIn: context.signedIn, said: said ?? null, last: context.pageState.get("lastCaseId") ?? null });
  },
};

/** Writes the banner and the last case, through the door or as today's pages do. */
const writePage: PageModule = {
  id: "page-state-write",
  path: "/_test/state-write",
  methods: ["GET"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    if (req.query["how"] === "today") {
      req.session.boardSaid = { ...BANNER };
      req.session.lastCaseId = "c1";
    } else {
      const state = requestContext(req).pageState;
      state.set("boardSaid", { ...BANNER });
      state.set("lastCaseId", "c1");
    }
    res.status(200).send("kept");
  },
};

/** Reads what was written, as today's pages read it. */
const todayReadPage: PageModule = {
  id: "page-state-today-read",
  path: "/_test/state-today-read",
  methods: ["GET"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    const said = req.session.boardSaid;
    if (said !== undefined) delete req.session.boardSaid;
    res.status(200).json({ said: said ?? null, last: req.session.lastCaseId ?? null });
  },
};

const PAGES = [readPage, writePage, todayReadPage];

async function stateRig(): Promise<Rig> {
  return rig({ pages: PAGES, functionIds: new Set(PAGES.map((p) => p.id)) });
}

async function stored(r: Rig, id: string): Promise<Record<string, unknown> | null> {
  const raw = await r.store.get(`${SESSION_KEY_PREFIX}${id}`);
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>);
}

/** A session record as 0.7.6's code stores it, with synthetic tokens: written as text, not made by the code under test. */
function storedIn076(now: number): string {
  const hour = 3_600_000;
  return (
    `{"cookie":{"originalMaxAge":${hour},"expires":"${new Date(now + hour).toISOString()}","secure":true,"httpOnly":true,"path":"/","sameSite":"lax"},` +
    `"auth":{"v":1,"subject":"synthetic-subject-0001","displayName":"Synthetic Person","accessToken":"synthetic-access-token-0001",` +
    `"refreshToken":"synthetic-refresh-token-0001","accessTokenExpiresAt":${now + hour},"csrfToken":"synthetic-anti-forgery-token-0001",` +
    `"createdAt":${now},"idpSessionExpiresAt":${now + hour}},` +
    `"boardSaid":{"board":"c1\\nb1","words":"The picture was added."},"lastCaseId":"c1"}`
  );
}

const SID = "SyntheticSessionId0000000000000000000000001";

/** Without the cookie's expiry, which each response renews (the session is rolling). */
function lessExpiry(record: Record<string, unknown> | null): Record<string, unknown> | null {
  if (record === null) return null;
  const { cookie, ...rest } = record as { cookie: Record<string, unknown> };
  const { expires: _expires, ...kept } = cookie;
  return { cookie: kept, ...rest };
}

describe("the page-state store keeps the same keys and the stored shape", () => {
  it("PS0: the fixture has the shape the real code stores (the same keys, at the same places)", async () => {
    const r = await stateRig();
    const person = await signInAs(r);
    expect((await request(r.app).get("/_test/state-write?how=today").set("Cookie", person.cookie)).status).toBe(200);
    const real = (await stored(r, person.id)) as { cookie: object; auth: object };
    const fixture = JSON.parse(storedIn076(r.clock())) as { cookie: object; auth: object };
    expect(Object.keys(real).sort()).toEqual(Object.keys(fixture).sort());
    expect(Object.keys(real.cookie).sort()).toEqual(Object.keys(fixture.cookie).sort());
    // The real record names its provider session (`idpSid`) and its ID token, which a 0.7.6 record may lack: both optional.
    expect(Object.keys(fixture.auth).every((key) => key in real.auth)).toBe(true);
  });

  it("PS1: a session stored by 0.7.6's code reads back unchanged: still signed in, its pending banner said once", async () => {
    const r = await stateRig();
    expect(SID).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const text = storedIn076(r.clock());
    await r.store.set(`${SESSION_KEY_PREFIX}${SID}`, text, 3600);
    const before = JSON.parse(text) as Record<string, unknown>;
    const cookie = signedCookie(SID);

    const first = await request(r.app).get("/_test/state-read").set("Cookie", cookie);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ signedIn: true, said: BANNER, last: "c1" });

    // Stored after: the same record, the banner gone (said once), every other key and value as it was.
    const { boardSaid: _said, ...rest } = before;
    expect(lessExpiry(await stored(r, SID))).toEqual(lessExpiry(rest));

    const second = await request(r.app).get("/_test/state-read").set("Cookie", cookie);
    expect(second.body).toEqual({ signedIn: true, said: null, last: "c1" });
  });

  it("PS2: what the door writes is what today's page writes, and each reads the other's", async () => {
    const r = await stateRig();
    const viaDoor = await signInAs(r);
    const viaToday = await signInAs(r);
    await request(r.app).get("/_test/state-write?how=door").set("Cookie", viaDoor.cookie);
    await request(r.app).get("/_test/state-write?how=today").set("Cookie", viaToday.cookie);
    const door = (await stored(r, viaDoor.id)) as Record<string, unknown>;
    const today = (await stored(r, viaToday.id)) as Record<string, unknown>;
    const own = (record: Record<string, unknown>): string => JSON.stringify(Object.fromEntries(Object.entries(record).filter(([key]) => key !== "auth" && key !== "cookie")));
    expect(Object.keys(door)).toEqual(Object.keys(today));
    expect(own(door)).toBe(own(today));
    expect(own(door)).toBe(JSON.stringify({ boardSaid: BANNER, lastCaseId: "c1" }));

    // Today's page reads what the door wrote; the door reads what today's page wrote.
    expect((await request(r.app).get("/_test/state-today-read").set("Cookie", viaDoor.cookie)).body).toEqual({ said: BANNER, last: "c1" });
    expect((await request(r.app).get("/_test/state-read").set("Cookie", viaToday.cookie)).body).toEqual({ signedIn: true, said: BANNER, last: "c1" });
  });

  it("PS3: the frame's own keys are not page state", async () => {
    let refused: unknown[] = [];
    const probe: PageModule = {
      id: "page-state-frame",
      path: "/_test/state-frame",
      methods: ["GET"],
      trees: ["govuk"],
      handler: (req: Request, res: Response) => {
        const state = requestContext(req).pageState;
        const tries: Array<() => unknown> = [
          () => state.get("auth" as never),
          () => state.take("staged" as never),
          () => state.set("cookie" as never, {} as never),
          () => state.clear("auth" as never),
          () => state.get("save" as never),
          () => state.get("__proto__" as never),
        ];
        refused = tries.map((attempt) => {
          try {
            attempt();
            return "allowed";
          } catch (error) {
            return error;
          }
        });
        res.status(200).send(req.session.auth === undefined ? "the record was taken" : "the record is there");
      },
    };
    const r = await rig({ pages: [probe], functionIds: new Set([probe.id]) });
    const person = await signInAs(r);
    const res = await request(r.app).get("/_test/state-frame").set("Cookie", person.cookie);
    expect(res.text).toBe("the record is there");
    expect(refused).toHaveLength(6);
    for (const outcome of refused) expect(outcome).toBeInstanceOf(NotPageState);
  });
});
