/**
 * 0.7.5 item 5.4, "How this works" links from every screen. The frozen prototype (v9) links one chapter of the explainer page,
 * `/how-this-works`, from each screen named below, at the end of the sentence or in the paragraph of its own that v9 draws; nothing
 * more is added (the owner's condition 024). Each page is drawn by the real service on its own fixture Conduit, as its own test does.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a link to the wrong chapter, or to `/help`            -> each case names the page, its words and its section
 *  - a link removed, or moved out of its paragraph         -> the same case: the link is found inside the paragraph v9 puts it in
 *  - a link added where v9 shows none (a refusal page)     -> the last case
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { account, adminConduit, MANAGE_ORGANISATION, MANAGE_PEOPLE } from "./adminPeopleConduit.js";
import { MANAGE_PEOPLE as ROLES_RIGHT, rolesConduit } from "./adminRolesConduit.js";
import { byRole, casesConduit } from "./casesConduit.js";
import type { Case } from "./casesConduit.js";
import { CASE as DOSSIER_CASE, dossiersConduit } from "./dossiersConduit.js";
import { documentConduit } from "./documentConduit.js";
import { submittedConduit } from "./submittedConduit.js";

const HOW = "How this works";
const stops: { stop(): Promise<void> }[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.stop();
});

/** The service for the govuk tree against a fixture Conduit, signed in as the one reader whose bearer the fixture knows. */
async function serve(conduit: { url: string; stop(): Promise<void> }, token: string, pages = PAGES): Promise<(path: string) => Promise<string>> {
  stops.push(conduit);
  const app: Express = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages,
    tree: "govuk",
    sessionEvents: { report: async () => undefined, settled: async () => undefined, misses: 0 },
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  await request(app).get("/").set("Cookie", cookie);
  return async (path) => {
    const res = await request(app).get(path).set("Cookie", cookie);
    expect(res.status, path).toBe(200);
    return res.text;
  };
}

