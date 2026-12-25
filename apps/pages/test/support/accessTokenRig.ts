/**
 * The page service set up for access-token sign-in (0.7.6), against `fakeOAuthProvider.ts`, an OAuth provider that issues
 * no ID token and refuses what a real one refuses. The sibling of `providerRig.ts`.
 *
 * The service's sign-in settings are read the way a deployment's are, through `loadConfig` from environment variables, so a case
 * that passes here passes through the same parsing and checking a deployment's settings meet. The Conduit is a small server that
 * records the bearer of every call, so a case can see that the access token is what the service sends.
 */
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";
import type { Response } from "supertest";

import { createApp } from "../../server/app.js";
import { loadConfig } from "../../server/config.js";
import type { ForwardSettings, OidcSettings } from "../../server/config.js";
import { LOGIN_COOKIE_NAME } from "../../areas/shell/server/loginState.js";
import { createOidcFlow } from "../../areas/shell/server/oidc.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "./clock.js";
import type { TestClock } from "./clock.js";
import { startFakeOAuthProvider } from "./fakeOAuthProvider.js";
import type { FakeOAuthProvider, FakeOAuthProviderOptions, SyntheticUser } from "./fakeOAuthProvider.js";
import { TEST_SESSION_SECRET, cookieFrom, csrfFromPage, idFrom, request, setCookies } from "./http.js";
import { noSessionEvents } from "./noSessionEvents.js";
import { PLAIN_PAGE, plainPage } from "./plainPage.js";
import { generateSecret } from "./secret.js";

export const AT_CLIENT_ID = "pages-access-token-client";
export const AT_ORIGIN = "https://pages.test.example";
export const AT_REDIRECT_URI = `${AT_ORIGIN}/session/callback`;
export const REQUIRED_ROLE = "case_reader";

/** Synthetic people: one with the role, one without, one with it only in another claim, one with it in the prefixed form. */
export const USERS: SyntheticUser[] = [
  { userId: "user-able", displayName: "Able Person", roles: ["case_reader", "other_role"] },
  { userId: "user-without", displayName: "Without Role", roles: ["other_role"] },
  { userId: "user-prefixed", displayName: "Prefixed Person", roles: ["ROLE_case_reader"] },
  { userId: "user-spaced", roles: "other_role case_reader" },
  { userId: "user-nameless", roles: ["case_reader"] },
];

export interface AccessTokenRig {
  fake: FakeOAuthProvider;
  app: Express;
  store: MemorySessionStore;
  clock: TestClock;
  clientSecret: string;
  settings: OidcSettings;
  log: string[];
  /** Bearers the Conduit was sent, in order. */
  bearers: (string | undefined)[];
  advance(seconds: number): void;
}

const running: { stop(): Promise<void> }[] = [];

export async function stopAccessTokenRigs(): Promise<void> {
  while (running.length) await running.pop()?.stop();
}

async function startUpstream(bearers: (string | undefined)[]): Promise<{ url: string; stop(): Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const header = req.headers.authorization;
    bearers.push(typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined);
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}

/** The environment a deployment would set for access-token sign-in against this fake, with `extra` laid over it (`undefined` removes one). */
export function accessTokenEnv(fake: Pick<FakeOAuthProvider, "issuer">, clientSecret: string, extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  const env: Record<string, string | undefined> = {
    OSPREY_PAGES_SESSION_SECRET: generateSecret(),
    OSPREY_PAGES_OIDC_ISSUER: fake.issuer,
    OSPREY_PAGES_CLIENT_ID: AT_CLIENT_ID,
    OSPREY_PAGES_CLIENT_SECRET: clientSecret,
    OSPREY_PAGES_PUBLIC_ORIGIN: AT_ORIGIN,
    OSPREY_PAGES_SIGN_IN: "access_token",
    OSPREY_PAGES_OIDC_SCOPE: "read",
    OSPREY_PAGES_OIDC_CLIENT_CLAIM: "client_id",
    OSPREY_PAGES_OIDC_USER_ID_CLAIM: "user_name",
    OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM: "name",
    OSPREY_PAGES_OIDC_ROLES_CLAIM: "authorities",
    OSPREY_PAGES_OIDC_REQUIRED_ROLE: REQUIRED_ROLE,
    ...extra,
  };
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete env[key];
  return env;
}

