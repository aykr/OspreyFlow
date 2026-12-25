/**
 * A fake Entra ID (Microsoft identity platform, v2.0 endpoints) for PL7e (ADR-163 step 7; ADR-148 Amendment 25; the adviser's 025):
 * the page service signing a person in through the Glass's one Web registration, a confidential client, on the cloud platform.
 *
 * It models what Entra **refuses** as well as what it grants (`CLAUDE.md` rule 15), each refusal in Entra's own shape
 * (`error`, an `AADSTS…` code in `error_description`, `error_codes`):
 * - a code redeemed with no client secret is `401 invalid_client` (AADSTS7000218); with another secret, `401 invalid_client`
 *   (AADSTS7000215);
 * - a code redeemed twice, or with another redirect address, or without its PKCE verifier, is `400 invalid_grant`;
 * - **no refresh token is issued unless the scope asked for `offline_access`;**
 * - **an access token is for the API (`aud` = the API's application id) only when the scope named `api://<API>/access_as_user`;**
 *   asked for `openid` alone, Entra issues a token for Microsoft Graph (`aud` 00000003-0000-0000-c000-000000000000), which the
 *   Conduit refuses;
 * - a refused renewal is `400 invalid_grant` with an AADSTS code (AADSTS700082: the refresh token has expired; AADSTS50173:
 *   revoked, the person signed out or their password changed), set by `refuseRefresh`;
 * - a refresh that names no `scope` is refused (`400 invalid_request`, AADSTS90014). **Not known** whether Entra refuses this
 *   or falls back to the scopes first granted: the fake takes the stricter answer, so the page service must send its scope
 *   when it renews. Turn it off with `refreshScopeOptional` only to show the difference.
 *
 * What Entra does **not** do, and so neither does this: back-channel logout (its discovery document names none, and nothing
 * is ever delivered), `refresh_expires_in` in a token answer, or a `sid` in the ID token without an optional claim.
 *
 * Synthetic values only: the tenant and the application ids are made up here. Not tried against a real tenant.
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { SignJWT, exportJWK, generateKeyPair } from "jose";

export const ENTRA_TENANT = "10000000-0000-4000-8000-0000000000e1";
/** The Glass's one Web registration (Amendment 25), which the page service signs in through. */
export const ENTRA_CLIENT_ID = "20000000-0000-4000-8000-0000000000e2";
/** The API's registration: the audience of a token the Conduit accepts. */
export const ENTRA_API_ID = "30000000-0000-4000-8000-0000000000e3";
export const ENTRA_API_SCOPE = `api://${ENTRA_API_ID}/access_as_user`;
/** Microsoft Graph's application id: the audience of a token asked for without the API's scope. */
export const GRAPH_AUDIENCE = "00000003-0000-0000-c000-000000000000";
/** The scope the cloud platform's chart renders for the page service (PL7e, the chart's part; the adviser's 025 item 2). */
export const ENTRA_SCOPE = `openid profile offline_access ${ENTRA_API_SCOPE}`;

const KID = "fake-entra-1";

export interface EntraIssued {
  /** The scope the token answer granted. */
  scope: string;
  accessToken: string;
  /** Empty when none was issued (no `offline_access`). */
  refreshToken: string;
  idToken: string;
  /** The access token's audience. */
  audience: string;
  /** Whether this was a renewal. */
  renewal: boolean;
}

export interface FakeEntraOptions {
  clientId?: string;
  clientSecret: string;
  redirectUri: string;
  /** Whole seconds an access token lives (Entra's are 60 to 90 minutes; short here so a test can reach a renewal). */
  accessTokenSeconds?: number;
}

