/**
 * ADR-163 step 0, the pages' half of the line: how the frame answers every page path in every sign-in state, recorded on the head
 * before the shell's steps move anything, and held byte for byte after (steps 1 to 3 prove "nothing about signing in changed" by it;
 * step 4 leaves it unchanged; step 7 too). The proxy's half is `tests/harness/test_caddyfile_line.py` of the build tree.
 *
 * **What is asked** (125 asks, keyed `"METHOD /path"`): GET of `/` (the service's own route), of every path of the GOV.UK tree's route
 * list (`servedRoutes`: `routes.yaml` and `routes.d/`; 76) and of `/session/sign-in`, with no query; then each other method a GOV.UK page
 * of the page list takes (47 POSTs), on its path, as a form holding the session's own anti-forgery token when the state still has a
 * session and nothing otherwise (so signed out it meets the anti-forgery check, which answers before the sign-in gate can). A page
 * method of the page list the line does not ask is refused by LN3, so none is left out unseen. (`/studio/step-guide` is a POST-only
 * page, so its GET is the 404 of a path nothing serves, in every state.)
 *
 * **The states.** Each in an app of its own: the real app factory (`createApp`), the real page list (`ALL_PAGES`), the GOV.UK tree, the
 * in-memory store that refuses what Valkey refuses, and the real code flow (`createOidcFlow`) against `fakeKeycloak.ts`, which refuses
 * what Keycloak refuses (rule 15: a wrong client secret, an ended provider session, a refresh token used twice, a forged logout token):
 *  - `signed-out`: no cookie at all;
 *  - `role:<id>` for each built-in role of the role table (`roleTable.json`: Analyst, Data Engineer, Administrator, Reports Viewer,
 *    Rule author) and `role:super` (the Super user preset, its three roles' rights together), signed in through the round trip;
 *  - `idle-limit`: signed in, then an idle hour and one second with nothing asked;
 *  - `absolute-limit`: signed in and active every 25 minutes (each a renewal at the provider, each checked alive) until past the
 *    eight-hour limit. The store's key never outlives the limit (`sessionPolicy.ts`'s TTL), so this answers as `idle-limit` does: a
 *    cookie whose session is gone. Recorded as it is, not made distinct;
 *  - `renewal-refused`: signed in, the provider's session ended behind the service's back (its logout token never delivered), and
 *    the access token past its end, so the next request's renewal is refused by the provider (`invalid_grant`);
 *  - `signed-out-locally`: signed in, then Sign out (the form post, with its anti-forgery token); the old cookie sent again, with the
 *    signed-out mark the sign-out set, as the browser holds both;
 *  - `back-channel-logout`: signed in, the provider's session ended and its logout token delivered to the back channel (200); the old
 *    cookie sent again;
 *  - `access-token-type`: `OSPREY_PAGES_SIGN_IN=access_token` against `fakeOAuthProvider.ts` (an OAuth server issuing no ID token),
 *    its settings read through `loadConfig` as a deployment's are, signed in as its synthetic person with the required role.
 * Each ask in a state is asked as if first: the session record as the state left it is put back in the store before each request
 * (so a session one request ends is there again for the next, and the order of the asks cannot change an answer).
 *
 * **The Conduit** is a stand-in on a free port that refuses what the real one refuses: a bearer the provider did not issue, or one past
 * its end by the provider's clock, is 401; each route `services/api/app.py` gates on a right the person's role does not hold is 403
 * `right_required` (read from the Conduit's own source by `viewerWorld.ts`'s `rightGates`, as the Reports viewer's sweep reads it); a
 * right asked as a split whole is held when all its parts are. It answers `GET /v1/me` and `GET /v1/me/rights` with the role's own,
 * and anything else with 404 `Not Found`: a deployment holding nothing the person may see. So the line records the frame and what
 * the pages do with a person's rights and an empty deployment, not any page's content; the access-token type is answered with the
 * Analyst's rights (what such a provider's role maps to is the Conduit's, and is not modelled here).
 *
 * **What is recorded** for each answer: the status; the `Location`; each `Set-Cookie`, attributes in the order sent; and every header
 * but the transport's own (`date`, `content-length`, `connection`, `keep-alive`, `transfer-encoding`), which are kept once each as a
 * set named by its hash and referred to by that name. The body is not recorded.
 *
 * **Normalised**, because each differs per run and says nothing of the frame:
 *  - the CSP nonce (`'nonce-…'`: fresh for each response) is `'nonce-<nonce>'`;
 *  - the session cookie's value (a random identifier and its signature) is `<same-session>` when it is the identifier the request
 *    sent, `<new-session>` when it is another (so a regeneration still shows), and empty when cleared; any other cookie's value
 *    is `<value>` unless it is empty or `1` (the signed-out mark), which are kept;
 *  - a cookie's `Expires` (from the wall clock) is `<expires>`, unless it is the epoch (a cleared cookie), which is kept;
 *  - in a `Location`, the fake provider's origin (a free port) is `<provider>`, and `state`, `nonce`, `code_challenge`, `r` and
 *    `id_token_hint` (random, or a token) are `<state>` and so on; `returnTo` is kept.
 *
 * **Size.** The full cross product, nothing cut: 125 asks in 13 states, 1,625 answers (plus the states' own sign-ins and the absolute
 * state's 19 touches). Measured on the head (72afbe43f, Linux, `nice -n 15`): LN1 about 5 seconds, the whole file about 10. Were it
 * ever too slow, the cut to propose is every path signed out and as one role, and a representative set for the rest; it is not made.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - anything of the frame changed (a status, a redirect, a cookie or its attributes, a header) on any path in any state    -> LN1
 *  - the comparison itself unable to see it (rule 15), each shown red by a plant of the real mistake's shape:
 *      a page registered without sign-in (its handler mounted on the router directly, as a hand-wired route would be)        -> LN2a
 *      the session cookie without `Secure` (the session middleware given `secure: false`, as the cookie options would)       -> LN2b
 *      a CSP directive dropped (`frame-ancestors` left out of the directives helmet is given, as `headers.ts`'s list would)  -> LN2c
 *  - a page method of the tree the line does not ask                                                                         -> LN3
 *
 * Set `OSPREY_WRITE_SIGN_IN_LINE=1` to write the record again: only ever on the head before a step moves anything.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Express } from "express";
import type { Response } from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { createApp as CreateApp } from "../../server/app.js";
import type { loadConfig as LoadConfig } from "../../server/config.js";
import { Secret } from "../../server/config.js";
import type { createOidcFlow as CreateOidcFlow } from "../../areas/shell/server/oidc.js";
import type { PageModule } from "../../server/pages.js";
import { servedRoutes } from "../../server/places.js";
import { ABSOLUTE_SECONDS, COOKIE_NAME, IDLE_SECONDS } from "../../areas/shell/server/sessionPolicy.js";
import { MemorySessionStore, SESSION_KEY_PREFIX } from "../../areas/shell/server/sessionStore.js";
import { accessTokenEnv, AT_CLIENT_ID, AT_REDIRECT_URI, attemptSignIn, USERS } from "../support/accessTokenRig.js";
import { testClock } from "../support/clock.js";
import type { TestClock } from "../support/clock.js";
import { startFakeKeycloak } from "../support/fakeKeycloak.js";
import type { FakeKeycloak } from "../support/fakeKeycloak.js";
import { startFakeOAuthProvider } from "../support/fakeOAuthProvider.js";
import type { FakeOAuthProvider } from "../support/fakeOAuthProvider.js";
import { TEST_SESSION_SECRET, request, setCookies, unsigned } from "../support/http.js";
import { noSessionEvents } from "../support/noSessionEvents.js";
import { CLIENT_ID, ORIGIN, REDIRECT_URI, signInAs } from "../support/providerRig.js";
import { generateSecret } from "../support/secret.js";
import { APP_PY, rightGates } from "../govuk/viewerWorld.js";
import TABLE from "../../../../packages/glass-shared/src/admin/roleTable.json" with { type: "json" };
import split from "../../../../packages/glass-shared/src/admin/splitRights.json" with { type: "json" };

vi.setConfig({ testTimeout: 600_000 });

const HERE = dirname(fileURLToPath(import.meta.url));
const RECORD = join(HERE, "sign-in-line.record.json");
const TREE_GOVUK = join(HERE, "..", "..", "tree-govuk");
const WRITE = process.env["OSPREY_WRITE_SIGN_IN_LINE"] === "1";

/** The modules a world is made of: the head's, or a plant's fresh copies of them (`vi.doMock`). */
interface Modules {
  createApp: typeof CreateApp;
  ALL_PAGES: readonly PageModule[];
  createOidcFlow: typeof CreateOidcFlow;
  loadConfig: typeof LoadConfig;
}

