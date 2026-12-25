/**
 * ADR-163 decision 2, the door: the request context a page is handed never gives it the person's token. The Conduit client it gives
 * holds the token (the fake Conduit sees the provider's own bearer), and nothing a page can reach from the context (a field, a getter, a
 * method's result, a client's result, an error it throws, its JSON or its inspection) is the access token, the refresh token or the ID
 * token, or is the sign-in record, the request's session or the request itself (from any of which the token is one step away).
 *
 * The real app (`createApp`) against the fake Keycloak and the fake Conduit (`providerRig.ts`, which refuse what Keycloak and the Conduit
 * refuse: rule 15); the context is the one the door makes for a real page request, walked while that request runs.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the context gains a field, a getter or a method that gives the token, or holds the record, the session or the request   -> DT2
 *    (DT3 shows the walk finding each of those shapes, planted on the real context, so DT2's green is not the walk's blindness;
 *    shown red too by a getter planted in `door.ts` itself, `get bearer() { return auth()?.accessToken; }`, and by a field holding
 *    `req.session`);
 *  - the client does not carry the person's token (a door that "never exposes" it by not having it)                          -> DT1
 */
import { inspect } from "node:util";

import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestContext } from "../../areas/shell/server/door.js";
import type { RequestContext } from "../../areas/shell/server/door.js";
import { accessTokenFor } from "../../areas/shell/server/accessToken.js";
import { v1 } from "../../server/conduit.js";
import type { PageModule } from "../../server/pages.js";
import type { SessionRecord } from "../../areas/shell/server/sessionPolicy.js";
import { request } from "../support/http.js";
import { rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

interface Reached {
  strings: string[];
  objects: Set<object>;
  /** The forbidden objects the walk met: the record, the session or the request. */
  forbidden: string[];
}

/** Everything a page can get from `root` by reading, calling with no arguments, awaiting and following prototypes. */
async function reach(root: unknown, forbidden: ReadonlyMap<object, string>): Promise<Reached> {
  const AsyncFunctionPrototype = Object.getPrototypeOf(async () => undefined) as object;
  const builtIn = new Set<object>([Object.prototype, Function.prototype, AsyncFunctionPrototype, Array.prototype, Promise.prototype, Error.prototype, String.prototype]);
  const out: Reached = { strings: [], objects: new Set(), forbidden: [] };
  const queue: unknown[] = [root];
  while (queue.length > 0 && out.objects.size < 5_000) {
    let value = queue.shift();
    if (value instanceof Promise) {
      value = await Promise.race([value.then((v: unknown) => v, (e: unknown) => e), new Promise((resolve) => setTimeout(() => resolve(undefined), 2_000))]);
    }
    if (typeof value === "string") {
      out.strings.push(value);
      continue;
    }
    if ((typeof value !== "object" && typeof value !== "function") || value === null) continue;
    if (builtIn.has(value) || out.objects.has(value)) continue;
    out.objects.add(value);
    const name = forbidden.get(value);
    if (name !== undefined) {
      // Reached: a failure on its own. Not walked further (its methods would act on the real session).
      out.forbidden.push(name);
      continue;
    }
    if (typeof value === "function") {
      const source = Function.prototype.toString.call(value);
      if (!source.includes("[native code]")) {
        try {
          queue.push((value as (...args: unknown[]) => unknown).call(undefined));
        } catch (error) {
          queue.push(error);
        }
      }
    }
    for (const key of Reflect.ownKeys(value)) {
      const described = Object.getOwnPropertyDescriptor(value, key);
      if (described === undefined) continue;
      if ("value" in described) queue.push(described.value);
      if (described.get !== undefined) {
        try {
          queue.push(described.get.call(value));
        } catch (error) {
          queue.push(error);
        }
      }
    }
    queue.push(Object.getPrototypeOf(value));
  }
  return out;
}

/** The secrets a page must never have: the tokens of the record, whole. */
function secretsOf(record: SessionRecord): string[] {
  return [record.accessToken, record.refreshToken, ...(record.idToken === undefined ? [] : [record.idToken])].filter((s) => s !== "");
}

function leaksIn(found: Reached, context: unknown, secrets: readonly string[]): string[] {
  const texts = [...found.strings];
  try {
    texts.push(JSON.stringify(context) ?? "");
  } catch {
    // A context that cannot be written as JSON writes nothing.
  }
  texts.push(inspect(context, { depth: 8, getters: true, showHidden: true }));
  const leaks: string[] = [];
  for (const secret of secrets) if (texts.some((text) => text.includes(secret))) leaks.push(`a token (${secret.slice(0, 6)}…)`);
  return [...leaks, ...found.forbidden];
}

interface Seen {
  context: RequestContext;
  req: Request;
  record: SessionRecord;
  bearerSent?: string;
}

let seen: Seen | undefined;
let afterWalk: ((s: Seen) => Promise<void>) | undefined;

const probe: PageModule = {
  id: "door-probe",
  path: "/_test/door",
  methods: ["GET"],
  trees: ["govuk"],
  handler: async (req: Request, res: Response) => {
    const context = requestContext(req);
    const record = req.session.auth as SessionRecord;
    seen = { context, req, record };
    const conduit = await context.conduit();
    const reply = conduit === undefined ? undefined : await conduit({ path: v1("me") });
    if (afterWalk !== undefined) await afterWalk(seen);
    res.status(200).json({ status: reply?.status ?? null, signedIn: context.signedIn });
  },
};

async function probeRig(): Promise<Rig> {
  return rig({ pages: [probe], functionIds: new Set(["door-probe"]) });
}

function forbiddenOf(s: Seen): Map<object, string> {
  return new Map<object, string>([
    [s.record, "the sign-in record"],
    [s.req.session, "the request's session"],
    [s.req, "the request"],
  ]);
}

describe("the door never gives a page the token", () => {
  it("DT1: the client the door gives calls the Conduit with the person's own bearer", async () => {
    const r = await probeRig();
    const person = await signInAs(r);
    const res = await request(r.app).get("/_test/door").set("Cookie", person.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 200, signedIn: true });
    expect(r.upstream.calls.map((c) => [c.path, c.bearer])).toEqual([["/v1/me", r.fake.issued[0]!.accessToken]]);
  });

  it("DT2: nothing reachable from the context is a token, the record, the session or the request", async () => {
    const r = await probeRig();
    const person = await signInAs(r);
    let leaks: string[] | undefined;
    let walked = 0;
    afterWalk = async (s) => {
      const found = await reach(s.context, forbiddenOf(s));
      walked = found.objects.size;
      leaks = leaksIn(found, s.context, secretsOf(s.record));
    };
    try {
      const res = await request(r.app).get("/_test/door").set("Cookie", person.cookie);
      expect(res.status).toBe(200);
    } finally {
      afterWalk = undefined;
    }
    expect(seen?.record.accessToken, "the session held a token to find").toBe(r.fake.issued[0]!.accessToken);
    expect(walked, "the walk reached the context's members and what they give").toBeGreaterThan(10);
    expect(leaks).toEqual([]);
  });

  /** Each shape a page could be given the token in, planted on the real context: the walk must find every one. */
  const PLANTS: ReadonlyArray<{ name: string; plant: (s: Seen) => PropertyDescriptorMap }> = [
    { name: "a field holding the token", plant: (s) => ({ accessToken: { value: s.record.accessToken, enumerable: true } }) },
    { name: "a getter returning it", plant: (s) => ({ bearer: { get: () => (s.req.session.auth as SessionRecord).accessToken } }) },
    { name: "a method whose promise gives it (renewed first, as the frame asks)", plant: (s) => ({ token: { value: () => accessTokenFor(s.record) } }) },
    { name: "a field holding the session", plant: (s) => ({ session: { value: s.req.session } }) },
    { name: "a field holding the sign-in record", plant: (s) => ({ auth: { value: s.record } }) },
    { name: "a method giving the request", plant: (s) => ({ request: { value: () => s.req } }) },
  ];

  it.each(PLANTS)("DT3: the walk finds the token given as $name", async ({ plant }) => {
    const r = await probeRig();
    const person = await signInAs(r);
    let leaks: string[] | undefined;
    afterWalk = async (s) => {
      const planted = Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(s.context), ...plant(s) });
      leaks = leaksIn(await reach(planted, forbiddenOf(s)), planted, secretsOf(s.record));
    };
    try {
      expect((await request(r.app).get("/_test/door").set("Cookie", person.cookie)).status).toBe(200);
    } finally {
      afterWalk = undefined;
    }
    expect(leaks?.length, "the planted way to the token is found").toBeGreaterThan(0);
  });
});
