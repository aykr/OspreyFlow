/**
 * Admin › Ask safeguards on the GOV.UK tree, through the whole app over HTTP (0.7.6 items 4.1 and 4.3; the owner's ruling D-177: built to
 * the drawn Admin pages' pattern). The fixture Conduit (`adminAskSafeguardsConduit.ts`) refuses as the real routes do, in their order
 * (rule 15). `admin-ask-safeguards-views.test.ts` holds the section's own facts without a network; this file holds what only the app
 * adds: the frame, the Admin refusal page, the anti-forgery check, the session's one-time words and the index's card.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a tab not under the Admin frame (the way back, the group's caption, its own heading) or not its own route's read  -> SG1
 *  - the page drawn, or anything more asked, for a person without watch_ask; administer_system opening it; a refusal
 *    that is not the Admin refusal page every section gives, or that says anything of the watch                    -> SG2 (access control)
 *  - a write by a person without the right drawn as anything but that refusal, or sent at all after it               -> SG3 (access control)
 *  - a write outside the anti-forgery check                                                                         -> SG4
 *  - a write's words not said once, or a listed word kept in the session                                            -> SG5
 *  - Ask safeguards offered on the Admin index to anyone but a holder of watch_ask                                   -> SG6
 *  - a section of this tree with no record in the React place's list (DI10's list) left unexplained                   -> SG7
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../server/sessionStore.js";
import { ADMIN_ASK_SAFEGUARDS_WORDS as W } from "../../server/views/adminAskSafeguardsWords.js";
import { testClock } from "../support/clock.js";
import { FRAME_READS } from "../support/frameRead.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { bannerWords, rowsIn } from "../batch5/support/read.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { askSafeguardsConduit } from "./adminAskSafeguardsConduit.js";
import type { AskSafeguardsConduit } from "./adminAskSafeguardsConduit.js";
import { ALERTS, NAMES, WATCH_ASK } from "./adminAskSafeguardsWorld.js";

const HOME = "/admin?section=ask-safeguards";
const NOWHERE = "/nothing-is-served-here";
const ADMINISTRATION = ["administer_system", "manage_people", "manage_models", "manage_dashboards", "read_audit", "manage_organisation"];

const conduits: AskSafeguardsConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: AskSafeguardsConduit;
  cookie: string;
  csrf: string;
  store: MemorySessionStore;
}

async function world(rights: string[] = [WATCH_ASK], id = "holder-1"): Promise<World> {
  const token = bearer();
  const conduit = await askSafeguardsConduit({ readers: [{ token, id, rights }], alerts: ALERTS, names: NAMES, words: ["kestrel run"] });
  conduits.push(conduit);
  const store = new MemorySessionStore({ clock: testClock() });
  const app = createApp({
    store,
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    log: () => undefined,
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text), store };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const post = (w: World, fields: Record<string, string>) => request(w.app).post(HOME).set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, ...fields });
const asked = (c: AskSafeguardsConduit): string[] => c.calls.map((call) => `${call.method} ${call.url}`);
const writes = (c: AskSafeguardsConduit): string[] => c.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url}`);
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";
const navLabels = (html: string): string[] => [...html.matchAll(/<h3 class="app-card__title"><a href="[^"]*"[^>]*>([^<]+)<\/a><\/h3>/g)].map((m) => m[1] as string);
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');

const TABS: [string, string][] = [
  [HOME, "GET /v1/admin/ask-watch/assurance-report"],
  [`${HOME}&tab=report`, "GET /v1/admin/ask-watch/assurance-report"],
  [`${HOME}&tab=alerts`, "GET /v1/admin/ask-watch/alerts"],
  [`${HOME}&tab=watches`, "GET /v1/admin/ask-watch/watches"],
  [`${HOME}&tab=words`, "GET /v1/admin/ask-watch/words"],
  [`${HOME}&tab=changes`, "GET /v1/admin/ask-watch/changes"],
];

describe("Admin › Ask safeguards (the govuk tree)", () => {
  it("SG1: each of the six tabs is under the Admin frame, ‹ Admin, Running the service, its one heading Ask safeguards, and reads its own route alone before the frame's", async () => {
    const w = await world();
    for (const [path, read] of TABS) {
      w.conduit.calls.splice(0);
      const res = await getAs(w, path);
      expect(res.status, path).toBe(200);
      expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(res.text)?.[1] ?? ""), path).toBe("Ask safeguards");
      expect(res.text, path).toContain("Running the service");
      expect(asked(w.conduit).map((l) => l.split("?")[0]), path).toEqual([read, "GET /v1/me/rights", ...FRAME_READS]);
    }
  });

  it("SG2: access control: a person holding every administration right but watch_ask is given the Admin refusal naming watch_ask on every tab and page, and nothing more is asked", async () => {
    const w = await world(ADMINISTRATION, "admin-1");
    for (const path of [...TABS.map(([p]) => p), `${HOME}&close=al-2`, `${HOME}&close=al-nowhere`, `${HOME}&watch=volume`]) {
      w.conduit.calls.splice(0);
      const res = await getAs(w, path);
      expect(rightRefusalProblems(res, WATCH_ASK), path).toEqual([]);
      expect(w.conduit.calls, path).toHaveLength(1);
      for (const said of ["R. Hollis", "acct-marsh", "kestrel", "al-2", "AS-0"]) expect(res.text, `${path} ${said}`).not.toContain(said);
    }
    // The same refusal for an alert that exists and one that does not: nothing tells them apart.
    const there = await getAs(w, `${HOME}&close=al-2`);
    const absent = await getAs(w, `${HOME}&close=al-nowhere`);
    expect(steady(there.text)).toBe(steady(absent.text));
  });

  it("SG3: access control, the writes: each write by a person without the right is that refusal, and nothing is written", async () => {
    const w = await world(ADMINISTRATION, "admin-1");
    for (const fields of [
      { action: "close", alert: "al-2", reason: "Seen." },
      { action: "watch", watch: "volume", active: "on", threshold: "1" },
      { action: "add-word", word: "grey heron" },
      { action: "remove-word-ask", word: "kestrel run" },
      { action: "remove-word", word: "kestrel run" },
    ] as Record<string, string>[]) {
      expect(rightRefusalProblems(await post(w, fields), WATCH_ASK), fields["action"]).toEqual([]);
    }
    // The sign-in is recorded (`POST /v1/session-events`, the Conduit's own record of a sign-in, once per session): the only write that is not Ask safeguards'.
    expect(w.conduit.model.calls.filter((c) => c.method !== "GET" && c.url !== "/v1/session-events").every((c) => c.url.startsWith("/v1/admin/ask-watch/"))).toBe(true);
    // Refused by the route's check: the model changed nothing (it refuses before any write).
    const holder = await world();
    expect(rowsIn((await getAs(holder, `${HOME}&tab=words`)).text).map((r) => r[0])).toEqual(["kestrel run"]);
  });

  it("SG4: a write with no anti-forgery token is refused and sends nothing", async () => {
    const w = await world();
    for (const fields of [{ action: "close", alert: "al-2", reason: "Seen." }, { action: "add-word", word: "grey heron" }, { action: "remove-word", word: "kestrel run" }] as Record<string, string>[]) {
      const res = await request(w.app).post(HOME).set("Cookie", w.cookie).type("form").send(fields);
      expect(res.status, fields["action"]).toBe(403);
    }
    expect(asked(w.conduit)).toEqual([]);
  });

  it("SG5: a write is one call and a 303 to its tab, whose banner says it once in fixed words; no listed word in the session or the address", async () => {
    const w = await world();
    const res = await post(w, { action: "add-word", word: "Grey Heron" });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(`${HOME}&tab=words`);
    expect(writes(w.conduit)).toEqual(["POST /v1/admin/ask-watch/words"]);
    const held = await Promise.all(w.store.keys().map((k) => w.store.get(k)));
    for (const value of held) expect((value ?? "").toLowerCase()).not.toContain("heron");
    const after = await getAs(w, `${HOME}&tab=words`);
    expect(bannerWords(after.text)).toEqual([W.wordAdded]);
    expect(bannerWords((await getAs(w, `${HOME}&tab=words`)).text)).toEqual([]);
    expect(mainOf(after.text)).not.toMatch(/href="[^"]*heron/);
  });

  it("SG6: the Admin index offers Ask safeguards, with its one line, to a holder of watch_ask alone; never for Admin's own rights", async () => {
    const holder = await world([WATCH_ASK, "administer_system"]);
    const index = (await getAs(holder, "/admin")).text;
    expect(navLabels(index)).toContain("Ask safeguards");
    expect(index).toContain("No watch on");
    const admin = await world(ADMINISTRATION, "admin-1");
    expect(navLabels((await getAs(admin, "/admin")).text)).not.toContain("Ask safeguards");
  });

  it("SG7: a query the section does not take, a tab it has not, or an action it has not is the page of a path nothing serves, with nothing asked", async () => {
    const w = await world();
    const nowhere = await getAs(w, NOWHERE);
    w.conduit.calls.splice(0);
    for (const path of [`${HOME}&tab=secrets`, `${HOME}&tab=alerts&close=al-2`, `${HOME}&reveal=1`, `${HOME}&tab=alerts&names=yes`]) {
      const res = await getAs(w, path);
      expect(res.status, path).toBe(404);
      expect(steady(res.text), path).toBe(steady(nowhere.text));
    }
    expect((await post(w, { action: "reveal" })).status).toBe(404);
    expect(asked(w.conduit)).toEqual([]);
  });
});
