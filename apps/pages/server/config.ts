/**
 * The service's settings, from its environment. The Valkey settings use the Conduit's own names
 * (`VALKEY_HOST` and the rest, `services/api/config.py`), so the renderer sets them once; the database
 * number is the service's own (ADR-152 decision 4: "under its own database number and key prefix").
 */

import { inspect } from "node:util";

const REDACTED = "[redacted]";

/**
 * A value that must never be printed or sent. Its printed form (`String`, a template literal, `util.inspect`,
 * `console.log`) and its JSON form are "[redacted]"; the value is held in a private field, so it is not an
 * own property to enumerate or copy with a spread. Using it is a deliberate call to `reveal()`.
 */
export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  [inspect.custom](): string {
    return REDACTED;
  }
}

export interface ValkeySettings {
  host: string;
  port: number;
  /** The service's own database number, never the Conduit's. */
  db: number;
  password: string | undefined;
  tls: boolean;
}

/** The live-updates proxy's settings (ADR-152 decision 5). Present only when the Conduit's address is set. */
export interface StreamSettings {
  /** The Conduit's address as `OSPREY_PAGES_CONDUIT_URL` gives it: scheme, host and port, no path. */
  conduitUrl: string;
  /** The deployment's own origin: scheme, host and port, no trailing slash. The only `Origin` an upgrade may carry. */
  publicOrigin: string;
  /** Seconds with no frame in either direction before a socket is closed. */
  idleSeconds: number;
}

/**
 * The `/v1` forwarder's settings (ADR-152 decision 5; slice PL10). Present exactly when `OSPREY_PAGES_CONDUIT_URL` is
 * set. The forwarder does not use the deployment's public origin itself: that is the stream's alone (an upgrade's
 * `Origin` check; HTTP has none, anti-forgery is its guard). `loadConfig` still refuses to start with the address set and
 * no origin, because CO3's start refusal (`streamSettings`) ties the two: the owner's ruling of 20 November 2026 keeps it
 * for now, and decoupling them is a small slice after PL10 merges (a backlog row). Do not read this as "HTTP needs no origin".
 */
export interface ForwardSettings {
  /** The Conduit's address as `OSPREY_PAGES_CONDUIT_URL` gives it: scheme, host and port, no path. */
  conduitUrl: string;
  /** The most a JSON or other small body may be: it is read whole, so it is capped. */
  bodyMaxBytes: number;
  /** The most a raw upload may be: it streams, so only this counts. The Conduit's own default is the same. */
  uploadMaxBytes: number;
  /** Seconds of silence from the Conduit (no byte either way on the connection) before the call is given up: 504. */
  upstreamTimeoutSeconds: number;
}

/** How the service signs people in (ADR-152 decisions 4 and 5, slice PL9a). Present only when sign-in is set up. */
export interface OidcSettings {
  /** The realm's address as `OSPREY_PAGES_OIDC_ISSUER` gives it: `https`, or `http` for a loopback test address. */
  issuer: string;
  /** This service's own client in the realm. */
  clientId: string;
  /** The confidential client's secret, sent at the token address. Redacted wherever it is printed. */
  clientSecret: Secret;
  /** The deployment's own origin; the redirect address is this and `/session/callback`, matched exactly by the provider. */
  publicOrigin: string;
  /**
   * The scope OpenID Connect sign-in asks for (`OSPREY_PAGES_OIDC_SCOPE`; PL7e, adviser 025): present only when it is set,
   * and then it includes `openid`. Absent, the flow asks for `openid` alone, as on Lite, Small and Cluster. The cloud
   * platform's chart sets it for Entra ID: the API's delegated scope and `offline_access`. Access-token sign-in keeps its own.
   */
  scope?: string;
  /**
   * Present only for access-token sign-in (`OSPREY_PAGES_SIGN_IN=access_token`, 0.7.6): an OAuth provider that issues no
   * ID token, whose access token is verified and read for the person. Absent, sign-in is OpenID Connect exactly as before.
   */
  accessToken?: AccessTokenSignIn;
}

/** The signature algorithms an access token may be signed with: public-key ones only. `none` and every shared-secret one are refused. */
export const ACCESS_TOKEN_ALGORITHMS = ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512"] as const;

/** Access-token sign-in's settings (0.7.6). Every value has been checked at start. */
export interface AccessTokenSignIn {
  /** The scope asked for: space-separated scope tokens. */
  scope: string;
  /** Given together, or neither: then nothing is discovered. */
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  /** The provider's key set; else the discovered one. */
  jwksUri?: string;
  /** Sign-out sends the person here only when it is set; otherwise sign-out ends the pages session alone. */
  endSessionEndpoint?: string;
  /** The claim that must name this deployment's client id. */
  clientClaim: string;
  /** The claim that names the person: the session's subject. */
  userIdClaim: string;
  /** The claim the display name is read from; the user id when absent or empty. */
  displayNameClaim?: string;
  /** The claim the roles are read from: a JSON array of strings or a space-separated string. */
  rolesClaim: string;
  /** The role a person must hold to sign in at all. */
  requiredRole: string;
  /** When set, `<rolePrefix><requiredRole>` counts as the role too. */
  rolePrefix?: string;
  /** When set, the token's `aud` must name it; otherwise `aud` is not looked at. */
  audience?: string;
  /** The algorithms a token may be signed with (default RS256). */
  algorithms: string[];
}

