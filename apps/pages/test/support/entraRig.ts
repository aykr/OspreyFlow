/**
 * The page service against a fake Entra ID (`fakeEntra.ts`) and a fake Conduit, for PL7e's page part (ADR-163 step 7; the
 * adviser's 025). Built as `providerRig.ts` is, with two differences:
 *
 * - the flow is given a **scope** (`OidcSettings.scope`, the page part's new field; the cloud platform's chart renders
 *   `OSPREY_PAGES_OIDC_SCOPE`). Until the page part lands the flow ignores it and asks `openid` alone;
 * - the fake Conduit accepts a bearer only where Entra issued it, it has not ended by Entra's clock, **and its `aud` is the
 *   API's application id**, as the real Conduit checks the audience (`services/api`, `OIDC_AUDIENCE`). A Microsoft Graph
 *   token is refused, 401.
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";
import type { Response } from "supertest";

import { createApp } from "../../server/app.js";
import type { ForwardSettings, OidcSettings } from "../../server/config.js";
import { Secret } from "../../server/config.js";
import { LOGIN_COOKIE_NAME } from "../../areas/shell/server/loginState.js";
import { createOidcFlow } from "../../areas/shell/server/oidc.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { noSessionEvents } from "./noSessionEvents.js";
import { testClock } from "./clock.js";
import type { TestClock } from "./clock.js";
import { ENTRA_API_ID, startFakeEntra } from "./fakeEntra.js";
import type { FakeEntra } from "./fakeEntra.js";
import { TEST_SESSION_SECRET, cookieFrom, idFrom, request, setCookies } from "./http.js";
import { plainPage } from "./plainPage.js";
import { generateSecret } from "./secret.js";

export const ENTRA_ORIGIN = "https://ospreyflow-dev.apps.example.org";
export const ENTRA_REDIRECT_URI = `${ENTRA_ORIGIN}/session/callback`;

export interface ConduitCall {
  path: string;
  bearer: string | undefined;
  /** The bearer's `aud`, unverified, as the fake read it. */
  audience: string | undefined;
  status: number;
}

export interface EntraRig {
  fake: FakeEntra;
  conduit: { url: string; calls: ConduitCall[] };
  app: Express;
  store: MemorySessionStore;
  clock: TestClock;
  clientSecret: string;
  log: string[];
  advance(seconds: number): void;
}

export interface EntraRigOptions {
  /** The scope the service is configured with; left out, the service's default (`openid`). */
  scope?: string;
  /** What the service holds as its secret, when not the registration's own (`""`: none at all). */
  heldSecret?: string;
  accessTokenSeconds?: number;
}

function claimOf(token: string, name: string): unknown {
  try {
    return (JSON.parse(Buffer.from(token.split(".")[1] as string, "base64url").toString("utf8")) as Record<string, unknown>)[name];
  } catch {
    return undefined;
  }
}

const running: { stop(): Promise<void> }[] = [];

export async function stopEntraRigs(): Promise<void> {
  while (running.length) await running.pop()?.stop();
}