export interface AccessTokenRigOptions {
  env?: Record<string, string | undefined>;
  /** Builds the environment from the fake's own addresses (the explicit-endpoint cases). */
  envFor?: (fake: FakeOAuthProvider) => Record<string, string | undefined>;
  fake?: Partial<Omit<FakeOAuthProviderOptions, "clientId" | "clientSecret" | "redirectUri">>;
  /** The secret the service holds, when it is not the provider's. */
  heldSecret?: string;
}

export async function accessTokenRig(options: AccessTokenRigOptions = {}): Promise<AccessTokenRig> {
  const clientSecret = generateSecret();
  const fake = await startFakeOAuthProvider({ clientId: AT_CLIENT_ID, clientSecret, redirectUri: AT_REDIRECT_URI, users: USERS, ...options.fake });
  running.push(fake);
  const bearers: (string | undefined)[] = [];
  const upstream = await startUpstream(bearers);
  running.push(upstream);
  const env = accessTokenEnv(fake, options.heldSecret ?? clientSecret, { ...options.env, ...options.envFor?.(fake) });
  const settings = loadConfig(env).oidc;
  if (settings === undefined) throw new Error("sign-in is not configured");
  const clock = testClock(Date.now());
  const log: string[] = [];
  const store = new MemorySessionStore({ clock });
  const forward: ForwardSettings = { conduitUrl: upstream.url, bodyMaxBytes: 1_000_000, uploadMaxBytes: 10_000_000, upstreamTimeoutSeconds: 10 };
  const app = createApp({
    store,
    stagedStore: store,
    identityProvider: { signIn: () => Promise.reject(new Error("the one-shot seam is not used")) },
    codeFlow: createOidcFlow(settings, { now: clock }),
    clock,
    sessionSecret: TEST_SESSION_SECRET,
    forward,
    sessionEvents: noSessionEvents,
    log: (message) => {
      log.push(message);
    },
    extraRoutes: (router) => {
      plainPage(router);
    },
  });
  return {
    fake,
    app,
    store,
    clock,
    clientSecret,
    settings,
    log,
    bearers,
    advance(seconds) {
      clock.advance(seconds);
      fake.advance(seconds);
    },
  };
}

function loginCookieOf(res: Pick<Response, "headers">): string {
  const mine = setCookies(res).find((c) => c.startsWith(`${LOGIN_COOKIE_NAME}=`));
  if (!mine) throw new Error("no login cookie was set");
  return mine.split(";")[0] as string;
}

export interface Attempt {
  /** The sign-in start's answer. */
  started: Response;
  /** The callback's answer. */
  callback: Response;
  /** The session cookie, when the callback set one. */
  cookie: string | undefined;
  /** The session's identifier (the store's key is named after it), when the callback set one. */
  id: string | undefined;
}

/** The whole round trip, as one browser makes it, for the synthetic user `userId`. */
export async function attemptSignIn(r: Pick<AccessTokenRig, "fake" | "app">, userId: string = "user-able"): Promise<Attempt> {
  const started = await request(r.app).get("/session/sign-in");
  if (started.status !== 302) return { started, callback: started, cookie: undefined, id: undefined };
  const callbackUrl = new URL(r.fake.authorise(started.headers["location"] as string, { userId }));
  const callback = await request(r.app).get(`${callbackUrl.pathname}${callbackUrl.search}`).set("Cookie", loginCookieOf(started));
  const cookie = setCookies(callback).some((c) => c.startsWith("osprey_pages=") && !c.startsWith("osprey_pages=;")) ? cookieFrom(callback) : undefined;
  return { started, callback, cookie, id: cookie === undefined ? undefined : idFrom(callback) };
}

export async function csrfFor(r: Pick<AccessTokenRig, "app">, cookie: string): Promise<string> {
  const page = await request(r.app).get(PLAIN_PAGE).set("Cookie", cookie);
  if (page.status !== 200) throw new Error(`the plain page answered ${page.status}`);
  return csrfFromPage(page.text);
}