/**
 * The trees the service can serve (ADR-152 decisions 6 and 7). Since 0.7.5 (slice D4; the owner's ruling F3 of 1 December
 * 2026, one design system) there is one, the GOV.UK tree: the Default tree and its look are deleted.
 */
export const PAGES_TREES = ["govuk"] as const;
export type PagesTree = (typeof PAGES_TREES)[number];

/** The service's phase (ADR-132 decision 8): the banner shows at `alpha` or `beta`, as `deployment.py`'s `phase` says. */
export const PHASES = ["alpha", "beta", "live", "none"] as const;
export type Phase = (typeof PHASES)[number];

/**
 * The frame's settings (slice GF1; ADR-152 decision 14: "The harness renders them … into `pages`' environment"): the
 * deployment's `appearance` section as the harness passes it, each left out when `osprey.yaml` sets none. They are the same
 * for every reader and every request, so the frame they draw reads nothing.
 */
export interface FrameSettings {
  /** D-217 (`OSPREY_PAGES_MARKINGS_MODE=off`): a single-marking deployment, its strip the marking's label alone on every page. */
  singleMarking?: boolean;
  /** `appearance.service_name`: the service's name, in the header and the page title. */
  serviceName?: string;
  /** `appearance.organisation`: the organisation's name, in the header's logo place and the footer's "Run by". */
  organisation?: string;
  /** `appearance.phase`; `none` when not set. */
  phase: Phase;
  /** `appearance.banner_text`: the deployment's own words, at the right of the organisation bar (ADR-132 Amendment 11). */
  bannerText?: string;
  /**
   * Present only with the GOV.UK identity switched on for this deployment (`OSPREY_PAGES_GOVUK_IDENTITY`, which the harness sets only
   * when `appearance.govuk_identity` is on under the GOV.UK brand: slice GF2, ADR-152 decision 14). `publicHost` is the host of the
   * service's own public origin (`OSPREY_PAGES_PUBLIC_ORIGIN`), the one thing the crown is decided by (ADR-132 Amendment 7: on a gov.uk
   * address alone); empty when the deployment sets none, which is off gov.uk. Never a request's `Host` header.
   */
  govukIdentity?: { publicHost: string };
  /** WP-DEMO item 4 (R183 item 3): the demo walkthrough's panel, on a demo install only (`OSPREY_PAGES_DEMO_WALKTHROUGH=1`); never on a
   * client install, where it is left out (off). */
  demoWalkthrough?: boolean;
  /** `welcome.about` (0.7.5, slice H4): the Welcome's About section; on unless `OSPREY_PAGES_WELCOME_ABOUT` is 0. */
  welcomeAbout?: boolean;
  /** `welcome.account_help`: an http(s) address where people get help with their account (`OSPREY_PAGES_ACCOUNT_HELP`). */
  accountHelp?: string;
  /** `welcome.service_status`: an http(s) address saying whether the service is up (`OSPREY_PAGES_SERVICE_STATUS`). */
  serviceStatus?: string;
  /**
   * `OSPREY_PAGES_MARKING`: the deployment's protective marking (`harness/site.py`'s `marking_floor`: `governance.marking`, or the
   * handling scheme's lowest; slice SB2, ADR-115 decision 2). The strip shows it on a page with no case data, and never anything below
   * it. The harness always sets it with the page service on; left out here (a test, a developer's start) the strip shows the scheme's
   * lowest, read with the scheme.
   */
  marking?: string;
}

export interface Config {
  port: number;
  /** Which tree's templates and pages the service serves, from `OSPREY_PAGES_TREE`: the one place it is read. */
  tree: PagesTree;
  /** Signs the session cookie. Never logged, and never in an error message; printed or turned into JSON it is "[redacted]". */
  sessionSecret: Secret;
  valkey: ValkeySettings;
  /** Absent when `OSPREY_PAGES_CONDUIT_URL` is unset: there is then no proxy, and the stream path answers 404. */
  stream?: StreamSettings;
  /** Absent when `OSPREY_PAGES_CONDUIT_URL` is unset: there is then no forwarder, and every `/v1` path answers 404. */
  forward?: ForwardSettings;
  /** Absent when none of the three sign-in settings is set: sign-in then answers 503, as it did before it was built. */
  oidc?: OidcSettings;
  /**
   * The folder the map's label glyphs are read from (`OSPREY_PAGES_GLYPHS_DIR`; slice GG5b1): the tiles folder's `fonts/`, mounted
   * read-only by the renderer. Absent: no glyph is served, and every glyph path is the asset route's 404.
   */
  glyphsDir?: string;
  /** The frame's names, phase and banner words (slice GF1). */
  frame: FrameSettings;
  /** The deployment's session length in hours (`OSPREY_PAGES_SESSION_HOURS`, 8 to 12); absent: the built-in policy. */
  sessionHours?: number;
}