/** The links of the page's main part to "How this works" or any `/how-this-works` or `/help` address, each with its paragraph's words. */
function howLinks(html: string): { text: string; href: string; inside: string }[] {
  const main = new JSDOM(html).window.document.querySelector("main");
  return Array.from(main?.querySelectorAll("a") ?? [])
    .filter((a) => /^\/(how-this-works|help)\b/.test(a.getAttribute("href") ?? "") && (a.textContent ?? "").trim().startsWith("How"))
    .map((a) => ({
      text: (a.textContent ?? "").trim(),
      href: a.getAttribute("href") ?? "",
      inside: (a.closest("p")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    }));
}

/** The page has exactly one such link, with these words and this address, inside the paragraph that begins as v9's does. */
function expectLink(html: string, section: string, words: string, paragraph: string): void {
  const found = howLinks(html);
  expect(found.map((l) => [l.text, l.href]), `links on the page: ${JSON.stringify(found)}`).toEqual([[words, `/how-this-works#${section}`]]);
  expect(found[0]?.inside.startsWith(paragraph), `the link's paragraph is "${found[0]?.inside}"`).toBe(true);
  expect(found[0]?.inside.endsWith(words) || paragraph === "", "the link ends its paragraph").toBe(true);
}

const NORTH = "Intelligence unit, North";
const PEOPLE = [account({ id: "p-priya", username: "priya.shah", name: "Priya Shah", roles: ["analyst"], org_unit: NORTH, clearance: "OFFICIAL", receivable_handling_codes: ["H"] })];
const DATASET = { id: "pid", name: "Prison Intelligence Dataset (synthetic demo)" };

describe("5.4: 'How this works' links, from the screens the frozen prototype (v9) links them from", () => {
  it("Admin, the five screens: chapter 'access', the index and the units list in a paragraph of their own", async () => {
    const token = bearer();
    const conduit = await adminConduit({
      readers: [{ token, rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION, "administer_system"], clearance: "SECRET", codes: ["H"], unit: NORTH }],
      people: PEOPLE,
      units: [NORTH],
      cases: [{ id: "c-fm", name: "Fenwick Moor throw-overs", unit: NORTH, dataset: DATASET, authors: [{ id: "p-priya", name: "Priya Shah" }], no_author: false }],
    });
    const get = await serve(conduit, token);
    expectLink(await get("/admin"), "access", "How access works: units, roles, cases and data", "How access works: units, roles, cases and data");
    expectLink(await get("/admin?section=units"), "access", HOW, "How this works");
    expectLink(await get("/admin?section=cases"), "access", HOW, "Every case in your unit.");
    expectLink(await get("/admin?section=people&person=p-priya"), "access", HOW, "Within these, their clearance and handling codes decide");
  });

  it("Admin, Roles and rights: chapter 'access', at the end of the intro", async () => {
    const token = bearer();
    const conduit = await rolesConduit({ readers: [{ token, rights: [ROLES_RIGHT, "administer_system"] }], custom: [] });
    const get = await serve(conduit, token);
    expectLink(await get("/admin?section=roles"), "access", HOW, "");
  });

  it("Submitted data: chapter 'analyst', at the end of the hint under the heading", async () => {
    const token = bearer();
    const conduit = await submittedConduit({
      readers: [{ token, account: "acct-priya", unit: "quay-unit", rights: ["investigate", "submit_data", "verify_submitted"], levels: { "c-quay": "editor" }, clearance: 0 }],
      cases: [{ id: "c-quay", name: "Fenwick Moor throw-overs", owning_unit: "quay-unit", rows: [] }],
    });
    const get = await serve(conduit, token);
    expectLink(await get("/cases/submitted?case=c-quay"), "analyst", HOW, "What this case has added to the board");
  });

  it("Dossiers: chapter 'analyst' (not /help), at the end of the lede", async () => {
    const token = bearer();
    const conduit = await dossiersConduit([{ token, key: "alex" }]);
    const get = await serve(conduit, token, ALL_PAGES);
    expectLink(await get(`/cases/dossiers?case=${DOSSIER_CASE}`), "analyst", HOW, "A dossier is a hypothesis");
  });

  it("Your cases, and a case's settings (Who can work this case): chapter 'analyst', at the end of the paragraph", async () => {
    const token = bearer();
    const harbour: Case = {
      id: "c-harbour", name: "Wharf watch", created_at: "2026-08-01T09:05:00Z", created_by: "acct-author", owning_unit: "harbour-unit", domains: ["fibo"],
      datasets: [{ id: "ds-01HQUAY7", name: "Quay ledger" }], brief: { priority: "", requirements: [] },
      access: { authors: ["acct-author"], names: { "acct-author": "Avery Author" }, directory: {}, dashboards: [], history: [] },
    };
    const conduit = await casesConduit(
      byRole({
        readers: [{ token, unit: "harbour-unit", rights: ["investigate", "work_cases", "create_case"], levels: { "c-harbour": "author" }, account: "acct-author", hidden: [] }],
        cases: [harbour],
        datasets: [{ id: "ds-01HQUAY7", name: "Quay ledger", owning_unit: "harbour-unit" }],
        people: [],
      }),
    );
    const get = await serve(conduit, token);
    expectLink(await get("/cases"), "analyst", HOW, "Every case on your unit");  // v9's intro (hand-off 051)
    expectLink(await get("/cases?case=c-harbour&settings=1"), "analyst", HOW, "Every Analyst in");
    // New case keeps the owner's ruled words (izi 018, p12), straight under its heading.
    expectLink(await get("/cases?new=1"), "analyst", "How cases and data work", "How cases and data work");
  });

  it("A document: chapter 'analyst', at the end of the paragraph under 'What the read found'", async () => {
    const token = bearer();
    const conduit = await documentConduit({
      readers: [{ token, unit: "harbour-unit", rights: ["investigate"], levels: { "c-harbour": "viewer" }, clearance: 2 }],
      cases: [{ id: "c-harbour", owning_unit: "harbour-unit" }],
      documents: [{ id: "d-ledger", case_id: "c-harbour", title: "Quay ledger note", text: "Ada Quill met the Harbour Board.", truncated: false, spans: [], sent_at: null, sender_id: null, recipient_id: null, edge_id: null, event_id: null, media_kind: null, has_file: false }],
    });
    const get = await serve(conduit, token);
    expectLink(await get("/cases/document?case=c-harbour&document=d-ledger"), "analyst", HOW, "A finding is only a suggestion");
  });
});
