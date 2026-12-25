/**
 * A person's page on Admin › People: their roles and their access, as GOV.UK forms (slice AD3e1; ADR-145 Amendment 5; ADR-114 Amendment 5;
 * ADR-148 Amendment 15; ADR-152 decisions 5 and 12; scenario AP, rows AP25 to AP37, written first; the owner's O-A2 (a): the giver's own
 * page offers the same, and the Conduit decides). The proof is the real service for the GOV.UK tree over the People fixture Conduit, which
 * refuses as the real routes do, in their order (`adminPeopleConduit.ts`).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a person's page drawn for an id the list does not hold, or for a person the Conduit refuses; an id in visible text -> AP25, AP26
 *  - a role the giver cannot give offered, other grants dropped by a save, the preset sent short                        -> AP27, AP28, AP30
 *  - a refusal shown by its code or a right's identifier, the answers lost                                              -> AP29, AP31
 *  - on Entra ID, a field the deployment does not set drawn or sent                                                     -> AP32
 *  - a write by a person without the right told anything but a page naming the right, or done without the token        -> AP33, AP35
 *  - a read asked twice                                                                                                 -> AP34
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";
import { withheldRights } from "@ospreyflow/glass-shared";
import type * as Real from "@ospreyflow/glass-shared";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { ADMIN_PERSON_WORDS } from "../../server/views/adminPersonWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { FRAME_READ } from "../support/frameRead.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { choicesOf } from "../batch5/support/read.js";
import { BUILT_IN_RIGHTS, MANAGE_ORGANISATION, MANAGE_PEOPLE, account, adminConduit } from "./adminPeopleConduit.js";
import type { Account, AdminConduit, AdminConduitOptions, Reader } from "./adminPeopleConduit.js";

import type * as Stub from "../../server/types/glassShared.js";

type Conforms<R, S> = R extends S ? true : never;
export const STUB_CONFORMS_TO_THE_PACKAGE: [Conforms<typeof Real.SUPER_USER, typeof Stub.SUPER_USER>] = [true];

const BLAKE = "/admin?section=people&person=p-blake";
const NOWHERE = "/nothing-is-served-here";

const conduits: AdminConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

function people(): Account[] {
  return [
    account({ id: "p-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] }),
    account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst", "right:read_reports", "loader"], clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: ["OPEN"] }),
  ];
}

interface World {
  app: Express;
  conduit: AdminConduit;
  cookie: string;
  csrf: string;
  /** The reader's own id, as the fixture's `GET /v1/me` gives it. */
  self: string;
}

