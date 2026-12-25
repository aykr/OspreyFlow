/**
 * Admin's access pages on the GOV.UK tree (the owner's rulings R89 and R90 of 5 December 2026; ADR-145 Amendment 21, ADR-052
 * Amendments 13 and 14; the prototype's screens, wave 2f): Organisation and units, Cases with Change Author, a person's "What <name> can
 * reach" and unit choice. Each against a fixture Conduit that refuses what the real routes refuse, in their order
 * (`adminPeopleConduit.ts`; rule 15). The cases a dashboard pulled went with dashboard accounts (0.7.7 item 8.3).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a unit's counts, the people not on the list or the organisation's name not drawn                      -> OU1
 *  - a unit added with more than its name, a duplicate or a blank name not said in words, the words lost    -> OU2
 *  - Remove offered for a unit something belongs to, a refused removal not said                            -> OU3
 *  - the section offered or answered without manage_people                                                 -> OU4
 *  - a case's dataset, unit or Author not drawn, No Author not flagged, anything of the case's contents     -> CA1
 *  - Change Author sending anything but the account, a refusal said in the route's words                   -> CA2
 *  - Admin › Cases without administer_system                                                               -> CA3
 *  - a person's reach missing a part, or the unit typed rather than chosen from the list                   -> PR1
 *  - a script, a hidden field a script would show                                                          -> OA1
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_CASES_WORDS as CW } from "../../server/views/adminCasesWords.js";
import { PRIVATE_RULES_WORDS as PRW } from "../../server/views/adminPrivateRulesWords.js";
import { ADMIN_PERSON_WORDS as PW } from "../../server/views/adminPersonWords.js";
import { ADMIN_UNITS_WORDS as UW } from "../../server/views/adminUnitsWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { choicesOf } from "../batch5/support/read.js";
import { account, adminConduit, MANAGE_ORGANISATION, MANAGE_PEOPLE } from "./adminPeopleConduit.js";
import type { AdminConduit, AdminConduitOptions } from "./adminPeopleConduit.js";

const UNITS = "/admin?section=units";
const CASES = "/admin?section=cases";

/** The Admin frame of the 6 December prototype (the adviser's NOTE_ADMIN_FRAME): the back link, the caption, the one heading. */
function adminFrameOf(html: string): { back: { text: string; href: string } | undefined; caption: string | undefined; h1: string | undefined; sectionList: boolean } {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
  // GOV.UK's back link: its address and its class in either order.
  const back = /<a\b(?=[^>]*class="govuk-back-link")[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(main);
  return {
    back: back ? { href: (back[1] as string).replace(/&amp;/g, "&"), text: textOf(back[2] as string).replace(/\s+/g, " ").trim() } : undefined,
    caption: /<span class="govuk-caption-m">([\s\S]*?)<\/span>/.exec(main)?.[1]?.trim(),
    h1: /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(main)?.[1]?.replace(/<[^>]+>/g, "").trim(),
    sectionList: /aria-label="Admin sections"/.test(html),
  };
}
const NOWHERE = "/nothing-is-served-here";
const NORTH = "Intelligence unit, North";
const SOUTH = "Intelligence unit, South";

const stops: { stop(): Promise<void> }[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.stop();
});

const PEOPLE = [
  account({ id: "p-priya", username: "priya.shah", name: "Priya Shah", roles: ["analyst"], org_unit: NORTH, clearance: "OFFICIAL", receivable_handling_codes: ["H"] }),
  account({ id: "p-alex", username: "alex.morgan", name: "Alex Morgan", roles: ["analyst"], org_unit: NORTH }),
  account({ id: "p-rae", username: "rae.viewer", name: "Rae Viewer", roles: ["reports_viewer"], org_unit: NORTH }),
  account({ id: "p-chris", username: "chris.byrne", name: "Chris Byrne", roles: ["analyst"], org_unit: NORTH, enabled: false }),
  account({ id: "p-kim", username: "kim.hart", name: "Kim Hart", roles: ["analyst"], org_unit: "Intel North" }),
];

const CASE_ROWS = (): NonNullable<AdminConduitOptions["cases"]> => [
  { id: "c-fm", name: "Fenwick Moor throw-overs", unit: NORTH, dataset: { id: "pid", name: "Prison Intelligence Dataset (synthetic demo)" }, authors: [{ id: "p-priya", name: "Priya Shah" }], no_author: false },
  { id: "c-oc", name: "Old contraband review", unit: NORTH, dataset: { id: "pid", name: "Prison Intelligence Dataset (synthetic demo)" }, authors: [{ id: "p-chris", name: "Chris Byrne" }], no_author: true },
  { id: "c-south", name: "East's own case", unit: "Intelligence unit, East", dataset: null, authors: [{ id: "p-sam", name: "Sam South" }], no_author: false },
  { id: "c-home", name: "Prison Intelligence Dataset (synthetic demo)", unit: NORTH, dataset: { id: "pid", name: "Prison Intelligence Dataset (synthetic demo)" }, authors: [], no_author: true, home: true },
];

interface World {
  options: Partial<AdminConduitOptions>;
  app: Express;
  conduit: AdminConduit;
  cookie: string;
  csrf: string;
}

