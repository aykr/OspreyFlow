/**
 * A real loopback OAuth 2.0 authorisation server that issues **no ID token**, for the page service's access-token sign-in tests
 * (0.7.6). The sibling of `fakeKeycloak.ts`, with the same discipline (`CLAUDE.md` rule 15): it refuses what a real
 * authorisation server refuses, so that a test passing against it says something about the code and not about our hopes. It
 *
 * - serves RFC 8414 metadata at `/.well-known/oauth-authorization-server` (and its path-inserted form) and **no** OpenID
 *   Connect discovery document (`/.well-known/openid-configuration` answers 404), and its signing keys at `/jwks`;
 * - refuses an unknown client, an inexact `redirect_uri` (at the authorisation address and again at the token address), a
 *   challenge that is not S256, a missing or wrong PKCE verifier;
 * - authenticates the client at the token address before it looks at the code (a wrong or missing secret: `401
 *   invalid_client`), so a wrong secret does not burn the code;
 * - issues codes that are single use even when the first try was wrong, and that expire;
 * - answers the code with `{access_token, token_type, expires_in, scope}`: no `id_token`, no `refresh_token`. The access token
 *   is an RS256 JWT carrying the client claim, the user-id claim, a display-name claim and a roles claim, whose names are the
 *   provider's to choose (here `client_id`, `user_name`, `name`, `authorities`), signed with keys made when the test runs.
 *
 * A test bends one thing of the next access token at a time (`plant`): a claim changed or removed, the algorithm (`none`,
 * `HS256`), another key. Nothing here is a real secret.
 */
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash, randomBytes } from "node:crypto";

import { SignJWT, exportJWK, generateKeyPair } from "jose";
import type { CryptoKey, JWK } from "jose";

const KID = "fake-oauth-key-1";
/** The provider's path: the issuer is `http://127.0.0.1:<port>/oauth`. */
const BASE = "/oauth";

export class OAuthAuthorisationRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OAuthAuthorisationRefused";
  }
}

export interface SyntheticUser {
  userId: string;
  displayName?: string;
  roles: string[] | string;
}

/** What the next access token is bent by: claims (a `null` removes one) and how it is signed. */
export interface AccessTokenPlant {
  claims?: Record<string, unknown>;
  signedWith?: "provider" | "other" | "hmac" | "none";
}

export interface FakeOAuthProviderOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  users: SyntheticUser[];
  /** Whole seconds a code lives, by the fake's own clock. */
  codeTtlSeconds?: number;
  /** Whole seconds an access token lives (`expires_in`, and its `exp`). */
  accessTokenSeconds?: number;
  /** The provider sends an ID token after all (a test that the service ignores it). */
  sendIdToken?: boolean;
  /** The metadata names no key set (a provider whose keys must be configured by hand). */
  metadataWithoutJwks?: boolean;
}

export interface IssuedAccessToken {
  accessToken: string;
  userId: string;
}

export interface FakeOAuthProvider {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  /** Bends the next access token, and only that one. */
  plant: AccessTokenPlant | undefined;
  /** Every access token issued, oldest first. */
  issued: IssuedAccessToken[];
  /** Every token request, in order, with its status and OAuth error. */
  tokenRequests: { status: number; error?: string }[];
  /** Times the metadata documents were asked, by path. */
  metadataCalls: string[];
  jwksCalls: number;
  /** What the browser does once the person has picked who they are: checks the address and returns the callback address. */
  authorise(authorisationUrl: string, options?: { userId?: string }): string;
  /** An access token as the provider signs it, for a user, bent by `plant`. */
  accessTokenFor(userId: string, plant?: AccessTokenPlant): Promise<string>;
  advance(seconds: number): void;
  nowSeconds(): number;
  stop(): Promise<void>;
}

interface Keys {
  signing: CryptoKey;
  other: CryptoKey;
  jwk: JWK;
}

let keys: Promise<Keys> | undefined;

