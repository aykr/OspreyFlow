/**
 * Admin › API register over HTTP, through the whole app (0.7.7 item API-6, from 0.7.6 API-1; D-378; rules 3, 4, 12). The same facts as
 * `admin-api-register-views.test.ts`, which needs no port; this one listens on one, so it runs where supertest can.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a person without administer_system shown anything, or the right not named, or the file given anyway   -> AH2
 *  - the file not the Conduit's own answer, or not sent as a download                                       -> AH3
 *  - the filter not a plain GET, or not narrowing                                                           -> AH1
 *  - a failure of the Conduit drawn as a page of routes                                                     -> AH4
 *  - the section outside the Admin frame                                                                    -> AH5
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_API_REFERENCE_WORDS as W } from "../../server/views/adminApiReferenceWords.js";
import { testClock } from "../support/clock.js";
import { FRAME_READS } from "../support/frameRead.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { referenceConduit } from "./adminApiReferenceConduit.js";
import type { ReferenceConduit } from "./adminApiReferenceConduit.js";
import { ADMINISTER_SYSTEM, DOCUMENT, ROUTES } from "./adminApiReferenceWorld.js";
import type { ReferenceWorld } from "./adminApiReferenceWorld.js";
import { REGISTER_DOCUMENT } from "./adminApiRegisterFixture.js";

const SECTION = "/admin?section=api-reference";
const conduits: ReferenceConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

interface World {
  app: Express;
  conduit: ReferenceConduit;
  cookie: string;
}
async function world(rights: string[] = [ADMINISTER_SYSTEM], over: Partial<ReferenceWorld> = {}): Promise<World> {
  const token = bearer();
  const conduit = await referenceConduit({ readers: [{ token, rights }], ...over });
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  conduit.model.calls.splice(0);
  return { app, conduit, cookie };
}
const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";
const calls = (w: World): string[] => w.conduit.model.calls.map((c) => `${c.method} ${c.url}`);

describe("Admin › API register (the govuk tree)", () => {
  it("AH1: the routes grouped and collapsed; the filter is a plain GET that narrows; only the one route is read, then the frame's reads", async () => {
    const w = await world();
    const res = await getAs(w, SECTION);
    expect(res.status).toBe(200);
    expect(textOf(mainOf(res.text))).toContain(W.shown(ROUTES, ROUTES, 1));
    expect(mainOf(res.text)).toMatch(/<form method="get" action="\/admin"[^>]*>/);
    // The section's own read, then the Admin page's one rights read for its side navigation, then the frame's (every Admin section's order).
    expect(calls(w)).toEqual(["GET /v1/admin/api-reference", "GET /v1/me/rights", ...FRAME_READS]);
    const narrowed = await getAs(w, `${SECTION}&q=neighbours`);
    expect(textOf(mainOf(narrowed.text))).toContain(W.shown(1, ROUTES, 1));
  });

  it("AH2: a person without administer_system: refused, the right named, nothing drawn, no file, and nothing more asked", async () => {
    const w = await world(["read_audit", "manage_people"]);
    for (const path of [SECTION, `${SECTION}&download=json`, `${SECTION}&q=cases`]) {
      w.conduit.model.calls.splice(0);
      const res = await getAs(w, path);
      expect(rightRefusalProblems(res, ADMINISTER_SYSTEM), path).toEqual([]);
      expect(res.text).not.toContain("/v1/cases");
      expect(res.headers["content-disposition"]).toBeUndefined();
      expect(calls(w), path).toEqual(["GET /v1/admin/api-reference"]);
    }
  });

  it("AH3: the download is the Conduit's document as a file, behind the same right", async () => {
    const w = await world();
    const res = await getAs(w, `${SECTION}&download=json`);
    expect(res.status).toBe(200);
    expect(String(res.headers["content-type"])).toMatch(/^application\/json/);
    expect(String(res.headers["content-disposition"])).toMatch(/^attachment; filename="api-register\.json"$/);
    expect(JSON.parse(res.text)).toEqual(DOCUMENT);
    expect(calls(w)).toEqual(["GET /v1/admin/api-reference"]);
  });

  it("AH4: a failure of the Conduit is said, with no route drawn and no file", async () => {
    const w = await world([ADMINISTER_SYSTEM], { fail: 500 });
    for (const path of [SECTION, `${SECTION}&download=json`]) {
      const res = await getAs(w, path);
      expect(res.status, path).toBe(502);
      expect(textOf(mainOf(res.text))).toContain(W.unreadable);
      expect(res.text).not.toContain("data-api=\"route\"");
      expect(res.headers["content-disposition"]).toBeUndefined();
    }
  });

  it("AH5: the Admin frame: Running the service as its caption, API register its heading", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, SECTION)).text);
    expect(/<span class="govuk-caption-m">([\s\S]*?)<\/span>/.exec(main)?.[1]?.trim()).toBe("Running the service");
    expect(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(main)?.[1]?.replace(/<[^>]+>/g, "").trim()).toBe("API register");
  });

  it("AH6: the register's views and a route's own page: a holder is served them, one without the right is refused with the words the route gives", async () => {
    const holder = await world([ADMINISTER_SYSTEM], { document: REGISTER_DOCUMENT });
    const route = "&route=GET%20%2Fv1%2Finvestigations";
    for (const path of [SECTION, SECTION + "&view=out", SECTION + "&view=kept", SECTION + "&view=changed", SECTION + route]) {
      expect((await getAs(holder, path)).status, path).toBe(200);
    }
    expect(textOf(mainOf((await getAs(holder, SECTION + route)).text))).toContain("Lists the cases the person holds a level on");
    const other = await world(["read_audit", "manage_people"], { document: REGISTER_DOCUMENT });
    for (const path of [SECTION, SECTION + "&view=out", SECTION + "&view=kept", SECTION + route, SECTION + "&mode=who"]) {
      other.conduit.model.calls.splice(0);
      const res = await getAs(other, path);
      expect(rightRefusalProblems(res, ADMINISTER_SYSTEM), path).toEqual([]);
      expect(res.text).not.toContain("/v1/investigations");
      expect(calls(other), path).toEqual(["GET /v1/admin/api-reference"]);
    }
  });
});
