/**
 * 0.7.6: access-token sign-in, for an OAuth provider that issues no ID token (`OSPREY_PAGES_SIGN_IN=access_token`).
 *
 * Every sign-in case drives the real app over real HTTP against `fakeOAuthProvider.ts`, an authorisation server that issues no
 * ID token, signs its access tokens with keys made when the test runs, and refuses what a real one refuses (`CLAUDE.md` rule 15:
 * a wrong PKCE verifier, a code used twice, a wrong client secret, a wrong redirect address). The service's settings are read
 * through `loadConfig`, as a deployment's are.
 *
 * Which test fails if the behaviour is wrong (rule 12):
 * - an access token taken on trust: "an access token that does not verify is refused" (alg `none`, HS256, another key, a wrong
 *   issuer, an expired token);
 * - the client claim not checked: "a token for another client is refused";
 * - the role not checked, or checked in the wrong claim, or matched loosely: "refused without the role", "a role in another claim
 *   does not count", "a role that only contains the required one does not count", and the prefix cases;
 * - `aud` checked when it should not be, or not when it should: "the audience is checked only when it is configured";
 * - a refresh tried with no refresh token, or a session outliving its token: "the session ends when the access token does";
 * - a sign-out that sends the person to the provider with nothing to end, or never does: the two sign-out cases;
 * - settings taken on trust: the "settings" table.
 */
import { afterEach, describe, expect, it } from "vitest";

import { loadConfig } from "../../server/config.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import {
  AT_CLIENT_ID,
  AT_ORIGIN,
  AT_REDIRECT_URI,
  accessTokenEnv,
  accessTokenRig,
  attemptSignIn,
  csrfFor,
  stopAccessTokenRigs,
} from "../support/accessTokenRig.js";
import type { AccessTokenRig } from "../support/accessTokenRig.js";
import { captureOutput } from "../support/capture.js";
import { OAuthAuthorisationRefused, startFakeOAuthProvider } from "../support/fakeOAuthProvider.js";
import type { AccessTokenPlant } from "../support/fakeOAuthProvider.js";
import { everythingIn, request } from "../support/http.js";
import { PLAIN_PAGE } from "../support/plainPage.js";
import { generateSecret } from "../support/secret.js";

const REFUSED_WORDS = "Sign-in was refused. Nothing about your access has changed.";

afterEach(async () => {
  await stopAccessTokenRigs();
});

interface Stored {
  subject: string;
  displayName: string;
  accessToken: string;
  refreshToken: string;
  idToken?: string;
  accessTokenExpiresAt?: number;
  idpSessionExpiresAt: number;
  idpSid?: string;
}

async function storedRecord(r: AccessTokenRig, attempt: { id: string | undefined }): Promise<Stored> {
  const id = attempt.id;
  if (id === undefined) throw new Error("no session was made");
  const raw = await r.store.get(`${SESSION_KEY_PREFIX}${id}`);
  if (raw === null) throw new Error("no session is stored");
  return (JSON.parse(raw) as { auth: Stored }).auth;
}

function sessionKeys(r: AccessTokenRig): string[] {
  return r.store.keys().filter((key) => key.startsWith(SESSION_KEY_PREFIX));
}

/** Signs in with the service's output captured, and says what was logged; the refusal's reason is one of our words. */
async function refusedSignIn(r: AccessTokenRig, userId = "user-able"): Promise<{ status: number; text: string; logged: string }> {
  const captured = captureOutput();
  let attempt;
  try {
    attempt = await attemptSignIn(r, userId);
  } finally {
    captured.restore();
  }
  expect(attempt.cookie, "a refused sign-in makes no session").toBeUndefined();
  expect(sessionKeys(r)).toEqual([]);
  // Neither the provider's words nor any token reach the person or the log.
  for (const issued of r.fake.issued) {
    expect(everythingIn(attempt.callback)).not.toContain(issued.accessToken);
    expect(captured.text()).not.toContain(issued.accessToken);
  }
  expect(captured.text()).not.toContain(r.clientSecret);
  return { status: attempt.callback.status, text: attempt.callback.text, logged: captured.text() };
}

