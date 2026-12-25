/**
 * Ask AI beside Search on every page with the frame (adviser hand-off 053; the frozen v9 prototype, D-151: "Search and Ask AI side by
 * side on every screen ... both cover the help"; ADR-098 Amendment 18, PROPOSED, D-218). The button is the frame's, in its one row
 * (`views/context-bar.njk`), never a page's own:
 *
 *  - outside a case it reads "Ask AI" and opens Ask's start page of the help guides (`/help/ask`); inside a case it is the case's own,
 *    "Ask AI about this case", as before;
 *  - it is drawn for anyone whose rights hold `ask_model`, read once by the frame (`GET /v1/me/rights`), as Search follows its right;
 *    without it, or with the rights unread, it is not drawn at all (hidden, not disabled). The built-in roles are read from the
 *    one roles table (`roleTable.json`, written from `ROLE_TABLE`): the Analyst, and since the owner's D-221 (adviser hand-off 055) the Data
 *    engineer and the Administrator, hold `ask_model`, so each sees it; a custom role without it does not, one granted it does;
 *  - on Home, whose row draws no search, it is beside Home's own Search in the page, as v9 draws it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a page with the frame and no Ask for a holder of `ask_model` (a page the row does not reach, a page drawing its own)      -> AE1
 *  - Ask drawn for a person whose rights do not hold `ask_model` (a custom role without it), or disabled instead of absent      -> AE1
 *  - `ask_model` taken from a built-in role (D-221: the Data engineer's, the Administrator's)                                   -> AE1
 *  - Ask outside a case going anywhere but the help's start page, or reading "Ask AI about this case"                         -> AE1
 *  - Home's Ask missing beside its Search, or a second search drawn in Home's row                                              -> AE2
 *  - the case's own Ask changed (its words, its address), or the help's Ask drawn inside a case beside it                       -> AE3
 *  - the sweep reaching too few pages to mean anything (Your cases, a Load data page, an Admin page, Help, Home, Your account) -> AE1
 */
import { readFileSync } from "node:fs";

import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../server/app.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { closeAll, openPage, recording } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { testClock } from "../support/clock.js";
import { fakeConduit } from "../support/fakeConduit.js";
import type { FakeConduit } from "../support/fakeConduit.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";

vi.setConfig({ testTimeout: 180_000 });

/** The built-in roles' rights as the Conduit gives them: the one roles table (`ROLE_TABLE`, RR-1 F2), as the pages read it
 * (`roleTable.json`, written from it), so this test keeps no copy that could drift. */
function roleRights(role: "analyst" | "data_engineer" | "osprey-admin"): string[] {
  const table = JSON.parse(
    readFileSync(new URL("../../../../packages/glass-shared/src/admin/roleTable.json", import.meta.url), "utf8"),
  ) as { roles: { id: string; rights: Record<string, string[]> }[] };
  const found = table.roles.find((r) => r.id === role);
  if (found === undefined || Object.keys(found.rights).length === 0) throw new Error(`no ${role} in roleTable.json`);
  return Object.keys(found.rights);
}

const ANALYST = roleRights("analyst");
const ENGINEER = roleRights("data_engineer");
/** A custom role (Admin › Roles) for loading data without `ask_model`, and the same role granted it: the right, not the role. */
const CUSTOM = ENGINEER.filter((r) => r !== "ask_model");
const CUSTOM_GRANTED = [...CUSTOM, "ask_model"];
/** The built-in administrator (`osprey-admin`), and a custom role for administering without `ask_model`. */
const ADMIN = roleRights("osprey-admin");
const CUSTOM_ADMIN = ADMIN.filter((r) => r !== "ask_model");

/** The people swept, whether Ask is theirs, and the pages each sweep must reach with the frame drawn, or it proves nothing: Home, Your
 * cases, Help and Your account for everyone; Load data's pages for the engineers; Admin's for the administrators. */
const PEOPLE: readonly (readonly [string, string[], boolean, string[]])[] = [
  ["analyst", ANALYST, true, ["/", "/cases", "/help", "/account", "/alert-queue"]],
  // Hand-off 055: the Load data pages seat 2 changed (053's D-229, 055's screening lists) show Ask for the engineer as well.
  ["engineer", ENGINEER, true, ["/", "/cases", "/help", "/account", "/studio", "/studio/pipelines", "/studio/publish", "/studio/publish-export", "/studio/screening-lists", "/studio/verify", "/studio/review-submitted"]],
  ["administrator", ADMIN, true, ["/", "/help", "/account", "/admin"]],
  ["custom role without ask_model", CUSTOM, false, ["/", "/cases", "/help", "/account", "/studio", "/studio/pipelines", "/studio/publish", "/studio/publish-export", "/studio/screening-lists", "/studio/verify", "/studio/review-submitted"]],
  ["custom role granted ask_model", CUSTOM_GRANTED, true, ["/", "/cases", "/help", "/account", "/studio", "/studio/pipelines"]],
  ["custom administering role without ask_model", CUSTOM_ADMIN, false, ["/", "/help", "/account", "/admin"]],
];

