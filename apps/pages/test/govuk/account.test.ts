/**
 * The account page on the GOV.UK tree (slice SI1; FUNCTIONS row `sign-in-session`; scenario SG, SG1 to SG7): `GET /account` draws the
 * person's name, clearance, unit, the handling codes they may receive and their roles from one `GET /v1/me`, as the person.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a role said by its id, or the list not the route's                          -> SG1
 *  - the read not the person's, or the browser's headers passed on               -> SG2 (access control)
 *  - the page served before the session                                          -> SG3 (access control)
 *  - a partial list on a refusal or a body that is not the route's              -> SG4
 *  - the person's id (the identity provider's subject) drawn                     -> SG5
 *  - the header's link missing from a page, or not before the sign-out              -> SG6
 *  - a control needing a script                                                  -> SG7
 *  - the unit shown by its key where it has a display name, a unit not the person's asked, or the page failing when the names
 *    cannot be read (D-208)                                                      -> SG8
 *  - (0.7.6, the frozen v9 prototype, adviser 045 item 3) an account field the Conduit did not send drawn (v9's Sign-in name, a Unit
 *    the principal names none of), or the rows not in v9's order and words                                                   -> AV1
 *  - a Signing in row, Sign out everywhere else or a Settings row drawn with no Conduit route behind it                       -> AV2
 *  - Alerts you have claimed offered to a person whose rights do not open Rules and alerts                                     -> AV3 (access control)
 *  - the page not v9's centred column                                                                                         -> AV4
 *
 * The fixture Conduit models the real `GET /v1/me` (`services/api/app.py`'s `me_route`, `MeResponse`): any signed-in person, no right;
 * no bearer, or one it does not know, is 401; another path is 404; another method 405 (rule 15: it refuses what the real one refuses).
 * D-208: `GET /v1/units/display-names` too, as `unit_display_names_route` answers it: only the keys asked, each by its display name
 * (`unitNames` below) or by itself.
 */
import { createServer } from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { accountPage } from "../../server/account.js";
import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ACCOUNT_WORDS, roleSaid } from "../../server/views/accountWords.js";
import { testClock } from "../support/clock.js";
import { FRAME_READS } from "../support/frameRead.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

const SUBJECT = "sub-0000-synthetic-subject";

interface MeConduit {
  url: string;
  calls: { method: string; url: string; headers: IncomingHttpHeaders }[];
  stop(): Promise<void>;
}

/** A case as `GET /v1/investigations` lists it (the route's own row, every field). */
const listing = (id: string): Record<string, unknown> => ({ id, name: `Case ${id}`, level: "editor", created_at: "2026-08-01T09:05:00Z", created_by: "acct-x", created_by_name: null, domains: [], tab_hidden: false, datasets: [], dataset_ids: [] });
type Said = { status: number; body: unknown } | "hang";
let listAnswer: () => Said = () => ({ status: 200, body: [listing("c-1"), listing("c-2")] });
/** D-208: the display names the fixture's units read holds; none by default, so every key answers as itself. */
let unitNames: Record<string, string> = {};
let namesAnswer: (() => Said) | undefined;
/** 082: the deployment's handling scheme (`GET /v1/handling-scheme`, as `HandlingScheme` sends it), the codes' names the page shows. */
const SCHEME = {
  name: "uk-le", classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"],
  handling_codes: { P: { label: "Lawful sharing permitted", dissemination: "permitted" }, C: { label: "Conditions apply", dissemination: "conditional" } },
  action_codes: {}, sanitisation_codes: {},
};
let schemeAnswer: () => Said = () => ({ status: 200, body: SCHEME });
const NAMES_PATH = "/v1/units/display-names";
/** The person's rights, the frame's own read (`GET /v1/me/rights`, `server/places.ts`): Rules and alerts opens with read_alert_queue. */
const RULES_RIGHTS = [...INVESTIGATE_PARTS, "read_alert_queue", "triage_alerts"];
let rightsAnswer: () => Said = () => ({ status: 200, body: { rights: RULES_RIGHTS } });