describe("access-token sign-in: the round trip", () => {
  it("signs in with no ID token: the subject and display name are the access token's, and no refresh or ID token is kept", async () => {
    const r = await accessTokenRig();
    const started = await request(r.app).get("/session/sign-in");
    expect(started.status).toBe(302);
    const location = new URL(started.headers["location"] as string);
    expect(`${location.origin}${location.pathname}`).toBe(r.fake.authorizationEndpoint);
    expect(location.searchParams.get("scope")).toBe("read");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("state")).toMatch(/.{20,}/);
    expect(location.searchParams.has("nonce")).toBe(false);
    // Found by RFC 8414's metadata: the provider has no OpenID Connect discovery document.
    expect(r.fake.metadataCalls.some((path) => path.includes("oauth-authorization-server"))).toBe(true);

    const attempt = await attemptSignIn(r, "user-able");
    expect(attempt.callback.status).toBe(302);
    expect(attempt.cookie).toBeDefined();
    const stored = await storedRecord(r, attempt);
    expect(stored.subject).toBe("user-able");
    expect(stored.displayName).toBe("Able Person");
    expect(stored.accessToken).toBe(r.fake.issued.at(-1)?.accessToken);
    expect(stored.refreshToken).toBe("");
    expect(stored.idToken ?? "").toBe("");
    expect(stored.idpSid).toBeUndefined();
    expect(stored.accessTokenExpiresAt).toBeGreaterThan(r.clock());
    expect(stored.accessTokenExpiresAt).toBeLessThanOrEqual(r.clock() + 300_000);
    // The service's session ends no later than the access token.
    expect(stored.idpSessionExpiresAt).toBeLessThanOrEqual(stored.accessTokenExpiresAt as number);
    expect(r.store.ttl(sessionKeys(r)[0] as string)).toBeLessThanOrEqual(300);

    // The Conduit is sent the access token, as before.
    const call = await request(r.app).get("/v1/me").set("Cookie", attempt.cookie as string);
    expect(call.status).toBe(200);
    expect(r.bearers.at(-1)).toBe(r.fake.issued.at(-1)?.accessToken);
  });

  it("the display name falls back to the user id, with and without the display-name setting", async () => {
    const r = await accessTokenRig();
    const nameless = await attemptSignIn(r, "user-nameless");
    expect((await storedRecord(r, nameless)).displayName).toBe("user-nameless");

    const unset = await accessTokenRig({ env: { OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM: undefined } });
    const able = await attemptSignIn(unset, "user-able");
    expect((await storedRecord(unset, able)).displayName).toBe("user-able");
  });

  it("a roles claim that is a space-separated string is read as roles", async () => {
    const r = await accessTokenRig();
    const attempt = await attemptSignIn(r, "user-spaced");
    expect(attempt.callback.status).toBe(302);
    expect((await storedRecord(r, attempt)).subject).toBe("user-spaced");
  });

  it("an ID token that comes anyway is ignored: who signed in is the access token's", async () => {
    const r = await accessTokenRig({ fake: { sendIdToken: true } });
    const attempt = await attemptSignIn(r, "user-able");
    expect(attempt.callback.status).toBe(302);
    const stored = await storedRecord(r, attempt);
    expect(stored.subject).toBe("user-able");
    expect(stored.idToken ?? "").toBe("");
  });

  it("with the endpoints and key set given, nothing is discovered", async () => {
    const r = await accessTokenRig({
      envFor: (fake) => ({
        OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT: fake.authorizationEndpoint,
        OSPREY_PAGES_OIDC_TOKEN_ENDPOINT: fake.tokenEndpoint,
        OSPREY_PAGES_OIDC_JWKS_URI: fake.jwksUri,
      }),
    });
    const attempt = await attemptSignIn(r, "user-able");
    expect(attempt.callback.status).toBe(302);
    expect(r.fake.metadataCalls).toEqual([]);
    expect(r.fake.jwksCalls).toBeGreaterThan(0);
  });

  it("with no key set discovered and none configured, sign-in does not start, and says why in words", async () => {
    const r = await accessTokenRig({ fake: { metadataWithoutJwks: true } });
    const captured = captureOutput();
    let started;
    try {
      started = await request(r.app).get("/session/sign-in");
    } finally {
      captured.restore();
    }
    expect(started.status).toBe(503);
    expect(captured.text()).toContain("access-token sign-in cannot start: the provider names no key set and OSPREY_PAGES_OIDC_JWKS_URI is not set");

    const configured = await accessTokenRig({ fake: { metadataWithoutJwks: true }, envFor: (fake) => ({ OSPREY_PAGES_OIDC_JWKS_URI: fake.jwksUri }) });
    expect((await attemptSignIn(configured)).callback.status).toBe(302);
  });
});