async function world(rights: string[] = [MANAGE_PEOPLE, "administer_system"], options: Partial<AdminConduitOptions> = {}, unit = NORTH, roles?: string[]): Promise<World> {
  const token = bearer();
  const conduit = await adminConduit({
    // The access pages review M3: the administrator is of a unit, and every read is held to it as the real routes are.
    readers: [{ token, rights, clearance: "SECRET", codes: ["H"], unit, ...(roles ? { roles } : {}) }],
    people: PEOPLE.map((p) => ({ ...p })),
    units: [NORTH, SOUTH],
    cases: CASE_ROWS(),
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
  return { options, app, conduit, cookie, csrf: csrfFromPage(home.text) };
}

const getAs = (w: { app: Express; cookie: string }, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const postTo = (w: { app: Express; cookie: string; csrf: string }, path: string, fields: Record<string, string | string[]>) => {
  const pairs: [string, string][] = [["_csrf", w.csrf]];
  for (const [k, v] of Object.entries(fields)) for (const one of Array.isArray(v) ? v : [v]) pairs.push([k, one]);
  return request(w.app).post(path).set("Cookie", w.cookie).type("form").send(new URLSearchParams(pairs).toString());
};
const writes = (c: { calls: { method: string; url: string; body?: string }[] }): string[] => c.calls.filter((x) => x.method !== "GET").map((x) => `${x.method} ${x.url} ${x.body ?? ""}`.trim());
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const said = (html: string): string => textOf(mainOf(html)).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const tableRows = (html: string): string[] =>
  [...(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/.exec(mainOf(html))?.[1] ?? "").matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((r) =>
    [...(r[1] as string).matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/&quot;/g, '"').replace(/\s+/g, " ").trim()).join(" | "),
  );
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
async function isNotFound(w: World, res: { status: number; text: string }): Promise<boolean> {
  const nowhere = await getAs(w, NOWHERE);
  return res.status === 404 && steady(res.text) === steady(nowhere.text);
}
const scriptsOff = (html: string): string[] => {
  const found: string[] = [];
  for (const s of strip(html).matchAll(/<script\b([^>]*)>/g)) if (!/type="application\/json"/.test(s[1] as string)) found.push("a script");
  if (/\son[a-z]+\s*=/i.test(strip(html))) found.push("an event handler");
  return found;
};

describe("Admin › Organisation and units (R89)", () => {
  it("OU1: the organisation's name with Change, each unit with its people, datasets and cases, and each person whose unit is not on the list", async () => {
    const w = await world();
    const res = await getAs(w, UNITS);
    expect(res.status).toBe(200);
    // Review S1: the administrator's own unit is counted; another unit is named, not counted.
    expect(tableRows(res.text)).toEqual([`${NORTH} | 4 | 0 | 3`, `${SOUTH} | ${UW.notCounted} | ${UW.notCounted} | ${UW.notCounted}`]);
    expect(said(res.text)).toContain(UW.notOnTheList(1));
    expect(said(res.text)).toContain(UW.personNotOnTheList("Kim Hart", "Intel North"));
    expect(mainOf(res.text)).toContain('href="/admin?section=themes"');
    expect(said(res.text)).toContain(UW.unitsSays);
    // Another unit's counts not sent are said as not counted, never as none.
    const uncounted = await world(undefined, { units_answer: { status: 200, body: { units: [{ name: SOUTH, display_name: SOUTH, people: null, datasets: null, cases: null }], not_on_the_list: [] } } });
    expect(tableRows((await getAs(uncounted, UNITS)).text)).toEqual([`${SOUTH} | ${UW.notCounted} | ${UW.notCounted} | ${UW.notCounted}`]);
  });

  it("OU2: Add a unit is one POST of exactly the name, a 303 and a banner said once; a duplicate or a blank name is said at the field, the words kept", async () => {
    // ADR-145 Amendment 25 (R126): a holder of Manage the organisation adds a unit.
    const w = await world([MANAGE_PEOPLE, "administer_system", MANAGE_ORGANISATION]);
    const done = await postTo(w, UNITS, { action: "add", name: "  Intelligence unit, East " });
    expect([done.status, done.headers["location"]]).toEqual([303, UNITS]);
    expect(writes(w.conduit)).toEqual(['POST /v1/admin/units {"name":"  Intelligence unit, East "}']);
    const after = await getAs(w, UNITS);
    expect(said(after.text)).toContain(UW.added("Intelligence unit, East"));
    expect(said((await getAs(w, UNITS)).text)).not.toContain(UW.added("Intelligence unit, East"));
    for (const [typed, sentence, status] of [["intelligence UNIT,  north", UW.taken, 409], ["   ", UW.enterName, 422], ["x".repeat(61), UW.tooLong, 422]] as const) {
      w.conduit.calls.splice(0);
      const res = await postTo(w, UNITS, { action: "add", name: typed });
      expect(res.status, typed).toBe(status);
      expect(mainOf(res.text), typed).toMatch(/govuk-error-summary/);
      expect(said(res.text), typed).toContain(sentence);
      expect(/<input\b[^>]*id="unit-name"[^>]*>/.exec(mainOf(res.text))?.[0], typed).toContain(`value="${typed}"`);
      expect(res.text, typed).not.toContain("unit_taken");
    }
  });

  it("OU3: a unit's page offers Remove only when nothing belongs to it; a removal is one DELETE, a 303 and a banner; a refused one is said", async () => {
    const w = await world();
    // A holder of Manage the organisation (C3) is told North cannot be removed while something belongs to it, with no form.
    const holder = await world([MANAGE_PEOPLE, "administer_system", MANAGE_ORGANISATION]);
    const north = await getAs(holder, `${UNITS}&unit=${encodeURIComponent(NORTH)}`);
    expect(north.status).toBe(200);
    expect(said(north.text)).toContain(UW.notRemovable);
    // No Remove form (the holder's form to change the unit's display name, D-191, is there).
    expect(mainOf(north.text)).not.toMatch(/name="action" value="remove"/);
    // Another unit is not counted for this administrator (review S1): its page says so.
    const south = await getAs(w, `${UNITS}&unit=${encodeURIComponent(SOUTH)}`);
    expect(said(south.text)).toContain(UW.notCounted);
    // C3 (R101): Remove is offered to a holder of Manage the organisation alone. South's own administrator without it sees South
    // counted and empty, and is told who can remove it, with no form; a removal sent all the same is refused and said.
    const plain = await world(undefined, {}, SOUTH);
    const theirs = await getAs(plain, `${UNITS}&unit=${encodeURIComponent(SOUTH)}`);
    expect(said(theirs.text)).toContain(UW.onlyOrganisation);
    expect(mainOf(theirs.text)).not.toMatch(/<form\b/);
    // The C3 review's S2: no "Remove this unit" heading over a part that can never apply to them.
    expect(said(theirs.text)).not.toContain(UW.removeHeading);
    expect(said(north.text)).toContain(UW.removeHeading);
    const notTheirs = await postTo(plain, UNITS, { action: "remove", unit: SOUTH });
    expect(notTheirs.status).toBe(403);
    expect(said(notTheirs.text)).toContain(UW.onlyOrganisation);
    // A holder sees it counted and empty: Remove is offered and done.
    const s = await world([MANAGE_PEOPLE, "administer_system", MANAGE_ORGANISATION], {}, SOUTH);
    const own = await getAs(s, `${UNITS}&unit=${encodeURIComponent(SOUTH)}`);
    expect(said(own.text)).toContain(UW.removable);
    s.conduit.calls.splice(0);
    const gone = await postTo(s, UNITS, { action: "remove", unit: SOUTH });
    expect([gone.status, gone.headers["location"]]).toEqual([303, UNITS]);
    expect(writes(s.conduit)).toEqual([`DELETE /v1/admin/units/${encodeURIComponent(SOUTH)}`]);
    expect(said((await getAs(s, UNITS)).text)).toContain(UW.removed(SOUTH));
    const refused = await postTo(await world([MANAGE_PEOPLE, MANAGE_ORGANISATION]), UNITS, { action: "remove", unit: NORTH });
    expect(refused.status).toBe(409);
    expect(said(refused.text)).toContain(UW.notEmpty);
    expect(await isNotFound(w, await getAs(w, `${UNITS}&unit=No%20such%20unit`))).toBe(true);
  });

  it("OU6: an administrator without Manage the organisation sees the list alone, told who can add a unit; an add sent all the same is refused and said, nothing added (R126)", async () => {
    const w = await world();
    const res = await getAs(w, UNITS);
    expect(res.status).toBe(200);
    expect(tableRows(res.text)).toEqual([`${NORTH} | 4 | 0 | 3`, `${SOUTH} | ${UW.notCounted} | ${UW.notCounted} | ${UW.notCounted}`]);
    expect(mainOf(res.text)).not.toMatch(/<form\b/);
    expect(mainOf(res.text)).not.toContain('id="unit-name"');
    expect(said(res.text)).not.toContain(UW.addHeading);
    expect(said(res.text)).toContain(UW.onlyOrganisationAdds);
    w.conduit.calls.splice(0);
    const sent = await postTo(w, UNITS, { action: "add", name: "Intelligence unit, East" });
    expect(sent.status).toBe(403);
    expect(said(sent.text)).toContain(UW.onlyOrganisationAdds);
    expect(said((await getAs(w, UNITS)).text)).not.toContain("Intelligence unit, East");
  });

  it("OU5: a holder of Manage the organisation sees every unit's people, datasets and cases counted (C3, R101)", async () => {
    const w = await world([MANAGE_PEOPLE, MANAGE_ORGANISATION]);
    const res = await getAs(w, UNITS);
    expect(res.status).toBe(200);
    expect(tableRows(res.text)).toEqual([`${NORTH} | 4 | 0 | 3`, `${SOUTH} | 0 | 0 | 0`]);
  });

  it("OU4: without manage_people the section and its writes are the page that is not there, and nothing is sent", async () => {
    const w = await world(["administer_system"]);
    // The Admin page names the missing right (slice A11), never the section's content.
    const res = await getAs(w, UNITS);
    expect(res.status).toBe(403);
    expect(said(res.text)).toContain("Manage people");
    expect(said(res.text)).not.toContain(NORTH);
    w.conduit.calls.splice(0);
    const posted = await postTo(w, UNITS, { action: "add", name: "East" });
    // The route judges a write: asked once, refused, said as the missing right, and nothing added.
    expect(posted.status).not.toBe(303);
    expect(said((await getAs(await world(), UNITS)).text)).not.toContain("East");
  });
});

describe("Admin › Cases (R90)", () => {
  it("CA1: every case of the unit with the dataset it reads, its unit and Author, No Author flagged; a case's page says who can work it; never its contents", async () => {
    const w = await world();
    const res = await getAs(w, CASES);
    expect(res.status).toBe(200);
    expect(tableRows(res.text)).toEqual([
      `Fenwick Moor throw-overs | Prison Intelligence Dataset (synthetic demo) | ${NORTH} | Priya Shah`,
      `Old contraband review | Prison Intelligence Dataset (synthetic demo) | ${NORTH} | ${CW.noAuthor}`,
      `Prison Intelligence Dataset (synthetic demo) | Prison Intelligence Dataset (synthetic demo) | ${NORTH} | ${CW.noAuthor}`,
    ]);
    expect(said(res.text)).toContain(CW.lede);
    const page = await getAs(w, `${CASES}&case=c-oc`);
    expect(said(page.text)).toContain(CW.who(NORTH));
    expect(said(page.text)).toContain(CW.stranded);
    // The access pages review M1: the people who may be the Author, by name, each radio sending their account id; no one typed.
    expect(said(page.text)).toContain(CW.changeHint(NORTH));
    expect(choicesOf(page.text, "account").map((c) => [c.value, c.checked])).toEqual([["p-alex", false], ["p-priya", false]]);
    expect(mainOf(page.text)).not.toMatch(/<input\b[^>]*name="account"[^>]*type="text"/);
    // Another unit's case is the page that is not there (M3).
    expect((await getAs(w, `${CASES}&case=c-south`)).status).toBe(404);
    // The case's id is in the form's value alone, never in the words.
    expect(said(page.text)).not.toContain("c-oc");
  });

  it("CA2: Change Author is one PUT naming the account, a 303 and a banner; a refusal is said in the page's words", async () => {
    const w = await world();
    const done = await postTo(w, CASES, { action: "author", case: "c-oc", account: "p-alex" });
    expect([done.status, done.headers["location"]]).toEqual([303, CASES]);
    expect(writes(w.conduit)).toEqual(["PUT /v1/investigations/c-oc/author/p-alex?as=administrator"]);
    const after = await getAs(w, CASES);
    expect(said(after.text)).toContain(CW.changed("Alex Morgan", "Old contraband review"));
    // The name a person signs in with is no account id: refused (M1); another unit's case is not there (M3).
    const byName = await postTo(w, CASES, { action: "author", case: "c-fm", account: "alex.morgan" });
    expect(said(byName.text)).toContain(CW.cannot(NORTH));
    expect((await postTo(w, CASES, { action: "author", case: "c-south", account: "p-alex" })).status).toBe(404);
    expect(tableRows(after.text)[1]).toBe(`Old contraband review | Prison Intelligence Dataset (synthetic demo) | ${NORTH} | Alex Morgan`);
    const rae = await postTo(w, CASES, { action: "author", case: "c-fm", account: "p-rae" });
    expect(rae.status).toBe(409);
    expect(said(rae.text)).toContain(CW.cannot(NORTH));
    expect(rae.text).not.toContain("who can sign in</");
    const home = await postTo(w, CASES, { action: "author", case: "c-home", account: "p-alex" });
    expect(said(home.text)).toContain(CW.homeCase);
    const none = await postTo(w, CASES, { action: "author", case: "c-fm" });
    expect(none.status).toBe(422);
    expect(said(none.text)).toContain(CW.choose);
  });

  it("CA3: without administer_system, Admin › Cases and its writes are the page that is not there", async () => {
    const w = await world([MANAGE_PEOPLE]);
    const res = await getAs(w, CASES);
    expect(res.status).toBe(403);
    // S1 (0.7.7): the route refuses in the part it asks, manage_cases, and the page names it.
    expect(said(res.text)).toContain("Manage cases");
    expect(said(res.text)).not.toContain("Fenwick");
    const posted = await postTo(w, CASES, { action: "author", case: "c-oc", account: "p-alex" });
    expect(posted.status).not.toBe(303);
    expect(writes(w.conduit).filter((x) => x.startsWith("PUT"))).toEqual([]);
  });
});

/** ADR-052 Amendment 15 (D-151): the unit's administrator, who holds Remove a case through the administrator role. */
const UNIT_ADMIN = [MANAGE_PEOPLE, "administer_system", "remove_case"];
const removedRows = (html: string): string[] =>
  [...mainOf(html).matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/g)].slice(1).flatMap((body) =>
    [...(body[1] as string).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((r) =>
      [...(r[1] as string).matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textOf(c[1] as string).replace(/\s+/g, " ").trim()).join(" | "),
    ),
  );

describe("Admin › Cases: removing a case and restoring it (ADR-052 Amendment 15, D-151)", () => {
  it("CR1: the case's page offers Remove this case; its question says what happens, with a warning button and Cancel; nothing is sent yet", async () => {
    const w = await world(UNIT_ADMIN, {}, NORTH, ["osprey-admin"]);
    const page = await getAs(w, `${CASES}&case=c-fm`);
    expect(mainOf(page.text)).toContain(`<a href="${CASES.replace("&", "&amp;")}&amp;case=c-fm&amp;action=remove">${CW.removeLink}</a>`);
    const question = await getAs(w, `${CASES}&case=c-fm&action=remove`);
    expect(question.status).toBe(200);
    expect(said(question.text)).toContain(CW.removeTitle("Fenwick Moor throw-overs"));
    expect(said(question.text)).toContain(CW.removeSaid);
    expect(mainOf(question.text)).toMatch(/<button\b[^>]*govuk-button--warning[^>]*>\s*Remove the case\s*<\/button>/);
    expect(mainOf(question.text)).toContain(`<a href="${CASES.replace("&", "&amp;")}&amp;case=c-fm">${CW.cancel}</a>`);
    expect(writes(w.conduit)).toEqual([]);
    expect(scriptsOff(question.text)).toEqual([]);
  });

  it("CR2: Remove the case is one DELETE of the soft remove, a 303 and a banner; the case leaves the list and is offered back with Restore", async () => {
    const w = await world(UNIT_ADMIN, {}, NORTH, ["osprey-admin"]);
    const done = await postTo(w, CASES, { action: "remove", case: "c-fm", confirm: "yes" });
    expect([done.status, done.headers["location"]]).toEqual([303, CASES]);
    expect(writes(w.conduit)).toEqual(["DELETE /v1/investigations/c-fm"]);
    const after = await getAs(w, CASES);
    expect(said(after.text)).toContain(CW.removed("Fenwick Moor throw-overs"));
    expect(tableRows(after.text).some((r) => r.startsWith("Fenwick Moor"))).toBe(false);
    expect(said(after.text)).toContain(CW.removedHeading);
    const [row] = removedRows(after.text);
    expect(row).toMatch(/^Fenwick Moor throw-overs \| \d{1,2} \w+ \d{4} \| \d{1,2} \w+ \d{4} \| Restore Fenwick Moor throw-overs$/);
    expect(scriptsOff(after.text)).toEqual([]);
    w.conduit.calls.splice(0);
    const back = await postTo(w, CASES, { action: "restore", case: "c-fm" });
    expect([back.status, back.headers["location"]]).toEqual([303, CASES]);
    expect(writes(w.conduit)).toEqual(["POST /v1/admin/cases/c-fm/restore"]);
    const restored = await getAs(w, CASES);
    expect(said(restored.text)).toContain(CW.restored("Fenwick Moor throw-overs"));
    expect(tableRows(restored.text).some((r) => r.startsWith("Fenwick Moor"))).toBe(true);
    expect(said(restored.text)).not.toContain(CW.removedHeading);
  });

  it("CR3: no Remove for one without Remove a case; another unit's case, a missing confirmation and a case not removed are the page that is not there, nothing sent", async () => {
    const plain = await world();
    expect(said((await getAs(plain, `${CASES}&case=c-fm`)).text)).not.toContain(CW.removeLink);
    expect(await isNotFound(plain, await getAs(plain, `${CASES}&case=c-fm&action=remove`))).toBe(true);
    // An administrator without the administrator role is answered no removed case at all (the store's own reach).
    expect(said((await getAs(plain, CASES)).text)).not.toContain(CW.removedHeading);
    const w = await world(UNIT_ADMIN, {}, NORTH, ["osprey-admin"]);
    expect(await isNotFound(w, await getAs(w, `${CASES}&case=c-south&action=remove`))).toBe(true);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "remove", case: "c-south", confirm: "yes" }))).toBe(true);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "remove", case: "c-fm" }))).toBe(true);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "restore", case: "c-oc" }))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${CASES}&action=remove`))).toBe(true);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("CR4: a dataset's home case is kept, said on the question in the route's words, and stays listed", async () => {
    const w = await world(UNIT_ADMIN, {}, NORTH, ["osprey-admin"]);
    const home = await postTo(w, CASES, { action: "remove", case: "c-home", confirm: "yes" });
    expect(home.status).toBe(409);
    expect(said(home.text)).toContain(CW.removeHomeCase);
    expect(said(home.text)).toContain(CW.removeTitle("Prison Intelligence Dataset (synthetic demo)"));
    expect(tableRows((await getAs(w, CASES)).text)).toHaveLength(3);
  });

  it("CR5: removed cases that cannot be read are said in their place, never shown as none", async () => {
    // A removed list in a shape the route never sends (a name that is not text) is a failed read.
    const odd = { id: "c-x", name: 42 as unknown as string, unit: NORTH, dataset: null, authors: [], no_author: false, removed_at: new Date().toISOString() };
    const broken = await world(UNIT_ADMIN, { removed: [odd] }, NORTH, ["osprey-admin"]);
    const res = await getAs(broken, CASES);
    expect(res.status).toBe(200);
    expect(said(res.text)).toContain(CW.removedUnreadable);
    expect(said(res.text)).not.toContain(CW.removedHeading);
  });
});

describe("Admin › a person (R89, R90)", () => {
  it("PR2 (adviser 058, D-225): to a holder of manage_people without manage_organisation, the unit is shown, not offered; Save access sends the current unit, so no move", async () => {
    const w = await world([MANAGE_PEOPLE, "administer_system"]);
    const res = await getAs(w, "/admin?section=people&person=p-priya");
    expect(res.status).toBe(200);
    // Shown as words, not offered: no unit radio, none drawn disabled, no other units' checkboxes.
    expect(choicesOf(res.text, "org_unit")).toEqual([]);
    expect(mainOf(res.text)).not.toMatch(/<input\b[^>]*type="radio"[^>]*name="org_unit"/);
    expect(mainOf(res.text)).not.toMatch(/<input\b[^>]*name="also_units"[^>]*type="checkbox"/);
    expect(said(res.text)).toContain(`${PW.unit} ${NORTH}`);
    // The form carries the current unit unchanged, so the clearance-and-unit pair it sends is whole.
    expect(mainOf(res.text)).toMatch(new RegExp(`<input type="hidden" name="org_unit" value="${NORTH}">`));
    // What the page's own Access form sends, as a browser would: its hidden inputs, the checked choices and the clearance chosen.
    const form = [...new JSDOM(res.text).window.document.querySelectorAll("form")].find((f) => f.querySelector('input[name="action"][value="access"]'));
    expect(form, "the Access form").toBeDefined();
    const fields: Record<string, string | string[]> = {};
    for (const input of [...(form?.querySelectorAll("input") ?? [])] as HTMLInputElement[]) {
      if (input.name === "_csrf" || input.disabled) continue;
      if ((input.type === "radio" || input.type === "checkbox") && !input.checked) continue;
      const had = fields[input.name];
      fields[input.name] = had === undefined ? input.value : [...(Array.isArray(had) ? had : [had]), input.value];
    }
    for (const select of [...(form?.querySelectorAll("select") ?? [])] as HTMLSelectElement[]) fields[select.name] = select.value;
    expect(fields["org_unit"]).toBe(NORTH);
    const saved = await postTo(w, "/admin?section=people", fields);
    expect(saved.status).toBe(303);
    const sent = w.conduit.calls.filter((c) => c.method === "PUT" && c.url.endsWith("/v1/admin/people/p-priya/access"));
    expect(sent.length).toBe(1);
    expect(JSON.parse(sent[0]?.body ?? "{}").org_unit ?? NORTH).toBe(NORTH);
    // The route stays the control: a forged unit change is refused 403 for manage_organisation (test_admin_routes.py
    // test_a_person_is_moved_only_by_manage_organisation_previewed_confirmed_and_their_old_grants_end).
  });

  it("PR1: what the person can reach, by unit, datasets, role, clearance and codes, and the unit chosen from the list, never typed", async () => {
    // A holder of Manage the organisation is offered the unit (adviser 058: one without it is shown it, PR2).
    const w = await world([MANAGE_PEOPLE, "administer_system", MANAGE_ORGANISATION]);
    const res = await getAs(w, "/admin?section=people&person=p-priya");
    expect(res.status).toBe(200);
    expect(said(res.text)).toContain(PW.reachHeading("Priya Shah"));
    expect(said(res.text)).toContain(PW.reachWorks);
    expect(said(res.text)).toContain(NORTH);
    expect(choicesOf(res.text, "org_unit").map((c) => c.value)).toEqual([NORTH, SOUTH]);
    expect(choicesOf(res.text, "org_unit").filter((c) => c.checked).map((c) => c.value)).toEqual([NORTH]);
    // Kim's directory unit is not on the list, so not this administrator's unit: their page warns of it, and their reach is the
    // route's 404, said as a person not of the unit (the access pages review M3 and S2).
    const kim = await getAs(w, "/admin?section=people&person=p-kim");
    expect(said(kim.text)).toContain(PW.unitOffList("Intel North"));
    expect(said(kim.text)).toContain(PW.reachNotYours("Kim Hart"));
    expect(said(kim.text)).not.toContain(PW.reachUnread);
    expect(mainOf(res.text)).not.toMatch(/<input\b[^>]*name="org_unit"[^>]*type="text"/);
  });
});

describe("the access pages in the Admin frame", () => {
  it("OF1: C3's pages are the Admin frame: ‹ Admin, the group's caption and the heading; one level down ‹ the parent and the parent as the caption (the 6 December prototype)", async () => {
    const u = await world([MANAGE_PEOPLE, "administer_system", MANAGE_ORGANISATION]);
    expect(adminFrameOf((await getAs(u, UNITS)).text)).toEqual({ back: { text: "Admin", href: "/admin" }, caption: "People and access", h1: "Organisation and units", sectionList: false });
    expect(adminFrameOf((await getAs(u, `${UNITS}&unit=${encodeURIComponent(NORTH)}`)).text)).toEqual({
      back: { text: "Organisation and units", href: UNITS }, caption: "Units", h1: NORTH, sectionList: false,
    });
  });
});

describe("the access pages with scripts off", () => {
  it("OA1: each page is whole without a script", async () => {
    const w = await world();
    for (const path of [UNITS, `${UNITS}&unit=${encodeURIComponent(SOUTH)}`, CASES, `${CASES}&case=c-oc`, "/admin?section=people&person=p-priya"]) {
      const res = await getAs(w, path);
      expect(res.status, path).toBe(200);
      expect(scriptsOff(res.text), path).toEqual([]);
    }
  });
});

const PRIVATE = "/admin?section=cases&private-rules=1";
const SECRET_NAME = "Quiet structuring watch (secret)";
const SECRET_SENTENCE = "payments over 9137 three times in seven days (secret)";
const RULES = (): NonNullable<AdminConduitOptions["private_rules"]> => [
  { rule_id: "r-priya", investigation_id: "c-fm", case_name: "Fenwick Moor throw-overs", owner_id: "p-priya", status: "active", paused_at: null, unit: NORTH, name: SECRET_NAME, sentence: SECRET_SENTENCE },
  { rule_id: "r-alex", investigation_id: "c-fm", case_name: "Fenwick Moor throw-overs", owner_id: "p-alex", status: "paused", paused_at: "2026-12-21T09:00:00Z", unit: NORTH, name: SECRET_NAME, sentence: SECRET_SENTENCE },
  { rule_id: "r-south", investigation_id: "c-south", case_name: "East's own case", owner_id: "p-sam", status: "active", paused_at: null, unit: "Intelligence unit, East", name: SECRET_NAME, sentence: SECRET_SENTENCE },
];

describe("Admin › Cases › Private rules (0.7.7 W11; ADR-146 Amendment 10)", () => {
  it("PV1: a grey button on Cases, then the owner, the case and the state of each rule of the unit; the rule's name and sentence never reach the page", async () => {
    const w = await world(undefined, { private_rules: RULES() });
    const cases = await getAs(w, CASES);
    expect(mainOf(cases.text)).toMatch(/<a\b(?=[^>]*govuk-button--secondary)[^>]*href="\/admin\?section=cases&amp;private-rules=1"[^>]*>\s*Private rules: see or pause\s*<\/a>/);
    w.conduit.calls.splice(0);
    const res = await getAs(w, PRIVATE);
    expect(res.status).toBe(200);
    expect(tableRows(res.text)).toEqual([
      "p-priya | Fenwick Moor throw-overs | Running | Pause p-priya's rule in Fenwick Moor throw-overs",
      "p-alex | Fenwick Moor throw-overs | Paused Paused on 21 December 2026 | Resume p-alex's rule in Fenwick Moor throw-overs",
    ]);
    expect(said(res.text)).toContain(PRW.lede);
    expect(res.text).not.toContain(SECRET_NAME);
    expect(res.text).not.toContain(SECRET_SENTENCE);
    expect(res.text).not.toContain("East's own case");
    expect(scriptsOff(res.text)).toEqual([]);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("PV11: the owner's name is drawn in place of the id, and a paused rule says on what date and by whom; a null name draws the id, a null pauser draws nothing", async () => {
    const rules = RULES();
    (rules[0] as { owner_name?: string }).owner_name = "Priya Shah";
    (rules[1] as { owner_name?: string; paused_by_name?: string }).owner_name = "Alex Morgan";
    (rules[1] as { paused_by_name?: string }).paused_by_name = "Demo Administrator";
    const w = await world(undefined, { private_rules: rules });
    const res = await getAs(w, PRIVATE);
    expect(tableRows(res.text)).toEqual([
      "Priya Shah | Fenwick Moor throw-overs | Running | Pause Priya Shah's rule in Fenwick Moor throw-overs",
      "Alex Morgan | Fenwick Moor throw-overs | Paused Paused on 21 December 2026 by Demo Administrator | Resume Alex Morgan's rule in Fenwick Moor throw-overs",
    ]);
    expect(res.text).not.toContain("p-priya");
    expect(writes(w.conduit)).toEqual([]);
    const noPauser = RULES();
    (noPauser[1] as { owner_name?: string }).owner_name = "Alex Morgan";
    const n = await world(undefined, { private_rules: noPauser });
    expect(tableRows((await getAs(n, PRIVATE)).text)[1]).toBe("Alex Morgan | Fenwick Moor throw-overs | Paused Paused on 21 December 2026 | Resume Alex Morgan's rule in Fenwick Moor throw-overs");
    expect(said((await getAs(n, PRIVATE)).text)).not.toContain(" by ");
  });

  it("PV2 (the page, whatever the answer's body holds): an answer that carried a rule's name and sentence would still reach no page; the real route's body is tested in test_private_rule_pause.py", async () => {
    const w = await world(undefined, { private_rules: RULES(), private_rules_leak: true });
    for (const url of [PRIVATE, `${PRIVATE}&rule=r-priya&action=pause`]) {
      const res = await getAs(w, url);
      expect(res.status).toBe(200);
      expect(res.text).not.toContain(SECRET_NAME);
      expect(res.text).not.toContain(SECRET_SENTENCE);
    }
    // The test cannot pass by testing nothing: the secret really was in an answer the Conduit sent.
    expect((w.conduit.privateSent).some((b) => b.includes(SECRET_NAME) && b.includes(SECRET_SENTENCE))).toBe(true);
    const done = await postTo(w, CASES, { action: "pause-rule", rule: "r-priya" });
    expect(done.text).not.toContain(SECRET_NAME);
    expect(said((await getAs(w, PRIVATE)).text)).not.toContain("secret");
  });

  it("PV3: Pause asks first, on its own page, and sends nothing; the question's button is one POST, a 303 and a banner said once", async () => {
    const w = await world(undefined, { private_rules: RULES() });
    const ask = await getAs(w, `${PRIVATE}&rule=r-priya&action=pause`);
    expect(ask.status).toBe(200);
    expect(said(ask.text)).toContain(PRW.askTitle("p-priya", "Fenwick Moor throw-overs"));
    expect(said(ask.text)).toContain(PRW.askSaid("p-priya"));
    expect(mainOf(ask.text)).toContain(`<a href="${PRIVATE.replace("&", "&amp;")}">${PRW.cancel}</a>`);
    expect(writes(w.conduit)).toEqual([]);
    const done = await postTo(w, CASES, { action: "pause-rule", rule: "r-priya" });
    expect([done.status, done.headers["location"]]).toEqual([303, PRIVATE]);
    expect(writes(w.conduit)).toEqual(["POST /v1/admin/private-rules/r-priya/pause"]);
    const after = await getAs(w, PRIVATE);
    expect(said(after.text)).toContain(PRW.didPause("p-priya", "Fenwick Moor throw-overs"));
    expect(tableRows(after.text)[0]).toContain("Paused");
    expect(said((await getAs(w, PRIVATE)).text)).not.toContain(PRW.didPause("p-priya", "Fenwick Moor throw-overs"));
  });

  it("PV4: Resume is one POST and a banner; a rule already as asked, another unit's, or a missing one is the page that is not there, nothing sent", async () => {
    const w = await world(undefined, { private_rules: RULES() });
    const done = await postTo(w, CASES, { action: "resume-rule", rule: "r-alex" });
    expect([done.status, done.headers["location"]]).toEqual([303, PRIVATE]);
    expect(writes(w.conduit)).toEqual(["POST /v1/admin/private-rules/r-alex/resume"]);
    expect(said((await getAs(w, PRIVATE)).text)).toContain(PRW.didResume("p-alex", "Fenwick Moor throw-overs"));
    w.conduit.calls.splice(0);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "resume-rule", rule: "r-priya" }))).toBe(true);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "pause-rule", rule: "r-south" }))).toBe(true);
    expect(await isNotFound(w, await postTo(w, CASES, { action: "pause-rule", rule: "r-none" }))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${PRIVATE}&rule=r-south&action=pause`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${PRIVATE}&rule=r-priya&action=erase`))).toBe(true);
    expect(await isNotFound(w, await getAs(w, `${PRIVATE}&rule=r-priya`))).toBe(true);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("PV6 (S1, 0.7.7): the way to the private rules is drawn only to a holder of their part, manage_private_rules; Cases' part alone opens Cases without it", async () => {
    const button = /href="\/admin\?section=cases&amp;private-rules=1"/;
    const casesOnly = await world([MANAGE_PEOPLE, "manage_cases"], { private_rules: RULES() });
    const without = await getAs(casesOnly, CASES);
    expect(without.status).toBe(200);
    expect(mainOf(without.text)).not.toMatch(button);
    // The route refuses such a reader in its own right (the fake as the real `_as_part` asks it).
    expect((await getAs(casesOnly, PRIVATE)).status).not.toBe(200);
    const both = await world([MANAGE_PEOPLE, "manage_cases", "manage_private_rules"], { private_rules: RULES() });
    expect(mainOf((await getAs(both, CASES)).text)).toMatch(button);
    expect((await getAs(both, PRIVATE)).status).toBe(200);
  });

  it("PV5: without Administer the system the list and the writes are what Cases says to anyone without it (nobody gains a right)", async () => {
    const w = await world([MANAGE_PEOPLE], { private_rules: RULES() });
    const res = await getAs(w, PRIVATE);
    expect(res.status).toBe(403);
    // S1 (0.7.7): the private rules' routes refuse in their part, manage_private_rules, and the page names it.
    expect(said(res.text)).toContain("Manage private rules");
    expect(said(res.text)).not.toContain("Fenwick");
    const posted = await postTo(w, CASES, { action: "pause-rule", rule: "r-priya" });
    expect(posted.status).toBe(403);
    expect(said(posted.text)).toContain("Manage private rules"); // S1: the pause's route asks the same part
    expect(writes(w.conduit)).toEqual([]);
  });

  it("PV6: a list the page cannot read is said, never shown as none", async () => {
    const odd = RULES();
    (odd[0] as { status: string }).status = "retired";
    const w = await world(undefined, { private_rules: odd });
    const res = await getAs(w, PRIVATE);
    expect(res.status).toBe(502);
    expect(said(res.text)).toContain(PRW.unreadable);
  });
});

describe("Admin › Cases › Private rules: INT's follow-ups (0.7.7 W11)", () => {
  it("PV7: an error body of the pause or resume (409, 404) carrying the rule's name is never drawn, and the page says nothing was changed", async () => {
    for (const race of ["409", "404"] as const) {
      const w = await world(undefined, { private_rules: RULES(), private_rules_race: race });
      const done = await postTo(w, CASES, { action: "pause-rule", rule: "r-priya" });
      expect(done.text).not.toContain(SECRET_NAME);
      expect(done.status).not.toBe(303);
      expect((w.conduit.privateSent).some((b) => b.includes(SECRET_NAME))).toBe(true);
      expect(said((await getAs(w, PRIVATE)).text)).not.toContain(SECRET_NAME);
    }
  });

  it("PV8: a paused rule whose pause time the route does not give is drawn Paused, without a date, and the list is still read", async () => {
    const rules = RULES();
    (rules[1] as { paused_at: string | null }).paused_at = null;
    const w = await world(undefined, { private_rules: rules });
    const res = await getAs(w, PRIVATE);
    expect(res.status).toBe(200);
    expect(tableRows(res.text)[1]).toBe("p-alex | Fenwick Moor throw-overs | Paused | Resume p-alex's rule in Fenwick Moor throw-overs");
  });

  it("PV9: the owner's name, where the route sends one, is drawn in place of the account's id; where it sends none, the id stays", async () => {
    const rules = RULES();
    (rules[0] as { owner_name?: string }).owner_name = "Priya Shah";
    const w = await world(undefined, { private_rules: rules });
    const rows = tableRows((await getAs(w, PRIVATE)).text);
    expect(rows[0]).toBe("Priya Shah | Fenwick Moor throw-overs | Running | Pause Priya Shah's rule in Fenwick Moor throw-overs");
    expect(rows[1]?.startsWith("p-alex |")).toBe(true);
    expect(said((await getAs(w, `${PRIVATE}&rule=r-priya&action=pause`)).text)).toContain(PRW.askTitle("Priya Shah", "Fenwick Moor throw-overs"));
  });

  it("PV10: a rule query that is no rule id is the page that is not there before the list is read", async () => {
    const w = await world(undefined, { private_rules: RULES() });
    for (const q of ["&rule=a%2Fb&action=pause", "&rule=&action=pause", "&rule=r-priya&action=resume"]) {
      expect(await isNotFound(w, await getAs(w, PRIVATE + q))).toBe(true);
    }
  });
});
