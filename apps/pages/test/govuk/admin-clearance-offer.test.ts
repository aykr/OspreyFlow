/**
 * A clearance is given from the deployment's markings list (0.7.6 item UX19 M6, its page part; ADR-157 decision 6): Invite, a person's
 * access and Register a dashboard offer the clearances `GET /v1/markings` offers the giver (the list's markings not retired, at or below
 * their own by the list's order), each shown by its label and sent by its code, and no longer the handling scheme's levels. The Conduit
 * refuses any other (`MarkingsView.given_refusal` and `above`, rule 3, held by `test_clearances_from_markings_route_store.py`); the
 * fixtures refuse what it refuses (a retired clearance, one on no list: rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the invite offering the scheme's levels, a retired marking, one above the giver's, or a code shown for its label -> CO1;
 *  - a marking only the list holds not given when chosen                                                              -> CO1;
 *  - the markings unread drawing a guessed form                                                                       -> CO2;
 *  - a person's access offering the scheme's levels, or codes for labels                                              -> CO3;
 *  - Register a dashboard offering the scheme's levels, a retired marking, or one above                               -> CO4;
 *  - a dashboard giver whose clearance is on no list drawn a form of guesses                                          -> CO5;
 *  - D-192: a held retired clearance not offered as "<marking> (retired): keep as it is", or kept without the choice being
 *    said to the Conduit, so a unit-only change cannot save                                                          -> CO6;
 *  - the choice offered for a clearance that is not retired, or sent when another clearance is chosen                  -> CO7.
 *
 * Synthetic markings, labels, people and units.
 */
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../server/sessionStore.js";
import { ADMIN_DASHBOARDS_WORDS } from "../../server/views/adminDashboardsWords.js";
import { ADMIN_INVITE_WORDS } from "../../server/views/adminInviteWords.js";
import { choicesOf } from "../batch5/support/read.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { MANAGE_DASHBOARDS, dashboardsConduit } from "./adminDashboardsConduit.js";
import type { DashboardsConduitOptions } from "./adminDashboardsConduit.js";
import { MANAGE_PEOPLE, account, adminConduit } from "./adminPeopleConduit.js";
import type { AdminConduitOptions } from "./adminPeopleConduit.js";

/** A list the handling scheme does not match: PUBLIC is the list's alone, LIMITED is retired, SECRET above the giver. */
const MARKINGS = [
  { code: "PUBLIC", label: "Public" },
  { code: "OFFICIAL", label: "Official" },
  { code: "LIMITED", label: "Limited", retired: true },
  { code: "OFFICIAL-SENSITIVE", label: "Official sensitive" },
  { code: "SECRET", label: "Secret" },
];
const OFFERED = [
  { value: "PUBLIC", label: "Public" },
  { value: "OFFICIAL", label: "Official" },
  { value: "OFFICIAL-SENSITIVE", label: "Official sensitive" },
];

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.();
});

async function signedIn(token: string, conduitUrl: string) {
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const home = await request(app).get("/").set("Cookie", cookie);
  return { app, cookie, csrf: csrfFromPage(home.text) };
}