// Held here, not imported from `sessionPolicy.ts`: this module imports nothing of the service's own (the renderers' tests start it
// directly under Node). `sessionPolicy.ts`'s `configureSessionHours` refuses the same range, and `sessionHours.test.ts` holds the two together.
const DEFAULT_SESSION_HOURS = 8;
const MAX_SESSION_HOURS = 12;

function sessionHoursSetting(env: NodeJS.ProcessEnv): number | undefined {
  const raw = env["OSPREY_PAGES_SESSION_HOURS"];
  if (raw === undefined) return undefined;
  const hours = wholeNumber("OSPREY_PAGES_SESSION_HOURS", raw, MAX_SESSION_HOURS);
  if (hours < DEFAULT_SESSION_HOURS) {
    throw new Error(`OSPREY_PAGES_SESSION_HOURS must be from ${DEFAULT_SESSION_HOURS} to ${MAX_SESSION_HOURS}, not ${hours}`);
  }
  return hours;
}

/** Valkey's default is 16 databases, numbered 0 to 15. */
const MAX_DB = 15;
const DEFAULT_PAGES_DB = 1;

function wholeNumber(name: string, raw: string, max: number): number {
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a whole number, not ${JSON.stringify(raw)}`);
  const value = Number(raw);
  if (value > max) throw new Error(`${name} must be at most ${max}, not ${value}`);
  return value;
}

const MIN_SECRET_LENGTH = 32;

function sessionSecret(env: NodeJS.ProcessEnv): Secret {
  const secret = env["OSPREY_PAGES_SESSION_SECRET"];
  if (secret === undefined || secret === "") {
    throw new Error("OSPREY_PAGES_SESSION_SECRET is required: it signs the session cookie");
  }
  // The message names the setting and the rule, never the value (not even a short one's, nor its length).
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`OSPREY_PAGES_SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  return new Secret(secret);
}

const DEFAULT_STREAM_IDLE_SECONDS = 3600;
const MAX_STREAM_IDLE_SECONDS = 24 * 60 * 60;

/** Parses an address setting into `URL`, naming the setting in the words and never the value (it may carry a credential). */
function addressSetting(name: string, raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${name} must be an address such as https://host:port`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${name} must begin with http:// or https://`);
  if (url.username !== "" || url.password !== "") throw new Error(`${name} must not carry a user name or password`);
  if (url.search !== "" || url.hash !== "" || raw.includes("?") || raw.includes("#")) {
    throw new Error(`${name} must not carry a query or a fragment`);
  }
  return url;
}

/** The Conduit's address, or undefined when it is not set. The one place it is read, for the stream and the forwarder both. */
function conduitAddress(env: NodeJS.ProcessEnv): URL | undefined {
  const rawConduit = env["OSPREY_PAGES_CONDUIT_URL"];
  if (rawConduit === undefined || rawConduit === "") return undefined;
  const conduit = addressSetting("OSPREY_PAGES_CONDUIT_URL", rawConduit);
  if (conduit.pathname !== "/" || rawConduit.endsWith("//")) {
    throw new Error("OSPREY_PAGES_CONDUIT_URL must be the Conduit's address alone (scheme, host and port), with no path");
  }
  return conduit;
}

const DEFAULT_BODY_MAX_BYTES = 32 * 1024 * 1024;
const DEFAULT_UPLOAD_MAX_BYTES = 512 * 1024 * 1024;
/**
 * How long a Conduit may be silent before the forwarder ends the call with the worded 504 (`OSPREY_PAGES_UPSTREAM_TIMEOUT_SECONDS`): 90 seconds
 * (the owner's ruling R228, 10 December 2026; it was 3,600). It is an idle limit, not a limit on the whole call (`forward.ts` arms it as a socket
 * timeout, so each piece of an upload or of a reply starts it again), so a slow upload or a long read that keeps moving is never cut. No route
 * the forwarder serves is reasoned to need more than 90 s of silence: the long calls (an upload's tail, a model's answer) either stay quiet for
 * less, or return 202 and are read again. **This is door A only** (`forward.ts`, the browser's own `/v1` calls). The pages' server-rendered
 * calls to the Conduit (`conduit.ts`, door B) have their own clocks and are 0.7.6's.
 */
const DEFAULT_UPSTREAM_TIMEOUT_SECONDS = 90;
/** A timer's longest delay is 2^31 - 1 milliseconds; a day is well inside it. */
const MAX_UPSTREAM_TIMEOUT_SECONDS = 24 * 60 * 60;

/** A whole number of at least 1, or the default when the setting is not set. Says which setting, never more. */
function positiveSetting(env: NodeJS.ProcessEnv, name: string, fallback: number, max: number): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = wholeNumber(name, raw, max);
  if (value < 1) throw new Error(`${name} must be at least 1`);
  return value;
}

