/**
 * Admin › People › a person: "What <first name> owns", and the page "What moving <name> would change" (0.7.7 W12; ADR-145 Amendment 8
 * decision 1; the owner's approval of prototype_admin_077, `owns(p)` and `R.movesee`). The proof is the real service for the GOV.UK tree over
 * the People fixture Conduit, which refuses as the real routes do (`GET …/ownership` asks Manage people; `GET …/move?to=` asks Manage the
 * organisation first, then needs `to`, each unit on the list, and the person), in their order.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the section is not between Sign-in and Account, or its rows are not the five drawn                                -> OW1
 *  - a number the page adds, cuts or recounts (the page's numbers are the route's)                                       -> OW2
 *  - "Nothing that needs a new owner." said when the Conduit says something is owned, withheld or in another unit        -> OW3
 *  - a failed or odd read said as none                                                                                  -> OW4
 *  - the link offered to a person who lacks Manage the organisation, or where the directory sets the unit                -> MV1
 *  - the chooser asking the Conduit before a unit is chosen, or offering the unit the person is in                       -> MV2
 *  - the table not the route's numbers, or a null count drawn as none, or any write                                      -> MV3, MV4
 *  - a refusal said by its code, an unknown unit or person or query drawn as a page                                      -> MV5
 *  - a script on either page                                                                                            -> OW5, MV6
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_LIFECYCLE_WORDS } from "../../server/views/adminLifecycleWords.js";
import { ADMIN_PERSON_OWNS_WORDS as OW } from "../../server/views/adminPersonOwnsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { MANAGE_ORGANISATION, MANAGE_PEOPLE, account, adminConduit } from "./adminPeopleConduit.js";
import type { Account, AdminConduit, AdminConduitOptions, Reader } from "./adminPeopleConduit.js";

const BLAKE = "/admin?section=people&person=p-blake";
const MOVE = `${BLAKE}&move=see`;
const NOWHERE = "/nothing-is-served-here";
const UNITS = ["unit-north", "unit-south", "unit-east"];

const conduits: AdminConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

function people(): Account[] {
  return [
    account({ id: "p-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"], clearance: "SECRET", org_unit: "unit-north" }),
    account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north" }),
    account({ id: "p-casey", username: "casey.test", name: "Casey Test", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north" }),
  ];
}

/** What the route sends for a person who owns things; the counts are the route's, the labels are its own words. */
const OWNS = {
  person: "p-blake",
  items: [
    { kind: "view", id: "v-1", investigation_id: "c-fm", label: "A private view of the case Fenwick Moor" },
    { kind: "board", id: "b-1", investigation_id: "c-fm", label: "A shared board of the case Fenwick Moor" },
    { kind: "link_type_proposal", id: "l-1", investigation_id: "c-fm", label: "A proposed link type in the case Fenwick Moor, waiting for a decision" },
  ],
  counts: { view: 3, board: 1, link_type_proposal: 1 },
  withheld: false,
  not_yet_listed: ["promotions waiting for review"],
  only_author_cases: 1,
  only_author_home_cases: 2,
  pipeline_schedules: 1,
  list_schedules: 4,
  other_unit: false,
};
const NONE = { ...OWNS, items: [], counts: {}, only_author_cases: 0, only_author_home_cases: 0, pipeline_schedules: 0, list_schedules: 0 };

interface World {
  app: Express;
  conduit: AdminConduit;
  cookie: string;
}