async function peopleWorld(options: Partial<Omit<AdminConduitOptions, "readers">> = {}) {
  const token = bearer();
  const conduit = await adminConduit({
    readers: [{ token, rights: [MANAGE_PEOPLE], clearance: "OFFICIAL-SENSITIVE", codes: ["OPEN"] }],
    people: [account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north" })],
    units: ["unit-north", "unit-south"],
    markings: MARKINGS,
    ...options,
  });
  stops.push(() => conduit.stop());
  const session = await signedIn(token, conduit.url);
  conduit.calls.splice(0);
  return { conduit, ...session };
}

async function dashboardsWorld(clearance: string, options: Partial<Omit<DashboardsConduitOptions, "readers" | "dashboards">> = {}) {
  const token = bearer();
  const conduit = await dashboardsConduit({ readers: [{ token, rights: [MANAGE_DASHBOARDS], clearance, unit: "North unit" }], dashboards: [], markings: MARKINGS, ...options });
  stops.push(() => conduit.stop());
  const session = await signedIn(token, conduit.url);
  conduit.calls.splice(0);
  return { conduit, ...session };
}

const offered = (html: string) => choicesOf(html, "clearance").map((c) => ({ value: c.value, label: c.label }));

describe("a clearance is given from the markings list (UX19 M6, the page part)", () => {
  it("CO1: Invite offers the list's markings the giver may give, by label, and a marking only the list holds is given", async () => {
    const w = await peopleWorld();
    const form = await request(w.app).get("/admin?section=people&invite=1").set("Cookie", w.cookie);
    expect(form.status).toBe(200);
    expect(offered(form.text)).toEqual(OFFERED);
    const sent = await request(w.app)
      .post("/admin?section=people")
      .set("Cookie", w.cookie)
      .type("form")
      .send({ _csrf: w.csrf, action: "invite", username: "casey.sample", first_name: "Casey", last_name: "Sample", email: "", clearance: "PUBLIC", org_unit: "unit-north", receivable_handling_codes: "OPEN", roles: "analyst" });
    expect(sent.status).toBe(200);
    const posted = w.conduit.calls.filter((c) => c.method === "POST" && c.url === "/v1/admin/people");
    expect(posted.map((c) => (JSON.parse(c.body ?? "{}") as { clearance?: string }).clearance)).toEqual(["PUBLIC"]);
  });

  it("CO2: the markings unread, Invite draws no form and says so", async () => {
    const w = await peopleWorld({ markings_answer: { status: 503, body: { detail: "unavailable" } } });
    const form = await request(w.app).get("/admin?section=people&invite=1").set("Cookie", w.cookie);
    expect(form.status).toBe(502);
    expect(choicesOf(form.text, "clearance")).toEqual([]);
    expect(textOf(form.text)).toContain(ADMIN_INVITE_WORDS.markingsUnread);
  });

  it("CO3: a person's access offers the same, by label, the one held chosen", async () => {
    const w = await peopleWorld();
    const page = await request(w.app).get("/admin?section=people&person=p-blake").set("Cookie", w.cookie);
    expect(page.status).toBe(200);
    expect(offered(page.text)).toEqual(OFFERED);
    expect(choicesOf(page.text, "clearance").filter((c) => c.checked).map((c) => c.value)).toEqual(["OFFICIAL"]);
  });

  it("CO4: Register a dashboard offers the same, by label: not the retired one, none above the giver's", async () => {
    const w = await dashboardsWorld("OFFICIAL-SENSITIVE");
    const form = await request(w.app).get("/admin?section=dashboards&new=1").set("Cookie", w.cookie);
    expect(form.status).toBe(200);
    expect(offered(form.text)).toEqual(OFFERED);
    // The form reads the list; the scheme is read once, by the frame's marking strip alone.
    const reads = w.conduit.calls.map((c) => `${c.method} ${c.url}`);
    expect(reads).toContain("GET /v1/markings");
    expect(reads.filter((r) => r === "GET /v1/handling-scheme")).toHaveLength(1);
  });

  it("CO5: a dashboard giver whose clearance is on no list is told so, and offered nothing", async () => {
    const w = await dashboardsWorld("TOP-NOWHERE");
    const form = await request(w.app).get("/admin?section=dashboards&new=1").set("Cookie", w.cookie);
    expect(choicesOf(form.text, "clearance")).toEqual([]);
    expect(textOf(form.text)).toContain(ADMIN_DASHBOARDS_WORDS.noClearance);
  });

  it("CO6: a held retired clearance is offered first as '(retired): keep as it is'; chosen, a unit-only change saves and says the choice", async () => {
    const retiredOfficial = MARKINGS.map((m) => (m.code === "OFFICIAL" ? { ...m, retired: true } : m));
    const w = await peopleWorld({ markings: retiredOfficial });
    const page = await request(w.app).get("/admin?section=people&person=p-blake").set("Cookie", w.cookie);
    expect(page.status).toBe(200);
    const choices = choicesOf(page.text, "clearance").map((c) => ({ value: c.value, label: c.label, checked: c.checked }));
    expect(choices).toEqual([
      { value: "OFFICIAL", label: "Official (retired): keep as it is", checked: true },
      { value: "PUBLIC", label: "Public", checked: false },
      { value: "OFFICIAL-SENSITIVE", label: "Official sensitive", checked: false },
    ]);
    const sent = await request(w.app)
      .post("/admin?section=people")
      .set("Cookie", w.cookie)
      .type("form")
      .send({ _csrf: w.csrf, person: "p-blake", action: "access", clearance: "OFFICIAL", org_unit: "unit-south", receivable_handling_codes: "OPEN" });
    expect(sent.status).toBe(303);
    const puts = w.conduit.calls.filter((c) => c.method === "PUT").map((c) => JSON.parse(c.body ?? "{}") as Record<string, unknown>);
    expect(puts).toEqual([{ clearance: "OFFICIAL", keep_retired_clearance: true, org_unit: "unit-south", receivable_handling_codes: ["OPEN"] }]);
  });

  it("CO7: no keep choice for a clearance that is not retired, and none sent when another clearance is chosen", async () => {
    const plain = await peopleWorld();
    const page = await request(plain.app).get("/admin?section=people&person=p-blake").set("Cookie", plain.cookie);
    expect(choicesOf(page.text, "clearance").map((c) => c.label)).not.toContainEqual(expect.stringContaining("keep as it is"));
    const retiredOfficial = MARKINGS.map((m) => (m.code === "OFFICIAL" ? { ...m, retired: true } : m));
    const w = await peopleWorld({ markings: retiredOfficial });
    const moved = await request(w.app)
      .post("/admin?section=people")
      .set("Cookie", w.cookie)
      .type("form")
      .send({ _csrf: w.csrf, person: "p-blake", action: "access", clearance: "PUBLIC", org_unit: "unit-north", receivable_handling_codes: "OPEN" });
    expect(moved.status).toBe(303);
    const puts = w.conduit.calls.filter((c) => c.method === "PUT").map((c) => JSON.parse(c.body ?? "{}") as Record<string, unknown>);
    expect(puts).toEqual([{ clearance: "PUBLIC", org_unit: "unit-north", receivable_handling_codes: ["OPEN"] }]);
  });
});
