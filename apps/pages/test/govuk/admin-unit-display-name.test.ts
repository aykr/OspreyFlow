/**
 * A unit's display name on Admin › Organisation and units (the owner's ruling D-191; ADR-145 Amendment 29): the list and a unit's page
 * show what people read for each unit (its display name, else its key); a unit's page says the key, which never changes, and lets a
 * holder of Manage the organisation change the display name with one PUT of exactly `{"display_name"}`. The fixture refuses what the
 * route refuses, in its order (rule 15). Synthetic units and people.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the list or a unit's page showing the key where a display name is set, or not saying the key           -> UD1;
 *  - the change not sent as exactly the display name, not said once, or offered to anyone else              -> UD2;
 *  - a name another unit has, or one too long, not said at the field with the words kept, or sent anyway    -> UD3.
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_UNITS_WORDS as UW } from "../../server/views/adminUnitsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { MANAGE_ORGANISATION, MANAGE_PEOPLE, account, adminConduit } from "./adminPeopleConduit.js";
import type { AdminConduit, AdminConduitOptions } from "./adminPeopleConduit.js";

const NORTH = "north-unit";
const SOUTH = "south-unit";
const SHOWN = "Intelligence unit, North";
const UNITS = "/admin?section=units";
const unitPage = (u: string): string => `${UNITS}&unit=${encodeURIComponent(u)}`;

const stops: AdminConduit[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.stop();
});

async function world(rights: string[], options: Partial<AdminConduitOptions> = {}): Promise<{ app: Express; conduit: AdminConduit; cookie: string; csrf: string }> {
  const token = bearer();
  const conduit = await adminConduit({
    readers: [{ token, rights, clearance: "SECRET", codes: ["OPEN"], unit: NORTH }],
    people: [account({ id: "p-1", username: "p.one", name: "Person One", roles: ["analyst"], org_unit: NORTH })],
    units: [NORTH, SOUTH],
    unit_names: { [NORTH]: SHOWN },
    ...options,
  });
  stops.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const said = (html: string): string => textOf(mainOf(html)).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const linksOf = (html: string): string[] => [...mainOf(html).matchAll(/<a\b[^>]*href="\/admin\?section=units&amp;unit=[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => textOf(m[1] as string).trim());
const puts = (c: AdminConduit): string[] => c.calls.filter((x) => x.method === "PUT").map((x) => `${x.url} ${x.body ?? ""}`);
const post = (w: { app: Express; cookie: string; csrf: string }, fields: Record<string, string>) =>
  request(w.app).post(UNITS).set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, ...fields });

describe("a unit's display name (D-191)", () => {
  it("UD1: the list and a unit's page show the display name, else the key; the unit's page says the key", async () => {
    const w = await world([MANAGE_PEOPLE, MANAGE_ORGANISATION]);
    const list = await request(w.app).get(UNITS).set("Cookie", w.cookie);
    expect(list.status).toBe(200);
    expect(linksOf(list.text)).toEqual([SHOWN, SOUTH]);
    const page = await request(w.app).get(unitPage(NORTH)).set("Cookie", w.cookie);
    expect(page.status).toBe(200);
    expect(said(page.text)).toContain(`${UW.key} ${NORTH}`);
    expect(said(page.text)).toContain(`${UW.displayName} ${SHOWN}`);
    const south = await request(w.app).get(unitPage(SOUTH)).set("Cookie", w.cookie);
    expect(said(south.text)).toContain(`${UW.displayName} ${UW.noDisplayName}`);
  });

  it("UD2: a holder of Manage the organisation changes it with exactly the display name, said once; anyone else is told who can", async () => {
    const w = await world([MANAGE_PEOPLE, MANAGE_ORGANISATION]);
    const sent = await post(w, { action: "name", unit: SOUTH, display_name: "Intelligence unit, South" });
    expect(sent.status).toBe(303);
    expect(sent.headers["location"]).toBe(unitPage(SOUTH));
    expect(puts(w.conduit)).toEqual([`/v1/admin/units/${SOUTH}/display-name {"display_name":"Intelligence unit, South"}`]);
    const after = await request(w.app).get(unitPage(SOUTH)).set("Cookie", w.cookie);
    expect(said(after.text)).toContain(UW.named(SOUTH, "Intelligence unit, South"));
    expect(said((await request(w.app).get(unitPage(SOUTH)).set("Cookie", w.cookie)).text)).not.toContain(UW.named(SOUTH, "Intelligence unit, South"));
    const plain = await world([MANAGE_PEOPLE]);
    const offered = await request(plain.app).get(unitPage(NORTH)).set("Cookie", plain.cookie);
    expect(mainOf(offered.text)).not.toContain('name="display_name"');
    expect(said(offered.text)).toContain(UW.onlyOrganisationNames);
  });

  it("UD3: another unit's name, or one too long, is said at the field with the words kept; too long sends nothing", async () => {
    const w = await world([MANAGE_PEOPLE, MANAGE_ORGANISATION]);
    const taken = await post(w, { action: "name", unit: SOUTH, display_name: "intelligence unit,  north" });
    expect(taken.status).toBe(409);
    expect(said(taken.text)).toContain(UW.displayTaken);
    expect(mainOf(taken.text)).toContain('value="intelligence unit,  north"');
    w.conduit.calls.splice(0);
    const long = await post(w, { action: "name", unit: SOUTH, display_name: "x".repeat(81) });
    expect(long.status).toBe(422);
    expect(said(long.text)).toContain(UW.displayTooLong);
    expect(puts(w.conduit)).toEqual([]);
  });
});