function forwardSettings(env: NodeJS.ProcessEnv, conduit: URL | undefined): ForwardSettings | undefined {
  // Checked whether or not the address is set: a setting that is wrong is wrong before it is used.
  const bodyMaxBytes = positiveSetting(env, "OSPREY_PAGES_BODY_MAX_BYTES", DEFAULT_BODY_MAX_BYTES, Number.MAX_SAFE_INTEGER);
  const uploadMaxBytes = positiveSetting(env, "OSPREY_PAGES_UPLOAD_MAX_BYTES", DEFAULT_UPLOAD_MAX_BYTES, Number.MAX_SAFE_INTEGER);
  const upstreamTimeoutSeconds = positiveSetting(
    env,
    "OSPREY_PAGES_UPSTREAM_TIMEOUT_SECONDS",
    DEFAULT_UPSTREAM_TIMEOUT_SECONDS,
    MAX_UPSTREAM_TIMEOUT_SECONDS,
  );
  if (conduit === undefined) return undefined;
  return { conduitUrl: conduit.origin, bodyMaxBytes, uploadMaxBytes, upstreamTimeoutSeconds };
}

/** The deployment's own origin, which the stream's `Origin` check and the sign-in's redirect address are both built from. */
function publicOrigin(env: NodeJS.ProcessEnv, missing: string): URL {
  const raw = env["OSPREY_PAGES_PUBLIC_ORIGIN"];
  if (raw === undefined || raw === "") throw new Error(missing);
  const origin = addressSetting("OSPREY_PAGES_PUBLIC_ORIGIN", raw);
  // `URL.origin` is the scheme, host and port alone; anything else in the setting (a path, a trailing slash) would never equal a browser's `Origin`.
  if (raw !== origin.origin) {
    throw new Error(
      "OSPREY_PAGES_PUBLIC_ORIGIN must be the origin alone: scheme, host and port, lower case, with no path and no trailing slash",
    );
  }
  return origin;
}

function streamSettings(env: NodeJS.ProcessEnv, conduit: URL | undefined): StreamSettings | undefined {
  if (conduit === undefined) return undefined;
  const origin = publicOrigin(
    env,
    "OSPREY_PAGES_PUBLIC_ORIGIN is required when OSPREY_PAGES_CONDUIT_URL is set: the live-updates proxy " +
      "refuses an upgrade from any origin but the deployment's own, and has none to compare with",
  );
  const rawIdle = env["OSPREY_PAGES_STREAM_IDLE_SECONDS"];
  const idleSeconds =
    rawIdle === undefined
      ? DEFAULT_STREAM_IDLE_SECONDS
      : wholeNumber("OSPREY_PAGES_STREAM_IDLE_SECONDS", rawIdle, MAX_STREAM_IDLE_SECONDS);
  if (idleSeconds < 1) throw new Error("OSPREY_PAGES_STREAM_IDLE_SECONDS must be at least 1");
  return { conduitUrl: conduit.origin, publicOrigin: origin.origin, idleSeconds };
}

const DEFAULT_CLIENT_ID = "osprey-pages";
const OIDC_NAMES = ["OSPREY_PAGES_OIDC_ISSUER", "OSPREY_PAGES_CLIENT_ID", "OSPREY_PAGES_CLIENT_SECRET"] as const;

/** Names loopback as a test address may be reached over `http`: the host of the fake provider, never a deployment's. */
function isLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || /^127(\.\d{1,3}){3}$/.test(hostname);
}

/**
 * Sign-in's settings. None of the three set: sign-in is not set up, and answers 503 as before. Any set: the issuer
 * and the secret are both needed (the client id has its default), and so is the origin that names the callback.
 * Each message names the setting and the rule and never a value (an issuer may carry a credential).
 *
 * `OSPREY_PAGES_SIGN_IN` (0.7.6, ADR-159) chooses how: `oidc`, also when it is not set, exactly as before; or
 * `access_token`, for an OAuth provider that issues no ID token, with its own settings (`accessTokenSettings`). A setting only
 * access-token sign-in reads is refused under `oidc`, and refused when sign-in is not set up at all, so nobody believes it is checked.
 */