async function startConduit(fake: FakeEntra): Promise<{ url: string; calls: ConduitCall[]; stop(): Promise<void> }> {
  const calls: ConduitCall[] = [];
  const server: Server = createServer((req, res) => {
    const header = req.headers.authorization;
    const bearer = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
    const known = bearer !== undefined && fake.issued.some((i) => i.accessToken === bearer);
    const exp = bearer === undefined ? undefined : claimOf(bearer, "exp");
    const audience = bearer === undefined ? undefined : (claimOf(bearer, "aud") as string | undefined);
    const live = known && typeof exp === "number" && exp > fake.nowSeconds() && audience === ENTRA_API_ID;
    const status = live ? 200 : 401;
    req.resume();
    req.on("end", () => {
      calls.push({ path: req.url ?? "", bearer, audience, status });
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(live ? { ok: true } : { detail: "Not authenticated" }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export async function entraRig(options: EntraRigOptions = {}): Promise<EntraRig> {
  const clientSecret = generateSecret();
  const fake = await startFakeEntra({
    clientSecret,
    redirectUri: ENTRA_REDIRECT_URI,
    ...(options.accessTokenSeconds === undefined ? {} : { accessTokenSeconds: options.accessTokenSeconds }),
  });
  running.push(fake);
  const conduit = await startConduit(fake);
  running.push(conduit);
  const clock = testClock(Date.now());
  const log: string[] = [];
  // Typed as a variable, not a literal, so that `scope` (the page part's field) is carried before `OidcSettings` names it.
  const settings: OidcSettings & { scope?: string } = {
    issuer: fake.issuer,
    clientId: fake.clientId,
    clientSecret: new Secret(options.heldSecret ?? clientSecret),
    publicOrigin: ENTRA_ORIGIN,
    ...(options.scope === undefined ? {} : { scope: options.scope }),
  };
  const flow = createOidcFlow(settings, { now: clock });
  const store = new MemorySessionStore({ clock });
  const forward: ForwardSettings = { conduitUrl: conduit.url, bodyMaxBytes: 1_000_000, uploadMaxBytes: 10_000_000, upstreamTimeoutSeconds: 10 };
  const app = createApp({
    store,
    stagedStore: store,
    identityProvider: { signIn: () => Promise.reject(new Error("the one-shot seam is not used")) },
    codeFlow: flow,
    clock,
    sessionSecret: TEST_SESSION_SECRET,
    forward,
    sessionEvents: noSessionEvents,
    log: (message) => {
      log.push(message);
    },
    renewal: { sleep: () => Promise.resolve() },
    extraRoutes: (router) => {
      router.all("/_test/echo", (_req, res) => {
        res.status(200).type("text/plain").send("accepted");
      });
      plainPage(router);
    },
  });
  return {
    fake,
    conduit,
    app,
    store,
    clock,
    clientSecret,
    log,
    advance(seconds) {
      clock.advance(seconds);
      fake.advance(seconds);
    },
  };
}

export interface EntraPerson {
  cookie: string;
  id: string;
  /** Every response of the round trip, for a leak scan. */
  responses: Response[];
}

function loginCookieOf(res: Pick<Response, "headers">): string {
  const mine = setCookies(res).find((c) => c.startsWith(`${LOGIN_COOKIE_NAME}=`));
  if (!mine) throw new Error("no login cookie was set");
  return mine.split(";")[0] as string;
}

/** The whole round trip, as one browser makes it: the sign-in address, Entra's authorisation, the callback. */
export async function signInWithEntra(r: EntraRig, username = "alex"): Promise<EntraPerson> {
  const started = await request(r.app).get("/session/sign-in");
  if (started.status !== 302) throw new Error(`sign-in answered ${started.status}`);
  const callbackUrl = new URL(r.fake.authorise(started.headers["location"] as string, { username }));
  const callback = await request(r.app).get(`${callbackUrl.pathname}${callbackUrl.search}`).set("Cookie", loginCookieOf(started));
  if (callback.status !== 302) throw new Error(`the callback answered ${callback.status}`);
  return { cookie: cookieFrom(callback), id: idFrom(callback), responses: [started, callback] };
}

/** What only the service and Entra may hold: every token Entra issued, whole and in segments, and the client secret. */
export function entraSecrets(r: EntraRig): string[] {
  const pieces = (token: string): string[] => (token === "" ? [] : [token, ...token.split(".").filter((p) => p.length >= 16)]);
  return [...r.fake.issued.flatMap((i) => [...pieces(i.accessToken), ...pieces(i.refreshToken), ...pieces(i.idToken)]), r.clientSecret, TEST_SESSION_SECRET];
}

export function expectNoEntraSecret(r: EntraRig, text: string, where: string): void {
  for (const secret of entraSecrets(r)) {
    for (const form of [secret, encodeURIComponent(secret), Buffer.from(secret).toString("base64"), Buffer.from(secret).toString("base64url")]) {
      if (text.includes(form)) throw new Error(`${where}: a secret (${secret.slice(0, 8)}…) is in what was said`);
    }
  }
  if (/eyJ[A-Za-z0-9_-]{8,}\./.test(text)) throw new Error(`${where}: a token-shaped string is in what was said`);
}