function theKeys(): Promise<Keys> {
  keys ??= (async () => {
    const signing = await generateKeyPair("RS256", { modulusLength: 2048 });
    const other = await generateKeyPair("RS256", { modulusLength: 2048 });
    const jwk = { ...(await exportJWK(signing.publicKey)), kid: KID, use: "sig", alg: "RS256" };
    return { signing: signing.privateKey, other: other.privateKey, jwk };
  })();
  return keys;
}

function s256(verifier: string): string {
  // Written out here, not imported from the code under test, so a wrong challenge there is not masked by the same one here.
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    request.on("error", reject);
  });
}

function send(response: ServerResponse, status: number, body: unknown): void {
  const raw = JSON.stringify(body);
  response.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(raw), "Cache-Control": "no-store" });
  response.end(raw);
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
  redirectUri: string;
  challenge: string;
  scope: string;
  userId: string;
  issuedAt: number;
  used: boolean;
}

export async function startFakeOAuthProvider(options: FakeOAuthProviderOptions): Promise<FakeOAuthProvider> {
  const { signing, other, jwk } = await theKeys();
  const codes = new Map<string, Code>();
  const users = new Map(options.users.map((user) => [user.userId, user]));
  const codeTtlMs = (options.codeTtlSeconds ?? 60) * 1000;
  const accessSeconds = options.accessTokenSeconds ?? 300;
  let offsetMs = 0;
  const fakeNow = (): number => Date.now() + offsetMs;
  const nowSeconds = (): number => Math.floor(fakeNow() / 1000);

  const fake: FakeOAuthProvider = {
    issuer: "",
    authorizationEndpoint: "",
    tokenEndpoint: "",
    jwksUri: "",
    plant: undefined,
    issued: [],
    tokenRequests: [],
    metadataCalls: [],
    jwksCalls: 0,
    authorise(authorisationUrl, authoriseOptions = {}) {
      const url = new URL(authorisationUrl);
      if (`${url.origin}${url.pathname}` !== fake.authorizationEndpoint) throw new OAuthAuthorisationRefused(`not the authorisation address: ${url.pathname}`);
      const query = url.searchParams;
      if (query.get("client_id") !== options.clientId) throw new OAuthAuthorisationRefused("unknown client");
      if (query.get("redirect_uri") !== options.redirectUri) throw new OAuthAuthorisationRefused("invalid redirect_uri");
      if (query.get("response_type") !== "code") throw new OAuthAuthorisationRefused("response_type");
      if (query.get("code_challenge_method") !== "S256" || !query.get("code_challenge")) throw new OAuthAuthorisationRefused("PKCE S256 required");
      const state = query.get("state");
      if (!state) throw new OAuthAuthorisationRefused("state required");
      const userId = authoriseOptions.userId ?? options.users[0]?.userId ?? "";
      if (!users.has(userId)) throw new OAuthAuthorisationRefused("no such user");
      const code = randomBytes(18).toString("base64url");
      codes.set(code, {
        redirectUri: options.redirectUri,
        challenge: query.get("code_challenge") as string,
        scope: query.get("scope") ?? "",
        userId,
        issuedAt: fakeNow(),
        used: false,
      });
      return `${options.redirectUri}?${new URLSearchParams({ code, state }).toString()}`;
    },
    async accessTokenFor(userId, plant = {}) {
      const user = users.get(userId);
      if (!user) throw new Error("no such user");
      const now = nowSeconds();
      const claims: Record<string, unknown> = {
        iss: fake.issuer,
        iat: now,
        exp: now + accessSeconds,
        jti: randomBytes(12).toString("hex"),
        client_id: options.clientId,
        user_name: user.userId,
        ...(user.displayName === undefined ? {} : { name: user.displayName }),
        authorities: user.roles,
        scope: "read",
        ...plant.claims,
      };
      for (const [key, value] of Object.entries(claims)) if (value === null) delete claims[key];
      const signedWith = plant.signedWith ?? "provider";
      if (signedWith === "none") {
        const part = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
        return `${part({ alg: "none", typ: "JWT" })}.${part(claims)}.`;
      }
      if (signedWith === "hmac") {
        return new SignJWT(claims)
          .setProtectedHeader({ alg: "HS256", kid: KID, typ: "JWT" })
          .sign(new TextEncoder().encode(randomBytes(32).toString("hex")));
      }
      return new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: KID, typ: "JWT" }).sign(signedWith === "other" ? other : signing);
    },
    advance(seconds) {
      offsetMs += seconds * 1000;
    },
    nowSeconds,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };

  async function token(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const form = new URLSearchParams(await readBody(request));
    const refuse = (status: number, error: string, description: string): void => {
      fake.tokenRequests.push({ status, error });
      send(response, status, { error, error_description: description });
    };
    const { id, secret } = credentials(request, form);
    if (id !== options.clientId || secret === null || secret !== options.clientSecret) {
      refuse(401, "invalid_client", "Bad client credentials");
      return;
    }
    if (form.get("grant_type") !== "authorization_code") {
      // No refresh grant: this provider issues no refresh token.
      refuse(400, "unsupported_grant_type", "Unsupported grant type");
      return;
    }
    const code = codes.get(form.get("code") ?? "");
    if (!code || code.used) {
      refuse(400, "invalid_grant", "Invalid authorization code");
      return;
    }
    code.used = true; // single use, even when the rest is wrong or the code has expired
    if (fakeNow() - code.issuedAt > codeTtlMs) {
      refuse(400, "invalid_grant", "Invalid authorization code");
      return;
    }
    if (form.get("redirect_uri") !== code.redirectUri) {
      refuse(400, "invalid_grant", "Redirect URI mismatch");
      return;
    }
    const verifier = form.get("code_verifier") ?? "";
    if (verifier === "" || s256(verifier) !== code.challenge) {
      refuse(400, "invalid_grant", "PKCE verification failed");
      return;
    }
    const plant = fake.plant;
    fake.plant = undefined;
    const accessToken = await fake.accessTokenFor(code.userId, plant);
    fake.issued.push({ accessToken, userId: code.userId });
    fake.tokenRequests.push({ status: 200 });
    const body: Record<string, unknown> = { access_token: accessToken, token_type: "bearer", expires_in: accessSeconds, scope: code.scope };
    if (options.sendIdToken === true) {
      // An ID token the service must not rely on: no nonce (none was asked for), and claims that are not the access token's.
      body["id_token"] = await new SignJWT({ iss: fake.issuer, aud: options.clientId, sub: "from-the-id-token", iat: nowSeconds(), exp: nowSeconds() + 300 })
        .setProtectedHeader({ alg: "RS256", kid: KID, typ: "JWT" })
        .sign(signing);
    }
    send(response, 200, body);
  }

  const server: Server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    void (async () => {
      if (request.method === "GET" && (path === `/.well-known/oauth-authorization-server${BASE}` || path === `${BASE}/.well-known/oauth-authorization-server`)) {
        fake.metadataCalls.push(path);
        send(response, 200, {
          issuer: fake.issuer,
          authorization_endpoint: fake.authorizationEndpoint,
          token_endpoint: fake.tokenEndpoint,
          ...(options.metadataWithoutJwks === true ? {} : { jwks_uri: fake.jwksUri }),
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
        });
      } else if (request.method === "GET" && path === `${BASE}/jwks`) {
        fake.jwksCalls += 1;
        send(response, 200, { keys: [jwk] });
      } else if (request.method === "POST" && path === `${BASE}/token`) {
        await token(request, response);
      } else {
        if (path.includes("openid-configuration")) fake.metadataCalls.push(path);
        send(response, 404, { error: "not_found" });
      }
    })().catch(() => {
      if (!response.headersSent) send(response, 500, { error: "server_error" });
      else response.destroy();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  fake.issuer = `${origin}${BASE}`;
  fake.authorizationEndpoint = `${origin}${BASE}/authorize`;
  fake.tokenEndpoint = `${origin}${BASE}/token`;
  fake.jwksUri = `${origin}${BASE}/jwks`;
  return fake;
}