function oidcSettings(env: NodeJS.ProcessEnv): OidcSettings | undefined {
  const given = (name: string): string | undefined => {
    const value = env[name];
    return value === undefined || value === "" ? undefined : value;
  };
  if (OIDC_NAMES.every((name) => given(name) === undefined)) {
    // Sign-in not set up: an access-token setting on its own would be checked by nothing, so it is refused rather than ignored.
    const stray = [...(given("OSPREY_PAGES_SIGN_IN") === "access_token" ? ["OSPREY_PAGES_SIGN_IN"] : []), ...ACCESS_TOKEN_ONLY.filter((name) => given(name) !== undefined)];
    if (stray.length > 0) {
      throw new Error(`${stray.join(", ")} ${stray.length === 1 ? "is" : "are"} set but sign-in is not: ${OIDC_NAMES.join(", ")} set it up`);
    }
    return undefined;
  }

  const rawIssuer = given("OSPREY_PAGES_OIDC_ISSUER");
  const rawSecret = given("OSPREY_PAGES_CLIENT_SECRET");
  const missing = [
    ...(rawIssuer === undefined ? ["OSPREY_PAGES_OIDC_ISSUER"] : []),
    ...(rawSecret === undefined ? ["OSPREY_PAGES_CLIENT_SECRET"] : []),
  ];
  if (missing.length > 0) {
    throw new Error(
      `${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} required: once any of ${OIDC_NAMES.join(", ")} is set, ` +
        "sign-in needs the realm's address and the client's secret",
    );
  }
  if ((rawSecret as string).length < MIN_SECRET_LENGTH) {
    throw new Error(`OSPREY_PAGES_CLIENT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  providerAddress("OSPREY_PAGES_OIDC_ISSUER", rawIssuer as string, "https://host/realms/name");
  const clientId = given("OSPREY_PAGES_CLIENT_ID") ?? DEFAULT_CLIENT_ID;
  if (/\s/.test(clientId)) throw new Error("OSPREY_PAGES_CLIENT_ID must not hold a space");
  const kind = signInKind(given("OSPREY_PAGES_SIGN_IN"));
  const accessToken = kind === "access_token" ? accessTokenSettings(given) : refuseAccessTokenOnly(given);
  const rawScope = kind === "oidc" ? given("OSPREY_PAGES_OIDC_SCOPE") : undefined;
  const scope = rawScope === undefined ? undefined : oidcScope(rawScope);
  const origin = publicOrigin(
    env,
    "OSPREY_PAGES_PUBLIC_ORIGIN is required when sign-in is set up: the provider sends the person back to " +
      "the deployment's own address, and the redirect address is built from it",
  );
  return {
    issuer: rawIssuer as string,
    clientId,
    clientSecret: new Secret(rawSecret as string),
    publicOrigin: origin.origin,
    ...(scope === undefined ? {} : { scope }),
    ...(accessToken === undefined ? {} : { accessToken }),
  };
}

/** RFC 6749 section 3.3: scope tokens of printable characters other than the space, the double quote and the backslash, one space apart. */
function scopeWords(scope: string): string {
  if (!/^[\x21\x23-\x5B\x5D-\x7E]+( [\x21\x23-\x5B\x5D-\x7E]+)*$/.test(scope)) {
    throw new Error("OSPREY_PAGES_OIDC_SCOPE must be scope words separated by single spaces (no quotes, backslashes or other spacing)");
  }
  return scope;
}

/** `OSPREY_PAGES_OIDC_SCOPE` under OpenID Connect sign-in (PL7e): scope words that include `openid`, since this sign-in reads the ID token. */
function oidcScope(raw: string): string {
  const scope = scopeWords(raw);
  if (!scope.split(" ").includes("openid")) {
    throw new Error("OSPREY_PAGES_OIDC_SCOPE must include openid: OpenID Connect sign-in reads the ID token, which only that scope asks for");
  }
  return scope;
}

/**
 * A provider's address, by the issuer's rules: `https`, or `http` for a loopback test address only; no user name or password;
 * no query or fragment. The message names the setting and the rule, never the value (an address may carry a credential).
 */
function providerAddress(name: string, raw: string, example: string): void {
  let address: URL;
  try {
    address = new URL(raw);
  } catch {
    throw new Error(`${name} must be an address such as ${example}`);
  }
  if (address.protocol !== "https:" && !(address.protocol === "http:" && isLoopback(address.hostname))) {
    throw new Error(`${name} must be an https address (http only for localhost or another loopback address)`);
  }
  if (address.username !== "" || address.password !== "") throw new Error(`${name} must not carry a user name or password`);
  if (address.search !== "" || address.hash !== "" || raw.includes("?") || raw.includes("#")) {
    throw new Error(`${name} must not carry a query or a fragment`);
  }
}

/** The settings only access-token sign-in reads (0.7.6). */
const ACCESS_TOKEN_ONLY = [
  "OSPREY_PAGES_OIDC_SCOPE",
  "OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT",
  "OSPREY_PAGES_OIDC_TOKEN_ENDPOINT",
  "OSPREY_PAGES_OIDC_JWKS_URI",
  "OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT",
  "OSPREY_PAGES_OIDC_CLIENT_CLAIM",
  "OSPREY_PAGES_OIDC_USER_ID_CLAIM",
  "OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM",
  "OSPREY_PAGES_OIDC_ROLES_CLAIM",
  "OSPREY_PAGES_OIDC_REQUIRED_ROLE",
  "OSPREY_PAGES_OIDC_ROLE_PREFIX",
  "OSPREY_PAGES_OIDC_AUDIENCE",
  "OSPREY_PAGES_OIDC_ALGORITHMS",
] as const;

/** `OSPREY_PAGES_SIGN_IN`: `oidc` (also when it is not set) or `access_token`; anything else is refused in words. */
function signInKind(raw: string | undefined): "oidc" | "access_token" {
  if (raw === undefined || raw === "oidc") return "oidc";
  if (raw === "access_token") return "access_token";
  throw new Error("OSPREY_PAGES_SIGN_IN must be oidc or access_token");
}

/** Under OpenID Connect sign-in, a setting only access-token sign-in reads is refused, so that nobody believes it is checked. */
function refuseAccessTokenOnly(given: (name: string) => string | undefined): undefined {
  // The scope is read under OpenID Connect sign-in too (PL7e), with its own checks (`oidcScope`).
  const set = ACCESS_TOKEN_ONLY.filter((name) => name !== "OSPREY_PAGES_OIDC_SCOPE" && given(name) !== undefined);
  if (set.length > 0) {
    throw new Error(
      `${set.join(", ")} ${set.length === 1 ? "is" : "are"} read only for OSPREY_PAGES_SIGN_IN=access_token: ` +
        "with OpenID Connect sign-in nothing checks it, so it is refused rather than ignored",
    );
  }
  return undefined;
}

/** A claim's name, a role or a prefix: one word with no space in it. */
function oneWord(name: string, value: string): string {
  if (/\s/.test(value)) throw new Error(`${name} must be one word, with no space in it`);
  return value;
}

/** Access-token sign-in's settings, each refused in words when it is missing or malformed. Never a value in a message. */
function accessTokenSettings(given: (name: string) => string | undefined): AccessTokenSignIn {
  const required = (name: string): string => {
    const value = given(name);
    if (value === undefined) throw new Error(`${name} is required when OSPREY_PAGES_SIGN_IN is access_token`);
    return value;
  };
  const scope = scopeWords(required("OSPREY_PAGES_OIDC_SCOPE"));
  const authorizationEndpoint = given("OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT");
  const tokenEndpoint = given("OSPREY_PAGES_OIDC_TOKEN_ENDPOINT");
  if ((authorizationEndpoint === undefined) !== (tokenEndpoint === undefined)) {
    const missing = authorizationEndpoint === undefined ? "OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT" : "OSPREY_PAGES_OIDC_TOKEN_ENDPOINT";
    throw new Error(
      `${missing} is required with the other: OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT and OSPREY_PAGES_OIDC_TOKEN_ENDPOINT are given together or not at all`,
    );
  }
  const jwksUri = given("OSPREY_PAGES_OIDC_JWKS_URI");
  const endSessionEndpoint = given("OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT");
  for (const [name, value] of [
    ["OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT", authorizationEndpoint],
    ["OSPREY_PAGES_OIDC_TOKEN_ENDPOINT", tokenEndpoint],
    ["OSPREY_PAGES_OIDC_JWKS_URI", jwksUri],
    ["OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT", endSessionEndpoint],
  ] as const) {
    if (value !== undefined) providerAddress(name, value, "https://host/path");
  }
  if (authorizationEndpoint !== undefined && jwksUri === undefined) {
    throw new Error(
      "OSPREY_PAGES_OIDC_JWKS_URI is required when the endpoints are given: nothing is discovered then, and access-token sign-in " +
        "cannot start without the provider's key set to verify its tokens against",
    );
  }
  const clientClaim = oneWord("OSPREY_PAGES_OIDC_CLIENT_CLAIM", required("OSPREY_PAGES_OIDC_CLIENT_CLAIM"));
  const userIdClaim = oneWord("OSPREY_PAGES_OIDC_USER_ID_CLAIM", required("OSPREY_PAGES_OIDC_USER_ID_CLAIM"));
  const rawDisplayName = given("OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM");
  const displayNameClaim = rawDisplayName === undefined ? undefined : oneWord("OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM", rawDisplayName);
  const rolesClaim = oneWord("OSPREY_PAGES_OIDC_ROLES_CLAIM", required("OSPREY_PAGES_OIDC_ROLES_CLAIM"));
  const requiredRole = oneWord("OSPREY_PAGES_OIDC_REQUIRED_ROLE", required("OSPREY_PAGES_OIDC_REQUIRED_ROLE"));
  const rawPrefix = given("OSPREY_PAGES_OIDC_ROLE_PREFIX");
  const rolePrefix = rawPrefix === undefined ? undefined : oneWord("OSPREY_PAGES_OIDC_ROLE_PREFIX", rawPrefix);
  const audience = given("OSPREY_PAGES_OIDC_AUDIENCE");
  if (audience !== undefined && /\s/.test(audience)) throw new Error("OSPREY_PAGES_OIDC_AUDIENCE must not hold a space");
  const algorithms = algorithmsSetting(given("OSPREY_PAGES_OIDC_ALGORITHMS"));
  return {
    scope,
    ...(authorizationEndpoint === undefined ? {} : { authorizationEndpoint }),
    ...(tokenEndpoint === undefined ? {} : { tokenEndpoint }),
    ...(jwksUri === undefined ? {} : { jwksUri }),
    ...(endSessionEndpoint === undefined ? {} : { endSessionEndpoint }),
    clientClaim,
    userIdClaim,
    ...(displayNameClaim === undefined ? {} : { displayNameClaim }),
    rolesClaim,
    requiredRole,
    ...(rolePrefix === undefined ? {} : { rolePrefix }),
    ...(audience === undefined ? {} : { audience }),
    algorithms,
  };
}

/** `OSPREY_PAGES_OIDC_ALGORITHMS`: a comma list of public-key algorithms, RS256 when not set. `none` and HS* are refused by name. */
function algorithmsSetting(raw: string | undefined): string[] {
  if (raw === undefined) return ["RS256"];
  const listed = raw.split(",").map((part) => part.trim());
  if (listed.some((part) => part === "")) throw new Error("OSPREY_PAGES_OIDC_ALGORITHMS must be a comma-separated list of algorithm names, none of them empty");
  for (const algorithm of listed) {
    if (algorithm.toLowerCase() === "none") {
      throw new Error("OSPREY_PAGES_OIDC_ALGORITHMS must not name none: an unsigned token is never accepted");
    }
    if (/^HS/i.test(algorithm)) {
      throw new Error(`OSPREY_PAGES_OIDC_ALGORITHMS must not name ${algorithm}: a shared-secret algorithm is never accepted for a provider's token`);
    }
    if (!(ACCESS_TOKEN_ALGORITHMS as readonly string[]).includes(algorithm)) {
      throw new Error(`OSPREY_PAGES_OIDC_ALGORITHMS names ${algorithm}, which is not one of ${ACCESS_TOKEN_ALGORITHMS.join(", ")}`);
    }
  }
  return [...new Set(listed)];
}