const conduits: FakeConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
  await closeAll();
});

interface Drawn {
  path: string;
  doc: Document;
}

/** Every page the service serves at a plain GET (no case named), as this person; those answered 200 with the frame's row. */
async function sweep(rights: string[]): Promise<Drawn[]> {
  const token = bearer();
  const conduit = await fakeConduit([{ token, rights, cases: [] }]);
  conduits.push(conduit);
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  // Home is the service's own `/` (`app.ts`), not a page module; every other page is one.
  const paths = [...new Set(["/", ...ALL_PAGES.filter((p) => p.methods.includes("GET") && (p.trees ?? ["govuk"]).includes("govuk")).map((p) => p.path)])].sort();
  const drawn: Drawn[] = [];
  for (const path of paths) {
    const res = await request(app).get(path).set("Cookie", cookie);
    if (res.status !== 200 || typeof res.text !== "string") continue;
    const doc = new JSDOM(res.text, { url: `https://pages.test${path}` }).window.document;
    if (doc.querySelector("[data-context-bar]") === null) continue;
    drawn.push({ path, doc });
  }
  return drawn;
}

/** `rec` with the person's rights answered as `rights`. */
function withRights(rec: string, rights: string[]): Recording {
  const base = recording(rec);
  return { answers: [{ request: "GET /v1/me/rights", status: 200, body: { rights } }, ...base.answers.filter((a) => a.request !== "GET /v1/me/rights")] };
}

const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The Ask AI links of a page, wherever they are, by their words and address. */
const asks = (doc: Document): { words: string; href: string | null; inRow: boolean }[] =>
  Array.from(doc.querySelectorAll("a")).filter((a) => a.querySelector("[data-ai-mark]") !== null && /Ask AI/.test(words(a)))
    .map((a) => ({ words: words(a).replace(/^AI\s*/, ""), href: a.getAttribute("href"), inRow: a.closest("[data-context-bar]") !== null }));

describe("Ask AI beside Search on every page with the frame (hand-off 053)", () => {
  it("AE1: every page with the frame carries Ask AI for an Analyst, a Data engineer and an Administrator (D-221), and a custom role granted ask_model; none without it", async () => {
    expect(ANALYST).toContain("ask_model");
    // D-221: the built-in Data engineer and Administrator hold it.
    expect(ENGINEER).toContain("ask_model");
    expect(ADMIN).toContain("ask_model");
    for (const [who, rights, shown, mustReach] of PEOPLE) {
      const drawn = await sweep([...rights]);
      const reached = new Set(drawn.map((d) => d.path));
      for (const path of mustReach) expect(reached.has(path), `${who}: the sweep did not reach ${path}`).toBe(true);
      expect(drawn.length, who).toBeGreaterThan(8);
      for (const { path, doc } of drawn) {
        const found = asks(doc);
        if (!shown) {
          // Hidden, not disabled: no Ask link, no disabled button standing in for it.
          expect(found, `${who} on ${path}`).toEqual([]);
          expect(doc.querySelector("[data-context-bar] [aria-disabled], [data-context-bar] button[disabled]"), `${who} on ${path}`).toBeNull();
          continue;
        }
        expect(found, `${who} on ${path}`).toHaveLength(1);
        const [ask] = found;
        expect(ask?.words, `${who} on ${path}`).toBe("Ask AI");
        expect(ask?.href, `${who} on ${path}`).toBe("/help/ask");
        // In the row beside Search, except on Home, where it is beside Home's own Search in the page.
        expect(ask?.inRow, `${who} on ${path}`).toBe(path !== "/");
      }
    }
  });

  it("AE2: on Home, Ask AI is beside Home's Search in the page, and the row draws neither", async () => {
    const [home] = (await sweep(ANALYST)).filter((d) => d.path === "/");
    const doc = (home as Drawn).doc;
    const row = doc.querySelector("[data-context-bar]");
    expect(row?.querySelector("form[role=search]")).toBeNull();
    expect(asks(doc).filter((a) => a.inRow)).toEqual([]);
    const search = doc.querySelector("main form[role=search]");
    const ask = Array.from(doc.querySelectorAll("main a")).find((a) => /Ask AI/.test(words(a)));
    expect(search).not.toBeNull();
    expect(ask?.getAttribute("href")).toBe("/help/ask");
    // Beside it: Search, then Ask AI, in one part.
    expect(search?.parentElement).toBe(ask?.parentElement);
    expect(search?.compareDocumentPosition(ask as Element)).toBe(4);
  });

  it("AE3: inside a case the button is the case's own, as before, and the help's Ask is not drawn beside it", async () => {
    const page = await openPage("/cases?case=c-quay", { recording: withRights("case-page", ANALYST) });
    const doc = new JSDOM(page.html).window.document;
    const found = asks(doc);
    expect(found.map((a) => a.words)).toEqual(["Ask AI about this case"]);
    expect(found[0]?.href).toBe("/cases/ask?case=c-quay");
  });
});