export interface FakeEntra {
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Every token answer, in order. */
  issued: EntraIssued[];
  /** The scope of every authorisation request, in order. */
  authorisedScopes: string[];
  /** Every refresh grant: the scope it named (or null) and the status answered. */
  refreshes: { scope: string | null; status: number }[];
  /** Answer every refresh grant with `400 invalid_grant` and this AADSTS code. */
  refuseRefresh: "AADSTS700082" | "AADSTS50173" | undefined;
  /** Words put in a refusal's `error_description`, so that a test can look for them in what the service says. */
  refusalDescription: string | undefined;
  /** Bend the ID token's `aud` (a token issued to another application). */
  idTokenAudience: string | undefined;
  /** See the header: off, a refresh without `scope` is answered as the first grant's scopes. */
  refreshScopeOptional: boolean;
  /** The browser at the authorisation address: checks it as Entra does and returns the callback address. */
  authorise(authorisationUrl: string, options?: { username?: string }): string;
  advance(seconds: number): void;
  nowSeconds(): number;
  stop(): Promise<void>;
}

class AuthorisationRefused extends Error {}

function send(response: ServerResponse, status: number, body: unknown): void {
  const raw = JSON.stringify(body);
  response.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(raw) });
  response.end(raw);
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function credentials(request: IncomingMessage, form: URLSearchParams): { id: string | null; secret: string | null } {
  const header = request.headers.authorization;
  if (typeof header === "string" && header.toLowerCase().startsWith("basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const at = decoded.indexOf(":");
    if (at > 0) {
      return {
        id: decodeURIComponent(decoded.slice(0, at).replace(/\+/g, " ")),
        secret: decodeURIComponent(decoded.slice(at + 1).replace(/\+/g, " ")),
      };
    }
  }
  return { id: form.get("client_id"), secret: form.get("client_secret") };
}

interface Code {
  username: string;
  scope: string;
  nonce: string | null;
  challenge: string;
  redirectUri: string;
  expiresAt: number;
  used: boolean;
}

export async function startFakeEntra(options: FakeEntraOptions): Promise<FakeEntra> {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: KID, alg: "RS256", use: "sig" };
  const clientId = options.clientId ?? ENTRA_CLIENT_ID;
  const accessSeconds = options.accessTokenSeconds ?? 3600;
  const codes = new Map<string, Code>();
  /** Refresh tokens: whose, with which scope, until when. Entra does not revoke an old one at renewal. */
  const refreshTokens = new Map<string, { username: string; scope: string; expiresAt: number }>();
  let offsetMs = 0;
  const nowSeconds = (): number => Math.floor((Date.now() + offsetMs) / 1000);
  let origin = "";
  const base = `/${ENTRA_TENANT}`;

  const refuse = (response: ServerResponse, status: number, error: string, code: string, words: string): void => {
    const said = fake.refusalDescription === undefined ? words : `${words} ${fake.refusalDescription}`;
    send(response, status, {
      error,
      error_description: `${code}: ${said} Trace ID: 00000000-0000-0000-0000-000000000000`,
      error_codes: [Number(code.slice(6))],
    });
  };

  async function answer(username: string, scope: string, nonce: string | null, renewal: boolean): Promise<Record<string, unknown>> {
    const words = scope.split(" ");
    const now = nowSeconds();
    const forApi = words.includes(ENTRA_API_SCOPE);
    const audience = forApi ? ENTRA_API_ID : GRAPH_AUDIENCE;
    const oid = createHash("sha256").update(username).digest("hex").slice(0, 32);
    const accessToken = await new SignJWT({
      aud: audience,
      iss: `${origin}${base}/v2.0`,
      tid: ENTRA_TENANT,
      oid,
      azp: clientId,
      scp: forApi ? "access_as_user" : "openid profile User.Read",
      ver: "2.0",
      jti: randomBytes(12).toString("hex"),
    })
      .setProtectedHeader({ alg: "RS256", kid: KID, typ: "JWT" })
      .setIssuedAt(now)
      .setExpirationTime(now + accessSeconds)
      .sign(privateKey);
    let refreshToken = "";
    if (words.includes("offline_access")) {
      // Entra's refresh tokens are opaque to the client, not JWTs.
      refreshToken = `0.AAAA${randomBytes(48).toString("base64url")}`;
      refreshTokens.set(refreshToken, { username, scope, expiresAt: now + 90 * 24 * 3600 });
    }
    const idToken = await new SignJWT({
      aud: fake.idTokenAudience ?? clientId,
      iss: `${origin}${base}/v2.0`,
      tid: ENTRA_TENANT,
      oid,
      sub: `pairwise-${oid.slice(0, 16)}`,
      name: `Synthetic ${username}`,
      preferred_username: `${username}@example.test`,
      ver: "2.0",
      ...(nonce === null ? {} : { nonce }),
    })
      .setProtectedHeader({ alg: "RS256", kid: KID, typ: "JWT" })
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);
    const granted = words.filter((w) => w !== "offline_access" || refreshToken !== "").join(" ");
    fake.issued.push({ scope: granted, accessToken, refreshToken, idToken, audience, renewal });
    return {
      token_type: "Bearer",
      scope: granted,
      expires_in: accessSeconds,
      ext_expires_in: accessSeconds,
      access_token: accessToken,
      ...(refreshToken === "" ? {} : { refresh_token: refreshToken }),
      id_token: idToken,
    };
  }

  async function token(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const form = new URLSearchParams(await readBody(request));
    const { id, secret } = credentials(request, form);
    if (id !== clientId) {
      refuse(response, 400, "unauthorized_client", "AADSTS700016", "Application was not found in the directory.");
      return;
    }
    if (secret === null || secret === "") {
      refuse(response, 401, "invalid_client", "AADSTS7000218", "The request body must contain the following parameter: 'client_assertion' or 'client_secret'.");
      return;
    }
    if (secret !== fake.clientSecret) {
      refuse(response, 401, "invalid_client", "AADSTS7000215", "Invalid client secret provided.");
      return;
    }
    const grant = form.get("grant_type");
    if (grant === "refresh_token") {
      const scope = form.get("scope");
      if (fake.refuseRefresh !== undefined) {
        fake.refreshes.push({ scope, status: 400 });
        const words =
          fake.refuseRefresh === "AADSTS700082"
            ? "The refresh token has expired due to inactivity."
            : "The provided grant has expired due to it being revoked, a fresh auth token is needed.";
        refuse(response, 400, "invalid_grant", fake.refuseRefresh, words);
        return;
      }
      const held = refreshTokens.get(form.get("refresh_token") ?? "");
      if (!held || held.expiresAt <= nowSeconds()) {
        fake.refreshes.push({ scope, status: 400 });
        refuse(response, 400, "invalid_grant", "AADSTS9002313", "Invalid request. Request is malformed or invalid.");
        return;
      }
      if ((scope === null || scope === "") && !fake.refreshScopeOptional) {
        fake.refreshes.push({ scope, status: 400 });
        refuse(response, 400, "invalid_request", "AADSTS90014", "The required field 'scope' is missing from the credential.");
        return;
      }
      fake.refreshes.push({ scope, status: 200 });
      send(response, 200, await answer(held.username, scope === null || scope === "" ? held.scope : scope, null, true));
      return;
    }
    if (grant !== "authorization_code") {
      refuse(response, 400, "unsupported_grant_type", "AADSTS70003", "The app requested an unsupported grant type.");
      return;
    }
    const code = codes.get(form.get("code") ?? "");
    if (!code || code.expiresAt <= nowSeconds()) {
      refuse(response, 400, "invalid_grant", "AADSTS70008", "The provided authorization code or refresh token has expired due to inactivity.");
      return;
    }
    if (code.used) {
      refuse(response, 400, "invalid_grant", "AADSTS54005", "OAuth2 Authorization code was already redeemed.");
      return;
    }
    code.used = true;
    if (form.get("redirect_uri") !== code.redirectUri) {
      refuse(response, 400, "invalid_grant", "AADSTS50148", "The redirect_uri does not match the one in the authorization request.");
      return;
    }
    const verifier = form.get("code_verifier") ?? "";
    if (createHash("sha256").update(verifier).digest("base64url") !== code.challenge) {
      refuse(response, 400, "invalid_grant", "AADSTS501481", "The Code_Verifier does not match the code_challenge supplied in the authorization request.");
      return;
    }
    send(response, 200, await answer(code.username, code.scope, code.nonce, false));
  }

  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    if (request.method === "GET" && path === `${base}/v2.0/.well-known/openid-configuration`) {
      send(response, 200, {
        issuer: `${origin}${base}/v2.0`,
        authorization_endpoint: `${origin}${base}/oauth2/v2.0/authorize`,
        token_endpoint: `${origin}${base}/oauth2/v2.0/token`,
        jwks_uri: `${origin}${base}/discovery/v2.0/keys`,
        end_session_endpoint: `${origin}${base}/oauth2/v2.0/logout`,
        response_types_supported: ["code", "id_token", "code id_token", "id_token token"],
        response_modes_supported: ["query", "fragment", "form_post"],
        subject_types_supported: ["pairwise"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_post", "private_key_jwt", "client_secret_basic"],
        scopes_supported: ["openid", "profile", "email", "offline_access"],
        frontchannel_logout_supported: true,
        http_logout_supported: true,
        request_uri_parameter_supported: false,
        tenant_region_scope: "EU",
      });
      return;
    }
    if (request.method === "GET" && path === `${base}/discovery/v2.0/keys`) {
      send(response, 200, { keys: [jwk] });
      return;
    }
    if (request.method === "POST" && path === `${base}/oauth2/v2.0/token`) {
      void token(request, response).catch(() => send(response, 500, { error: "server_error" }));
      return;
    }
    send(response, 404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const fake: FakeEntra = {
    issuer: `${origin}${base}/v2.0`,
    clientId,
    clientSecret: options.clientSecret,
    issued: [],
    authorisedScopes: [],
    refreshes: [],
    refuseRefresh: undefined,
    refusalDescription: undefined,
    idTokenAudience: undefined,
    refreshScopeOptional: false,
    authorise(authorisationUrl, given = {}) {
      const url = new URL(authorisationUrl);
      if (url.origin + url.pathname !== `${origin}${base}/oauth2/v2.0/authorize`) throw new AuthorisationRefused("not the authorisation address");
      const query = url.searchParams;
      const scope = query.get("scope") ?? "";
      fake.authorisedScopes.push(scope);
      if (query.get("client_id") !== clientId) throw new AuthorisationRefused("AADSTS700016: application not found");
      if (query.get("redirect_uri") !== options.redirectUri) throw new AuthorisationRefused("AADSTS50011: redirect URI mismatch");
      if (query.get("response_type") !== "code") throw new AuthorisationRefused("AADSTS700054: response_type not enabled");
      if (query.get("code_challenge_method") !== "S256" || !query.get("code_challenge")) throw new AuthorisationRefused("PKCE S256 required");
      if (scope === "") throw new AuthorisationRefused("AADSTS900144: scope required");
      const code = `1.AAAA${randomBytes(32).toString("base64url")}`;
      codes.set(code, {
        username: given.username ?? "alex",
        scope,
        nonce: query.get("nonce"),
        challenge: query.get("code_challenge") as string,
        redirectUri: options.redirectUri,
        expiresAt: nowSeconds() + 600,
        used: false,
      });
      const back = new URLSearchParams({ code, state: query.get("state") ?? "", session_state: randomBytes(8).toString("hex") });
      return `${options.redirectUri}?${back.toString()}`;
    },
    advance(seconds) {
      offsetMs += seconds * 1000;
    },
    nowSeconds,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  return fake;
}