/**
 * The tree, from `OSPREY_PAGES_TREE`: `govuk`, the only tree (slice D4), also when the setting is not there. Any other value is
 * refused in words, `default` and empty included (the Default tree is gone; a setting that is there and says nothing is a
 * renderer's mistake), so that a deployment still asking for the old look is told so at start rather than given another.
 * The one place the setting is read: everything else is handed `config.tree`.
 */
function treeSetting(env: NodeJS.ProcessEnv): PagesTree {
  const raw = env["OSPREY_PAGES_TREE"];
  if (raw === undefined) return "govuk";
  const found = PAGES_TREES.find((tree) => tree === raw);
  if (found !== undefined) return found;
  const said = raw === "" ? "empty" : JSON.stringify(raw.length > 40 ? `${raw.slice(0, 40)}…` : raw);
  const gone = raw === "default" ? " (the Default tree was removed in 0.7.5: GOV.UK is the one design system)" : "";
  throw new Error(`OSPREY_PAGES_TREE must be govuk (or left out, which means govuk), not ${said}${gone}`);
}

/**
 * The glyph folder, from `OSPREY_PAGES_GLYPHS_DIR`: an absolute path, or not set. Anything else is refused in words, empty included
 * (a setting that is there and says nothing is a renderer's mistake). The message names the setting and the rule, not the value.
 */
