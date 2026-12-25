/**
 * ADR-163 decision 2, the door: the anti-forgery field the context gives is the session's own synchroniser token, the one `csrf.ts`
 * checks. So a form drawn with it is carried out, the same form with another person's is refused, and signed out there is none.
 *
 * The real app against the fake Keycloak (rule 15); the token is read off the context in a real page request and compared with the one the
 * session record holds in the store and the one the frame's own plain page draws (`plainPage.ts`, `auth.csrfToken`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the field is not the session's own token (a token of its own, a hash of it, another session's)   -> AF1, AF2
 *    (shown red with `csrfToken` planted to give `randomToken()`, the shape the frame makes such tokens in);
 *  - signed out, the context still gives a token                                                    -> AF3
 */
import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CSRF_FIELD, requestContext } from "../../areas/shell/server/door.js";
import type { PageModule } from "../../server/pages.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { request } from "../support/http.js";
import { csrfOf, rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

/** Draws a form with the door's field, and takes the form's post. */
const formPage: PageModule = {
  id: "door-form",
  path: "/_test/door-form",
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: (req: Request, res: Response) => {
    const context = requestContext(req);
    if (req.method === "POST") return void res.status(200).send("carried out");
    res.status(200).json({ field: CSRF_FIELD, token: context.csrfToken ?? null, signedIn: context.signedIn });
  },
};

async function formRig(): Promise<Rig> {
  return rig({ pages: [formPage], functionIds: new Set([formPage.id]) });
}

async function storedToken(r: Rig, id: string): Promise<string> {
  const raw = (await r.store.get(`${SESSION_KEY_PREFIX}${id}`)) as string;
  return (JSON.parse(raw) as { auth: { csrfToken: string } }).auth.csrfToken;
}

describe("the door's anti-forgery field is the session's own token", () => {
  it("AF1: it is the token the session holds and the frame's own page draws, in the field csrf.ts reads", async () => {
    const r = await formRig();
    const person = await signInAs(r);
    const drawn = await request(r.app).get("/_test/door-form").set("Cookie", person.cookie);
    expect(drawn.status).toBe(200);
    const body = drawn.body as { field: string; token: string; signedIn: boolean };
    expect(body.field).toBe("_csrf");
    expect(body.signedIn).toBe(true);
    expect(body.token).toBe(await storedToken(r, person.id));
    expect(body.token).toBe(await csrfOf(r, person));
  });

  it("AF2: a form carrying it is carried out; the same form with another person's is refused", async () => {
    const r = await formRig();
    const one = await signInAs(r);
    const other = await signInAs(r);
    const tokenOf = async (cookie: string): Promise<string> => ((await request(r.app).get("/_test/door-form").set("Cookie", cookie)).body as { token: string }).token;
    const own = await tokenOf(one.cookie);
    const others = await tokenOf(other.cookie);
    expect(own).not.toBe(others);

    const carried = await request(r.app).post("/_test/door-form").set("Cookie", one.cookie).type("form").send({ [CSRF_FIELD]: own });
    expect(carried.status).toBe(200);
    expect(carried.text).toBe("carried out");
    const refused = await request(r.app).post("/_test/door-form").set("Cookie", one.cookie).type("form").send({ [CSRF_FIELD]: others });
    expect(refused.status).toBe(403);
  });

  it("AF3: signed out, the context gives no token", async () => {
    let seen: { token: string | undefined; signedIn: boolean } | undefined;
    const probe: PageModule = {
      id: "door-form-out",
      path: "/_test/door-form-out",
      methods: ["GET"],
      trees: ["govuk"],
      handler: (req: Request, res: Response) => {
        const context = requestContext(req);
        seen = { token: context.csrfToken, signedIn: context.signedIn };
        res.status(200).send("seen");
      },
    };
    const r = await rig({ pages: [probe], functionIds: new Set([probe.id]) });
    // Registered pages send a request with no session to sign in before the handler: the context is asked of the session the frame made.
    const res = await request(r.app).get("/_test/door-form-out");
    expect(res.status).toBe(302);
    expect(seen).toBeUndefined();
    // So the context is asked of a request the frame never signed in, as a page reached before the gate would ask it.
    const bare = { session: {}, app: r.app } as unknown as Request;
    const context = requestContext(bare);
    expect(context.signedIn).toBe(false);
    expect(context.csrfToken).toBeUndefined();
    expect(context.displayName).toBeUndefined();
    expect(await context.conduit()).toBeUndefined();
  });
});