async function meConduit(token: string, answer: () => { status: number; body: unknown } | "hang"): Promise<MeConduit> {
  const calls: MeConduit["calls"] = [];
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    calls.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers });
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const path = (req.url ?? "").split("?")[0];
    if (path !== "/v1/me" && path !== "/v1/investigations" && path !== NAMES_PATH && path !== "/v1/me/rights" && path !== "/v1/handling-scheme") return send(404, { detail: "Not Found" });
    if (req.method !== "GET") return send(405, { detail: "Method Not Allowed" });
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { detail: "Not authenticated" });
    if (path === NAMES_PATH) {
      const said = namesAnswer?.();
      if (said === "hang") return void req.socket.destroy();
      if (said !== undefined) return send(said.status, said.body);
      const asked = new URL(req.url ?? "", "http://x").searchParams.getAll("unit");
      return send(200, { names: Object.fromEntries(asked.map((k) => [k, unitNames[k] ?? k])) });
    }
    const said = req.url === "/v1/me" ? answer() : req.url === "/v1/me/rights" ? rightsAnswer() : req.url === "/v1/handling-scheme" ? schemeAnswer() : listAnswer();
    if (said === "hang") return void req.socket.destroy();
    send(said.status, said.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${port}`, calls, stop: () => new Promise((resolve) => server.close(() => resolve())) };
}

const ME = {
  id: SUBJECT,
  clearance: "OFFICIAL-SENSITIVE",
  org_unit: "unit-harbour",
  roles: ["analyst", "role:01J9ZX3K-synthetic"],
  receivable_handling_codes: ["P", "C"],
};

const conduits: MeConduit[] = [];
afterEach(async () => {
  listAnswer = () => ({ status: 200, body: [listing("c-1"), listing("c-2")] });
  unitNames = {};
  namesAnswer = undefined;
  rightsAnswer = () => ({ status: 200, body: { rights: RULES_RIGHTS } });
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: MeConduit;
  cookie: string;
  csrf: string;
}

async function world(answer: () => { status: number; body: unknown } | "hang" = () => ({ status: 200, body: ME }), tokenSeen?: string, signInAccount?: string): Promise<World> {
  const token = bearer();
  const conduit = await meConduit(tokenSeen ?? token, answer);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    ...(signInAccount === undefined ? {} : { signInAccount }),
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const res = await request(app).get("/session/sign-in");
  const cookie = cookieFrom(res);
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const get = (w: World, path = "/account") => request(w.app).get(path).set("Cookie", w.cookie);
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
const rowsOf = (html: string): [string, string][] =>
  // 0.7.5 batch 5: the pack's summary list puts white space between a row's key and its value.
  [...mainOf(html).matchAll(/<dt class="govuk-summary-list__key">([\s\S]*?)<\/dt>\s*<dd class="govuk-summary-list__value">([\s\S]*?)<\/dd>/g)].map((m) => [textOf(m[1] as string), textOf(m[2] as string)]);
/** Your work's list, v9's: each item's link and its words. */
const workOf = (html: string): [string, string, string][] => {
  const list = /<h2[^>]*>Your work<\/h2>\s*<ul[^>]*>([\s\S]*?)<\/ul>/.exec(mainOf(html))?.[1] ?? "";
  return [...list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => [/href="([^"]*)"/.exec(m[1] as string)?.[1] ?? "", textOf(/<a [^>]*>([\s\S]*?)<\/a>/.exec(m[1] as string)?.[1] ?? ""), textOf(m[1] as string)]);
};
function stops(html: string): string[] {
  return [...strip(html).matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)].filter((m) => m[1] !== "a" || /\shref=/.test(m[2] as string)).map((m) => `${m[1]}: ${textOf(m[3] ?? "")}`);
}

describe("Your account as the frozen v9 prototype draws it (adviser 045 item 3)", () => {
  it("AV1: the rows are the Conduit's own, in v9's order and words; a field it does not send is not drawn (no Sign-in name; no Unit when it names none)", async () => {
    const res = await get(await world(() => ({ status: 200, body: { ...ME, org_unit: "" } })));
    expect(rowsOf(res.text).map((r) => r[0])).toEqual(["Name", "Clearance", "Handling codes", "Roles"]);
    expect(textOf(mainOf(res.text))).not.toMatch(/Sign-in name/);
    // v9's note under the list: what an administrator changes.
    expect(textOf(mainOf(res.text))).toContain("To change your unit, clearance, codes or roles, ask an administrator.");
    expect(textOf(mainOf(res.text))).not.toMatch(/Changing your account|What each role lets you do/);
  });

  it("AV2: nothing v9 draws that has no Conduit route behind it: no Password, Authenticator app or Signed in on row, no Sign out everywhere else, no Settings", async () => {
    const res = await get(await world(undefined, undefined, "https://id.example.test/realms/osprey/account"));
    const main = mainOf(res.text);
    expect(textOf(main)).not.toMatch(/Password|Authenticator app|Signed in on|Sign out everywhere else|Settings|Email when an alert|Start page|saved views/);
    expect(main).not.toMatch(/<form|<button/);
  });

  it("AV3: access control: Alerts you have claimed is offered only to a person whose rights open Rules and alerts; rights unread offer it to no one", async () => {
    rightsAnswer = () => ({ status: 200, body: { rights: [...INVESTIGATE_PARTS] } });
    const analyst = await get(await world());
    expect(workOf(analyst.text).map((w) => w[1])).toEqual(["Your cases"]);
    expect(mainOf(analyst.text)).not.toContain("/alert-queue");
    rightsAnswer = () => ({ status: 500, body: { detail: "boom" } });
    expect(mainOf((await get(await world())).text)).not.toContain("/alert-queue");
    rightsAnswer = () => ({ status: 200, body: { rights: RULES_RIGHTS } });
    expect(workOf((await get(await world())).text).map((w) => w[1])).toEqual(["Your cases", "Alerts you have claimed"]);
  });

  // Adviser hand-off 054 (D-215) changed this: the page is drawn in the frame's standard column (1040px, centred), its type's, as every
  // standard page; it no longer asks for the window's width and centres itself.
  it("AV4: v9's centred column: the page stands in the frame's standard column (1040px, centred)", async () => {
    const res = await get(await world());
    expect(res.text).toMatch(/<div class="govuk-width-container app-col app-col--standard">\s*<main class="govuk-main-wrapper" data-page="account"/);
  });
});

describe("the account page", () => {
  it("SG1: the summary list: name, clearance, unit, the codes and the roles, a custom role said as A custom role", async () => {
    const w = await world();
    const res = await get(w);
    expect(res.status).toBe(200);
    // v9's order and words (adviser 045 item 3); Your work is v9's list, not rows (`workOf`).
    expect(rowsOf(res.text)).toEqual([
      ["Name", "Alex Example"],
      ["Unit", "unit-harbour"],
      ["Clearance", "OFFICIAL-SENSITIVE"],
      // 082 (p07, as v9 and the rest of the Glass): each code by its name in the deployment's scheme, never its letter.
      ["Handling codes", "Lawful sharing permitted, Conditions apply"],
      ["Roles", `${roleSaid("analyst")}, A custom role`],
    ]);
    expect(roleSaid("analyst")).not.toBe("analyst");
    expect(res.text).not.toContain("role:01J9ZX3K-synthetic");
    expect(res.text).not.toContain("01J9ZX3K");
    expect(accountPage).toMatchObject({ id: "sign-in-session", path: "/account", methods: ["GET"], trees: ["govuk"] });
    // Planted: a role said by its id.
    expect(roleSaid("role:abc")).toBe(ACCOUNT_WORDS.customRole);
    expect(roleSaid("not-a-role")).toBe(ACCOUNT_WORDS.otherRole);
  });

  it("SG24 (082): each code by its name in the scheme; a code it does not name, or a scheme not read, as itself, never left out", async () => {
    expect(rowsOf((await get(await world())).text)).toContainEqual(["Handling codes", "Lawful sharing permitted, Conditions apply"]);
    const saved = schemeAnswer;
    try {
      schemeAnswer = () => ({ status: 200, body: { ...SCHEME, handling_codes: { P: SCHEME.handling_codes.P } } });
      const partly = await world();
      expect(rowsOf((await get(partly)).text)).toContainEqual(["Handling codes", "Lawful sharing permitted, C"]);
      schemeAnswer = () => ({ status: 500, body: { detail: "down" } });
      const unread = await world();
      expect(rowsOf((await get(unread)).text)).toContainEqual(["Handling codes", "P, C"]);
    } finally {
      schemeAnswer = saved;
    }
  });

  it("SG2: access control: one GET /v1/me with the person's bearer, and nothing of the browser's", async () => {
    const w = await world();
    await get(w).set("Origin", "https://browser.example.test").set("Referer", "https://browser.example.test/x").set("X-CSRF-Token", w.csrf).set("X-Forwarded-For", "203.0.113.7");
    // The page's reads (082: the scheme with the unit's name, for the codes' names), then the frame's rights (HM2); the marking strip
    // (SB2) uses the scheme the page read, so it is read once in the render.
    expect(w.conduit.calls.map((c) => `${c.method} ${c.url}`).sort()).toEqual(
      ["GET /v1/me", "GET /v1/investigations", `GET ${NAMES_PATH}?unit=unit-harbour`, ...FRAME_READS].sort(),
    );
    const allowed = new Set(["authorization", "accept", "host", "connection", "user-agent", "accept-language", "accept-encoding", "sec-fetch-mode"]);
    for (const call of w.conduit.calls) {
      for (const header of Object.keys(call.headers)) expect(allowed.has(header), header).toBe(true);
      expect(call.headers["cookie"]).toBeUndefined();
    }
    // Planted: the fixture refuses a bearer it does not know, so a page that sent anyone else's would not draw the list.
    const other = await world(() => ({ status: 200, body: ME }), "a-bearer-of-someone-else");
    const refused = await get(other);
    expect(refused.status).toBe(401);
    expect(rowsOf(refused.text)).toEqual([]);
  });

  it("SG3: access control: unsigned, /account sends the request to sign-in and asks nothing", async () => {
    const w = await world();
    const res = await request(w.app).get("/account");
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/session/sign-in");
    expect(textOf(res.text)).not.toContain("Clearance");
    expect(w.conduit.calls).toEqual([]);
  });

  it("SG4: a 401 is the session's words; a 5xx, an answer that never comes or a body without clearance is the could-not-be-read page, a 502", async () => {
    const ended = await get(await world(() => ({ status: 401, body: { detail: "Not authenticated" } })));
    expect(ended.status).toBe(401);
    expect(textOf(mainOf(ended.text))).toContain(ACCOUNT_WORDS.ended.message);
    expect(rowsOf(ended.text)).toEqual([]);
    for (const answer of [() => ({ status: 500, body: { detail: "boom" } }), () => ({ status: 200, body: { ...ME, clearance: undefined } }), () => "hang" as const]) {
      const res = await get(await world(answer));
      expect(res.status).toBe(502);
      expect(textOf(mainOf(res.text))).toContain(ACCOUNT_WORDS.unreadable.message);
      expect(rowsOf(res.text)).toEqual([]);
      expect(res.text).not.toContain("boom");
    }
  });

  it("SG8: Your work says how many cases are open to the person and links to them; a list the page cannot read is said, never shown as none", async () => {
    listAnswer = () => ({ status: 200, body: [listing("c-1")] });
    const one = await get(await world());
    expect(workOf(one.text)[0]).toEqual(["/cases", "Your cases", "Your cases (1)"]);
    listAnswer = () => ({ status: 200, body: [] });
    expect(workOf((await get(await world())).text)[0]).toEqual(["/cases", "Your cases", "Your cases (0)"]);
    for (const bad of [{ status: 500, body: { detail: "boom" } }, { status: 200, body: [{ id: "c-1" }] }, "hang" as const]) {
      listAnswer = () => bad;
      const res = await get(await world());
      expect(res.status).toBe(200);
      expect(workOf(res.text)[0]).toEqual(["/cases", "Your cases", "Your cases (could not be counted just now)"]);
      expect(textOf(mainOf(res.text))).not.toMatch(/\(0\)/);
      // The person's own details are still there.
      expect(rowsOf(res.text)[0]).toEqual(["Name", "Alex Example"]);
    }
    // A session that has ended while the list is read is the session's words, and no counts.
    listAnswer = () => ({ status: 401, body: { detail: "Not authenticated" } });
    const ended = await get(await world());
    expect(ended.status).toBe(401);
  });

  it("SG8b: Signing in is the sign-in service's own account page, linked, as v9 says it for an organisation's sign-in; Alerts you have claimed links the queue filtered to the person, with no count", async () => {
    const ACCOUNT = "https://id.example.test/realms/osprey/account";
    const res = await get(await world(undefined, undefined, ACCOUNT));
    const main = mainOf(res.text);
    expect(/<h2[^>]*>Signing in<\/h2>/.test(main)).toBe(true);
    expect(rowsOf(res.text).slice(-1)).toEqual([["How you sign in", "With your organisation's account"]]);
    expect(main).toContain('href="' + ACCOUNT + '"');
    expect(workOf(res.text)).toEqual([
      ["/cases", "Your cases", "Your cases (2)"],
      ["/alert-queue?show=mine", "Alerts you have claimed", "Alerts you have claimed"],
    ]);
    // Without a sign-in service set, the section is left out rather than linked to nothing.
    const none = await get(await world());
    expect(mainOf(none.text)).not.toMatch(/Signing in/);
    expect(rowsOf(none.text).map((r) => r[0])).not.toContain("How you sign in");
  });

  it("SG5: the person's id, the identity provider's subject, is nowhere in the page", async () => {
    const res = await get(await world());
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(SUBJECT);
  });

  it("SG6: every page's header links Your account, before the sign-out (the sketches' order, R79 point 1)", async () => {
    const w = await world();
    for (const path of ["/help", "/account", "/accessibility-statement"]) {
      const all = stops((await get(w, path)).text);
      const at = all.indexOf("button: Sign out");
      expect(at, path).toBeGreaterThan(-1);
      expect(all[at - 1], path).toBe("a: Your account");
    }
    const html = strip((await get(w, "/help")).text);
    expect(/<a class="govuk-service-navigation__link app-account__link" href="\/account">Your account<\/a>/.test(html)).toBe(true);
  });

  it("SG7: the page needs no script and holds no control of its own; it answers GET alone", async () => {
    const w = await world();
    const res = await get(w);
    expect(mainOf(res.text)).not.toMatch(/<script|<form|<button|<input|\son[a-z]+=/i);
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const sent = await request(w.app)[method]("/account").set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf });
      expect(sent.status, method).toBe(404);
    }
  });

  it("SG8: the unit by its display name, read for the person's own unit alone; unread, by its key, and the page still drawn (D-208)", async () => {
    unitNames = { "unit-harbour": "Harbour Intelligence Unit", "unit-other": "Another Unit" };
    const w = await world();
    const res = await get(w);
    expect(res.status).toBe(200);
    expect(rowsOf(res.text)).toContainEqual(["Unit", "Harbour Intelligence Unit"]);
    expect(res.text).not.toContain("Another Unit");
    const asked = w.conduit.calls.filter((c) => c.url.startsWith(NAMES_PATH)).map((c) => c.url);
    expect(asked).toEqual([`${NAMES_PATH}?unit=unit-harbour`]);
    // A refused read, a failed one, and a Conduit that drops it: the key, as before D-191, and the page drawn.
    for (const answer of [(): Said => ({ status: 403, body: { detail: "no" } }), (): Said => ({ status: 500, body: null }), (): Said => "hang"]) {
      namesAnswer = answer;
      const again = await get(w);
      expect(again.status).toBe(200);
      expect(rowsOf(again.text)).toContainEqual(["Unit", "unit-harbour"]);
    }
  });
});