function glyphsSetting(env: NodeJS.ProcessEnv): string | undefined {
  const raw = env["OSPREY_PAGES_GLYPHS_DIR"];
  if (raw === undefined) return undefined;
  if (!raw.startsWith("/") || raw.includes("\0") || raw.split("/").some((segment) => segment === "..")) {
    throw new Error("OSPREY_PAGES_GLYPHS_DIR must be an absolute path to the folder that holds the map's label glyphs, with no .. in it");
  }
  return raw;
}

/** The most a banner may hold, as `deployment.py`'s `banner_text` rule says (ADR-132 Amendment 7). */
const MAX_BANNER = 200;

/**
 * The frame's settings, refused in words as `packages/schemas/deployment.py`'s `AppearanceConfig` refuses them: a phase outside
 * the four, a banner that is not one line of at most 200 characters. A name set to nothing is refused too (`min_length=1` there):
 * a setting that is there and says nothing is a renderer's mistake. Each message names the setting and the rule, never the value.
 */
function frameSettings(env: NodeJS.ProcessEnv): FrameSettings {
  const name = (setting: string): string | undefined => {
    const raw = env[setting];
    if (raw === undefined) return undefined;
    if (raw.trim() === "") throw new Error(`${setting} must not be empty: leave it out when the deployment sets none`);
    return raw;
  };
  const rawPhase = env["OSPREY_PAGES_PHASE"];
  const phase = rawPhase === undefined ? "none" : PHASES.find((one) => one === rawPhase);
  if (phase === undefined) throw new Error("OSPREY_PAGES_PHASE must be alpha, beta, live or none (or left out, which means none)");
  const banner = env["OSPREY_PAGES_BANNER_TEXT"];
  if (banner !== undefined && (banner.trim() === "" || banner.length > MAX_BANNER || /[\r\n]/.test(banner))) {
    throw new Error(`OSPREY_PAGES_BANNER_TEXT must be one line of at most ${MAX_BANNER} characters`);
  }
  const serviceName = name("OSPREY_PAGES_SERVICE_NAME");
  const organisation = name("OSPREY_PAGES_ORGANISATION");
  const marking = env["OSPREY_PAGES_MARKING"];
  if (marking !== undefined && (marking.trim() === "" || marking.length > 64 || /[\r\n]/.test(marking))) {
    throw new Error("OSPREY_PAGES_MARKING must be one line of at most 64 characters, a classification of the handling scheme");
  }
  const markingsMode = env["OSPREY_PAGES_MARKINGS_MODE"];
  if (markingsMode !== undefined && markingsMode.trim() !== "" && markingsMode.trim() !== "off") {
    throw new Error("OSPREY_PAGES_MARKINGS_MODE must be off, or left out (data markings arrive in a later release)");
  }
  const identity = env["OSPREY_PAGES_GOVUK_IDENTITY"];
  if (identity !== undefined && !["", "1", "true", "0", "false"].includes(identity.trim().toLowerCase())) {
    throw new Error("OSPREY_PAGES_GOVUK_IDENTITY must be 1 or true for on, or 0, false or left out for off");
  }
  const on = identity !== undefined && ["1", "true"].includes(identity.trim().toLowerCase());
  // The Welcome's settings (0.7.5, slice H4): the About section's switch, and two http(s) addresses of the organisation's own.
  const about = env["OSPREY_PAGES_WELCOME_ABOUT"];
  if (about !== undefined && !["0", "1"].includes(about)) throw new Error("OSPREY_PAGES_WELCOME_ABOUT must be 1 or 0 (or left out, which means 1)");
  const walkthrough = env["OSPREY_PAGES_DEMO_WALKTHROUGH"];
  if (walkthrough !== undefined && !["0", "1"].includes(walkthrough)) {
    throw new Error("OSPREY_PAGES_DEMO_WALKTHROUGH must be 1 (a demo install) or 0 (or left out, which means off)");
  }
  const address = (setting: string): string | undefined => {
    const raw = env[setting];
    if (raw === undefined) return undefined;
    let ok = false;
    try {
      ok = ["https:", "http:"].includes(new URL(raw).protocol);
    } catch {
      ok = false;
    }
    if (!ok) throw new Error(`${setting} must be an http(s) address`);
    return raw;
  };
  const accountHelp = address("OSPREY_PAGES_ACCOUNT_HELP");
  const serviceStatus = address("OSPREY_PAGES_SERVICE_STATUS");
  return {
    ...(about === "0" ? { welcomeAbout: false } : {}),
    ...(walkthrough === "1" ? { demoWalkthrough: true } : {}),
    ...(accountHelp === undefined ? {} : { accountHelp }),
    ...(serviceStatus === undefined ? {} : { serviceStatus }),
    ...(organisation === undefined ? {} : { organisation }),
    ...(serviceName === undefined ? {} : { serviceName }),
    phase,
    ...(banner === undefined ? {} : { bannerText: banner }),
    ...(marking === undefined ? {} : { marking }),
    ...(markingsMode !== undefined && markingsMode.trim() === "off" ? { singleMarking: true } : {}),
    ...(on ? { govukIdentity: { publicHost: hostOf(env["OSPREY_PAGES_PUBLIC_ORIGIN"]) } } : {}),
  };
}

