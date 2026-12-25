/**
 * PL7e, the page part (ADR-163 step 7; ADR-148 Amendments 23 and 25; the adviser's 025, answer (a)): on the cloud platform the
 * page service signs a person in with Entra ID **the ordinary way**, OpenID Connect sign-in, with the scope as a setting.
 *
 * - `OSPREY_PAGES_OIDC_SCOPE` is read under `oidc` sign-in too (today it is refused there, `ACCESS_TOKEN_ONLY`), checked by the
 *   same rule as access-token sign-in (RFC 6749 §3.3), and must include `openid`, since OpenID Connect sign-in needs the ID
 *   token. **Not set, the scope is `openid`, as today:** Lite, Small and Cluster are unchanged (step 0's recorded line proves the
 *   rest). The settings field is `OidcSettings.scope`, present only when the setting is given.
 * - The flow asks for exactly that scope. The cloud platform's chart renders `openid profile offline_access
 *   api://<API>/access_as_user` (PL7e, the chart's part): with it Entra issues an access token for the API, which the Conduit
 *   accepts, and a refresh token, so the renewal, the idle hour, the eight-hour limit and the ID-token check are what every
 *   other install has. With `openid` alone Entra issues a Microsoft Graph token, which the Conduit refuses (`fakeEntra.ts`).
 * - The refresh token is held on the server, in the session's record, and never reaches the browser (a cookie, a header, a
 *   page) or a log (the adviser's 025 item 3).
 * - When Entra refuses to renew (`invalid_grant`, AADSTS700082 or AADSTS50173), the person gets the ordinary "your session has
 *   ended" answer, the same as a refusal from Keycloak (`renewal.test.ts`), never an error page and never Entra's own words
 *   (025 item 4). Entra sends no back-channel logout, so this is how a session here learns it has ended at Entra.
 * - The refusals the record names: an ID token issued to another application, and a code redeemed with no secret.
 *
 * Which test fails if it is broken (rule 12):
 * - the scope setting not read under `oidc`, or read without its checks: "settings" (four cases);
 * - the flow asking for `openid` whatever is configured: "the flow asks for the configured scope", and end to end "a person
 *   signs in and the Conduit is sent a token for the API" (the Conduit refuses a Graph token);
 * - no refresh token kept, or one that reaches the browser or a log: "the refresh token is held on the server and nowhere
 *   else", which also renews once and sees the API's token again;
 * - a refused renewal shown as an error, or Entra's words shown, or the renewal never asked: "Entra refusing to renew ends the
 *   session the ordinary way";
 * - a token for another application, or a missing secret, taken: "the record's two refusals".
 *
 * Red until the page part lands (it waits for seat 1's step 3): today the scope setting is refused under `oidc` and the flow
 * asks `openid` alone. The two guards ("not set, the scope is openid") pass today and must stay green.
 *
 * Not tried against a real tenant: nothing here can reach one. The fake models Entra's refusals as documented; one is not known
 * (whether a refresh grant without `scope` is refused) and the fake takes the stricter answer.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadConfig } from "../../server/config.js";
import type { OidcSettings } from "../../server/config.js";
import { Secret } from "../../server/config.js";
import { LOGIN_COOKIE_NAME } from "../../areas/shell/server/loginState.js";
import { createOidcFlow } from "../../areas/shell/server/oidc.js";
import { SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { captureOutput } from "../support/capture.js";
import { ENTRA_ORIGIN, entraRig, expectNoEntraSecret, signInWithEntra, stopEntraRigs } from "../support/entraRig.js";
import type { EntraRig } from "../support/entraRig.js";
import { ENTRA_API_ID, ENTRA_API_SCOPE, ENTRA_CLIENT_ID, ENTRA_SCOPE, startFakeEntra } from "../support/fakeEntra.js";
import { everythingIn, request, setCookies } from "../support/http.js";
import { generateSecret } from "../support/secret.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopEntraRigs);

const ENDED_WORDS = "You are not signed in, or your session has ended. Sign in again.";
/** Entra's access tokens in these cases live five minutes, so a renewal is reached by moving the clocks. */
const LIFE = 300;

