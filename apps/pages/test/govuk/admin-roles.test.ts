/**
 * Admin › Roles on the GOV.UK tree (slice AD3f1; ADR-145 decision 7 and Amendment 5; scenario AR, rows AR1 to AR12): the built-in roles
 * and the preset, the custom roles, a role made, copied and edited by form, and a role's versions. The fixture Conduit
 * (`adminRolesConduit.ts`) refuses as `custom_roles.role_refusal` does, in its order (rule 15).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a right shown by its id, or who changed a role drawn                                   -> AR1, AR9
 *  - the section offered or drawn for a reader the Conduit refuses                          -> AR2 (access control)
 *  - the versions drawn for a reader the Conduit refuses                                    -> AR3 (access control)
 *  - a copy carrying the preset's `gives`, or not the role's rights                         -> AR4
 *  - the write's body anything but exactly {"name", "rights"}                               -> AR5
 *  - a refusal's code drawn, or the answers lost                                            -> AR6
 *  - a right the giver cannot give offered                                                  -> AR7
 *  - a role the giver cannot change offered for editing                                     -> AR8
 *  - a write by a reader without the right drawn as anything but the 404 page               -> AR10 (access control)
 *  - a post outside the anti-forgery check                                                  -> AR11
 *  - a control needing a script, a box with no label                                        -> AR12
 */
import type * as Real from "@ospreyflow/glass-shared";
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import type * as Stub from "../../server/types/glassShared.js";
import { ADMIN_ROLES_WORDS } from "../../server/views/adminRolesWords.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, csrfFromPage, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";
import { buttonsIn, choicesOf, errorSummaryOf, fieldOf, legendsIn, rowsIn, tablesIn } from "../batch5/support/read.js";
import { CHANGED_BY, INVESTIGATE_PARTS, MANAGE_PEOPLE, rolesConduit } from "./adminRolesConduit.js";
import type { CustomRoleWorld, RolesConduit, RolesConduitOptions } from "./adminRolesConduit.js";

// The compiled service is checked against `server/types/glassShared.d.ts`; this holds the new declarations to the package's own types.
type Conforms<R, S> = R extends S ? true : never;
export const STUB_CONFORMS_TO_THE_PACKAGE: [Conforms<typeof Real.ADMINISTRATION_RIGHTS, typeof Stub.ADMINISTRATION_RIGHTS>, Conforms<typeof Real.groupsFor, typeof Stub.groupsFor>, Conforms<typeof Real.asParts, typeof Stub.asParts>, Conforms<typeof Real.RETIRED_WHOLES, typeof Stub.RETIRED_WHOLES>, Conforms<typeof Real.FORBIDDEN_PAIRS, typeof Stub.FORBIDDEN_PAIRS>] = [true, true, true, true, true];

const ROLES = "/admin?section=roles";
const NOWHERE = "/nothing-is-served-here";
const HOLDER = [MANAGE_PEOPLE, "administer_system", "manage_models", "read_audit"];

const conduits: RolesConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
});

const NORTH: CustomRoleWorld = {
  id: "role-north",
  name: "Northern desk",
  rights: ["create_case", "read_reports"],
  holders: 3,
  history: [
    { name: "North desk", rights: ["create_case"], at: "2026-11-01T09:00:00Z" },
    { name: "Northern desk", rights: ["create_case", "run_pipelines"], at: "2026-11-10T09:00:00Z" },
  ],
};
const AUDITORS: CustomRoleWorld = { id: "role-audit", name: "Auditors", rights: ["read_audit", "read_reports"], holders: 1 };

interface World {
  app: Express;
  conduit: RolesConduit;
  cookie: string;
  csrf: string;
}

