/**
 * ADR-163 decision 2, the door: `SessionEnded` from a refused renewal reaches the page as it does today, and the app answers it as today.
 *
 * Where a page meets a refusal itself: an upload page, whose anti-forgery check is its own reader's, so the app's middleware renews
 * nothing before the page runs (`csrf.ts`, `holdUntilChecked`); the page's reader checks the form's token, and the page's first ask for the
 * person's token is the renewal, which the provider refuses (its session was ended behind the service's back; the access token has
 * passed its end). Three pages meet it: one written as today's pages are (`readUploadForm` with the record, then `conduitFor`), one
 * through the door's reader and client, and one through the door's streamed upload (the document page's and Connect's way). Each
 * catches what it is thrown, keeps it, and throws it on, as every page does (`if (error instanceof SessionEnded) throw error`).
 *
 * The real app against the fake Keycloak, which refuses a refresh for an ended session as Keycloak does (`invalid_grant`; rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the door's `SessionEnded` is a class of its own, so a page's `instanceof` or the app's answer misses it               -> SE1
 *  - the door's client swallows the ending (returns nothing, or says the Conduit is unreachable)                          -> SE2
 *    (shown red with `conduit()` planted to `catch { return undefined; }`);
 *  - the door's streamed upload turns the ending into a failure of its own                                               -> SE3
 *    (shown red with `streamedUpload`'s `if (error instanceof SessionEnded) throw error;` removed);
 *  - the answer differs from today's: the status, the redirect, the cleared cookie, the session left in the store          -> SE2, SE3
 */
import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SessionEnded as DoorSessionEnded, requestContext } from "../../areas/shell/server/door.js";
import { SessionEnded } from "../../areas/shell/server/accessToken.js";
import { conduitFor, v1 } from "../../server/conduit.js";
import type { ForwardSettings } from "../../server/config.js";
import type { PageModule } from "../../server/pages.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { readUploadForm } from "../../server/upload.js";
import { request } from "../support/http.js";
import { clearsSessionCookie, csrfOf, rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

/** The fake provider's access token's life, so a test can step past it. */
const LIFE = 300;

const caught = new Map<string, unknown>();
const UPLOAD = { maxBytes: 1_000_000, maxFiles: 1, stallMs: 2_000, tooLarge: "too large", tooMany: "too many" };

function keep(page: string, error: unknown): never {
  caught.set(page, error);
  throw error;
}

const studio = (req: Request): { forward: ForwardSettings; log: (m: string) => void } =>
  req.app.locals["studio"] as { forward: ForwardSettings; log: (m: string) => void };

/** Today's page: the record from the session, its own reader, then `conduitFor`. */
const todayPage: PageModule = {
  id: "door-ended-today",
  path: "/_test/ended-today",
  methods: ["POST"],
  trees: ["govuk"],
  upload: true,
  handler: async (req: Request, res: Response) => {
    const auth = req.session.auth;
    if (!auth) return void res.status(503).send("no session");
    try {
      await readUploadForm(req, { auth, ...UPLOAD });
      const conduit = await conduitFor(studio(req).forward, auth, studio(req).log);
      await conduit({ path: v1("me") });
    } catch (error) {
      if (error instanceof SessionEnded) keep("today", error);
      throw error;
    }
    res.status(200).send("sent");
  },
};

/** The same page through the door's reader and client. */
const doorPage: PageModule = {
  id: "door-ended-door",
  path: "/_test/ended-door",
  methods: ["POST"],
  trees: ["govuk"],
  upload: true,
  handler: async (req: Request, res: Response) => {
    const context = requestContext(req);
    if (!context.signedIn) return void res.status(503).send("no session");
    try {
      await context.readUploadForm(UPLOAD);
      const conduit = await context.conduit();
      if (conduit === undefined) return void res.status(503).send("the door gave no client");
      await conduit({ path: v1("me") });
    } catch (error) {
      if (error instanceof DoorSessionEnded) keep("door", error);
      throw error;
    }
    res.status(200).send("sent");
  },
};

/** The document page's way, through the door's streamed upload. */
const streamPage: PageModule = {
  id: "door-ended-stream",
  path: "/_test/ended-stream",
  methods: ["POST"],
  trees: ["govuk"],
  upload: true,
  handler: async (req: Request, res: Response) => {
    const context = requestContext(req);
    let kind: string;
    try {
      kind = (await context.formUpload({ path: v1("investigations", "c1", "documents"), tooLarge: "too large" })).kind;
    } catch (error) {
      if (error instanceof DoorSessionEnded) keep("stream", error);
      throw error;
    }
    res.status(200).send(`outcome: ${kind}`);
  },
};

const PAGES = [todayPage, doorPage, streamPage];

interface Answer {
  status: number;
  location: string | undefined;
  clearsCookie: boolean;
  cacheControl: string | undefined;
  sessionLeft: boolean;
}

/** Signs a person in, ends their session at the provider, steps past the token's end, and posts their upload to `path`. */
async function refusedUpload(r: Rig, path: string): Promise<Answer> {
  const person = await signInAs(r);
  const csrf = await csrfOf(r, person);
  r.fake.endSession(person.sid);
  r.advance(LIFE + 30);
  const res = await request(r.app).post(path).set("Cookie", person.cookie).field("_csrf", csrf).attach("file", Buffer.from("synthetic"), "note.txt");
  return {
    status: res.status,
    location: res.headers["location"] as string | undefined,
    clearsCookie: clearsSessionCookie(res),
    cacheControl: res.headers["cache-control"] as string | undefined,
    sessionLeft: (await r.store.get(`${SESSION_KEY_PREFIX}${person.id}`)) !== null,
  };
}

async function pagesRig(): Promise<Rig> {
  caught.clear();
  return rig({ pages: PAGES, functionIds: new Set(PAGES.map((p) => p.id)) });
}

describe("SessionEnded reaches the page through the door as today", () => {
  it("SE1: the door's SessionEnded is the renewal's own class", () => {
    expect(DoorSessionEnded).toBe(SessionEnded);
  });

  it("SE2: through the door's client, a refused renewal is thrown to the page and answered as today's page's", async () => {
    const r = await pagesRig();
    const today = await refusedUpload(r, "/_test/ended-today");
    const door = await refusedUpload(r, "/_test/ended-door");

    // Today's answer, so the comparison is with something: the form's post sent to sign in, the cookie cleared, the session gone.
    expect(today).toEqual({ status: 303, location: "/session/sign-in", clearsCookie: true, cacheControl: "no-store", sessionLeft: false });
    expect(door).toEqual(today);
    for (const page of ["today", "door"]) {
      const error = caught.get(page);
      expect(error, `${page}: the page was thrown SessionEnded`).toBeInstanceOf(SessionEnded);
      expect((error as SessionEnded).reason).toBe("refused");
      expect((error as SessionEnded).recentSignIn).toBe(false);
    }
    expect(r.upstream.calls, "nothing was sent to the Conduit").toEqual([]);
  });

  it("SE3: through the door's streamed upload, a refused renewal is thrown to the page and answered as today's page's", async () => {
    const r = await pagesRig();
    const today = await refusedUpload(r, "/_test/ended-today");
    const stream = await refusedUpload(r, "/_test/ended-stream");
    expect(stream).toEqual(today);
    const error = caught.get("stream");
    expect(error, "the page was thrown SessionEnded").toBeInstanceOf(SessionEnded);
    expect((error as SessionEnded).reason).toBe("refused");
    expect(r.upstream.calls, "nothing was sent to the Conduit").toEqual([]);
  });
});