describe("settings", () => {
  const secret = generateSecret();
  const oidcEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => ({
    OSPREY_PAGES_SESSION_SECRET: generateSecret(),
    OSPREY_PAGES_OIDC_ISSUER: "https://login.microsoftonline.com/10000000-0000-4000-8000-0000000000e1/v2.0",
    OSPREY_PAGES_CLIENT_ID: ENTRA_CLIENT_ID,
    OSPREY_PAGES_CLIENT_SECRET: secret,
    OSPREY_PAGES_PUBLIC_ORIGIN: ENTRA_ORIGIN,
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
  const scopeOf = (given: NodeJS.ProcessEnv): string | undefined => (loadConfig(given).oidc as (OidcSettings & { scope?: string }) | undefined)?.scope;

  it("OSPREY_PAGES_OIDC_SCOPE is read under oidc sign-in, as given", () => {
    expect(refusal(oidcEnv({ OSPREY_PAGES_OIDC_SCOPE: ENTRA_SCOPE }))).toBe("(accepted)");
    expect(scopeOf(oidcEnv({ OSPREY_PAGES_OIDC_SCOPE: ENTRA_SCOPE }))).toBe(ENTRA_SCOPE);
    expect(scopeOf(oidcEnv({ OSPREY_PAGES_SIGN_IN: "oidc", OSPREY_PAGES_OIDC_SCOPE: ENTRA_SCOPE }))).toBe(ENTRA_SCOPE);
  });

  it("not set, the scope is openid and the settings are exactly today's (Lite, Small and Cluster unchanged)", () => {
    const oidc = loadConfig(oidcEnv()).oidc;
    expect(Object.keys(oidc ?? {}).sort()).toEqual(["clientId", "clientSecret", "issuer", "publicOrigin"]);
    expect(scopeOf(oidcEnv()) ?? "openid").toBe("openid");
  });

  it.each(["openid  profile", 'openid "profile"', "openid profile\\x", " openid", "openid\tprofile"])(
    "a malformed scope %j is refused in words, by the access-token setting's own rule",
    (given) => {
      const said = refusal(oidcEnv({ OSPREY_PAGES_OIDC_SCOPE: given }));
      expect(said).toContain("OSPREY_PAGES_OIDC_SCOPE must be scope words separated by single spaces");
    },
  );

  it("a scope without openid is refused in words: OpenID Connect sign-in needs the ID token", () => {
    const said = refusal(oidcEnv({ OSPREY_PAGES_OIDC_SCOPE: `profile offline_access ${ENTRA_API_SCOPE}` }));
    expect(said).toContain("OSPREY_PAGES_OIDC_SCOPE must include openid");
    expect(said).not.toMatch(/read only for/);
  });
});

describe("the flow asks for the configured scope", () => {
  async function scopeAsked(scope: string | undefined): Promise<string | null> {
    const fake = await startFakeEntra({ clientSecret: generateSecret(), redirectUri: `${ENTRA_ORIGIN}/session/callback` });
    try {
      const settings: OidcSettings & { scope?: string } = {
        issuer: fake.issuer,
        clientId: fake.clientId,
        clientSecret: new Secret(fake.clientSecret),
        publicOrigin: ENTRA_ORIGIN,
        ...(scope === undefined ? {} : { scope }),
      };
      const begun = await createOidcFlow(settings).begin();
      return new URL(begun.authorizationUrl).searchParams.get("scope");
    } finally {
      await fake.stop();
    }
  }

  it("given Entra's scope, exactly that scope", async () => {
    expect(await scopeAsked(ENTRA_SCOPE)).toBe(ENTRA_SCOPE);
  });

  it("given none, openid, as today", async () => {
    expect(await scopeAsked(undefined)).toBe("openid");
  });
});

function sessionKeys(r: EntraRig): string[] {
  return r.store.keys().filter((key) => key.startsWith(SESSION_KEY_PREFIX));
}

async function authOf(r: EntraRig, id: string): Promise<Record<string, unknown>> {
  const raw = await r.store.get(`${SESSION_KEY_PREFIX}${id}`);
  if (raw === null) throw new Error("the session is not in the store");
  return (JSON.parse(raw) as { auth: Record<string, unknown> }).auth;
}

describe("end to end against a mock Entra", () => {
  it("a person signs in and the Conduit is sent a token for the API", async () => {
    const r = await entraRig({ scope: ENTRA_SCOPE });
    const person = await signInWithEntra(r);
    expect(r.fake.authorisedScopes).toEqual([ENTRA_SCOPE]);
    const me = await request(r.app).get("/v1/me").set("Cookie", person.cookie);
    expect(r.conduit.calls.map((c) => c.audience)).toEqual([ENTRA_API_ID]);
    expect(me.status).toBe(200);
  });

  it("the refresh token is held on the server and nowhere else, and renews to the API's token again", async () => {
    const r = await entraRig({ scope: ENTRA_SCOPE, accessTokenSeconds: LIFE });
    const captured = captureOutput();
    const seen = [];
    let person;
    try {
      person = await signInWithEntra(r);
      seen.push(...person.responses);
      seen.push(await request(r.app).get("/v1/me").set("Cookie", person.cookie));
      // Near the access token's end: the next request renews it at Entra, from the server.
      r.advance(LIFE - 30);
      seen.push(await request(r.app).get("/v1/me").set("Cookie", person.cookie));
    } finally {
      captured.restore();
    }

    // Held: the session's record has Entra's refresh token (the first, or the one the renewal gave).
    const issued = r.fake.issued.map((i) => i.refreshToken).filter((t) => t !== "");
    expect(issued.length, "Entra issued a refresh token").toBeGreaterThan(0);
    const auth = await authOf(r, person.id);
    expect(issued).toContain(auth["refreshToken"]);

    // Renewed once, asking Entra for the same scope, and the Conduit was sent the API's token both times.
    expect(r.fake.refreshes).toEqual([{ scope: ENTRA_SCOPE, status: 200 }]);
    expect(r.conduit.calls.map((c) => [c.audience, c.status])).toEqual([
      [ENTRA_API_ID, 200],
      [ENTRA_API_ID, 200],
    ]);

    // Nowhere else: no cookie, header or page, and no log line, carries any token or the secret.
    for (const [i, res] of seen.entries()) {
      expectNoEntraSecret(r, everythingIn(res), `response ${i}`);
      for (const cookie of setCookies(res)) expect((cookie.split(";")[0] ?? "").length, "a cookie holds an identifier, not a token").toBeLessThan(200);
    }
    expectNoEntraSecret(r, [...r.log, captured.text()].join("\n"), "the log");
  });

  it.each(["AADSTS700082", "AADSTS50173"] as const)("Entra refusing to renew (%s) ends the session the ordinary way", async (code) => {
    const r = await entraRig({ scope: ENTRA_SCOPE, accessTokenSeconds: LIFE });
    const marker = `ENTRA-WORDS-${generateSecret().slice(0, 12)}`;
    const pagePerson = await signInWithEntra(r);
    const scriptPerson = await signInWithEntra(r);
    r.fake.refuseRefresh = code;
    r.fake.refusalDescription = marker;
    const callsBefore = r.conduit.calls.length;
    const captured = captureOutput();
    let page, script;
    try {
      r.advance(LIFE - 30);
      page = await request(r.app).get("/_test/echo?x=1").set("Cookie", pagePerson.cookie);
      script = await request(r.app).get("/v1/me").set("Cookie", scriptPerson.cookie);
    } finally {
      captured.restore();
    }

    // Entra was asked, and said no: this is the refusal, not a session that simply had nothing to renew with.
    expect(r.fake.refreshes.map((x) => x.status)).toEqual([400, 400]);
    // The ordinary answer: the ended-session page with a way to sign in again, and the forwarder's own words for a script.
    expect(page.status).toBe(401);
    expect(page.text).toContain('href="/session/sign-in?returnTo=%2F_test%2Fecho%3Fx%3D1"');
    expect(script.status).toBe(401);
    expect(script.body).toEqual({ detail: ENDED_WORDS });
    for (const res of [page, script]) {
      expect(setCookies(res).some((c) => /^osprey_pages=;/.test(c)), "the cookie is cleared").toBe(true);
      expect(everythingIn(res)).not.toContain(marker);
      expect(everythingIn(res)).not.toContain(code);
    }
    expect(sessionKeys(r), "no session is left").toEqual([]);
    expect(r.conduit.calls.length, "the Conduit was not called").toBe(callsBefore);
    expect([...r.log, captured.text()].join("\n")).not.toContain(marker);
  });

  describe("the record's two refusals", () => {
    async function callback(r: EntraRig): Promise<{ status: number }> {
      const started = await request(r.app).get("/session/sign-in");
      const back = new URL(r.fake.authorise(started.headers["location"] as string));
      const login = setCookies(started).find((c) => c.startsWith(`${LOGIN_COOKIE_NAME}=`))?.split(";")[0] ?? "";
      return request(r.app).get(`${back.pathname}${back.search}`).set("Cookie", login);
    }

    it("an ID token issued to another application is refused, and no session is made", async () => {
      const r = await entraRig({ scope: ENTRA_SCOPE });
      r.fake.idTokenAudience = "40000000-0000-4000-8000-0000000000e4";
      expect((await callback(r)).status).toBe(403);
      expect(sessionKeys(r)).toEqual([]);
    });

    it("a code redeemed with no secret is refused (AADSTS7000218), and no session is made", async () => {
      const r = await entraRig({ scope: ENTRA_SCOPE, heldSecret: "" });
      expect((await callback(r)).status).toBe(403);
      expect(sessionKeys(r)).toEqual([]);
    });
  });
});