async function world(options: Partial<Omit<RolesConduitOptions, "readers">> & { rights?: string[] } = {}): Promise<World> {
  const token = bearer();
  const { rights, ...rest } = options;
  const conduit = await rolesConduit({ readers: [{ token, rights: rights ?? HOLDER }], custom: [NORTH, AUDITORS], ...rest });
  conduits.push(conduit);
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

const getAs = (w: World, path: string) => request(w.app).get(path).set("Cookie", w.cookie);
/** A form post, the rights sent as the browser sends repeated boxes. */
const post = (w: World, fields: Record<string, string | string[]>) => {
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries({ _csrf: w.csrf, ...fields })) for (const one of Array.isArray(v) ? v : [v]) form.append(k, one);
  return request(w.app).post(ROLES).set("Cookie", w.cookie).type("form").send(form.toString());
};
const writes = (c: RolesConduit): string[] => c.calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.url} ${call.body ?? ""}`.trim());
const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const steady = (html: string): string => html.replace(/nonce="[^"]*"/g, 'nonce="N"').replace(/(name="csrf-token" content=|name="_csrf" value=)"[^"]*"/g, '$1"T"');
async function isNotFound(w: World, res: { status: number; text: string }): Promise<boolean> {
  const nowhere = await getAs(w, NOWHERE);
  return res.status === 404 && steady(res.text) === steady(nowhere.text);
}
// 0.7.5 batch 5: the form is read as facts from the pack's markup (`test/batch5/support/read.ts`).
const checkedOf = (html: string): string[] => choicesOf(html, "rights").filter((c) => c.checked).map((c) => c.value).sort();
const nameOf = (html: string): string | undefined => fieldOf(html, "name")?.value;

describe("Admin › Roles (the govuk tree)", () => {
  it("AR23: (cowork 019, p78) a built-in role's rights are counted, the list folded under the count; its copy link says Copy, the rest to a screen reader", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, ROLES)).text);
    const built = /<table[\s\S]*?<caption[^>]*>Built-in roles<\/caption>([\s\S]*?)<\/table>/.exec(main)?.[1] ?? "";
    expect(built).toMatch(/<details[^>]*>\s*<summary[^>]*>[\s\S]*?4 rights[\s\S]*?<\/summary>/);
    expect(built).toMatch(/>Copy<span class="visually-hidden"> Analyst into a new role<\/span><\/a>/);
  });

  it("AR24: (uxf 029 item 5, p78) a custom role's rights are counted and folded as a built-in role's are, not a long comma list in a cell", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, ROLES)).text);
    const custom = /<caption[^>]*>(?:(?!Built-in roles)[^<])+<\/caption>([\s\S]*?)<\/table>/.exec(main)?.[1] ?? "";
    expect(custom).toContain("v");
    expect(custom).toMatch(/<details[^>]*>\s*<summary[^>]*>[\s\S]*?\d+ rights?[\s\S]*?<\/summary>/);
  });

  it("AR25: (uxf 029 item 5, p78) the Copy link does not break across lines: its cell holds the words together", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, ROLES)).text);
    expect(main).toMatch(/<td[^>]*class="[^"]*app-nowrap[^"]*"[^>]*>\s*<a [^>]*>Copy<span class="visually-hidden">/);
  });

  it("AR1: the catalogue: the built-in roles and the preset with their rights in words, then the custom roles with v{n}, rights and holders; no id and no changer", async () => {
    const w = await world();
    const res = await getAs(w, ROLES);
    expect(res.status).toBe(200);
    const main = mainOf(res.text);
    const text = textOf(main);
    expect(text).toContain(ADMIN_ROLES_WORDS.intro);
    expect(tablesIn(main).map((t) => t.caption)).toContain("Built-in roles");
    // p78 (adviser 047): Held by after Rights; this world has no people, so nobody holds a built-in role.
    expect(text).toContain("Analyst 4 rights Create case, Propose types, Record assessment, Submit data 0 people Copy Analyst into a new role");
    expect(text).toContain("Super user A preset: gives Analyst, Data Engineer, Rule author together");
    expect(text).toContain("Northern desk v3 2 rights Create case, Read reports 3 people Edit Northern desk Copy Northern desk into a new role Versions of Northern desk");
    expect(text).toContain("Auditors v1 2 rights Read audit, Read reports 1 person");
    for (const id of ["create_case", "osprey-admin", "super_user", "role-north", "role-audit"]) expect(text, id).not.toContain(id);
    expect(res.text).not.toContain(CHANGED_BY);
    // The catalogue is read first; then the frame's rights.
    expect(w.conduit.calls.map((c) => c.url)).toEqual(["/v1/admin/roles", "/v1/me/rights", "/v1/me/rights", "/v1/handling-scheme"]);
  });

  // 072 (the owner's p78 review: "Where is the Make a new role button?"): v9's green primary button under the intro, above the roles, to
  // the new role's form; the one way there, so the link it replaces under Custom roles is gone. The section's own right check is AR2's.
  it("AR26: Make a new role is v9's green primary button under the intro, above the roles, the one link to the new role's form", async () => {
    const w = await world();
    const main = mainOf((await getAs(w, ROLES)).text);
    const anchors = [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
      attrs: m[1] ?? "",
      href: (/\bhref="([^"]*)"/.exec(m[1] ?? "")?.[1] ?? "").replace(/&amp;/g, "&"),
      text: textOf(m[2] ?? ""),
      at: m.index ?? -1,
    }));
    const make = anchors.find((a) => a.text === "Make a new role");
    expect(make, "the button").toBeDefined();
    expect(make?.attrs).toMatch(/\bclass="[^"]*\bgovuk-button\b/);
    expect(make?.attrs).not.toContain("govuk-button--secondary");
    expect(make?.href).toBe(`${ROLES}&role=new`);
    // Under the intro, above the first of the roles' tables.
    expect(make?.at ?? -1).toBeGreaterThan(main.indexOf(ADMIN_ROLES_WORDS.intro));
    expect(make?.at ?? Infinity).toBeLessThan(main.indexOf("<table"));
    // One way to the form: no other link to it (a copy's link carries `&copy=`).
    expect(anchors.filter((a) => a.href === `${ROLES}&role=new`)).toHaveLength(1);
    expect(textOf(main)).not.toMatch(/\bNew role\b/);
    // It opens the form AR4 reads.
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec((await getAs(w, make?.href ?? ROLES)).text)?.[1] ?? "")).toBe("New role");
  });

  // 0.7.5 batch 5 (slice A11; REQ-044): a refusal for want of a right now names the right (rightRefusalProblems); "the 404 page" in this
  // title stays true only for an item the person may not see, a write the section has not, or a refusal that is not the right's.
  it("AR2: access control: a reader the Conduit refuses gets the 404 page, and the side navigation never offers Roles to them", async () => {
    const w = await world({ rights: ["administer_system"] });
    expect(rightRefusalProblems(await getAs(w, ROLES), "manage_people")).toEqual([]);
    expect(w.conduit.calls.map((c) => c.url)).toEqual(["/v1/admin/roles"]);
    // The form's pages too: the catalogue decides, and the giver's rights are not asked.
    for (const q of ["&role=new", "&role=new&copy=analyst", "&role=role-north&edit=1"]) {
      w.conduit.calls.splice(0);
      expect(rightRefusalProblems(await getAs(w, `${ROLES}${q}`), "manage_people"), q).toEqual([]);
      expect(w.conduit.calls.map((c) => c.url), q).toEqual(["/v1/admin/roles"]);
    }
    const index = await getAs(w, "/admin");
    expect(index.status).toBe(200);
    expect(mainOf(index.text)).not.toContain('href="/admin?section=roles"');
    const holder = await world();
    expect(mainOf((await getAs(holder, "/admin")).text)).toContain('<a href="/admin?section=roles">Roles and rights</a>');
  });

  // 0.7.5 batch 5 (slice A11; REQ-044): a refusal for want of a right now names the right (rightRefusalProblems); "the 404 page" in this
  // title stays true only for an item the person may not see, a write the section has not, or a refusal that is not the right's.
  it("AR3: access control: the versions of a role for a reader the Conduit refuses, or of a role it does not hold, are the 404 page", async () => {
    const w = await world({ rights: ["administer_system"] });
    expect(rightRefusalProblems(await getAs(w, `${ROLES}&role=role-north&versions=1`), "manage_people")).toEqual([]);
    expect(w.conduit.calls.map((c) => c.url)).toEqual(["/v1/admin/roles/role-north/versions"]);
    const holder = await world();
    expect(await isNotFound(holder, await getAs(holder, `${ROLES}&role=role-nowhere&versions=1`))).toBe(true);
    // (`&role=<id>` alone is the role's own page since slice AD3f2, so it is not among these.)
    for (const q of ["&role=role-north&team=1", "&role=role-north&edit=1&versions=1", "&copy=analyst", "&role=new&edit=1", "&role=role-north&edit=2", "&extra=1"]) {
      expect(await isNotFound(holder, await getAs(holder, `${ROLES}${q}`)), q).toBe(true);
    }
  });

  it("AR4: Copy Analyst is the form with Analyst (copy) and its rights ticked; the preset's copy carries its rights, never its roles", async () => {
    const w = await world();
    const res = await getAs(w, `${ROLES}&role=new&copy=analyst`);
    expect(res.status).toBe(200);
    // The Admin frame's heading: the page's own name, no "Admin: " (the 6 December prototype).
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(res.text)?.[1] ?? "")).toBe("New role");
    expect(nameOf(res.text)).toBe("Analyst (copy)");
    expect(checkedOf(res.text)).toEqual(["create_case", "propose_types", "record_assessment", "submit_data"]);
    const preset = await getAs(w, `${ROLES}&role=new&copy=super_user`);
    expect(nameOf(preset.text)).toBe("Super user (copy)");
    expect(checkedOf(preset.text)).toEqual(["author_rules", "create_case", "edit_pipelines", "run_pipelines"]);
    expect(mainOf(preset.text)).not.toMatch(/value="(analyst|data_engineer|rule_author)"/);
    expect(await isNotFound(w, await getAs(w, `${ROLES}&role=new&copy=no-such-role`))).toBe(true);
  });

  it("AR5: saving a new role is one POST with exactly {\"name\", \"rights\"}, then a 303 and \"{name} saved as v1.\" once; an edit is one PUT and its next version", async () => {
    const w = await world();
    const res = await post(w, { action: "save", name: " Southern desk ", rights: ["read_reports", "create_case"] });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe(ROLES);
    expect(writes(w.conduit)).toEqual([`POST /v1/admin/roles ${JSON.stringify({ name: "Southern desk", rights: ["read_reports", "create_case"] })}`]);
    expect(textOf(mainOf((await getAs(w, ROLES)).text))).toContain("Southern desk saved as v1.");
    expect(textOf(mainOf((await getAs(w, ROLES)).text))).not.toContain("saved as");
    w.conduit.calls.splice(0);
    const edit = await post(w, { action: "save", role: "role-north", name: "Northern desk", rights: ["create_case"] });
    expect(edit.status).toBe(303);
    expect(writes(w.conduit)).toEqual([`PUT /v1/admin/roles/role-north ${JSON.stringify({ name: "Northern desk", rights: ["create_case"] })}`]);
    expect(textOf(mainOf((await getAs(w, ROLES)).text))).toContain("Northern desk saved as v4.");
  });

  it("AR6: each refusal is its sentence in the error summary, the answers kept, never its code; an empty name is refused on the page and nothing sent", async () => {
    const w = await world({ locks_out: ["role-north"] });
    const cases: [Record<string, string | string[]>, string, string][] = [
      [{ action: "save", name: "Analyst", rights: ["read_reports"] }, "A role called Analyst already exists.", "name_taken"],
      [{ action: "save", name: "Empty desk" }, "A role needs at least one right.", "no_rights"],
      [{ action: "save", name: "Both halves", rights: ["propose_types", "accept_types"] }, "A role cannot hold both Propose types and Accept types: no role both proposes and approves the same kind of decision.", "forbidden_pair"],
      [{ action: "save", name: "Made up", rights: ["not_a_right"] }, "Not a right of this deployment: not_a_right.", "unknown_right"],
      [{ action: "save", role: "role-north", name: "Northern desk", rights: ["read_reports"] }, "This would leave nobody able to manage people: keep manage_people with at least one enabled person who has signed in.", "locks_out_administrators"],
    ];
    for (const [fields, words, code] of cases) {
      const res = await post(w, fields);
      expect(res.status, code).toBe(409);
      const main = mainOf(res.text);
      expect(errorSummaryOf(main)?.title, code).toBe("There is a problem");
      expect(textOf(main), code).toContain(words);
      expect(res.text, code).not.toContain(code);
      expect(nameOf(res.text), code).toBe(fields["name"]);
      const sent = fields["rights"];
      expect(checkedOf(res.text), code).toEqual((Array.isArray(sent) ? sent : []).filter((r) => r !== "not_a_right").sort());
    }
    w.conduit.calls.splice(0);
    for (const name of ["", "   ", "x".repeat(61)]) {
      const res = await post(w, { action: "save", name, rights: ["read_reports"] });
      expect(res.status).toBe(422);
      expect(textOf(mainOf(res.text))).toContain(name.length > 60 ? ADMIN_ROLES_WORDS.nameLong : ADMIN_ROLES_WORDS.nameMissing);
    }
    expect(writes(w.conduit)).toEqual([]);
  });

  it("AR7: a right the giver lacks is drawn disabled with its sentence; a post of it by hand is the Conduit's refusal, said", async () => {
    const w = await world({ rights: [MANAGE_PEOPLE] });
    const form = mainOf((await getAs(w, `${ROLES}&role=new`)).text);
    expect(choicesOf(form, "rights").find((c) => c.value === "administer_system")?.disabled).toBe(true);
    expect(form).toMatch(/value="administer_system" disabled aria-describedby="[^"]+-item-hint"/);
    expect(textOf(form)).toContain("You cannot give Administer system here: you do not hold it.");
    expect(choicesOf(form, "rights").find((c) => c.value === "manage_people")?.disabled).toBe(false);
    expect(form).toMatch(/value="manage_people" aria-describedby="[^"]+-item-hint"/);
    const copy = await getAs(w, `${ROLES}&role=new&copy=osprey-admin`);
    expect(checkedOf(copy.text)).toEqual(["manage_people"]);
    const res = await post(w, { action: "save", name: "Sneaky", rights: ["administer_system"] });
    expect(res.status).toBe(409);
    expect(textOf(mainOf(res.text))).toContain("You cannot give a right you do not hold: Administer system.");
  });

  it("AR8: a role that gives a right the giver lacks is not offered for editing: its sentence, and no Save", async () => {
    const w = await world({ rights: [MANAGE_PEOPLE] });
    const res = await getAs(w, `${ROLES}&role=role-audit&edit=1`);
    expect(res.status).toBe(200);
    const main = mainOf(res.text);
    expect(textOf(main)).toContain("You cannot change this role: it gives Read audit, which you do not hold.");
    expect(main).not.toContain("<form");
    expect(main).not.toContain(">Save<");
    const free = await getAs(w, `${ROLES}&role=role-north&edit=1`);
    expect(nameOf(free.text)).toBe("Northern desk");
    expect(checkedOf(free.text)).toEqual(["create_case", "read_reports"]);
    expect(mainOf(free.text)).toContain('<input type="hidden" name="role" value="role-north">');
  });

  it("AR9: the versions, v1 to v3 in order with name, rights and date; no changer", async () => {
    const w = await world();
    const res = await getAs(w, `${ROLES}&role=role-north&versions=1`);
    expect(res.status).toBe(200);
    // The Admin frame's heading: the page's own name, no "Admin: " (the 6 December prototype).
    expect(textOf(/<h1>([\s\S]*?)<\/h1>/.exec(res.text)?.[1] ?? "")).toBe("Versions of Northern desk");
    const rows = rowsIn(res.text).map((r) => r.join(" "));
    expect(rows).toEqual([
      "v1 North desk Create case 1 Nov 2026 09:00 UTC",
      "v2 Northern desk Create case, Run pipelines 10 Nov 2026 09:00 UTC",
      "v3 Northern desk Create case, Read reports 20 Nov 2026 09:00 UTC",
    ]);
    expect(res.text).not.toContain(CHANGED_BY);
    expect(w.conduit.calls.map((c) => c.url)).toEqual(["/v1/admin/roles/role-north/versions", "/v1/me/rights", "/v1/me/rights", "/v1/handling-scheme"]);
  });

  // 0.7.5 batch 5 (slice A11; REQ-044): a refusal for want of a right now names the right (rightRefusalProblems); "the 404 page" in this
  // title stays true only for an item the person may not see, a write the section has not, or a refusal that is not the right's.
  it("AR10: access control: a write by a reader without the right is the 404 page, and nothing is written", async () => {
    const w = await world({ rights: ["administer_system"] });
    const tries: Record<string, string | string[]>[] = [{ action: "save", name: "Southern desk", rights: ["read_reports"] }, { action: "save", role: "role-north", name: "Northern desk", rights: ["read_reports"] }];
    for (const fields of tries) {
      expect(rightRefusalProblems(await post(w, fields), "manage_people")).toEqual([]);
    }
    expect(writes(w.conduit)).toEqual([]);
    const holder = await world();
    const odd: Record<string, string | string[]>[] = [{ action: "save", role: "role-nowhere", name: "X", rights: ["read_reports"] }, { action: "delete", role: "role-north" }];
    for (const fields of odd) {
      expect(await isNotFound(holder, await post(holder, fields))).toBe(true);
    }
    expect(writes(holder.conduit)).toEqual([]);
  });

  it("AR11: a post with no anti-forgery token is refused and sends nothing", async () => {
    const w = await world();
    const res = await request(w.app).post(ROLES).set("Cookie", w.cookie).type("form").send({ action: "save", name: "Southern desk", rights: "read_reports" });
    expect(res.status).toBe(403);
    expect(writes(w.conduit)).toEqual([]);
  });

  it("AR12: no script; each place is a fieldset with its legend, each box labelled with its sentence; every action a link or a plain form", async () => {
    const w = await world();
    for (const path of [ROLES, `${ROLES}&role=new`, `${ROLES}&role=role-north&versions=1`]) {
      const main = mainOf((await getAs(w, path)).text);
      expect(main, path).not.toMatch(/<script|\son[a-z]+=/i);
    }
    const form = mainOf((await getAs(w, `${ROLES}&role=new`)).text);
    // 0.7.5 batch 5: each place said by its task name (REQ-050), read as facts from the pack's markup.
    expect(legendsIn(form)).toEqual(["Cases", "Analyse networks", "Rules and alerts", "Load data", "Reporting", "Administration"]);
    expect(fieldOf(form, "name")?.label).toBe("Role name");
    expect(choicesOf(form, "rights").find((c) => c.value === "read_reports")?.label).toBe("Read reports");
    expect(form).toMatch(/value="read_reports" aria-describedby="[^"]+-item-hint"/);
    expect(buttonsIn(form)).toEqual([{ words: "Save", kind: "main" }]);
  });
});

/**
 * S1, the rights split, on its condition (adviser 030 row 1): the editor reads and saves a stored role through its parts, as Admin › Menu
 * does. Not rows of scenario AR yet (seat 1's amendment adds them), so their titles carry no AR id. Which test fails if it is broken:
 *  - a role stored naming `investigate` opened with `investigate` ticked, its nine parts not, or saved unchanged into a 409  -> S1-E1
 *  - `investigate` drawn as a box, in a new role's form or the preset's copy (the derived word `rights_for` adds)          -> S1-E2
 *  - *Copy Super user* saved unchanged refused (the retired word, or both halves of the forbidden pair)                     -> S1-E3
 *  - a right no built-in role gives (`watch_ask`) left out of an edit's boxes, and so dropped by a save unchanged          -> S1-E4
 * Each was shown red on the page before its fix, against this fixture, which refuses `retired_right` as `role_refusal` does.
 */
describe("Admin › Roles reads and saves a role through its parts (S1, adviser 030 row 1)", () => {
  // The real preset's rights (`rights_for(SUPER_USER_PRESET)`), as the Conduit answers them since the condition; before it, with the
  // derived `investigate` beside the nine parts.
  const PRESET = ["accept_types", "add_ingest_files", "add_site_plans", "ask_model", "author_rules", "confirm_inferred", "create_case", "decide_held_rows", "deploy_rules", "edit_graph", "edit_pipelines", "edit_target_model", "export", "export_override", "extract_files", "keep_watches", "load_screening_lists", "manage_strength_influencers", "merge_datasets", "merge_submitted", "operate_schedules", "propose_types", "publish_pipelines", "read_alert_queue", "read_data_feeds", "read_held_rows", "read_reports", "read_rule_audit", "record_assessment", "remove_case", "resolve_entities", "review_promotions", "revert_loads", "run_analysis", "run_pipelines", "schedule_pipelines", "submit_data", "trace_ownership", "triage_alerts", "verify_pipelines", "verify_submitted", "work_cases", ...INVESTIGATE_PARTS];
  // Deliberate (S1; `no-retired-right-in-fixtures.test.ts` allows it): a role's rights as stored before the split, which the roles
  // route still reads as the parts; never a person's rights answer, which since adviser 029 never names the whole.
  const PRESET_BEFORE = [...PRESET, "investigate"];
  const NIGHT: CustomRoleWorld = { id: "role-night", name: "Night desk", rights: ["investigate", "read_reports"], holders: 2 };
  const NINE_AND_REPORTS = [...INVESTIGATE_PARTS, "read_reports"].sort();
  const GIVER = [...HOLDER, "operate_schedules"];
  const values = (html: string): string[] => choicesOf(mainOf(html), "rights").map((c) => c.value);
  const sentRights = (c: RolesConduit): string[][] =>
    c.calls.filter((call) => call.method !== "GET").map((call) => ((JSON.parse(call.body ?? "{}") as { rights?: string[] }).rights ?? []).slice().sort());

  for (const asStored of [false, true]) {
    it(`S1-E1: a role stored before the split opens with its nine parts ticked and no investigate box, and saved unchanged is one PUT of them, saved (catalogue ${asStored ? "by stored names" : "through the parts"})`, async () => {
      const w = await world({ custom: [NORTH, NIGHT], preset: asStored ? PRESET_BEFORE : PRESET, asStored, rights: GIVER });
      const form = await getAs(w, `${ROLES}&role=role-night&edit=1`);
      expect(form.status).toBe(200);
      expect(checkedOf(form.text)).toEqual(NINE_AND_REPORTS);
      expect(values(form.text)).not.toContain("investigate");
      const res = await post(w, { action: "save", role: "role-night", name: "Night desk", rights: checkedOf(form.text) });
      expect(res.status, res.text).toBe(303);
      expect(sentRights(w.conduit)).toEqual([NINE_AND_REPORTS]);
      expect(textOf(mainOf((await getAs(w, ROLES)).text))).toContain("Night desk saved as v2.");
      // Unticking one part sends the other eight: no one box stands for all nine.
      w.conduit.calls.splice(0);
      const eight = NINE_AND_REPORTS.filter((r) => r !== "work_matches");
      expect((await post(w, { action: "save", role: "role-night", name: "Night desk", rights: eight })).status).toBe(303);
      expect(sentRights(w.conduit)).toEqual([eight]);
    });
  }

  it("S1-E2: investigate is never drawn as a box: not in a new role's form, not under Other, not in the preset's copy", async () => {
    const w = await world({ preset: PRESET_BEFORE, asStored: true, rights: GIVER });
    for (const path of [`${ROLES}&role=new`, `${ROLES}&role=new&copy=super_user`]) {
      const res = await getAs(w, path);
      expect(res.status, path).toBe(200);
      expect(values(res.text), path).not.toContain("investigate");
      expect(values(res.text), path).toEqual(expect.arrayContaining(INVESTIGATE_PARTS));
      expect(textOf(mainOf(res.text)), path).not.toMatch(/\bInvestigate\b/);
    }
  });

  for (const preset of [PRESET, PRESET_BEFORE]) {
    it(`S1-E3: Copy Super user saves unchanged: every right of the preset but the forbidden pair's second, which the form says it left unticked (${preset.length} rights)`, async () => {
      const w = await world({ preset, asStored: preset === PRESET_BEFORE, rights: GIVER });
      const copy = await getAs(w, `${ROLES}&role=new&copy=super_user`);
      expect(copy.status).toBe(200);
      const ticked = checkedOf(copy.text);
      expect(ticked).toEqual(PRESET.filter((r) => r !== "accept_types").sort());
      expect(textOf(mainOf(copy.text))).toContain(ADMIN_ROLES_WORDS.pairLeftOut("Propose types", "Accept types"));
      const res = await post(w, { action: "save", name: nameOf(copy.text) ?? "", rights: ticked });
      expect(res.status, res.text).toBe(303);
      expect(sentRights(w.conduit)).toEqual([ticked]);
      expect(textOf(mainOf((await getAs(w, ROLES)).text))).toContain("Super user (copy) saved as v1.");
    });
  }

  it("S1-E4: a right no built-in role gives stays drawn and ticked in an edit, so a save unchanged keeps it", async () => {
    const watcher: CustomRoleWorld = { id: "role-watch", name: "Watchers", rights: ["read_reports", "watch_ask"] };
    const w = await world({ custom: [watcher] });
    const form = await getAs(w, `${ROLES}&role=role-watch&edit=1`);
    expect(checkedOf(form.text)).toEqual(["read_reports", "watch_ask"]);
    expect((await post(w, { action: "save", role: "role-watch", name: "Watchers", rights: checkedOf(form.text) })).status).toBe(303);
    expect(sentRights(w.conduit)).toEqual([["read_reports", "watch_ask"]]);
  });

  // 061 (the owner's ruling, 24 December): Make a new role, and changing a role, offer `watch_ask`, unticked. ADR-112 Amendment 17 says it may be
  // granted in a custom role; the form drew only the rights a built-in role holds, so it could not be.
  const SEES = "See who watches Ask AI's safeguards";
  const boxOf = (html: string, value: string) => choicesOf(html, "rights").find((c) => c.value === value);
  it("WA1: the new-role form offers watch_ask, unticked, named and said as the Ask safeguards page says what it shows", async () => {
    const w = await world();
    const blank = await getAs(w, `${ROLES}&role=new`);
    expect(boxOf(blank.text, "watch_ask"), "the box").toBeDefined();
    expect(boxOf(blank.text, "watch_ask")?.checked).toBe(false);
    const text = textOf(mainOf(blank.text));
    expect(text).toContain(SEES);
    expect(text).toContain("See and manage Ask AI's safeguards.");
    // A copy of a built-in role does not tick it either: no built-in role holds it.
    expect(boxOf((await getAs(w, `${ROLES}&role=new&copy=analyst`)).text, "watch_ask")?.checked).toBe(false);
    expect(checkedOf(blank.text)).toEqual([]);
  });

  it("WA2: ticking it is part of the one POST, and a role without it is offered it unticked when edited, so a save unchanged does not add it", async () => {
    const w = await world();
    expect((await post(w, { action: "save", name: "Ask watchers", rights: ["read_reports", "watch_ask"] })).status).toBe(303);
    expect(sentRights(w.conduit)).toEqual([["read_reports", "watch_ask"]]);
    const plain: CustomRoleWorld = { id: "role-plain", name: "Plain", rights: ["read_reports"] };
    const w2 = await world({ custom: [plain] });
    const form = await getAs(w2, `${ROLES}&role=role-plain&edit=1`);
    expect(boxOf(form.text, "watch_ask")?.checked).toBe(false);
    expect((await post(w2, { action: "save", role: "role-plain", name: "Plain", rights: checkedOf(form.text) })).status).toBe(303);
    expect(sentRights(w2.conduit)).toEqual([["read_reports"]]);
  });

  it("WA3: the other rights no built-in role holds are NOT drawn (listed for the adviser, not added)", async () => {
    const w = await world();
    const blank = await getAs(w, `${ROLES}&role=new`);
    for (const right of ["edit_matching_rules", "read_store_commands", "write_sql_transforms", "manage_organisation"]) expect(boxOf(blank.text, right), right).toBeUndefined();
  });
});