async function headModules(): Promise<Modules> {
  const [{ createApp }, { ALL_PAGES }, { createOidcFlow }, { loadConfig }] = await Promise.all([
    import("../../server/app.js"),
    import("../../server/allPages.js"),
    import("../../areas/shell/server/oidc.js"),
    import("../../server/config.js"),
  ]);
  return { createApp, ALL_PAGES, createOidcFlow, loadConfig };
}

// ---------------------------------------------------------------------------------------------------------------- the paths

const PATHS: readonly string[] = ["/", ...[...servedRoutes(TREE_GOVUK)].sort(), "/session/sign-in"];

/** The GOV.UK tree's pages (`ALL_PAGES`, as `createApp` serves them on that tree). */
const govukPages = (pages: readonly PageModule[]): readonly PageModule[] => pages.filter((p) => (p.trees ?? ["govuk"]).includes("govuk"));

/** What the line asks: GET of every path, then each other method a page of the tree takes, on its path, in the page list's order. */
const ASKS: readonly string[] = [
  ...PATHS.map((path) => `GET ${path}`),
  ...[...new Set(govukPages((await import("../../server/allPages.js")).ALL_PAGES).flatMap((p) => p.methods.filter((m) => m !== "GET").map((m) => `${m} ${p.path}`)))],
];