describe("access-token sign-in: refusals", () => {
  it("refused without the role, in fixed words, the reason logged as ours", async () => {
    const r = await accessTokenRig();
    const refused = await refusedSignIn(r, "user-without");
    expect(refused.status).toBe(403);
    expect(refused.text).toContain(REFUSED_WORDS);
    expect(refused.logged).toContain("pages: sign-in refused: role_missing");
  });

  it("a role in another claim does not count", async () => {
    const r = await accessTokenRig();
    r.fake.plant = { claims: { authorities: ["other_role"], groups: ["case_reader"], scope: "case_reader" } };
    const refused = await refusedSignIn(r);
    expect(refused.status).toBe(403);
    expect(refused.logged).toContain("role_missing");
  });

  it("a role that only contains the required one, or differs in case, does not count", async () => {
    for (const roles of [["case_reader_extra"], ["CASE_READER"], "xcase_reader", ["ROLE_case_reader"], [["case_reader"]], { case_reader: true }]) {
      const r = await accessTokenRig();
      r.fake.plant = { claims: { authorities: roles } };
      const refused = await refusedSignIn(r);
      expect(refused.status, JSON.stringify(roles)).toBe(403);
      expect(refused.logged).toContain("role_missing");
    }
  });

  it("with a role prefix, the prefixed form is accepted, and the bare form still is", async () => {
    const r = await accessTokenRig({ env: { OSPREY_PAGES_OIDC_ROLE_PREFIX: "ROLE_" } });
    expect((await attemptSignIn(r, "user-prefixed")).callback.status).toBe(302);
    expect((await attemptSignIn(r, "user-able")).callback.status).toBe(302);
    // Another prefix is not this one.
    const other = await accessTokenRig({ env: { OSPREY_PAGES_OIDC_ROLE_PREFIX: "ROLE_" } });
    other.fake.plant = { claims: { authorities: ["GROUP_case_reader"] } };
    expect((await refusedSignIn(other)).status).toBe(403);
  });

  it("without a role prefix, the prefixed form is not the role", async () => {
    const r = await accessTokenRig();
    const refused = await refusedSignIn(r, "user-prefixed");
    expect(refused.status).toBe(403);
    expect(refused.logged).toContain("role_missing");
  });

  it("a token for another client is refused, and one naming no client", async () => {
    for (const client of ["another-client", null, ["pages-access-token-client"], ""]) {
      const r = await accessTokenRig();
      r.fake.plant = { claims: { client_id: client } };
      const refused = await refusedSignIn(r);
      expect(refused.status, JSON.stringify(client)).toBe(403);
      expect(refused.logged).toContain("pages: sign-in refused: wrong_client");
    }
  });

  it("a token naming no user is refused", async () => {
    for (const user of [null, "", 42]) {
      const r = await accessTokenRig();
      r.fake.plant = { claims: { user_name: user } };
      const refused = await refusedSignIn(r);
      expect(refused.status, JSON.stringify(user)).toBe(403);
      expect(refused.logged).toContain("pages: sign-in refused: no_subject");
    }
  });

  it.each<[string, AccessTokenPlant]>([
    ["alg none", { signedWith: "none" as const }],
    ["HS256", { signedWith: "hmac" as const }],
    ["another key", { signedWith: "other" as const }],
    ["a wrong issuer", { claims: { iss: "http://127.0.0.1:1/another-issuer" } }],
    ["an issuer that differs only by a trailing slash", { claims: { iss: "__ISSUER__/" } }],
    ["an expired token", { claims: { iat: Math.floor(Date.now() / 1000) - 900, exp: Math.floor(Date.now() / 1000) - 600 } }],
    ["no expiry", { claims: { exp: null } }],
  ])("an access token that does not verify is refused: %s", async (_name, plant) => {
    const r = await accessTokenRig();
    const claims = plant.claims;
    r.fake.plant = {
      ...plant,
      ...(claims === undefined ? {} : { claims: Object.fromEntries(Object.entries(claims).map(([k, v]) => [k, v === "__ISSUER__/" ? `${r.fake.issuer}/` : v])) }),
    };
    const refused = await refusedSignIn(r);
    expect(refused.status).toBe(403);
    expect(refused.text).toContain(REFUSED_WORDS);
    expect(refused.logged).toContain("pages: sign-in refused: access_token_invalid");
  });

  it("the audience is checked only when it is configured", async () => {
    // Not configured: an `aud` of anything, or none, is not looked at.
    const loose = await accessTokenRig();
    loose.fake.plant = { claims: { aud: "some-other-api" } };
    expect((await attemptSignIn(loose)).callback.status).toBe(302);

    const strict = await accessTokenRig({ env: { OSPREY_PAGES_OIDC_AUDIENCE: "pages-api" } });
    expect((await refusedSignIn(strict)).logged).toContain("access_token_invalid");
    strict.fake.plant = { claims: { aud: "some-other-api" } };
    expect((await refusedSignIn(strict)).status).toBe(403);
    strict.fake.plant = { claims: { aud: ["some-other-api", "pages-api"] } };
    expect((await attemptSignIn(strict)).callback.status).toBe(302);
  });

  it("a wrong client secret is a refusal, not an outage", async () => {
    const r = await accessTokenRig({ heldSecret: generateSecret() });
    const refused = await refusedSignIn(r);
    expect(refused.status).toBe(403);
    expect(refused.logged).toContain("code_refused");
    expect(r.fake.tokenRequests.at(-1)).toEqual({ status: 401, error: "invalid_client" });
  });
});