async function world(
  options: Partial<Omit<AdminConduitOptions, "readers">> & { reader?: Partial<Reader>; selfAccount?: Partial<Account> } = {},
): Promise<World> {
  const token = bearer();
  const self = `id-${token.slice(0, 6)}`;
  const { reader, selfAccount, ...rest } = options;
  const listed = rest.people ?? people();
  const conduit = await adminConduit({
    readers: [{ token, rights: [MANAGE_PEOPLE], clearance: "OFFICIAL-SENSITIVE", codes: ["OPEN"], ...reader }],
    custom: [{ id: "night-desk", name: "Night desk", rights: ["create_case"] }],
    ...rest,
    // The reader's own account, under the id the fixture's `GET /v1/me` gives them (AD3e1 point 2).
    people: selfAccount === undefined ? listed : [...listed, account({ username: "self.giver", name: "Self Giver", ...selfAccount, id: self })],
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
  const home = await request(app).get("/").set("Cookie", cookie);
  conduit.calls.splice(0);
  return { app, conduit, cookie, csrf: csrfFromPage(home.text), self };
}

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
const post = (w: World, fields: Record<string, string | string[]>) =>
  request(w.app).post("/admin?section=people").set("Cookie", w.cookie).type("form").send({ _csrf: w.csrf, person: "p-blake", ...fields });
const calls = (c: AdminConduit): string[] => c.calls.map((call) => `${call.method} ${call.url}`);
const writes = (c: AdminConduit): string[] => c.calls.filter((call) => call.method === "PUT").map((call) => `${call.url} ${call.body ?? ""}`);
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
const notFoundProblems = (a: { status: number; text: string }, b: { status: number; text: string }): string[] =>
  a.status === 404 && b.status === 404 && steady(a.text) === steady(b.text) ? [] : [`the answer (${a.status}) is not the page of a path nothing serves`];
/** 0.7.5 batch 5: read as facts from the pack's markup (`test/batch5/support/read.ts`). */
function boxes(html: string, name: string): { value: string; checked: boolean; disabled: boolean; label: string }[] {
  return choicesOf(html, name);
}

describe("8.17 (D-165): a person's Email and Last signed in, as the frozen v8 draws them", () => {
  const summary = (html: string): Record<string, string> => {
    const d = new JSDOM(html, { url: "http://localhost/" }).window.document;
    return Object.fromEntries([...(d.querySelector("main .govuk-summary-list")?.querySelectorAll(".govuk-summary-list__row") ?? [])].map((r) => [r.querySelector("dt")?.textContent?.trim() ?? "", r.querySelector("dd")?.textContent?.trim() ?? ""]));
  };

  it("PL1: Email follows the sign-in name, and Last signed in closes the summary, from the person's read", async () => {
    const listed = people().map((p) => (p.id === "p-blake" ? { ...p, email: "blake.sample@example.org", last_signed_in: "2025-11-02T09:00:00Z" } : p));
    const rows = summary((await getAs(await world({ people: listed }), BLAKE)).text);
    const keys = Object.keys(rows);
    expect(keys.slice(0, 2)).toEqual(["Sign-in name", "Email"]);
    expect(keys[keys.length - 1]).toBe("Last signed in");
    expect(rows["Email"]).toBe("blake.sample@example.org");
    expect(rows["Last signed in"]).toBe("2 November 2025");
  });

  it("PL2: with no email and no sign-in on record, the rows say so: none, and Not yet", async () => {
    const rows = summary((await getAs(await world(), BLAKE)).text);
    expect(rows["Email"]).toBe(ADMIN_PERSON_WORDS.noValue);
    expect(rows["Last signed in"]).toBe("Not yet");
  });
});

describe("a person's page (the govuk tree)", () => {
  it("AP25: each name links to the person's page; an id not in the list, repeated, a dot segment or not plain is the 404 page; no id in the text", async () => {
    const w = await world();
    const list = await getAs(w, "/admin?section=people");
    expect(mainOf(list.text)).toContain('<a href="/admin?section=people&amp;person=p-blake">Blake Sample</a>');
    const page = await getAs(w, BLAKE);
    expect(page.status).toBe(200);
    expect(textOf(mainOf(page.text))).toContain("Blake Sample");
    expect(textOf(page.text)).not.toMatch(/p-blake|p-morgan/);
    const nowhere = await getAs(w, NOWHERE);
    for (const q of ["person=p-unknown", "person=p-blake&person=p-blake", "person=..", "person=a%2Fb", "person=", "person[x]=p-blake"]) {
      expect(notFoundProblems(await getAs(w, `/admin?section=people&${q}`), nowhere), q).toEqual([]);
    }
  });

  // AX16 (0.7.5 batch 5, slice A11; REQ-044): a refusal for want of a right names the right (rightRefusalProblems).
  it("AP26: a person without the right: the list refused, the missing right named, nothing more asked", async () => {
    const w = await world({ reader: { rights: ["administer_system"] } });
    expect(rightRefusalProblems(await getAs(w, BLAKE), "manage_people")).toEqual([]);
    expect(calls(w.conduit)).toEqual(["GET /v1/admin/people"]);
  });

  it("AP27: each built-in and custom role for the person, the other grants kept, the preset, a role the giver cannot give disabled with its sentence", async () => {
    const res = await getAs(await world(), BLAKE);
    const roles = boxes(res.text, "roles");
    expect(roles.map((r) => r.label)).toEqual(["Analyst for Blake Sample", "Data Engineer for Blake Sample", "Admin for Blake Sample", "Reports Viewer for Blake Sample", "Rule author for Blake Sample", "Night desk for Blake Sample"]);
    expect(roles.filter((r) => r.checked).map((r) => r.value)).toEqual(["analyst"]);
    expect(roles.find((r) => r.value === "osprey-admin")?.disabled).toBe(true);
    expect(roles.filter((r) => r.value !== "osprey-admin").every((r) => !r.disabled)).toBe(true);
    const text = textOf(mainOf(res.text));
    expect(text).toContain("You cannot give Admin here: it would give Administer system and Read audit, which you do not hold.");
    expect(text).toContain("Other grants (single rights, older roles) are kept as they are.");
    expect(text).toContain("Right: Read reports");
    expect(boxes(res.text, "super_user").map((b) => b.label)).toEqual(["Super user for Blake Sample (Analyst, Data Engineer and Rule author together)"]);
    // The offer is the shared rule's, over what the person holds now.
    const ctx = { builtIn: BUILT_IN_RIGHTS, custom: [{ id: "night-desk", rights: ["create_case"] }], giver: new Set([MANAGE_PEOPLE]) };
    const held = ["analyst", "right:read_reports", "loader"];
    expect(roles.filter((r) => r.disabled).map((r) => r.value)).toEqual(roles.map((r) => r.value).filter((v) => !held.includes(v) && withheldRights([...held, v], held, ctx).length > 0));
  });

  it("APB1 (izi 049 B, p83): the person's facts are one summary list, not three paragraphs and a lone bullet; the role boxes are GOV.UK's small ones, under a small legend, so Roles heads one block", async () => {
    const res = await getAs(await world(), BLAKE);
    const d = new JSDOM(res.text, { url: "http://localhost/" }).window.document;
    const rows = [...d.querySelectorAll("main .govuk-summary-list__row")].map((r) => [r.querySelector("dt")?.textContent?.trim(), r.querySelector("dd")?.textContent?.trim()]);
    expect(rows.map((r) => r[0]).slice(0, 5)).toEqual(["Sign-in name", "Email", "Clearance", "Unit", "Status"]);
    expect(rows[4]?.[1]).toBeTruthy();
    // No lone bullet of the account's state stands before the first heading.
    const firstH2 = d.querySelector("main h2") as Element;
    const before = [...d.querySelectorAll("main ul")].filter((u) => (u.compareDocumentPosition(firstH2) & 4) !== 0 && !u.closest("nav"));
    expect(before).toEqual([]);
    expect(d.querySelectorAll("main .govuk-checkboxes--small").length).toBeGreaterThanOrEqual(2);
    for (const name of ["roles", "super_user"]) {
      const legend = d.querySelector(`main fieldset:has(input[name="${name}"]) .govuk-fieldset__legend`);
      expect(legend?.className, name).toContain("govuk-fieldset__legend--s");
    }
  });

  it("APC1 (izi 051, p83): the summary names Status as a tag and each of Clearance and Unit has a Change link to the access form; no field the person read does not carry is invented", async () => {
    const res = await getAs(await world(), BLAKE);
    const d = new JSDOM(res.text, { url: "http://localhost/" }).window.document;
    const rows = [...d.querySelectorAll("main .govuk-summary-list__row")];
    const keys = rows.map((r) => r.querySelector("dt")?.textContent?.trim());
    expect(keys.slice(0, 5)).toEqual(["Sign-in name", "Email", "Clearance", "Unit", "Status"]);
    expect(rows[4]?.querySelector(".govuk-tag"), "Status is a tag").not.toBeNull();
    for (const key of ["Clearance", "Unit"]) {
      const row = rows[keys.indexOf(key)] as Element;
      expect(row.querySelector("a")?.getAttribute("href"), key).toBe("#access");
    }
    // 8.17 (D-165): the read now carries email and last sign-in (null with none), so their rows are drawn from it; a read that
    // does not carry them (an older Conduit) still draws neither: no field the person read does not carry is invented.
    expect(keys).toContain("Email");
    expect(keys).toContain("Last signed in");
    const bare = people().map(({ email: _e, last_signed_in: _l, ...rest }) => rest) as Account[];
    const without = new JSDOM((await getAs(await world({ people: bare }), BLAKE)).text, { url: "http://localhost/" }).window.document;
    const bareKeys = [...without.querySelectorAll("main .govuk-summary-list__row")].map((r) => r.querySelector("dt")?.textContent?.trim());
    expect(bareKeys, "the person read carries no email or last sign-in, so none is drawn").not.toContain("Email");
    expect(bareKeys).not.toContain("Last signed in");
    expect(d.querySelector("main h2#access"), "the access form's heading is the target of Change").not.toBeNull();
  });

  it("APC2 (izi 051, p83): Disable, Reset sign-in and Remove sit in a Sign-in section and an Account section after what the person can reach, Remove still the warning button", async () => {
    const res = await getAs(await world(), BLAKE);
    const d = new JSDOM(res.text, { url: "http://localhost/" }).window.document;
    const heads = [...d.querySelectorAll("main h2")].map((h) => h.textContent?.trim());
    expect(heads.slice(0, 3)).toEqual(["Roles", "Access", "What Blake Sample can reach"]);
    // 0.7.7 W12: what they own sits between Sign-in and Account.
    expect(heads.slice(3)).toEqual(["Sign-in", "What Blake owns", "Account"]);
    const reach = d.querySelector("main h2#reach") as Element;
    const buttons = [...d.querySelectorAll("main a.govuk-button")];
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    for (const b of buttons) expect(reach.compareDocumentPosition(b) & 4, `${b.textContent?.trim()} follows the reach section`).toBe(4);
    expect(buttons.some((b) => b.classList.contains("govuk-button--warning") && /Remove/.test(b.textContent ?? ""))).toBe(true);
  });

  it("APC3 (izi 051, p83; AD3e1 point 1): a handling code the person holds and the giver does not is drawn ticked, greyed, with the Kept words, and a save sends only what the giver ticked", async () => {
    const people2 = [
      account({ id: "p-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] }),
      account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: ["OPEN", "RESTRICTED"] }),
    ];
    const w = await world({ people: people2 });
    const page = await getAs(w, BLAKE);
    const d = new JSDOM(page.text, { url: "http://localhost/" }).window.document;
    const held = d.querySelector('input[name="receivable_handling_codes"][value="RESTRICTED"]') as HTMLInputElement | null;
    expect(held, "the code the giver lacks is drawn, not hidden").not.toBeNull();
    expect(held?.disabled).toBe(true);
    expect(held?.checked).toBe(true);
    expect(textOf(mainOf(page.text))).toContain("Kept. You can't give or take away RESTRICTED, because you don't hold it.");
    // A disabled box is not submitted; the Conduit keeps what the giver cannot give (`codes_kept`), so the page sends only the ticked ones.
    const sent = await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: "OPEN" });
    expect(sent.status).toBe(303);
    expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/access {"clearance":"OFFICIAL","org_unit":"unit-north","receivable_handling_codes":["OPEN"]}']);
  });

  it("AP28: saving roles is one PUT with the ticked roles and the other grants kept, then a 303 and Saved. once", async () => {
    const w = await world();
    const sent = await post(w, { action: "roles", roles: ["analyst", "role:night-desk"] });
    expect(sent.status).toBe(303);
    expect(sent.headers["location"]).toBe(BLAKE);
    expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/roles {"roles":["analyst","role:night-desk","right:read_reports","loader"]}']);
    expect(w.conduit.calls.map((c) => c.body ?? "").join("")).not.toContain(w.csrf);
    const after = await getAs(w, BLAKE);
    expect(textOf(mainOf(after.text))).toContain("Saved.");
    expect(textOf(mainOf((await getAs(w, BLAKE)).text))).not.toContain("Saved.");
  });

  it("AP29: refusals are the form again in the page's words, never a code or a right's identifier", async () => {
    const cases: [Partial<Omit<AdminConduitOptions, "readers">> & { reader?: Partial<Reader> }, Record<string, string | string[]>, string][] = [
      [{}, { action: "roles", roles: ["analyst", "osprey-admin"] }, "You cannot give Administer system and Read audit: only someone who holds a right can give it."],
      [{ people: [account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["osprey-admin"] })], reader: { rights: [MANAGE_PEOPLE, "administer_system", "read_audit"] } }, { action: "roles", roles: ["analyst"] }, ADMIN_PERSON_WORDS.locksOut],
      [{ people: [...people().slice(0, 1), account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["role:night-desk"] })], team_leads: { "role:night-desk": ["p-blake"] } }, { action: "roles", roles: [] }, ADMIN_PERSON_WORDS.leadLeavesTeam],
      [{ people: [...people().slice(0, 1), account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: [], system_account: true })], team_leads: { "role:night-desk": [] } }, { action: "roles", roles: ["role:night-desk"] }, ADMIN_PERSON_WORDS.serviceAccount],
    ];
    for (const [options, fields, words] of cases) {
      const w = await world(options);
      const sent = await post(w, fields);
      expect(sent.status, words).toBe(409);
      const main = mainOf(sent.text);
      expect(main).toContain('class="govuk-error-summary"');
      expect(textOf(main)).toContain(words);
      expect(main).not.toMatch(/beyond_your_rights|locks_out_administrators|lead_leaves_team|service_account|manage_people|administer_system/);
      expect(writes(w.conduit).length).toBe(1);
    }
  });

  it("AP36 (066): giving yourself `watch_ask` is refused in one plain sentence, on the form again; giving it to someone else is sent", async () => {
    const w = await world({ people: people().filter((p) => p.id === "p-blake"), selfAccount: { roles: ["osprey-admin"] }, custom: [{ id: "ask-watchers", name: "Ask watchers", rights: ["watch_ask"] }] });
    const own = await post(w, { action: "roles", person: w.self, roles: ["osprey-admin", "role:ask-watchers"] });
    expect(own.status).toBe(409);
    const main = mainOf(own.text);
    expect(main).toContain('class="govuk-error-summary"');
    expect(textOf(main)).toContain("You may give See and manage Ask AI's safeguards to others, not to yourself.");
    expect(main).not.toMatch(/not_to_yourself|watch_ask/);
    const other = await post(w, { action: "roles", roles: ["analyst", "role:ask-watchers"] });
    expect(other.status).toBe(303);
  });

  it("AP30: the Super user preset with one of its roles unticked is refused on the page, and nothing is sent", async () => {
    const w = await world();
    const sent = await post(w, { action: "roles", roles: ["analyst", "data_engineer"], super_user: "1" });
    expect(sent.status).toBe(422);
    expect(textOf(mainOf(sent.text))).toContain(ADMIN_PERSON_WORDS.presetShort);
    expect(writes(w.conduit)).toEqual([]);
    const whole = await post(w, { action: "roles", roles: ["analyst", "data_engineer", "rule_author"], super_user: "1" });
    expect(whole.status).toBe(303);
  });

  it("AP31: access offers clearances up to the giver's own and their codes; a save is one PUT and Saved.; above their own is said in words", async () => {
    const w = await world();
    const page = await getAs(w, BLAKE);
    expect(boxes(page.text, "clearance").map((b) => [b.value, b.checked])).toEqual([["OFFICIAL", true], ["OFFICIAL-SENSITIVE", false]]);
    // izi 051: the codes the giver does not hold are drawn too (greyed, kept as they stand), after the one they hold.
    expect(boxes(page.text, "receivable_handling_codes").map((b) => [b.value, b.checked])).toEqual([["OPEN", true], ["RESTRICTED", false], ["PARTNER", false]]);
    const sent = await post(w, { action: "access", clearance: "OFFICIAL-SENSITIVE", org_unit: "unit-south", receivable_handling_codes: "OPEN" });
    expect(sent.status).toBe(303);
    expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/access {"clearance":"OFFICIAL-SENSITIVE","org_unit":"unit-south","receivable_handling_codes":["OPEN"]}']);
    expect(textOf(mainOf((await getAs(w, BLAKE)).text))).toContain("Saved.");
    const above = await post(w, { action: "access", clearance: "SECRET", org_unit: "unit-south" });
    expect(above.status).toBe(403);
    expect(textOf(mainOf(above.text))).toContain("You cannot give a clearance above your own (SECRET asked).");
    expect(mainOf(above.text)).toContain('value="unit-south"');
  });

  it("R92 (0.7.6 item 5.1): a person in two units is shown both, the second ticked under Also in these units; a save sends every unit, the first first", async () => {
    const two = people().map((p) => (p.id === "p-blake" ? { ...p, org_units: ["unit-north", "unit-east"] } : p));
    // The unit choice is Manage the organisation's (a move; adviser 058): this reader holds it, so is offered it.
    const w = await world({ people: two, units: ["unit-north", "unit-south", "unit-east"], reader: { rights: [MANAGE_PEOPLE, MANAGE_ORGANISATION] } });
    const page = await getAs(w, BLAKE);
    expect(textOf(mainOf(page.text))).toContain("unit-north, unit-east");
    expect(boxes(page.text, "also_units").map((b) => [b.value, b.checked])).toEqual([["unit-north", false], ["unit-south", false], ["unit-east", true]]);
    const sent = await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "unit-south", also_units: ["unit-east", "unit-south", "unit-north"], receivable_handling_codes: "OPEN" });
    expect(sent.status).toBe(303);
    expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/access {"clearance":"OFFICIAL","org_unit":"unit-south","org_units":["unit-south","unit-east","unit-north"],"receivable_handling_codes":["OPEN"]}']);
  });

  it("5.2 (D-130 answers 7 and 9): a move is said with what it touches, then sent confirmed with the same answers", async () => {
    const preview = { units_before: ["unit-north"], units_after: ["unit-south"], units_left: ["unit-north"], units_joined: ["unit-south"], grants_ending: 3 };
    const w = await world({ move_preview: preview });
    const asked = await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "unit-south", receivable_handling_codes: "OPEN" });
    expect(asked.status).toBe(409);
    const said = textOf(mainOf(asked.text));
    expect(said).toContain("Check the move");
    expect(said).toContain("Moving them from unit-north to unit-south takes them out of unit-north: their own access to 3 cases of that unit ends.");
    expect(mainOf(asked.text)).toContain('name="move_confirmed" value="1"');
    const done = await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "unit-south", receivable_handling_codes: "OPEN", move_confirmed: "1" });
    expect(done.status).toBe(303);
    expect(writes(w.conduit).at(-1)).toBe('/v1/admin/people/p-blake/access {"clearance":"OFFICIAL","org_unit":"unit-south","receivable_handling_codes":["OPEN"],"move_confirmed":true}');
  });

  it("AP32: on Entra ID only the fields the deployment sets are drawn and sent; with none, no access form", async () => {
    const w = await world({ sign_in_kind: "entra", administrator_sets: ["clearance"] });
    const page = await getAs(w, BLAKE);
    expect(boxes(page.text, "clearance").length).toBe(2);
    expect(mainOf(page.text)).not.toMatch(/name="org_unit"|name="receivable_handling_codes"/);
    await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "smuggled", receivable_handling_codes: "OPEN" });
    expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/access {"clearance":"OFFICIAL"}']);
    const none = await getAs(await world({ sign_in_kind: "entra", administrator_sets: [] }), BLAKE);
    expect(mainOf(none.text)).not.toMatch(/name="clearance"/);
    const v = await world({ sign_in_kind: "entra", administrator_sets: [] });
    expect(notFoundProblems(await post(v, { action: "access", clearance: "OFFICIAL" }), await getAs(v, NOWHERE))).toEqual([]);
  });

  // 0.7.5 batch 5 (slice A11; REQ-044): the right named, where it was the 404 page.
  it("AP33: both writes by a person without the right name the right", async () => {
    for (const fields of [{ action: "roles", roles: ["analyst"] }, { action: "access", clearance: "OFFICIAL", org_unit: "unit-north" }] as Record<string, string | string[]>[]) {
      const w = await world({ reader: { rights: ["administer_system"] } });
      expect(rightRefusalProblems(await post(w, fields), "manage_people"), String(fields["action"])).toEqual([]);
      expect(writes(w.conduit)).toEqual([]);
      // The security batch's S8 (AD3d): the write's own refusal, reached. The right withdrawn after the reads, the PUT is sent and refused
      // by the Conduit, and that too names the right (batch 5's A11); the form drawn again, or the 404 page, is red here.
      const late = await world({ rights_withdrawn_before_write: true });
      const refused = await post(late, fields);
      expect(writes(late.conduit).map((c) => c.split(" ")[0]), String(fields["action"])).toEqual([`/v1/admin/people/p-blake/${String(fields["action"])}`]);
      expect(rightRefusalProblems(refused, "manage_people"), String(fields["action"])).toEqual([]);
    }
  });

  it("AP34: one render reads the people, the roles, the sign-in kind, the giver's details, the scheme and the rights, once each", async () => {
    const w = await world();
    expect((await getAs(w, BLAKE)).status).toBe(200);
    // R89 and R90: the units the unit is chosen from, then what the person can reach, once each after the offer.
    // 082 (948b50d39; D-308): the marking strip reuses the page's own scheme read (a 200 is kept), so the frame reads the rights alone.
    expect(calls(w.conduit)).toEqual(["GET /v1/admin/people", "GET /v1/admin/roles", "GET /v1/admin/sign-in", "GET /v1/me", "GET /v1/handling-scheme", "GET /v1/me/rights", "GET /v1/markings", "GET /v1/admin/units", "GET /v1/admin/people/p-blake/reach", "GET /v1/admin/people/p-blake/ownership", FRAME_READ]);
  });

  it("AP35: no anti-forgery token sends nothing; a post naming no write, or no listed person, is the 404 page", async () => {
    const w = await world();
    const bare = await request(w.app).post("/admin?section=people").set("Cookie", w.cookie).type("form").send({ action: "roles", person: "p-blake", roles: "analyst" });
    expect(bare.status).toBe(403);
    expect(notFoundProblems(await post(w, { action: "roles", person: "p-unknown", roles: "analyst" }), await getAs(w, NOWHERE))).toEqual([]);
    expect(notFoundProblems(await post(w, { action: "roles", roles: "not-a-role" }), await getAs(w, NOWHERE))).toEqual([]);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("AP36: both forms are plain POSTs to the section with the token first; no script, handler or style", async () => {
    const res = await getAs(await world(), BLAKE);
    const forms = [...mainOf(res.text).matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)];
    expect(forms.length).toBe(2);
    for (const f of forms) {
      expect(f[1]).toMatch(/method="post" action="\/admin\?section=people"/);
      expect(f[2]).toMatch(/^\s*<input type="hidden" name="_csrf" value="[^"]+">/);
    }
    expect(strip(res.text)).not.toMatch(/<script\b(?![^>]*application\/json)|\son[a-z]+=|\sstyle=/);
  });

  it("AP70: (cowork 019, p83; izi 051, 058) the person's lifecycle is a Sign-in section (Reset sign-in as a secondary button) and an Account section (Disable as a secondary button, Remove set apart as a warning)", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, `/admin?section=people&person=p-blake`)).text);
    const buttons = [...main.matchAll(/<a [^>]*class="govuk-button([^"]*)"[^>]*>\s*([^<]+?)\s*<\/a>/g)].map((m) => [m[2], m[1]]);
    const said = (words: RegExp) => buttons.find(([t]) => words.test(t ?? ""));
    expect(said(/^Disable/)?.[1]).toContain("govuk-button--secondary");
    expect(said(/^Reset sign-in/)?.[1]).toContain("govuk-button--secondary");
    expect(said(/^Remove/)?.[1]).toContain("govuk-button--warning");
  });

  it("AP71: (uxf 029 item 5, p83; izi 051 moves it) Remove is in the same row as Disable, set apart by its warning colour, not stacked under it; Reset sign-in is in the Sign-in section above", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, `/admin?section=people&person=p-blake`)).text);
    const row = [...main.matchAll(/<p[^>]*>((?:(?!<\/p>)[\s\S])*)<\/p>/g)].map((m) => m[1] ?? "").find((html) => /Disable/.test(html)) ?? "";
    expect(row).toMatch(/Remove/);
    expect(row).not.toMatch(/Reset sign-in/);
  });

  it("AP69: (cowork 019, p83) \"Roles\" is said once: the section's heading, then the boxes' own question", async () => {
    const w = await world();
    const page = await getAs(w, `/admin?section=people&person=p-blake`);
    const text = mainOf(page.text).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain(" Roles ");
    expect(text).not.toMatch(/ Roles Roles /);
    expect(mainOf(page.text)).toMatch(/<legend[^>]*>\s*Which roles they hold\s*<\/legend>/);
  });

  it("AP37: the giver's own page offers the same forms (O-A2 (a)); the Conduit decides", async () => {
    // AD3e1 point 2 (the security batch's S8): the person IS the reader (their `GET /v1/me` id), holding Admin, the only one who
    // manages people. Both forms are drawn, and a save that takes Admin away is sent and said as the Conduit refuses it.
    const blake = people().filter((p) => p.id === "p-blake");
    const w = await world({ people: blake, selfAccount: { roles: ["osprey-admin"] } });
    const own = await getAs(w, `/admin?section=people&person=${w.self}`);
    expect(own.status).toBe(200);
    expect([...mainOf(own.text).matchAll(/<form\b/g)].length).toBe(2);
    const saved = await post(w, { action: "roles", person: w.self, roles: ["analyst"] });
    expect(writes(w.conduit)).toEqual([`/v1/admin/people/${w.self}/roles {"roles":["analyst"]}`]);
    expect(saved.status).toBe(409);
    expect(textOf(mainOf(saved.text))).toContain(ADMIN_PERSON_WORDS.locksOut);
    expect(saved.text).not.toContain("locks_out_administrators");
  });

  // sol2 022 (p83's open note): the person's own page, as the refrozen prototype's Entra ID preview has it.
  describe("where each value came from (sol2 022)", () => {
    const entraBlake = (over: Partial<Account> = {}): Account[] => [
      account({ id: "p-morgan", username: "morgan.manager", name: "Morgan Manager", roles: ["osprey-admin"] }),
      account({ id: "p-blake", username: "blake.sample", name: "Blake Sample", roles: ["analyst"], clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: ["OPEN"], ...over }),
    ];
    const rowsOf = (html: string): Record<string, { value: string; tag: string | null; link: string | null; linkText: string | null; hidden: string | null }> => {
      const d = new JSDOM(html, { url: "http://localhost/" }).window.document;
      const out: Record<string, { value: string; tag: string | null; link: string | null; linkText: string | null; hidden: string | null }> = {};
      for (const r of d.querySelectorAll("main .govuk-summary-list:first-of-type .govuk-summary-list__row")) {
        const a = r.querySelector("a");
        out[r.querySelector("dt")?.textContent?.trim() ?? ""] = {
          value: (r.querySelector("dd.govuk-summary-list__value")?.textContent ?? "").replace(/\s+/g, " ").trim(),
          tag: r.querySelector("dd.govuk-summary-list__value .govuk-tag")?.textContent?.trim() ?? null,
          link: a?.getAttribute("href") ?? null,
          linkText: a === null || a === undefined ? null : [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim(),
          hidden: a?.querySelector(".govuk-visually-hidden")?.textContent?.trim() ?? null,
        };
      }
      return out;
    };
    const SOURCES = { clearance_source: "entra", org_unit_source: "default", handling_codes_source: "none" };

    it("PS1: each value says where it came from as a tag, and a directory value's link is Where it comes from, to Sign-in and access, its field named in hidden text", async () => {
      const w = await world({ sign_in_kind: "entra", administrator_sets: ["clearance", "org_unit", "handling_codes"], people: entraBlake(SOURCES) });
      const rows = rowsOf((await getAs(w, BLAKE)).text);
      expect(rows["Clearance"]).toMatchObject({ tag: "Directory", link: "/admin?section=sign-in-access", linkText: "Where it comes from", hidden: "Clearance" });
      expect(rows["Unit"]).toMatchObject({ tag: "Default", link: "#access", linkText: "Change" });
      expect(rows["Handling codes"]).toMatchObject({ tag: "Not set", link: "#access", linkText: "Change" });
      const set = rowsOf((await getAs(await world({ sign_in_kind: "entra", administrator_sets: ["clearance"], people: entraBlake({ clearance_source: "administrator" }) }), BLAKE)).text);
      expect(set["Clearance"]?.tag).toBe("Set here");
    });

    it("PS2: with no *_source on the read the summary is as it was: no tag, no Handling codes row, Change to the form", async () => {
      const rows = rowsOf((await getAs(await world({ sign_in_kind: "entra", administrator_sets: ["clearance", "org_unit"], people: entraBlake() }), BLAKE)).text);
      expect(Object.keys(rows).slice(0, 5)).toEqual(["Sign-in name", "Email", "Clearance", "Unit", "Status"]);
      expect(rows["Clearance"]).toMatchObject({ tag: null, link: "#access", linkText: "Change" });
      expect(rows["Unit"]?.tag).toBeNull();
    });

    it("PS3: a directory field is drawn disabled with its hint and a link to Sign-in and access; Default and Not set stay editable", async () => {
      const w = await world({ sign_in_kind: "entra", administrator_sets: ["clearance", "org_unit", "handling_codes"], people: entraBlake(SOURCES) });
      const page = await getAs(w, BLAKE);
      const d = new JSDOM(page.text, { url: "http://localhost/" }).window.document;
      const clearance = [...d.querySelectorAll<HTMLInputElement>("input[name=clearance]")];
      expect(clearance.length).toBeGreaterThan(0);
      expect(clearance.every((i) => i.disabled)).toBe(true);
      const hint = [...d.querySelectorAll("#access-form .govuk-hint, form .govuk-hint")].find((h) => (h.textContent ?? "").includes("Comes from Microsoft Entra ID"));
      expect((hint?.textContent ?? "").replace(/\s+/g, " ").trim()).toBe("Comes from Microsoft Entra ID, so it can't be changed here. Sign-in and access says where each value comes from.");
      expect(hint?.querySelector("a")?.getAttribute("href")).toBe("/admin?section=sign-in-access");
      expect([...d.querySelectorAll<HTMLInputElement>("input[name=org_unit]")].some((i) => !i.disabled)).toBe(true);
      expect([...d.querySelectorAll<HTMLInputElement>("input[name=receivable_handling_codes]")].some((i) => !i.disabled)).toBe(true);
      expect(page.text).not.toContain("OspreyFlow");
    });

    it("PS4: Save access never sends a directory-sourced field, and a post for an all-directory person is no write of this page", async () => {
      const w = await world({ sign_in_kind: "entra", administrator_sets: ["clearance", "org_unit", "handling_codes"], people: entraBlake(SOURCES) });
      await post(w, { action: "access", clearance: "OFFICIAL", org_unit: "unit-north", receivable_handling_codes: "OPEN" });
      expect(writes(w.conduit)).toEqual(['/v1/admin/people/p-blake/access {"org_unit":"unit-north","receivable_handling_codes":["OPEN"]}']);
      const all = await world({ sign_in_kind: "entra", administrator_sets: ["clearance"], people: entraBlake({ clearance_source: "entra" }) });
      const res = await post(all, { action: "access", clearance: "OFFICIAL" });
      expect(res.status).toBe(404);
      expect(writes(all.conduit)).toEqual([]);
    });

    it("PS6 (sol2 025 item 9): with the product's own sign-in a person's page shows no Directory or Set here tag and no Where it comes from link; Default and Not set still show", async () => {
      const w = await world({ people: entraBlake({ clearance_source: "entra", org_unit_source: "default", handling_codes_source: "none" }) });
      const rows = rowsOf((await getAs(w, BLAKE)).text);
      expect(rows["Clearance"]).toMatchObject({ tag: null, link: "#access", linkText: "Change" });
      expect(rows["Unit"]?.tag).toBe("Default");
      expect(rows["Handling codes"]?.tag).toBe("Not set");
      const page = await getAs(await world({ people: entraBlake({ clearance_source: "entra" }) }), BLAKE);
      expect(boxes(page.text, "clearance").every((b) => !b.disabled), "a Keycloak value is never drawn disabled").toBe(true);
    });

    it("PS5: Entra ID sign-in says the password and second step are managed there, with no reset link; Keycloak keeps its reset", async () => {
      const entra = await getAs(await world({ sign_in_kind: "entra", administrator_sets: ["clearance"], people: entraBlake(SOURCES) }), BLAKE);
      const text = textOf(mainOf(entra.text));
      expect(text).toContain("Blake signs in with Microsoft Entra ID. Their password and second step are managed there, not here.");
      expect(entra.text).not.toContain("reset=confirm");
      const keycloak = await getAs(await world({ people: entraBlake() }), BLAKE);
      expect(mainOf(keycloak.text)).toContain("reset=confirm");
      expect(textOf(mainOf(keycloak.text))).not.toContain("managed there");
    });
  });
});