// ---------------------------------------------------------------------------------------------------------------- the roles

const SPLIT_PARTS: Readonly<Record<string, readonly string[]>> = split.parts;
const ROLE_RIGHTS: Readonly<Record<string, readonly string[]>> = (() => {
  const byRole: Record<string, string[]> = Object.fromEntries(TABLE.roles.map((r) => [r.id, Object.keys(r.rights).sort()]));
  byRole["super"] = [...new Set(TABLE.super_user.flatMap((role) => byRole[role] ?? []))].sort();
  return byRole;
})();
const ROLES: readonly string[] = [...TABLE.roles.map((r) => r.id), "super"];
const GATES = rightGates(readFileSync(APP_PY, "utf8"));

// ---------------------------------------------------------------------------------------------------------------- the Conduit

interface Conduit {
  url: string;
  stop(): Promise<void>;
}

/** The stand-in Conduit (the header has what it refuses and why). `whoIs` names the role a bearer is, or none for a bearer it refuses. */
async function roleConduit(whoIs: (bearer: string) => string | undefined): Promise<Conduit> {
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://conduit");
    const send = (status: number, body?: unknown): void => {
      res.writeHead(status, body === undefined ? {} : { "content-type": "application/json" });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    req.resume();
    req.on("end", () => {
      const header = req.headers.authorization;
      const role = typeof header === "string" && header.startsWith("Bearer ") ? whoIs(header.slice(7)) : undefined;
      if (role === undefined) return send(401, { detail: "Not authenticated" });
      const asked = `${req.method} ${url.pathname}`;
      if (asked === "POST /v1/session-events") return send(202);
      const rights = new Set(ROLE_RIGHTS[role] ?? []);
      const holds = (right: string): boolean => rights.has(right) || (SPLIT_PARTS[right]?.every((part) => rights.has(part)) ?? false);
      if (asked === "GET /v1/me/rights") return send(200, { rights: [...rights] });
      if (asked === "GET /v1/me") {
        return send(200, { id: `sub-${role}`, clearance: "OFFICIAL", org_unit: "unit-line", org_units: ["unit-line"], roles: [role], receivable_handling_codes: [] });
      }
      const gate = GATES.find((g) => g.method === req.method && g.path.test(url.pathname));
      const wanting = gate?.rights.find((r) => !holds(r));
      if (wanting !== undefined) return send(403, { detail: { error: "right_required", right: wanting } });
      send(404, { detail: "Not Found" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** The payload's `exp`, unverified: the stand-in refuses a token past its end by the provider's clock, as the Conduit does. */
function expOf(token: string): number | undefined {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] as string, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp : undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------------------------------------------- the worlds

interface World {
  app: Express;
  store: MemorySessionStore;
  /** The provider's origin, a free port: written `<provider>` in the line. */
  providerOrigin: string;
  stop(): Promise<void>;
}

interface KeycloakWorld extends World {
  fake: FakeKeycloak;
  clock: TestClock;
  advance(seconds: number): void;
}

interface Plants {
  /** Replaces the page list's pages and adds routes beside them (LN2a). */
  pages?: (pages: readonly PageModule[]) => readonly PageModule[];
  extraRoutes?: Parameters<typeof CreateApp>[0]["extraRoutes"];
}

const FORWARD = { bodyMaxBytes: 1_000_000, uploadMaxBytes: 10_000_000, upstreamTimeoutSeconds: 10 };

async function keycloakWorld(mods: Modules, plants: Plants = {}): Promise<KeycloakWorld> {
  const clientSecret = generateSecret();
  const fake = await startFakeKeycloak({ clientId: CLIENT_ID, clientSecret, redirectUri: REDIRECT_URI, users: [...ROLES] });
  const conduit = await roleConduit((bearer) => {
    const issued = fake.issued.find((i) => i.accessToken === bearer);
    const exp = expOf(bearer);
    if (issued === undefined || exp === undefined || exp <= fake.nowSeconds()) return undefined;
    return fake.sessions.get(issued.sid)?.username;
  });
  const clock = testClock(Date.now());
  const store = new MemorySessionStore({ clock });
  const app = mods.createApp({
    store,
    identityProvider: { signIn: () => Promise.reject(new Error("the one-shot seam is not used")) },
    codeFlow: mods.createOidcFlow({ issuer: fake.issuer, clientId: CLIENT_ID, clientSecret: new Secret(clientSecret), publicOrigin: ORIGIN }, { now: clock }),
    clock,
    sessionSecret: TEST_SESSION_SECRET,
    pages: plants.pages ? plants.pages(mods.ALL_PAGES) : mods.ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, ...FORWARD },
    sessionEvents: noSessionEvents,
    log: () => undefined,
    ...(plants.extraRoutes ? { extraRoutes: plants.extraRoutes } : {}),
  });
  return {
    app,
    store,
    fake,
    clock,
    providerOrigin: new URL(fake.issuer).origin,
    advance(seconds) {
      clock.advance(seconds);
      fake.advance(seconds);
    },
    async stop() {
      await conduit.stop();
      await fake.stop();
    },
  };
}

async function accessTokenWorld(mods: Modules): Promise<World & { fake: FakeOAuthProvider }> {
  const clientSecret = generateSecret();
  const fake = await startFakeOAuthProvider({ clientId: AT_CLIENT_ID, clientSecret, redirectUri: AT_REDIRECT_URI, users: USERS });
  const conduit = await roleConduit((bearer) => (fake.issued.some((i) => i.accessToken === bearer) ? "analyst" : undefined));
  const settings = mods.loadConfig(accessTokenEnv(fake, clientSecret)).oidc;
  if (settings === undefined) throw new Error("access-token sign-in is not configured");
  const clock = testClock(Date.now());
  const store = new MemorySessionStore({ clock });
  const app = mods.createApp({
    store,
    identityProvider: { signIn: () => Promise.reject(new Error("the one-shot seam is not used")) },
    codeFlow: mods.createOidcFlow(settings, { now: clock }),
    clock,
    sessionSecret: TEST_SESSION_SECRET,
    pages: mods.ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, ...FORWARD },
    sessionEvents: noSessionEvents,
    log: () => undefined,
  });
  return {
    app,
    store,
    fake,
    providerOrigin: new URL(fake.issuer).origin,
    async stop() {
      await conduit.stop();
      await fake.stop();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------- the states

/** What a state leaves: the `Cookie` header the browser sends, and the session record as it stood (put back before each path). */
interface Ready {
  cookie: string | undefined;
  /** The session's identifier, for `<same-session>`. */
  id: string | undefined;
}

interface State {
  name: string;
  make(mods: Modules, plants?: Plants): Promise<{ world: World; ready: Ready }>;
}

async function signedIn(w: KeycloakWorld, username: string): Promise<Ready & { sid: string }> {
  const person = await signInAs(w, { username });
  return { cookie: person.cookie, id: person.id, sid: person.sid };
}

function asRole(role: string): State {
  return {
    name: `role:${role}`,
    async make(mods, plants) {
      const world = await keycloakWorld(mods, plants);
      const { cookie, id } = await signedIn(world, role);
      return { world, ready: { cookie, id } };
    },
  };
}

const STATES: readonly State[] = [
  {
    name: "signed-out",
    async make(mods, plants) {
      return { world: await keycloakWorld(mods, plants), ready: { cookie: undefined, id: undefined } };
    },
  },
  ...ROLES.map(asRole),
  {
    name: "idle-limit",
    async make(mods) {
      const world = await keycloakWorld(mods);
      const ready = await signedIn(world, "analyst");
      world.advance(IDLE_SECONDS + 1);
      return { world, ready };
    },
  },
  {
    name: "absolute-limit",
    async make(mods) {
      const world = await keycloakWorld(mods);
      const ready = await signedIn(world, "analyst");
      // Active every 25 minutes: inside the idle hour and inside the refresh token's half hour, so only the eight hours can end it.
      // Each touch before the limit must find the session alive, or this state would be measuring a renewal's end, not the limit's.
      const alive: number[] = [];
      for (let elapsed = 1500; elapsed < ABSOLUTE_SECONDS; elapsed += 1500) {
        world.advance(1500);
        alive.push((await request(world.app).get("/account").set("Cookie", ready.cookie as string)).status);
      }
      if (alive.some((status) => status !== 200) || world.fake.refreshCalls !== alive.length) {
        throw new Error(`the session did not stay alive to the limit: ${alive.join(" ")}; ${world.fake.refreshCalls} renewals`);
      }
      world.advance(1500);
      return { world, ready };
    },
  },
  {
    name: "renewal-refused",
    async make(mods) {
      const world = await keycloakWorld(mods);
      const ready = await signedIn(world, "analyst");
      world.fake.endSession(ready.sid);
      world.fake.takeBackchannel(); // never delivered: the service learns of it only at the refused renewal
      world.advance(300);
      return { world, ready };
    },
  },
  {
    name: "signed-out-locally",
    async make(mods) {
      const world = await keycloakWorld(mods);
      const ready = await signedIn(world, "analyst");
      const csrf = (JSON.parse((await world.store.get(`${SESSION_KEY_PREFIX}${ready.id}`)) as string) as { auth: { csrfToken: string } }).auth.csrfToken;
      const out = await request(world.app).post("/session/sign-out").set("Cookie", ready.cookie as string).type("form").send({ _csrf: csrf });
      if (out.status !== 303) throw new Error(`sign-out answered ${out.status}`);
      const mark = setCookies(out).find((c) => c.startsWith("osprey_signed_out=1"));
      if (mark === undefined) throw new Error("sign-out set no signed-out mark");
      return { world, ready: { cookie: `${ready.cookie as string}; ${mark.split(";")[0] as string}`, id: ready.id } };
    },
  },
  {
    name: "back-channel-logout",
    async make(mods) {
      const world = await keycloakWorld(mods);
      const ready = await signedIn(world, "analyst");
      // The provider ends its session and signs the logout token for it, as Keycloak's back channel sends it.
      world.fake.endSession(ready.sid);
      const token = await world.fake.logoutToken(ready.sid);
      const res = await request(world.app).post("/session/back-channel-logout").type("form").send({ logout_token: token });
      if (res.status !== 200) throw new Error(`the back channel answered ${res.status}`);
      return { world, ready };
    },
  },
  {
    name: "access-token-type",
    async make(mods) {
      const world = await accessTokenWorld(mods);
      const attempt = await attemptSignIn(world, "user-able");
      if (attempt.cookie === undefined) throw new Error(`access-token sign-in answered ${attempt.callback.status}`);
      return { world, ready: { cookie: attempt.cookie, id: attempt.id } };
    },
  },
];

// ---------------------------------------------------------------------------------------------------------------- the record

interface Entry {
  status: number;
  location?: string;
  cookies?: string[];
  headers: string;
}

interface Line {
  headers: Record<string, Record<string, string>>;
  states: Record<string, Record<string, Entry>>;
}

const TRANSPORT = new Set(["date", "content-length", "connection", "keep-alive", "transfer-encoding", "set-cookie", "location"]);

function normalisedCookie(raw: string, sentId: string | undefined): string {
  const [pair = "", ...attributes] = raw.split(";").map((part) => part.trim());
  const at = pair.indexOf("=");
  const name = pair.slice(0, at);
  const value = pair.slice(at + 1);
  let shown: string;
  if (name === COOKIE_NAME && value !== "") shown = unsigned(value).id === sentId ? "<same-session>" : "<new-session>";
  else shown = value === "" || value === "1" ? value : "<value>";
  const kept = attributes.map((a) => (/^expires=/i.test(a) && !/1970/.test(a) ? "Expires=<expires>" : a));
  return [`${name}=${shown}`, ...kept].join("; ");
}

function normalisedLocation(location: string, providerOrigin: string): string {
  return location.split(providerOrigin).join("<provider>").replace(/([?&])(state|nonce|code_challenge|r|id_token_hint)=[^&]*/g, "$1$2=<$2>");
}

function entryOf(res: Response, ready: Ready, providerOrigin: string, line: Line): Entry {
  const headers: Record<string, string> = {};
  for (const name of Object.keys(res.headers).sort()) {
    if (TRANSPORT.has(name)) continue;
    const value = res.headers[name] as unknown;
    const text = Array.isArray(value) ? value.join("\n") : String(value);
    headers[name] = name === "content-security-policy" ? text.replace(/'nonce-[^']+'/g, "'nonce-<nonce>'") : text;
  }
  const key = createHash("sha256").update(JSON.stringify(headers)).digest("hex").slice(0, 12);
  line.headers[key] = headers;
  const location = res.headers["location"];
  const cookies = setCookies(res).map((c) => normalisedCookie(c, ready.id));
  return {
    status: res.status,
    ...(typeof location === "string" ? { location: normalisedLocation(location, providerOrigin) } : {}),
    ...(cookies.length > 0 ? { cookies } : {}),
    headers: key,
  };
}

/** Each state's answers to `asks` (`"METHOD /path"`), each asked as if first (the session record put back before each). An unsafe
 * method is sent as a form carrying the session's own anti-forgery token, when the state still has a session, and nothing else. */
async function record(mods: Modules, states: readonly State[], asks: readonly string[] = ASKS, plants?: Plants): Promise<Line> {
  const line: Line = { headers: {}, states: {} };
  for (const state of states) {
    const { world, ready } = await state.make(mods, plants);
    try {
      const key = ready.id === undefined ? undefined : `${SESSION_KEY_PREFIX}${ready.id}`;
      const kept = key === undefined ? null : await world.store.get(key);
      const ttl = key === undefined ? null : world.store.ttl(key);
      const csrf = kept === null ? undefined : (JSON.parse(kept) as { auth?: { csrfToken?: string } }).auth?.csrfToken;
      const answers: Record<string, Entry> = {};
      for (const ask of asks) {
        if (key !== undefined && kept !== null && ttl !== null) await world.store.set(key, kept, ttl);
        const [method = "GET", path = "/"] = ask.split(" ");
        const verb = method.toLowerCase() as "get" | "post" | "put" | "patch" | "delete";
        let asked = request(world.app)[verb](path);
        if (ready.cookie !== undefined) asked = asked.set("Cookie", ready.cookie);
        const res = await (verb === "get" ? asked : asked.type("form").send(csrf === undefined ? {} : { _csrf: csrf }));
        answers[ask] = entryOf(res, ready, world.providerOrigin, line);
      }
      line.states[state.name] = answers;
    } finally {
      await world.stop();
    }
  }
  return line;
}

const ABOUT =
  "ADR-163 step 0: the frame's answer to every page path in every sign-in state. Written by apps/pages/test/shell/sign-in-line.test.ts " +
  "with OSPREY_WRITE_SIGN_IN_LINE=1, on the head before the shell's steps; never edited by hand. Its header says what is normalised.";

/** The record as text: one path to a line, so a diff names the path and the state. */
function serialise(line: Line): string {
  const out = ["{", `  "about": ${JSON.stringify(ABOUT)},`, '  "headers": {'];
  const keys = Object.keys(line.headers).sort();
  out.push(keys.map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(line.headers[k])}`).join(",\n"));
  out.push("  },", '  "states": {');
  out.push(
    Object.entries(line.states)
      .map(([state, answers]) => {
        const rows = Object.entries(answers).map(([path, entry]) => `      ${JSON.stringify(path)}: ${JSON.stringify(entry)}`);
        return `    ${JSON.stringify(state)}: {\n${rows.join(",\n")}\n    }`;
      })
      .join(",\n"),
  );
  out.push("  }", "}", "");
  return out.join("\n");
}

function held(): Line {
  return JSON.parse(readFileSync(RECORD, "utf8")) as Line;
}

/** Each `state path: field` that differs between the two, over the states and paths `now` asked. */
function differences(now: Line, before: Line): string[] {
  const found: string[] = [];
  for (const [state, answers] of Object.entries(now.states)) {
    for (const [path, entry] of Object.entries(answers)) {
      const was = before.states[state]?.[path];
      if (was === undefined) {
        found.push(`${state} ${path}: not in the record`);
        continue;
      }
      if (entry.status !== was.status) found.push(`${state} ${path}: status`);
      if (entry.location !== was.location) found.push(`${state} ${path}: location`);
      if (JSON.stringify(entry.cookies) !== JSON.stringify(was.cookies)) found.push(`${state} ${path}: cookies`);
      if (JSON.stringify(now.headers[entry.headers]) !== JSON.stringify(before.headers[was.headers])) found.push(`${state} ${path}: headers`);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------- the cases

describe("the sign-in line (ADR-163 step 0)", () => {
  it("LN1: every path in every state answers as the record of the head says, byte for byte", async () => {
    const now = await record(await headModules(), STATES);
    const text = serialise(now);
    if (WRITE) writeFileSync(RECORD, text);
    const before = held();
    expect(Object.keys(before.states), "the record's states are this file's").toEqual(STATES.map((s) => s.name));
    expect(differences(now, before)).toEqual([]);
    expect(text === readFileSync(RECORD, "utf8"), "the record, byte for byte").toBe(true);
  });

  it("LN3: every method of every page of the GOV.UK tree's page list is asked by the line", async () => {
    const { ALL_PAGES } = await headModules();
    const pages = govukPages(ALL_PAGES).flatMap((p) => p.methods.map((m) => `${m} ${p.path}`));
    expect(pages.filter((ask) => !ASKS.includes(ask))).toEqual([]);
  });
});

describe("the line is red with each plant of the real mistake's shape (rule 15)", () => {
  afterEach(() => {
    vi.doUnmock("express-session");
    vi.doUnmock("helmet");
    vi.resetModules();
  });

  const signedOut = STATES.filter((s) => s.name === "signed-out");
  const analyst = STATES.filter((s) => s.name === "role:analyst");

  it("LN2a: a page registered without sign-in (its handler on the router with no gate) is red, signed out, at its path", async () => {
    const mods = await headModules();
    const target = mods.ALL_PAGES.find((p) => p.path === "/admin" && p.methods.includes("GET"));
    if (target === undefined) throw new Error("no /admin page to plant");
    const planted = await record(mods, signedOut, [`GET ${target.path}`], {
      pages: (pages) => pages.filter((p) => p !== target),
      extraRoutes: (router) => {
        router.get(target.path, target.handler);
      },
    });
    expect(differences(planted, held())).toContain(`signed-out GET ${target.path}: status`);
    // Red for the reason it claims: held, the page sends a person with no session to sign in; planted, its handler answers instead.
    expect(held().states["signed-out"]?.[`GET ${target.path}`]).toMatchObject({ status: 302, location: "/session/sign-in" });
    expect(planted.states["signed-out"]?.[`GET ${target.path}`]?.location).toBeUndefined();
  });

  it("LN2b: the session cookie without Secure is red on every path a signed-in person asks", async () => {
    vi.resetModules();
    vi.doMock("express-session", async (original) => {
      const actual = (await original()) as { default: (options: { cookie?: Record<string, unknown> }) => unknown };
      const real = actual.default;
      const planted = Object.assign((options: { cookie?: Record<string, unknown> }) => real({ ...options, cookie: { ...options.cookie, secure: false } }), real);
      return { ...actual, default: planted };
    });
    const planted = await record(await headModules(), analyst);
    const found = differences(planted, held());
    const asked = ASKS.filter((a) => (planted.states["role:analyst"]?.[a]?.cookies ?? []).some((c) => c.startsWith(`${COOKIE_NAME}=`)));
    expect(asked.length).toBeGreaterThan(ASKS.length / 2);
    for (const ask of asked) expect(found, ask).toContain(`role:analyst ${ask}: cookies`);
    // Red for the reason it claims: the session cookie as planted lacks Secure, and as held has it.
    const ask = asked[0] as string;
    const session = (entry: Entry | undefined): string | undefined => entry?.cookies?.find((c) => c.startsWith(`${COOKIE_NAME}=`));
    expect(session(planted.states["role:analyst"]?.[ask])).not.toMatch(/; Secure/);
    expect(session(held().states["role:analyst"]?.[ask])).toMatch(/; Secure/);
  });

  it("LN2c: a dropped CSP directive is red on every path, signed out", async () => {
    vi.resetModules();
    vi.doMock("helmet", async (original) => {
      type Options = { contentSecurityPolicy: { directives: Record<string, unknown> } };
      const real = ((await original()) as { default: (options: Options) => unknown }).default;
      return {
        default: (options: Options) => {
          const { "frame-ancestors": _dropped, ...kept } = options.contentSecurityPolicy.directives;
          return real({ ...options, contentSecurityPolicy: { ...options.contentSecurityPolicy, directives: kept } });
        },
      };
    });
    const planted = await record(await headModules(), signedOut);
    const found = differences(planted, held());
    for (const ask of ASKS) expect(found, ask).toContain(`signed-out ${ask}: headers`);
    // Red for the reason it claims: the planted policy lacks the directive, and nothing else of the headers moved.
    const policy = (line: Line): string => line.headers[line.states["signed-out"]?.["GET /"]?.headers ?? ""]?.["content-security-policy"] ?? "";
    expect(policy(planted)).not.toContain("frame-ancestors");
    expect(policy(held()).replace("frame-ancestors 'none';", "")).toBe(policy(planted));
  });
});