describe("access-token sign-in: the session's end", () => {
  it("the session ends when the access token does: no refresh is tried, and the person is sent to sign in again", async () => {
    const r = await accessTokenRig({ fake: { accessTokenSeconds: 300 } });
    const attempt = await attemptSignIn(r, "user-able");
    const cookie = attempt.cookie as string;
    expect((await request(r.app).get(PLAIN_PAGE).set("Cookie", cookie)).status).toBe(200);
    const asked = r.fake.tokenRequests.length;

    // Inside the renewal margin, the token held is still used and nothing is asked of the provider.
    r.advance(270);
    expect((await request(r.app).get("/v1/me").set("Cookie", cookie)).status).toBe(200);
    expect(r.fake.tokenRequests.length).toBe(asked);

    r.advance(40);
    const after = await request(r.app).get(PLAIN_PAGE).set("Cookie", cookie);
    expect(after.status).toBe(302);
    expect(after.headers["location"]).toMatch(/^\/session\/sign-in/);
    const v1 = await request(r.app).get("/v1/me").set("Cookie", cookie);
    expect(v1.status).toBe(401);
    expect(r.fake.tokenRequests.length).toBe(asked);
    expect(sessionKeys(r)).toEqual([]);
  });

  it("sign-out with no end-session address ends the local session only, with no redirect to the provider", async () => {
    const r = await accessTokenRig();
    const attempt = await attemptSignIn(r, "user-able");
    const cookie = attempt.cookie as string;
    const csrf = await csrfFor(r, cookie);
    const out = await request(r.app).post("/session/sign-out").set("Cookie", cookie).type("form").send({ _csrf: csrf });
    expect(out.status).toBe(303);
    expect(out.headers["location"]).toBe("/");
    expect(sessionKeys(r)).toEqual([]);
  });

  it("sign-out with an end-session address sends the person there, with the client and the return address and no hint", async () => {
    const endSession = "http://127.0.0.1:9/oauth/logout";
    const r = await accessTokenRig({ env: { OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT: endSession } });
    const attempt = await attemptSignIn(r, "user-able");
    const cookie = attempt.cookie as string;
    const csrf = await csrfFor(r, cookie);
    const out = await request(r.app).post("/session/sign-out").set("Cookie", cookie).type("form").send({ _csrf: csrf });
    expect(out.status).toBe(303);
    expect(sessionKeys(r)).toEqual([]);
    expect(out.headers["location"]).toMatch(/^\/session\/sign-out\/provider\?r=/);
    const hop = await request(r.app).get(out.headers["location"] as string);
    expect(hop.status).toBe(200);
    const target = /url=([^"]+)"/.exec(hop.text)?.[1]?.replace(/&amp;/g, "&") ?? "";
    const url = new URL(target);
    expect(`${url.origin}${url.pathname}`).toBe(endSession);
    expect(url.searchParams.get("client_id")).toBe(AT_CLIENT_ID);
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(`${AT_ORIGIN}/`);
    expect(url.searchParams.has("id_token_hint")).toBe(false);
  });

  it("back-channel logout does not apply: any logout token is refused plainly and ends nothing", async () => {
    const r = await accessTokenRig();
    const attempt = await attemptSignIn(r, "user-able");
    const token = await r.fake.accessTokenFor("user-able");
    const answer = await request(r.app).post("/session/back-channel-logout").type("form").send({ logout_token: token });
    expect(answer.status).toBe(400);
    expect(r.log.join("\n")).toContain("pages: back-channel logout refused: not_used");
    expect((await request(r.app).get(PLAIN_PAGE).set("Cookie", attempt.cookie as string)).status).toBe(200);
  });
});

describe("the fake OAuth provider refuses what a real one refuses", () => {
  async function codeFor(fake: Awaited<ReturnType<typeof startFakeOAuthProvider>>, verifier: string): Promise<string> {
    const { createHash } = await import("node:crypto");
    const url = new URL(fake.authorizationEndpoint);
    url.search = new URLSearchParams({
      client_id: AT_CLIENT_ID,
      redirect_uri: AT_REDIRECT_URI,
      response_type: "code",
      scope: "read",
      state: "a-state-of-twenty-or-more-characters",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return new URL(fake.authorise(url.href, { userId: "user-able" })).searchParams.get("code") as string;
  }

  async function exchange(fake: { tokenEndpoint: string }, form: Record<string, string>): Promise<{ status: number; body: Record<string, unknown> }> {
    const answer = await fetch(fake.tokenEndpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
    return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
  }

  it("a wrong verifier, a reused code, a wrong secret and a wrong redirect address are refused; the right request gets no ID token", async () => {
    const clientSecret = generateSecret();
    const fake = await startFakeOAuthProvider({ clientId: AT_CLIENT_ID, clientSecret, redirectUri: AT_REDIRECT_URI, users: [{ userId: "user-able", roles: ["case_reader"] }] });
    try {
      const verifier = "v".repeat(50);
      const base = { grant_type: "authorization_code", client_id: AT_CLIENT_ID, client_secret: clientSecret, redirect_uri: AT_REDIRECT_URI, code_verifier: verifier };

      expect((await exchange(fake, { ...base, code: await codeFor(fake, verifier), code_verifier: "w".repeat(50) })).body["error"]).toBe("invalid_grant");
      expect((await exchange(fake, { ...base, code: await codeFor(fake, verifier), redirect_uri: `${AT_ORIGIN}/elsewhere` })).body["error"]).toBe("invalid_grant");
      const wrongSecret = await exchange(fake, { ...base, code: await codeFor(fake, verifier), client_secret: generateSecret() });
      expect(wrongSecret.status).toBe(401);

      const code = await codeFor(fake, verifier);
      const granted = await exchange(fake, { ...base, code });
      expect(granted.status).toBe(200);
      expect(Object.keys(granted.body).sort()).toEqual(["access_token", "expires_in", "scope", "token_type"]);
      const reused = await exchange(fake, { ...base, code });
      expect(reused.body["error"]).toBe("invalid_grant");

      const plain = new URL(fake.authorizationEndpoint);
      plain.search = new URLSearchParams({ client_id: AT_CLIENT_ID, redirect_uri: AT_REDIRECT_URI, response_type: "code", state: "s".repeat(20), code_challenge: verifier, code_challenge_method: "plain" }).toString();
      expect(() => fake.authorise(plain.href)).toThrow(OAuthAuthorisationRefused);
      plain.searchParams.set("code_challenge_method", "S256");
      plain.searchParams.set("redirect_uri", `${AT_ORIGIN}/elsewhere`);
      expect(() => fake.authorise(plain.href)).toThrow(OAuthAuthorisationRefused);
    } finally {
      await fake.stop();
    }
  });
});

describe("settings", () => {
  const issuer = "https://id.example.org/oauth";
  const secret = generateSecret();
  const env = (extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv => accessTokenEnv({ issuer }, secret, extra);
  const oidcEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => ({
    OSPREY_PAGES_SESSION_SECRET: generateSecret(),
    OSPREY_PAGES_OIDC_ISSUER: issuer,
    OSPREY_PAGES_CLIENT_SECRET: secret,
    OSPREY_PAGES_PUBLIC_ORIGIN: AT_ORIGIN,
    ...extra,
  });
  const refusal = (given: NodeJS.ProcessEnv): string => {
    try {
      loadConfig(given);
    } catch (error) {
      const said = String(error);
      expect(said).not.toContain(secret);
      return said;
    }
    return "(accepted)";
  };

  it("unset, or oidc: the settings are exactly today's", () => {
    for (const given of [oidcEnv(), oidcEnv({ OSPREY_PAGES_SIGN_IN: "oidc" })]) {
      const oidc = loadConfig(given).oidc;
      expect(Object.keys(oidc ?? {}).sort()).toEqual(["clientId", "clientSecret", "issuer", "publicOrigin"]);
    }
  });

  it("an access-token setting with sign-in not set up at all is refused, not ignored", () => {
    const bare = { OSPREY_PAGES_SESSION_SECRET: generateSecret() };
    expect(loadConfig(bare).oidc).toBeUndefined();
    expect(loadConfig({ ...bare, OSPREY_PAGES_SIGN_IN: "oidc" }).oidc).toBeUndefined();
    expect(refusal({ ...bare, OSPREY_PAGES_SIGN_IN: "access_token" })).toContain("OSPREY_PAGES_SIGN_IN is set but sign-in is not");
    expect(refusal({ ...bare, OSPREY_PAGES_OIDC_REQUIRED_ROLE: "case_reader" })).toContain("OSPREY_PAGES_OIDC_REQUIRED_ROLE is set but sign-in is not");
  });

  it("an unknown sign-in type is refused in words", () => {
    expect(refusal(oidcEnv({ OSPREY_PAGES_SIGN_IN: "password" }))).toMatch(/OSPREY_PAGES_SIGN_IN must be oidc or access_token/);
  });

  it("access_token with everything required: configured, the algorithms defaulting to RS256", () => {
    const oidc = loadConfig(env()).oidc;
    expect(oidc?.accessToken).toMatchObject({
      scope: "read",
      clientClaim: "client_id",
      userIdClaim: "user_name",
      displayNameClaim: "name",
      rolesClaim: "authorities",
      requiredRole: "case_reader",
      algorithms: ["RS256"],
    });
    expect(loadConfig(env({ OSPREY_PAGES_OIDC_ALGORITHMS: "RS256, ES256,PS512" })).oidc?.accessToken?.algorithms).toEqual(["RS256", "ES256", "PS512"]);
  });

  it.each([
    "OSPREY_PAGES_OIDC_SCOPE",
    "OSPREY_PAGES_OIDC_CLIENT_CLAIM",
    "OSPREY_PAGES_OIDC_USER_ID_CLAIM",
    "OSPREY_PAGES_OIDC_ROLES_CLAIM",
    "OSPREY_PAGES_OIDC_REQUIRED_ROLE",
  ])("access_token without %s is refused, naming it", (name) => {
    expect(refusal(env({ [name]: undefined }))).toContain(`${name} is required`);
  });

  it.each([
    ["HS256", /HS256/],
    ["RS256,HS512", /HS512/],
    ["none", /none/],
    ["RS1", /RS1/],
    ["", /(accepted)/],
    [" , ", /OSPREY_PAGES_OIDC_ALGORITHMS/],
  ])("algorithms %j", (given, words) => {
    const said = refusal(env({ OSPREY_PAGES_OIDC_ALGORITHMS: given }));
    expect(said).toMatch(words);
    if (said !== "(accepted)") expect(said).toContain("OSPREY_PAGES_OIDC_ALGORITHMS");
  });

  // OSPREY_PAGES_OIDC_SCOPE is read under oidc sign-in too since PL7e (adviser 025), with its own checks: entraSignIn.test.ts.
  it.each([
    "OSPREY_PAGES_OIDC_CLIENT_CLAIM",
    "OSPREY_PAGES_OIDC_USER_ID_CLAIM",
    "OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM",
    "OSPREY_PAGES_OIDC_ROLES_CLAIM",
    "OSPREY_PAGES_OIDC_REQUIRED_ROLE",
    "OSPREY_PAGES_OIDC_ROLE_PREFIX",
    "OSPREY_PAGES_OIDC_AUDIENCE",
    "OSPREY_PAGES_OIDC_ALGORITHMS",
    "OSPREY_PAGES_OIDC_JWKS_URI",
    "OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT",
    "OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT",
    "OSPREY_PAGES_OIDC_TOKEN_ENDPOINT",
  ])("%s under oidc sign-in is refused, so nobody believes it is checked", (name) => {
    const value = name.endsWith("ENDPOINT") || name.endsWith("URI") ? "https://id.example.org/oauth/x" : "value";
    expect(refusal(oidcEnv({ [name]: value }))).toContain(name);
    expect(refusal(oidcEnv({ OSPREY_PAGES_SIGN_IN: "oidc", [name]: value }))).toMatch(/access_token/);
  });

  it("the endpoints come as a pair, by the issuer's address rules, and with a key set", () => {
    const at = "https://id.example.org/oauth/authorize";
    const token = "https://id.example.org/oauth/token";
    const jwks = "https://id.example.org/oauth/jwks";
    expect(refusal(env({ OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT: at, OSPREY_PAGES_OIDC_JWKS_URI: jwks }))).toContain("OSPREY_PAGES_OIDC_TOKEN_ENDPOINT");
    expect(refusal(env({ OSPREY_PAGES_OIDC_TOKEN_ENDPOINT: token, OSPREY_PAGES_OIDC_JWKS_URI: jwks }))).toContain("OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT");
    expect(refusal(env({ OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT: at, OSPREY_PAGES_OIDC_TOKEN_ENDPOINT: token }))).toContain("OSPREY_PAGES_OIDC_JWKS_URI");
    expect(refusal(env({ OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT: "http://id.example.org/a", OSPREY_PAGES_OIDC_TOKEN_ENDPOINT: token, OSPREY_PAGES_OIDC_JWKS_URI: jwks }))).toMatch(
      /OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT must be an https address/,
    );
    expect(refusal(env({ OSPREY_PAGES_OIDC_JWKS_URI: "ftp://id.example.org/jwks" }))).toContain("OSPREY_PAGES_OIDC_JWKS_URI");
    expect(refusal(env({ OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT: "https://u:p@id.example.org/logout" }))).toContain("OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT");
    const configured = loadConfig(env({ OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT: at, OSPREY_PAGES_OIDC_TOKEN_ENDPOINT: token, OSPREY_PAGES_OIDC_JWKS_URI: jwks })).oidc;
    expect(configured?.accessToken).toMatchObject({ authorizationEndpoint: at, tokenEndpoint: token, jwksUri: jwks });
  });

  it.each([
    ["OSPREY_PAGES_OIDC_SCOPE", "read  write"],
    ["OSPREY_PAGES_OIDC_SCOPE", 'read "write"'],
    ["OSPREY_PAGES_OIDC_REQUIRED_ROLE", "two words"],
    ["OSPREY_PAGES_OIDC_ROLES_CLAIM", "has space"],
    ["OSPREY_PAGES_OIDC_ROLE_PREFIX", "A B"],
  ])("a malformed %s (%j) is refused, naming it", (name, value) => {
    expect(refusal(env({ [name]: value }))).toContain(name);
  });
});
