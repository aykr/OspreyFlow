/**
 * Admin › Sign-in and access (sol2 019 and 020; the owner's go of 15 December 2026): opened with the kit against recorded Conduit answers, the shapes
 * dfl 024's contract gives (`handoff/dfl/outbox/024_contract.md`); scripts off is the kit's `submit` and `follow`. The words are the refrozen
 * prototype's (`OspreyFlow_prototype_0.7.5_frozen_2026-12-15.html`, Admin › Sign-in and access). Synthetic throughout.
 *
 * Which test fails if it is broken (rule 12):
 *  - the two tables missing a value or a default, or saying the wrong source, or the "Set elsewhere" links not there            -> SA1
 *  - the field's page not offering the two sources as they are now, or offering the copy where it does not apply               -> SA2
 *  - "Check the change" writing anything (a PUT), or sending more than the one field changed, or not saying what it does        -> SA3
 *  - Save not sending `expected_version` from the page the person looked at; no banner once, no audit link                      -> SA4
 *  - the lock-out not said in the Conduit's words with no Save; a 409 or a 422 said as saved                                   -> SA5
 *  - the defaults not changed through the same resource, or a default not one of the offered levels or units (a unit by name)  -> SA6
 *  - the product's own sign-in offering a Change on a source, or not saying every value is set on a person's page               -> SA7
 *  - the page drawn for a reader the Conduit refuses (rule 4); a write the Conduit refuses said as saved                       -> SA8
 *  - People not telling where a value came from, as a tag, when the person's read says                                         -> SA9
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { follow, submit } from "../kit/scriptsOff.js";
import { openCapturing } from "../batch5/support/capturing.js";
import { mainActions } from "../batch5/support/controls.js";
import { bannerWords, errorSummaryOf } from "../batch5/support/read.js";
import { rightRefusalProblems } from "../batch5/support/refusal.js";

afterEach(closeAll);

const SECTION = "/admin?section=sign-in-access";
const FRAME = [
  { request: "GET /v1/me/rights", status: 200, body: { rights: ["administer_system", "manage_people"], place_order: ["glass", "ingest", "rules", "admin"] } },
  { request: "GET /v1/handling-scheme", status: 404, body: { detail: "Not Found" } },
];
const SOURCES = {
  version: 7,
  provider: "entra",
  editable: true,
  locked_reason: null,
  fields: {
    clearance: { source: "entra_claim", claim: "clearance", group_table: null },
    org_unit: { source: "administrator", claim: null, group_table: null },
    handling_codes: { source: "entra_group", claim: null, group_table: [{ group: "g-1", values: ["R"] }] },
  },
  default_clearance: "OFFICIAL",
  default_unit: "General",
  levels: ["OFFICIAL", "OFFICIAL-SENSITIVE"],
  units: [
    { id: "u-1", name: "administration" },
    { id: "u-2", name: "General" },
  ],
  changed_by: null,
  changed_at: null,
};
const PREVIEW = {
  people_needing: { clearance: 0, org_unit: 4, handling_codes: 0 },
  covered_by_default: { clearance: 0, org_unit: 4, handling_codes: 0 },
  copied: { clearance: 0, org_unit: 0, handling_codes: 0 },
  administrators_who_could_still_sign_in: 1,
  refused: null,
  refused_error: null,
};
// What the Conduit may say for itself, and what the page says in its place (024, after dfl 026: a default never counts towards an administrator).
const CONDUIT_LOCKOUT = "No administrator could sign in. Tick Copy each person's current value, or set what someone with none gets first";
const LOCKOUT = "No administrator could sign in. Tick Copy each person's current value from Microsoft Entra ID, or set your own value in People first";
const reads: Recording = { answers: [{ request: "GET /v1/admin/access-sources", status: 200, body: SOURCES }, ...FRAME] };
const withAnswers = (...more: Recording["answers"]): Recording => ({ answers: [...more, ...reads.answers] });

const docOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const rows = (html: string, id: string): string[][] => Array.from(docOf(html).querySelectorAll(`#${id} .govuk-summary-list__row`)).map((r) => [words(r.querySelector("dt")), words(r.querySelector("dd.govuk-summary-list__value")), words(r.querySelector("dd.govuk-summary-list__actions"))]);

describe("Admin › Sign-in and access (0.7.5, sol2 019 and 020)", () => {
  it("SA1: where each value comes from, and what someone with none gets, each with its Change; the places set elsewhere are links", async () => {
    const page = await openPage(SECTION, { recording: reads });
    expect(page.status).toBe(200);
    const doc = docOf(page.html);
    expect(words(doc.querySelector("main h1"))).toBe("Sign-in and access");
    // 025 items 1 and 4: the tables are outside the 640 px measure, and the back link at the top is the only way back (no "Back to Admin" at the foot).
    expect(doc.querySelectorAll(".app-no-measure #access-values, .app-no-measure #access-defaults").length, "both tables sit outside the measure").toBe(2);
    expect(Array.from(doc.querySelectorAll("main a")).some((a) => words(a) === "Back to Admin")).toBe(false);
    expect(Array.from(doc.querySelectorAll("main h2")).map((h) => words(h))).toEqual(["Where each value comes from", "If someone has no clearance or no unit", "Set elsewhere"]);
    expect(rows(page.html, "access-values")).toEqual([
      ["People sign in with", "Microsoft Entra ID, the organisation's directory", "Set at install"],
      ["Clearance", 'From Microsoft Entra ID (claim "clearance")', "Change where clearance comes from"],
      ["Unit", "Set in OspreyFlow, on each person's page", "Change where unit comes from"],
      ["Handling codes", "From Microsoft Entra ID (groups)", "Change where handling codes comes from"],
    ]);
    expect(words(doc.querySelector("#access-values-note"))).toBe("A value comes from one place only. From Entra ID, it can't be changed in OspreyFlow. Set in OspreyFlow, Entra ID's value for it is never read.");
    expect(rows(page.html, "access-defaults")).toEqual([
      ["No clearance", "OFFICIAL", "Change what someone with no clearance gets"],
      ["No unit", "General", "Change what someone with no unit gets"],
    ]);
    expect(words(doc.querySelector("#access-defaults-note"))).toBe("They sign in with these. A person's own value always wins, and nothing marked above OFFICIAL is shown to them.");
    expect(Array.from(doc.querySelectorAll("#access-elsewhere a")).map((a) => [words(a), a.getAttribute("href")])).toEqual([
      ["People", "/admin?section=people"],
      ["Organisation and units", "/admin?section=units"],
      ["Roles", "/admin?section=roles"],
      ["Grading scheme", "/admin?section=grading-scheme"],
    ]);
    await checkPage(page);
  });

  it("SA2: Change opens the field's page: From Microsoft Entra ID and Set in OspreyFlow, as it is now, and the copy, with its condition in its hint", async () => {
    const page = await follow(await openPage(SECTION, { recording: reads }), "Change where clearance comes from");
    expect(page.status).toBe(200);
    const doc = docOf(page.html);
    expect(words(doc.querySelector("main h2"))).toBe("Where clearance comes from");
    expect(words(doc.querySelector("main form > p"))).toBe("Choose one. A value comes from one place only.");
    const choices = Array.from(doc.querySelectorAll<HTMLInputElement>("input[name=source]")).map((i) => [i.value, i.checked, words(doc.querySelector(`label[for="${i.id}"]`))]);
    expect(choices).toEqual([
      ["entra", true, "From Microsoft Entra ID"],
      ["administrator", false, "Set in OspreyFlow"],
    ]);
    expect(words(doc.querySelector("#source-item-hint"))).toBe('Read from the claim "clearance" at each sign-in. It can\'t be changed in OspreyFlow.');
    expect(doc.querySelector<HTMLInputElement>("input[name=copy]")?.checked).toBe(false);
    expect(words(doc.querySelector("#copy-item-hint"))).toBe("Only when changing to Set in OspreyFlow. Without it, each person needs a value set, or gets what someone with none gets.");
    expect(mainActions(page.html)).toEqual(["Continue"]);
    await checkPage(page);
  });

  it("SA3: Continue checks the change: the preview gets only the field changed and writes nothing; the page says what would happen, with the Conduit's counts", async () => {
    const rec = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: PREVIEW });
    const opened = await openCapturing(`${SECTION}&change=org_unit`, rec);
    try {
      const after = await submit(opened.page, { button: "Continue" }, { source: "entra" });
      expect(after.status).toBe(200);
      expect(opened.sent.filter((s) => s.request.startsWith("PUT "))).toEqual([]);
      const previews = opened.sent.filter((s) => s.request === "POST /v1/admin/access-sources/preview");
      expect(previews.map((p) => JSON.parse(p.body) as unknown)).toEqual([{ expected_version: 7, fields: { org_unit: { source: "entra_claim" } }, copy_current: false }]);
      const doc = docOf(after.html);
      // 025 items 5 to 8: the page's own H1, the crumb and the back link, the lines a bulleted list, the usual gap, no Back to Admin.
      expect(words(doc.querySelector("main h1"))).toBe("Check the change");
      expect(words(doc.querySelector(".app-context-bar__where"))).toContain("Sign-in and access › Check the change");
      expect([words(doc.querySelector(".govuk-back-link")), doc.querySelector(".govuk-back-link")?.getAttribute("href")]).toEqual(["Sign-in and access", SECTION]);
      expect(doc.querySelectorAll("#access-check ul > li").length, "the lines are a list").toBe(3);
      expect(doc.querySelectorAll("main .app-actions button, main .app-actions a").length, "Save the change and Cancel in the usual group").toBe(2);
      expect(Array.from(doc.querySelectorAll("main a")).some((a) => words(a) === "Back to Admin")).toBe(false);
      expect(Array.from(doc.querySelectorAll("#access-check li")).map((p) => words(p))).toEqual(["Unit will be read from Microsoft Entra ID.", "Values set in OspreyFlow are kept but no longer read. Changing back restores them.", "1 administrator can still sign in."]);
      expect(mainActions(after.html)).toEqual(["Save the change"]);
      await checkPage(after);
    } finally {
      await opened.close();
    }
    // To Set in OspreyFlow without the copy: who will need a value, and what they get meanwhile; with the copy, the copy is sent and said.
    const rec2 = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: { ...PREVIEW, people_needing: { clearance: 5, org_unit: 0, handling_codes: 0 }, copied: { clearance: 3, org_unit: 0, handling_codes: 0 } } });
    for (const [copy, expected] of [
      [undefined, "5 people will need clearance set in People. Until then they get OFFICIAL, but an administrator needs a value of their own."],
      ["yes", "Each person's current value is copied from Entra ID (3 people). 5 people have none, and will get OFFICIAL, but an administrator needs a value of their own."],
    ] as const) {
      const o = await openCapturing(`${SECTION}&change=clearance`, rec2);
      try {
        const after = await submit(o.page, { button: "Continue" }, copy === undefined ? { source: "administrator" } : { source: "administrator", copy });
        const sent = o.sent.filter((s) => s.request.includes("preview")).map((p) => JSON.parse(p.body) as Record<string, unknown>);
        expect(sent[0]?.["copy_current"]).toBe(copy === "yes");
        expect(Array.from(docOf(after.html).querySelectorAll("#access-check li")).map((p) => words(p))[1]).toBe(expected);
      } finally {
        await o.close();
      }
    }
  });

  it("SA4: Save sends the one field with the version the person looked at, then says once that it is saved, with a link to the audit", async () => {
    const rec = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: PREVIEW }, { request: "PUT /v1/admin/access-sources", status: 200, body: { ...SOURCES, version: 8 } });
    const opened = await openCapturing(`${SECTION}&change=org_unit`, rec);
    try {
      const checked = await submit(opened.page, { button: "Continue" }, { source: "entra" });
      const after = await submit(checked, { button: "Save the change" }, {});
      const puts = opened.sent.filter((s) => s.request === "PUT /v1/admin/access-sources").map((p) => JSON.parse(p.body) as unknown);
      expect(puts).toEqual([{ expected_version: 7, fields: { org_unit: { source: "entra_claim" } }, copy_current: false }]);
      expect(after.status).toBe(200);
      expect(bannerWords(after.html)).toEqual(["Saved. Changes apply at each person's next sign-in."]);
      const audit = Array.from(docOf(after.html).querySelectorAll("a")).find((a) => words(a) === "See this in the audit");
      expect(audit?.getAttribute("href")).toBe("/admin?section=audit&kind=access_sources");
    } finally {
      await opened.close();
    }
  });

  it("SA5: the lock-out is said in the Conduit's words and the check has no Save (a way back); a 409 stale and a 422 on save are said in an error summary, never as saved", async () => {
    const locked = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: { ...PREVIEW, administrators_who_could_still_sign_in: 0, refused: CONDUIT_LOCKOUT, refused_error: "would_lock_out_administrators" } });
    const opened = await openCapturing(`${SECTION}&change=org_unit`, locked);
    try {
      const after = await submit(opened.page, { button: "Continue" }, { source: "entra" });
      expect(after.status).toBe(400);
      expect(errorSummaryOf(after.html)?.items.map((i) => i.words)).toEqual([LOCKOUT]);
      expect(docOf(after.html).querySelector(".govuk-error-summary a")?.getAttribute("href"), "the link goes back to the change page").toBe(`${SECTION}&change=org_unit`);
      expect(mainActions(after.html)).toEqual([]);
      expect(Array.from(docOf(after.html).querySelectorAll("#access-check li")).map((p) => words(p)).at(-1)).toBe("No administrator could still sign in.");
      expect(Array.from(docOf(after.html).querySelectorAll("a")).some((a) => words(a) === "Go back")).toBe(true);
    } finally {
      await opened.close();
    }
    for (const [status, body, said] of [
      [422, { error: "would_lock_out_administrators", detail: CONDUIT_LOCKOUT }, LOCKOUT],
      [409, { error: "stale", detail: "The settings changed since you opened this page.", version: 8 }, "Someone else changed this while you were looking. Nothing was saved: the page shows what it is now."],
      [422, { error: "claim_needed", detail: "Give the claim to read." }, "Give the claim to read."],
    ] as const) {
      const rec = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: PREVIEW }, { request: "PUT /v1/admin/access-sources", status, body });
      const o = await openCapturing(`${SECTION}&change=org_unit`, rec);
      try {
        const checked = await submit(o.page, { button: "Continue" }, { source: "entra" });
        const after = await submit(checked, { button: "Save the change" }, {});
        expect(after.status).toBe(400);
        expect(errorSummaryOf(after.html)?.items.map((i) => i.words)).toEqual([said]);
        expect(bannerWords(after.html)).toEqual([]);
      } finally {
        await o.close();
      }
    }
  });

  it("SA6: the defaults are changed through the same resource: None refuses, a unit goes by its name, and a default that is not offered is not sent", async () => {
    const rec = withAnswers(
      { request: "POST /v1/admin/access-sources/preview", status: 200, body: { ...PREVIEW, people_needing: { clearance: 2, org_unit: 2, handling_codes: 0 } } },
      { request: "PUT /v1/admin/access-sources", status: 422, body: { error: "above_ceiling", detail: "That clearance is above the highest marking held here." } },
    );
    const opened = await openCapturing(`${SECTION}&change=defaults`, rec);
    try {
      const doc = docOf(opened.page.html);
      expect(words(doc.querySelector("main h2"))).toBe("If someone has no clearance or no unit");
      expect(Array.from(doc.querySelectorAll<HTMLInputElement>("input[name=default_clearance]")).map((i) => [i.value, i.checked])).toEqual([["", false], ["OFFICIAL", true], ["OFFICIAL-SENSITIVE", false]]);
      expect(Array.from(doc.querySelectorAll<HTMLInputElement>("input[name=default_unit]")).map((i) => [i.value, i.checked])).toEqual([["", false], ["administration", false], ["General", true]]);
      expect(words(doc.querySelector("#default_clearance-hint"))).toBe("No higher than the highest marking held here, OFFICIAL-SENSITIVE. Nothing marked above it is shown to them.");
      const checked = await submit(opened.page, { button: "Continue" }, { default_clearance: "OFFICIAL-SENSITIVE", default_unit: "" });
      const sent = opened.sent.filter((s) => s.request === "POST /v1/admin/access-sources/preview").map((p) => JSON.parse(p.body) as unknown);
      expect(sent).toEqual([{ expected_version: 7, default_clearance: "OFFICIAL-SENSITIVE", default_unit: null }]);
      expect(Array.from(docOf(checked.html).querySelectorAll("#access-check li")).map((p) => words(p))).toEqual([
        "Someone with no clearance: OFFICIAL-SENSITIVE. With no unit: refused at sign-in.",
        "2 people have no clearance or unit, and can't sign in until one is set.",
        "1 administrator can still sign in.",
      ]);
      const after = await submit(checked, { button: "Save the change" }, {});
      expect(after.status).toBe(400);
      expect(errorSummaryOf(after.html)?.items.map((i) => i.words)).toEqual(["That clearance is above the highest marking held here."]);
    } finally {
      await opened.close();
    }
    const odd = await openCapturing(`${SECTION}&change=defaults`, reads);
    try {
      const after = await submit(odd.page, { button: "Continue" }, { default_clearance: "COSMIC" });
      expect(after.status).toBe(400);
      expect(odd.sent.filter((s) => s.request.includes("preview"))).toEqual([]);
    } finally {
      await odd.close();
    }
  });

  it("SA7: on the product's own sign-in every value is set on a person's page: no Change on a source, its page a 404, the defaults still changeable", async () => {
    const own: Recording = { answers: [{ request: "GET /v1/admin/access-sources", status: 200, body: { ...SOURCES, provider: "keycloak", editable: false, locked_reason: "Sign-in is OspreyFlow's own.", fields: { clearance: { source: "keycloak_attribute", claim: "clearance", group_table: null }, org_unit: { source: "keycloak_attribute", claim: "unit", group_table: null }, handling_codes: { source: "keycloak_attribute", claim: "handling_codes", group_table: null } } } }, ...FRAME] };
    const page = await openPage(SECTION, { recording: own });
    expect(page.status).toBe(200);
    expect(rows(page.html, "access-values")).toEqual([
      ["People sign in with", "OspreyFlow's own sign-in: a password and a code from an authenticator app", "Set at install"],
      ["Clearance", "Set in OspreyFlow, on each person's page", ""],
      ["Unit", "Set in OspreyFlow, on each person's page", ""],
      ["Handling codes", "Set in OspreyFlow, on each person's page", ""],
    ]);
    expect(words(docOf(page.html).querySelector("#access-values-note"))).toBe("With OspreyFlow's own sign-in, every value is set on each person's page in People.");
    expect(docOf(page.html).querySelector("#access-values-note a")?.getAttribute("href"), "People is a link (025 item 3)").toBe("/admin?section=people");
    expect(rows(page.html, "access-defaults").map((r) => r[2])).toEqual(["Change what someone with no clearance gets", "Change what someone with no unit gets"]);
    expect((await openPage(`${SECTION}&change=clearance`, { recording: own })).status).toBe(404);
    expect((await openPage(`${SECTION}&change=defaults`, { recording: own })).status).toBe(200);
  });

  it("SA8: a reader the Conduit refuses is told the right they lack, with nothing of the settings (rule 4); a save the Conduit refuses with 403 is that same page, never a banner", async () => {
    const page = await openPage(SECTION, { recording: { answers: [{ request: "GET /v1/admin/access-sources", status: 403, body: { detail: { error: "right_required", right: "manage_people" } } }, ...FRAME] } });
    expect(rightRefusalProblems(page, "manage_people")).toEqual([]);
    expect(page.text).not.toContain("clearance");
    const rec = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: PREVIEW }, { request: "PUT /v1/admin/access-sources", status: 403, body: { detail: { error: "right_required", right: "manage_people" } } });
    const opened = await openCapturing(`${SECTION}&change=org_unit`, rec);
    try {
      const checked = await submit(opened.page, { button: "Continue" }, { source: "entra" });
      const after = await submit(checked, { button: "Save the change" }, {});
      expect(after.status).toBe(403);
      expect(rightRefusalProblems(after, "manage_people")).toEqual([]);
      expect(bannerWords(after.html)).toEqual([]);
    } finally {
      await opened.close();
    }
  });

  it("SA9: People tells where a person's clearance and unit came from, as a tag, when the person's read says: Directory, Set here, Default, Not set", async () => {
    const people = [
      { id: "p1", name: "Ann Example", username: "ann", enabled: true, roles: [], org_unit: "General", clearance: "OFFICIAL", org_unit_source: "default", clearance_source: "entra" },
      { id: "p2", name: "Bo Example", username: "bo", enabled: true, roles: [], org_unit: "", clearance: "OFFICIAL", org_unit_source: "none", clearance_source: "administrator" },
      { id: "p3", name: "Cy Example", username: "cy", enabled: true, roles: [], org_unit: "General", clearance: "OFFICIAL" },
    ];
    const page = await openPage("/admin?section=people", {
      recording: { answers: [{ request: "GET /v1/admin/people", status: 200, body: people }, { request: "GET /v1/admin/roles", status: 200, body: { built_in: [], custom: [] } }, { request: "GET /v1/admin/sign-in", status: 200, body: { kind: "entra" } }, { request: "GET /v1/admin/people/rows", status: 500, body: {} }, { request: "GET /v1/admin/organisation-arrivals", status: 500, body: {} }, { request: "GET /v1/admin/units", status: 500, body: {} }, { request: "GET /v1/admin/sign-in/guests", status: 500, body: {} }, ...FRAME] },
    });
    const cells = Array.from(docOf(page.html).querySelectorAll("main table tbody tr")).map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => words(td)));
    expect(cells.map((c) => [c[1], c[3]])).toEqual([
      ["General Default", "OFFICIAL Directory"],
      ["Not set Not set", "OFFICIAL Set here"],
      ["General", "OFFICIAL"],
    ]);
  });

  it("SA11 (sol2 025 item 9): with the product's own sign-in every value is set in the service, so People shows no Directory or Set here; Default and Not set still show", async () => {
    const people = [
      { id: "p1", name: "Ann Example", username: "ann", enabled: true, roles: [], org_unit: "General", clearance: "OFFICIAL", org_unit_source: "default", clearance_source: "entra" },
      { id: "p2", name: "Bo Example", username: "bo", enabled: true, roles: [], org_unit: "", clearance: "OFFICIAL", org_unit_source: "none", clearance_source: "administrator" },
    ];
    const page = await openPage("/admin?section=people", {
      recording: { answers: [{ request: "GET /v1/admin/people", status: 200, body: people }, { request: "GET /v1/admin/roles", status: 200, body: { built_in: [], custom: [] } }, { request: "GET /v1/admin/sign-in", status: 200, body: { kind: "keycloak" } }, { request: "GET /v1/admin/people/rows", status: 500, body: {} }, { request: "GET /v1/admin/organisation-arrivals", status: 500, body: {} }, { request: "GET /v1/admin/units", status: 500, body: {} }, { request: "GET /v1/admin/sign-in/guests", status: 500, body: {} }, ...FRAME] },
    });
    const cells = Array.from(docOf(page.html).querySelectorAll("main table tbody tr")).map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => words(td)));
    expect(cells.map((c) => [c[1], c[3]])).toEqual([
      ["General Default", "OFFICIAL"],
      ["Not set Not set", "OFFICIAL"],
    ]);
  });

  it("SA10: a renamed service is said where the page says Set in the service: the summary, the field's page and its hint, and the check, never the product's name (021)", async () => {
    const app = { frame: { phase: "none", serviceName: "Port intelligence" } } as const;
    const page = await openPage(SECTION, { recording: reads, app });
    expect(rows(page.html, "access-values")[2]?.[1]).toBe("Set in Port intelligence, on each person's page");
    expect(words(docOf(page.html).querySelector("#access-values-note"))).toContain("Set in Port intelligence, Entra ID's value for it is never read.");
    expect(page.html).not.toContain("OspreyFlow");
    const field = await openPage(`${SECTION}&change=clearance`, { recording: reads, app });
    const doc = docOf(field.html);
    expect(Array.from(doc.querySelectorAll("label")).map((l) => words(l))).toContain("Set in Port intelligence");
    expect(words(doc.querySelector("#copy-item-hint"))).toContain("changing to Set in Port intelligence");
    expect(field.html).not.toContain("OspreyFlow");
    const rec = withAnswers({ request: "POST /v1/admin/access-sources/preview", status: 200, body: PREVIEW });
    const opened = await openCapturing(`${SECTION}&change=org_unit`, rec, app);
    try {
      const checked = await submit(opened.page, { button: "Continue" }, { source: "entra" });
      expect(checked.html).toContain("Values set in Port intelligence are kept but no longer read.");
      expect(checked.html).not.toContain("OspreyFlow");
    } finally {
      await opened.close();
    }
  });
});
