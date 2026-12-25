/**
 * 8.24 (D-117; ADR-148 Amendment 25): on Entra ID the page service signs in through the Glass's one app registration of
 * type **Web**, as a confidential client: the code is redeemed from the server with the registration's client secret.
 *
 * Against a mock Entra token endpoint (`/<tenant>/oauth2/v2.0/token`, its discovery at `/<tenant>/v2.0`), which refuses
 * what Entra refuses a Web registration (rule 15): a code redeemed with no client secret is `invalid_client`
 * (AADSTS7000218, "the request body must contain client_assertion or client_secret"), as is a wrong one. Synthetic values
 * only; the tenant and the application ids are made up here.
 *
 * Which test fails if it is broken (rule 12): "the code exchange sends the registration's secret" (no secret, or another
 * one, sent); "a wrong secret is a refusal, never a session".
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { afterEach, describe, expect, it } from "vitest";

import { Secret } from "../../server/config.js";
import { IdentityProviderRefused } from "../../areas/shell/server/identity.js";
import { createOidcFlow } from "../../areas/shell/server/oidc.js";

const TENANT = "10000000-0000-4000-8000-0000000000aa";
const CLIENT_ID = "20000000-0000-4000-8000-0000000000bb";
const ORIGIN = "https://pages.example.test";
const SECRET = "synthetic-web-registration-secret-0123456789abcdef";

interface Seen {
  basic?: string;
  formSecret?: string;
  formClient?: string;
}

const servers: { close: () => void }[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

async function mockEntra(expectedSecret: string): Promise<{ issuer: string; seen: Seen[]; nonces: Map<string, string> }> {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "entra-test-1", alg: "RS256", use: "sig" };
  const seen: Seen[] = [];
  const nonces = new Map<string, string>();
  let issuer = "";
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const json = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === `/${TENANT}/v2.0/.well-known/openid-configuration`) {
      json(200, {
        issuer,
        authorization_endpoint: `${issuer.replace("/v2.0", "")}/oauth2/v2.0/authorize`,
        token_endpoint: `${issuer.replace("/v2.0", "")}/oauth2/v2.0/token`,
        jwks_uri: `${issuer.replace("/v2.0", "")}/discovery/v2.0/keys`,
        response_types_supported: ["code"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_post", "private_key_jwt", "client_secret_basic"],
      });
      return;
    }
    if (url.pathname === `/${TENANT}/discovery/v2.0/keys`) {
      json(200, { keys: [jwk] });
      return;
    }
    if (url.pathname === `/${TENANT}/oauth2/v2.0/token` && req.method === "POST") {
      let raw = "";
      req.on("data", (chunk: Buffer) => (raw += chunk.toString("utf8")));
      req.on("end", () => {
        const form = new URLSearchParams(raw);
        const auth = req.headers.authorization;
        const basic = auth?.startsWith("Basic ") ? Buffer.from(auth.slice(6), "base64").toString("utf8") : undefined;
        const got: Seen = {
          ...(basic === undefined ? {} : { basic }),
          ...(form.get("client_secret") === null ? {} : { formSecret: form.get("client_secret") as string }),
          ...(form.get("client_id") === null ? {} : { formClient: form.get("client_id") as string }),
        };
        seen.push(got);
        const secret = basic !== undefined ? decodeURIComponent(basic.split(":").slice(1).join(":")) : got.formSecret;
        if (secret === undefined) {
          json(401, { error: "invalid_client", error_description: "AADSTS7000218: The request body must contain the following parameter: 'client_assertion' or 'client_secret'." });
          return;
        }
        if (secret !== expectedSecret) {
          json(401, { error: "invalid_client", error_description: "AADSTS7000215: Invalid client secret provided." });
          return;
        }
        const now = Math.floor(Date.now() / 1000);
        void new SignJWT({ nonce: nonces.get(form.get("code") ?? "") ?? "", oid: "30000000-0000-4000-8000-0000000000cc", name: "Synthetic Person" })
          .setProtectedHeader({ alg: "RS256", kid: "entra-test-1" })
          .setIssuer(issuer)
          .setAudience(CLIENT_ID)
          .setSubject("synthetic-pairwise-subject")
          .setIssuedAt(now)
          .setExpirationTime(now + 600)
          .sign(privateKey)
          .then((idToken) => json(200, { token_type: "Bearer", access_token: "synthetic-access-token", expires_in: 600, id_token: idToken }));
      });
      return;
    }
    json(404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}/${TENANT}/v2.0`;
  // The nonce of a code: the test hands the flow's own to the mock, as Entra's authorisation step would keep it.
  return { issuer, seen, nonces };
}

async function roundTrip(issuer: string, nonces: Map<string, string>, heldSecret: string): Promise<unknown> {
  const flow = createOidcFlow({ issuer, clientId: CLIENT_ID, clientSecret: new Secret(heldSecret), publicOrigin: ORIGIN });
  const begun = await flow.begin();
  nonces.set("synthetic-code", begun.pending.nonce);
  return flow.complete({ query: new URLSearchParams({ code: "synthetic-code", state: begun.pending.state }).toString() }, begun.pending);
}

describe("8.24: the Glass's one Web registration, a confidential client", () => {
  it("the code exchange sends the registration's secret", async () => {
    const { issuer, seen, nonces } = await mockEntra(SECRET);
    const session = (await roundTrip(issuer, nonces, SECRET)) as { subject: string };
    expect(session.subject).toBe("synthetic-pairwise-subject");
    expect(seen).toHaveLength(1);
    const sent = seen[0]?.basic !== undefined ? decodeURIComponent(seen[0].basic.split(":").slice(1).join(":")) : seen[0]?.formSecret;
    expect(sent).toBe(SECRET);
  });

  it("a wrong secret is a refusal, never a session", async () => {
    const { issuer, nonces } = await mockEntra(SECRET);
    await expect(roundTrip(issuer, nonces, `${SECRET}-not-this-one`)).rejects.toBeInstanceOf(IdentityProviderRefused);
  });
});