/**
 * p78 (the owner's layout notes; adviser 047, answer 1): "Held by" beside each built-in role and the preset, drawn as a custom role's is,
 * from the `holders` the Conduit now sends for them (`list_roles_route`, counted as a custom role's). Not rows of scenario AR, so their
 * titles carry no AR id. Which test fails if it is broken:
 *  - the built-in table without a Held by column, or the column anywhere but after Rights, as the custom table has it  -> P78-H1
 *  - a built-in count drawn in other words than a custom role's ("1 person", "2 people"), or not the Conduit's number      -> P78-H1
 *  - the count needing a script to appear, or the page asking anything more of the Conduit for it                          -> P78-H2
 */
describe("Admin › Roles: how many hold each built-in role (p78, adviser 047)", () => {
  const PEOPLE = [
    { id: "p-ash", name: "Ash Example", username: "ash.example", roles: ["analyst", "role:role-north"] },
    { id: "p-bo", name: "Bo Sample", username: "bo.sample", roles: ["analyst", "data_engineer", "rule_author"] },
    { id: "p-cy", name: "Cy Test", username: "cy.test", roles: ["osprey-admin"] },
  ];

  it("P78-H1: each built-in role and the preset show Held by, after Rights, in a custom role's words", async () => {
    const w = await world({ people: PEOPLE });
    const tables = tablesIn(mainOf((await getAs(w, ROLES)).text));
    const built = tables.find((t) => t.caption === "Built-in roles");
    const custom = tables.find((t) => t.caption === "Custom roles");
    expect(built?.heads).toEqual(["Role", "Rights", "Held by", "Copy"]);
    expect(custom?.heads.slice(2, 4)).toEqual(["Rights", "Held by"]);
    const heldBy = Object.fromEntries((built?.rows ?? []).map((r) => [(r[0] ?? "").replace(/ A preset:.*$/, ""), r[2]]));
    expect(heldBy).toEqual({
      Analyst: "2 people",
      "Data Engineer": "1 person",
      Admin: "1 person",
      "Reports Viewer": "0 people",
      "Rule author": "1 person",
      "Super user": "1 person",
    });
    // A custom role's count, in the same words (AR1's Northern desk, 3 people).
    expect(custom?.rows.find((r) => r[0] === "Northern desk")?.[3]).toBe("3 people");
  });

  it("P78-H2: the count is in the page as sent, with no script, from the one catalogue read", async () => {
    const w = await world({ people: PEOPLE });
    const res = await getAs(w, ROLES);
    expect(mainOf(res.text)).not.toMatch(/<script|\son[a-z]+=/i);
    expect(rowsIn(res.text, "Built-in roles").map((r) => r[2])).toEqual(["2 people", "1 person", "1 person", "0 people", "1 person", "1 person"]);
    expect(w.conduit.calls.map((c) => c.url)).toEqual(["/v1/admin/roles", "/v1/me/rights", "/v1/me/rights", "/v1/handling-scheme"]);
  });
});