/** The host of the service's own public origin, or empty when it is not set or not an address (off gov.uk: no crown). */
function hostOf(raw: string | undefined): string {
  if (raw === undefined) return "";
  try {
    return new URL(raw).hostname;
  } catch {
    return "";
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const secret = sessionSecret(env);
  const tree = treeSetting(env);
  const rawDb = env["OSPREY_PAGES_VALKEY_DB"];
  const db = rawDb === undefined ? DEFAULT_PAGES_DB : wholeNumber("OSPREY_PAGES_VALKEY_DB", rawDb, MAX_DB);
  const conduitDb = Number(env["VALKEY_DB"] ?? "0") || 0;
  if (db === conduitDb) {
    throw new Error(
      `OSPREY_PAGES_VALKEY_DB is ${db}, the Conduit's own database: the pages service keeps its sessions ` +
        "in a database of its own, so that nothing of either can be read or flushed as the other's",
    );
  }
  const conduit = conduitAddress(env);
  const stream = streamSettings(env, conduit);
  const forward = forwardSettings(env, conduit);
  const oidc = oidcSettings(env);
  const glyphsDir = glyphsSetting(env);
  const frame = frameSettings(env);
  const sessionHours = sessionHoursSetting(env);
  return {
    frame,
    ...(sessionHours === undefined ? {} : { sessionHours }),
    sessionSecret: secret,
    tree,
    port: wholeNumber("OSPREY_PAGES_PORT", env["OSPREY_PAGES_PORT"] ?? "8090", 65535),
    valkey: {
      host: env["VALKEY_HOST"] ?? "localhost",
      port: wholeNumber("VALKEY_PORT", env["VALKEY_PORT"] ?? "6379", 65535),
      db,
      password: env["VALKEY_PASSWORD"] || undefined,
      tls: ["1", "true", "yes"].includes((env["VALKEY_TLS"] ?? "").toLowerCase()),
    },
    ...(stream ? { stream } : {}),
    ...(oidc ? { oidc } : {}),
    ...(forward ? { forward } : {}),
    ...(glyphsDir !== undefined ? { glyphsDir } : {}),
  };
}