async function world(options: Partial<Omit<AdminConduitOptions, "readers">> & { reader?: Partial<Reader> } = {}): Promise<World> {
  const token = bearer();
  const { reader, ...rest } = options;
  const conduit = await adminConduit({
    readers: [{ token, rights: [MANAGE_PEOPLE], clearance: "OFFICIAL-SENSITIVE", codes: ["OPEN"], ...reader }],
    people: people(),
    units: UNITS,
    ...rest,
  });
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
  conduit.calls.splice(0);
  return { app, conduit, cookie };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const calls = (c: AdminConduit): string[] => c.calls.map((call) => `${call.method} ${call.url}`);
const nonGets = (c: AdminConduit): string[] => c.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url}`);
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
const isNotFound = async (w: World, res: { status: number; text: string }): Promise<boolean> => res.status === 404 && steady(res.text) === steady((await getAs(w, NOWHERE)).text);
const scriptsOff = (html: string): string[] => {
  const found: string[] = [];
  for (const s of strip(html).matchAll(/<script\b([^>]*)>/g)) if (!/type="application\/json"/.test(s[1] as string)) found.push("a script");
  if (/\son[a-z]+\s*=/i.test(strip(html))) found.push("an event handler");
  return found;
};
/** The section's table, read as rows of "key | value", from the page's markup. */
function tableOf(html: string, heading: string): string[] {
  const d = new JSDOM(mainOf(html)).window.document;
  const h = [...d.querySelectorAll("h2")].find((e) => e.textContent?.trim() === heading);
  let el = h?.nextElementSibling ?? null;
  while (el !== null && !el.matches("table, dl, h2")) el = el.nextElementSibling;
  if (el === null || el.matches("h2")) return [];
  el.querySelectorAll("ul").forEach((u) => u.prepend(" "));
  el.querySelectorAll("li").forEach((li) => li.append(" "));
  return [...el.querySelectorAll("tr, .govuk-summary-list__row")].map((r) => [...r.querySelectorAll("th, td, dt, dd")].map((c) => c.textContent?.replace(/\s+/g, " ").trim() ?? "").join(" | "));
}
/** The text of one section: from its heading to the next. */
function sectionText(html: string, heading: string): string {
  const d = new JSDOM(mainOf(html)).window.document;
  const h = [...d.querySelectorAll("h2")].find((e) => e.textContent?.trim() === heading);
  const parts: string[] = [];
  for (let el = h?.nextElementSibling ?? null; el !== null && el.tagName !== "H2"; el = el.nextElementSibling) parts.push(el.textContent?.replace(/\s+/g, " ").trim() ?? "");
  return parts.join(" ");
}
const headings = (html: string): string[] => [...new JSDOM(mainOf(html)).window.document.querySelectorAll("h2")].map((e) => e.textContent?.trim() ?? "");

describe("What Blake owns (the person's page)", () => {
  it("OW1: after Sign-in and before Account, the intro and the five drawn rows; the cases and schedules are counts, a view or proposal is named as the Conduit names it; one read, no write", async () => {
    const w = await world({ ownership: { "p-blake": OWNS } });
    const res = await getAs(w, BLAKE);
    expect(res.status).toBe(200);
    const h = headings(res.text);
    expect(h.indexOf(OW.heading("Blake"))).toBeGreaterThan(h.indexOf("Sign-in"));
    expect(h.indexOf(OW.heading("Blake"))).toBe(h.indexOf("Account") - 1);
    expect(textOf(mainOf(res.text))).toContain("Check this before you stop Blake signing in. Someone else may need to take it on.");
    expect(tableOf(res.text, OW.heading("Blake"))).toEqual([
      "Cases with no other Author | 3",
      "Private views and sketches | 4 A private view of the case Fenwick Moor A shared board of the case Fenwick Moor",
      "Proposed types waiting for a decision | 1 A proposed link type in the case Fenwick Moor, waiting for a decision",
      "Schedules that run as them | 5",
    ]);
    // D-451 (the owner): reviews waiting for them is removed: no row and no words; the promotions entry keeps its words.
    expect(textOf(mainOf(res.text))).not.toMatch(/Reviews waiting|reviews waiting on them/i);
    expect(textOf(mainOf(res.text))).toContain(ADMIN_LIFECYCLE_WORDS.notYetListed(["promotions waiting for review"]));
    expect(calls(w.conduit).filter((c) => c.includes("/ownership"))).toEqual(["GET /v1/admin/people/p-blake/ownership"]);
    expect(nonGets(w.conduit)).toEqual([]);
  });

  it("OW2: the page's numbers are the route's: counts larger than the items listed are drawn as sent, never recounted from the items", async () => {
    const big = { ...OWNS, counts: { view: 30, board: 12, link_type_proposal: 7 }, only_author_cases: 11, only_author_home_cases: 20, pipeline_schedules: 6, list_schedules: 9 };
    const rows = tableOf((await getAs(await world({ ownership: { "p-blake": big } }), BLAKE)).text, OW.heading("Blake"));
    expect(rows[0]).toBe("Cases with no other Author | 31");
    expect(rows[1]?.startsWith("Private views and sketches | 42")).toBe(true);
    expect(rows[2]?.startsWith("Proposed types waiting for a decision | 7")).toBe(true);
    expect(rows[3]).toBe("Schedules that run as them | 15");
  });

  it("OW3: nothing owned is said once, in the drawn words; withheld items and another unit's share are said in the plan's words, never as nothing", async () => {
    const none = await getAs(await world({ ownership: { "p-blake": NONE } }), BLAKE);
    expect(textOf(mainOf(none.text))).toContain("Nothing that needs a new owner.");
    expect(textOf(mainOf(none.text))).toContain(ADMIN_LIFECYCLE_WORDS.notYetListed(["promotions waiting for review"]));
    expect(textOf(mainOf(none.text))).not.toMatch(/reviews waiting on them/i);
    expect(tableOf(none.text, OW.heading("Blake"))).toEqual([]);
    for (const [over, words] of [[{ withheld: true }, OW.withheld], [{ other_unit: true }, OW.otherUnit]] as const) {
      const said = textOf(mainOf((await getAs(await world({ ownership: { "p-blake": { ...NONE, ...over } } }), BLAKE)).text));
      expect(said).toContain(words);
      expect(said).not.toContain("Nothing that needs a new owner.");
    }
    // A count of one thing owned: the table, not the sentence.
    const one = await getAs(await world({ ownership: { "p-blake": { ...NONE, pipeline_schedules: 1 } } }), BLAKE);
    expect(textOf(mainOf(one.text))).not.toContain("Nothing that needs a new owner.");
    expect(tableOf(one.text, OW.heading("Blake"))[3]).toBe("Schedules that run as them | 1");
  });

  it("OW3b (the owner, 23 December 2026): another unit's share is said in his words, before the Disable offer, beside what is listed, and never what, where or how many", async () => {
    const WORDS = "This person is also the only owner of something in another unit. Ask an administrator of that unit before you stop them signing in.";
    expect(OW.otherUnit).toBe(WORDS);
    const res = await getAs(await world({ ownership: { "p-blake": { ...NONE, other_unit: true, pipeline_schedules: 2 } } }), BLAKE);
    const said = textOf(mainOf(res.text)).replace(/\s+/g, " ");
    expect(said).toContain(WORDS);
    // Before the offer to disable them, and with the listed things drawn beside it.
    expect(said.indexOf(WORDS)).toBeLessThan(said.indexOf("Disable…"));
    expect(tableOf(res.text, OW.heading("Blake"))[3]).toBe("Schedules that run as them | 2");
    // Nothing but the sentence: no count, place or name of the other unit's thing (the Conduit's answer carries a boolean and no more).
    expect(said).not.toMatch(/another unit[^.]*\d/);
    for (const [over, shown] of [[{ other_unit: false }, false], [{ other_unit: true }, true]] as const) {
      const page = textOf(mainOf((await getAs(await world({ ownership: { "p-blake": { ...NONE, ...over } } }), BLAKE)).text));
      expect(page.includes(WORDS)).toBe(shown);
    }
  });

  it("OW4: a read that fails, or is not the route's answer, is said in its place and never as none; the rest of the page is drawn", async () => {
    for (const answer of [{ status: 500, body: { detail: "boom" } }, { status: 200, body: { person: "p-blake", items: [], counts: {} } }, { status: 200, body: { ...OWNS, only_author_cases: -1 } }, { status: 404, body: { detail: "Not Found" } }]) {
      const res = await getAs(await world({ ownership_answer: answer }), BLAKE);
      expect(res.status).toBe(200);
      const said = sectionText(res.text, OW.heading("Blake"));
      expect(said).toBe(`${OW.intro("Blake")} ${OW.unread("Blake")}`);
      expect(textOf(mainOf(res.text))).toContain("Account");
    }
  });

  it("OW5: no script on the page; a person without Manage people is refused as the page is, and the ownership is not asked", async () => {
    const w = await world({ ownership: { "p-blake": OWNS } });
    expect(scriptsOff((await getAs(w, BLAKE)).text)).toEqual([]);
    const without = await world({ ownership: { "p-blake": OWNS }, reader: { rights: [] } });
    const res = await getAs(without, BLAKE);
    expect(rightRefusalProblems(res, MANAGE_PEOPLE)).toEqual([]);
    expect(res.text).not.toContain("Fenwick");
    expect(calls(without.conduit).some((c) => c.includes("/ownership"))).toBe(false);
  });
});

describe("What moving Blake would change (a page of its own)", () => {
  const numbers = { "p-blake": { grants_ending: 5, cases_needing_new_author: 2 } };
  const cases = [
    { id: "c-1", name: "One", unit: "unit-south", dataset: null, authors: [], no_author: true },
    { id: "c-2", name: "Two", unit: "unit-south", dataset: null, authors: [], no_author: true },
    { id: "c-3", name: "Three", unit: "unit-east", dataset: null, authors: [], no_author: true },
  ];

  it("MV1: the link under Save access is offered to a holder of Manage the organisation only, and not where the directory sets the unit", async () => {
    const link = `href="/admin?section=people&amp;person=p-blake&amp;move=see"`;
    const holder = await getAs(await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } }), BLAKE);
    expect(mainOf(holder.text)).toContain(link);
    expect(textOf(mainOf(holder.text))).toContain(OW.linkMove("Blake"));
    const access = headings(holder.text).indexOf("Access");
    expect(access).toBeGreaterThan(-1);
    expect(mainOf(holder.text).indexOf(link)).toBeGreaterThan(mainOf(holder.text).indexOf('id="access"'));
    expect(mainOf((await getAs(await world(), BLAKE)).text)).not.toContain("move=see");
    const entra = await getAs(await world({ sign_in_kind: "entra", administrator_sets: ["clearance"], reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } }), BLAKE);
    expect(mainOf(entra.text)).not.toContain("move=see");
  });

  it("MV2: with no `to` the page is the chooser alone, a plain GET form of the units the person is not in; no table is drawn", async () => {
    const w = await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } });
    const res = await getAs(w, MOVE);
    expect(res.status).toBe(200);
    const d = new JSDOM(mainOf(res.text)).window.document;
    expect(textOf(res.text)).toContain(OW.moveTitle("Blake Sample"));
    const form = d.querySelector("form");
    expect(form?.getAttribute("method")).toBe("get");
    expect(form?.getAttribute("action")).toBe("/admin");
    expect([...d.querySelectorAll("form input[type=hidden]")].map((i) => `${i.getAttribute("name")}=${i.getAttribute("value")}`).sort()).toEqual(["move=see", "person=p-blake", "section=people"]);
    expect([...d.querySelectorAll("input[name=to]")].map((i) => i.getAttribute("value"))).toEqual(["unit-south", "unit-east"]);
    expect(textOf(mainOf(res.text))).toContain(OW.moveTo);
    // The one read of the route is for the right alone, with no unit: a holder is told `to` is missing, and nothing is worked out.
    expect(calls(w.conduit).filter((c) => c.includes("/move"))).toEqual(["GET /v1/admin/people/p-blake/move"]);
    expect(nonGets(w.conduit)).toEqual([]);
    expect(scriptsOff(res.text)).toEqual([]);
    expect(textOf(mainOf(res.text))).not.toContain("Loses");
    const lacking = await world();
    expect(rightRefusalProblems(await getAs(lacking, MOVE), MANAGE_ORGANISATION)).toEqual([]);
  });

  it("MV3: with a unit chosen, the table is the route's numbers: Loses, Gains, Needs a new owner first, Stays the same; one read, no write", async () => {
    const w = await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] }, cases, unit_datasets: { "unit-south": 4 }, move_numbers: numbers, unit_names: { "unit-south": "South desk" } });
    const res = await getAs(w, `${MOVE}&to=unit-south`);
    expect(res.status).toBe(200);
    expect(tableOf(res.text, OW.moveHeading("Blake", "unit-north", "South desk"))).toEqual([
      `Loses | ${OW.loses("Blake", "unit-north", 5)}`,
      "Gains | The cases and datasets of South desk: 2 cases, 4 datasets.",
      "Needs a new owner first | 2 cases with no other Author.",
      "Stays the same | Roles, clearance, and Blake's name on past work",
    ]);
    expect(calls(w.conduit).filter((c) => c.includes("/move"))).toEqual(["GET /v1/admin/people/p-blake/move?to=unit-south"]);
    expect(nonGets(w.conduit)).toEqual([]);
    expect(scriptsOff(res.text)).toEqual([]);
    const none = await getAs(await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } }), `${MOVE}&to=unit-east`);
    expect(tableOf(none.text, OW.moveHeading("Blake", "unit-north", "unit-east"))[2]).toBe("Needs a new owner first | Nothing");
  });

  it("MV4: a count the route does not give (null) is said as not counted, never as none or zero; an answer that is not the route's is said unread", async () => {
    const nulls = { status: 200, body: { units_before: ["unit-north"], units_after: ["unit-south"], units_left: ["unit-north"], units_joined: ["unit-south"], grants_ending: 0, joined_cases: null, joined_datasets: null, cases_needing_new_author: 0 } };
    const res = await getAs(await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] }, move_answer: nulls }), `${MOVE}&to=unit-south`);
    expect(textOf(mainOf(res.text))).toContain("not counted");
    expect(sectionText(res.text, OW.moveHeading("Blake", "unit-north", "unit-south"))).toContain(`${OW.rowGains} The cases and datasets of unit-south: not counted, not counted. ${OW.rowNeeds} Nothing ${OW.rowStays} ${OW.stays("Blake")}`);
    for (const answer of [{ status: 500, body: { detail: "boom" } }, { status: 200, body: { units_before: [] } }]) {
      const odd = await getAs(await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] }, move_answer: answer }), `${MOVE}&to=unit-south`);
      expect(textOf(mainOf(odd.text))).toContain(OW.moveUnread);
    }
  });

  it("MV5: every refusal: without Manage the organisation the right is named and nothing more is asked; an unlisted unit, a missing person, a stray query or a repeated move are the page of a path nothing serves", async () => {
    const without = await world();
    const refused = await getAs(without, `${MOVE}&to=unit-south`);
    expect(rightRefusalProblems(refused, MANAGE_ORGANISATION)).toEqual([]);
    expect(refused.text).not.toContain("Loses");
    const w = await world({ reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } });
    expect(await isNotFound(w, await getAs(w, `${MOVE}&to=unit-nowhere`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, "/admin?section=people&person=p-nobody&move=see&to=unit-south"))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${BLAKE}&move=yes&to=unit-south`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${BLAKE}&move=see&move=see&to=unit-south`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${MOVE}&to[a]=unit-south`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${MOVE}&to=`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `/admin?section=people&move=see&to=unit-south`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${MOVE}&disable=plan`))).toBe(true);
    expect(nonGets(w.conduit)).toEqual([]);
  });

  it("MV6: no script, and the units a person is in are never offered as the place to move to", async () => {
    const two = people().map((p) => (p.id === "p-blake" ? { ...p, org_units: ["unit-north", "unit-east"] } : p));
    const w = await world({ people: two, reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } });
    const res = await getAs(w, `${MOVE}&to=unit-south`);
    expect(scriptsOff(res.text)).toEqual([]);
    const d = new JSDOM(mainOf((await getAs(w, MOVE)).text)).window.document;
    expect([...d.querySelectorAll("input[name=to]")].map((i) => i.getAttribute("value"))).toEqual(["unit-south"]);
  });
});
