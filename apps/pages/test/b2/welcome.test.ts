/**
 * FC16: the Welcome page, at `/start` (`/welcome` is the signed-out front door's, ADR-115 decision 8) (0.7.5 group 4; the owner's ruling R100: "a Welcome page for a first sign-in, by role, reopened from Help";
 * the final prototype's `welcome`), with scripts off, against recorded answers built here.
 *
 * Which test fails if it is broken (rule 12):
 *  - the steps not chosen by the person's rights (RR1-F4, D-228), or a set's three starting points not the prototype's     -> WE1, WE2, WE6
 *  - a person whose rights open two sets shown one, or one whose rights open none shown another's                      -> WE3
 *  - a role id named in the page's code (choosing by role again)                                                     -> WE6, and kit NR1
 *  - the page not marking itself seen, so it shows at every sign-in                                                     -> WE1
 *  - a first sign-in not sent to it from home, a later one sent to it, or one whose flag cannot be read sent to it    -> WE4
 *  - the service named by anything but the setting                                                                     -> WE1 (and SN1's scan)
 *  - Help not offering it again                                                                                         -> WE5
 *  - S1-P (the adviser's 029): a built-in role, an old role or the Super user preset shown a different Welcome now the
 *    sets ask the parts                                                                                               -> WE7
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { HELP_WORDS } from "../../server/views/helpWords.js";
import { WELCOME_STARTS, WELCOME_WORDS, startsFor } from "../../server/views/welcomeWords.js";
import type { StartId } from "../../server/views/welcomeWords.js";
import { withParts, placesFor } from "@ospreyflow/glass-shared";
import type { Held } from "../../server/offerRule.js";
import { mayDo } from "../../server/offerRule.js";
import HOLDERS from "./welcomeHolders.json" with { type: "json" };
import { closeAll, openPage, recording } from "../kit/page.js";
import type { Answer, Recording } from "../kit/page.js";
import { checkPage } from "../kit/pageRules.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

afterEach(closeAll);

const SCHEME: Answer = { request: "GET /v1/handling-scheme", status: 200, body: { name: "synthetic", classification: ["OFFICIAL", "OFFICIAL-SENSITIVE", "SECRET"] } };
const FRAME: Answer[] = [SCHEME, { request: "GET /v1/me/rights", status: 200, body: { rights: [...INVESTIGATE_PARTS] } }, { request: "GET /v1/investigations", status: 200, body: [] }];
/** The built-in roles' rights (`packages/schemas/rights.py`), as `GET /v1/me/rights` answers a holder: the steps follow these, never the role. */
const RIGHTS_OF: Record<string, string[]> = {
  analyst: ["create_case", "work_cases", ...INVESTIGATE_PARTS, "edit_graph", "record_assessment", "ask_model", "read_alert_queue", "keep_watches", "read_reports", "submit_data"],
  data_engineer: ["create_case", "work_cases", ...INVESTIGATE_PARTS, "run_analysis", "read_alert_queue", "edit_pipelines", "run_pipelines", "merge_submitted", "read_reports", "operate_schedules"],
  reports_viewer: ["read_cases", "read_alert_queue", "read_reports", "read_report_feed", "read_data_feeds"],
  "osprey-admin": ["remove_case", "administer_system", "manage_people", "operate_schedules", "read_audit", "manage_models"],
};
const rightsAnswer = (rights: string[]): Answer => ({ request: "GET /v1/me/rights", status: 200, body: { rights: [...rights].sort() } });
const me = (roles: string[]): Answer => ({
  request: "GET /v1/me",
  status: 200,
  body: { id: "sub-w", clearance: "OFFICIAL", org_unit: "Intelligence unit, North", roles, receivable_handling_codes: [] },
});
const MARKED: Answer = { request: "POST /v1/me/welcome/seen", status: 200, body: { seen: true, seen_at: "2026-12-06T09:00:00Z" } };
/** A person by their roles, their rights the roles' own unless given: what the page reads is the rights. */
const rec = (roles: string[], rights?: string[]): Recording => ({
  about: "FC16 Welcome. Synthetic.",
  answers: [SCHEME, rightsAnswer(rights ?? roles.flatMap((r) => RIGHTS_OF[r] ?? [])), { request: "GET /v1/investigations", status: 200, body: [] }, me(roles), MARKED],
});

const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const stepsOf = (html: string): { title: string; link: string; href: string | null }[] =>
  Array.from(doc(html).querySelectorAll("main ol.welcome-steps > li")).map((li) => ({
    title: text(li.querySelector("h3")).replace(/^\d+\s*/, ""),
    link: text(li.querySelector("a")),
    href: li.querySelector("a")?.getAttribute("href") ?? null,
  }));

describe("the Welcome page (FC16)", () => {
  it("WE1: an analyst is welcomed by name, role, unit and clearance, with the prototype's three starting points; the page marks itself seen", async () => {
    const page = await openPage("/start", { recording: rec(["analyst"]) });
    expect(page.status).toBe(200);
    await checkPage(page);
    const d = doc(page.html);
    const service = text(d.querySelector("header .govuk-header__service-name, header [data-service-name]")) || "OspreyFlow";
    expect(text(d.querySelector("main h1"))).toBe(`Welcome to ${service}`);
    const intro = text(d.querySelector("main .welcome-intro"));
    expect(intro).toContain("helps analysts stitch intelligence together to support an investigation");
    expect(intro).toContain("You're signed in as an Analyst");
    expect(intro).toContain("in Intelligence unit, North, with clearance OFFICIAL.");
    expect(stepsOf(page.html)).toEqual(WELCOME_STARTS["cases"].steps.map((s) => ({ title: s.title, link: s.link, href: s.href })));
    expect(d.querySelector(`main a[href="/"]`)?.textContent?.trim()).toBe(WELCOME_WORDS.home);
    expect(text(d.querySelector("main"))).toContain(WELCOME_WORDS.reopen);
    expect(page.calls).toContain("POST /v1/me/welcome/seen");
  });

  it("WE2: each built-in role's rights open their own three starting points", async () => {
    const opens: [string, keyof typeof WELCOME_STARTS, string][] = [["data_engineer", "data", "Data Engineer"], ["reports_viewer", "reports", "Reports Viewer"], ["osprey-admin", "admin", "Administrator"]];
    for (const [role, start, name] of opens) {
      const page = await openPage("/start", { recording: rec([role]) });
      expect(page.status, role).toBe(200);
      expect(stepsOf(page.html), role).toEqual(WELCOME_STARTS[start].steps.map((s) => ({ title: s.title, link: s.link, href: s.href })));
      expect(text(doc(page.html).querySelector("main .welcome-intro")), role).toContain(name);
    }
  });

  it("WE3: rights that open two sets are shown both, each under its own heading; rights that open none are told where to begin", async () => {
    const both = await openPage("/start", { recording: rec(["data_engineer", "analyst"]) });
    const d = doc(both.html);
    expect(Array.from(d.querySelectorAll("main .welcome-role h3.welcome-role__heading")).map(text)).toEqual([WELCOME_STARTS["cases"].heading, WELCOME_STARTS["data"].heading]);
    expect(d.querySelectorAll("main ol.welcome-steps > li")).toHaveLength(6);
    const none = await openPage("/start", { recording: rec(["role:nothing"], []) });
    expect(none.status).toBe(200);
    expect(doc(none.html).querySelectorAll("main ol.welcome-steps > li")).toHaveLength(0);
    expect(text(doc(none.html).querySelector("main"))).toContain(WELCOME_WORDS.noRole);
  });

  it("WE6 (RR1-F4, D-228): the steps follow the rights, never the role: a custom role holding an analyst's rights is shown the cases' steps; an analyst whose rights could not be read is shown none", async () => {
    const custom = await openPage("/start", { recording: rec(["role:field-team"], RIGHTS_OF["analyst"]) });
    expect(custom.status).toBe(200);
    expect(stepsOf(custom.html)).toEqual(WELCOME_STARTS["cases"].steps.map((s) => ({ title: s.title, link: s.link, href: s.href })));
    // Two people with different rights get the steps their rights open: an analyst holding only the reports' rights is a reader of reports.
    const reader = await openPage("/start", { recording: rec(["analyst"], RIGHTS_OF["reports_viewer"]) });
    expect(stepsOf(reader.html)).toEqual(WELCOME_STARTS["reports"].steps.map((s) => ({ title: s.title, link: s.link, href: s.href })));
    const unread: Recording = { about: "FC16 Welcome. Synthetic.", answers: [SCHEME, { request: "GET /v1/me/rights", status: 503, body: { detail: "no" } }, me(["analyst"]), MARKED] };
    const page = await openPage("/start", { recording: unread });
    expect(page.status).toBe(200);
    expect(doc(page.html).querySelectorAll("main ol.welcome-steps > li")).toHaveLength(0);
  });

  it("WE4: a person who has not seen it is sent to it from home, once their own me says so; one who has, or whose flag cannot be read, is shown home", async () => {
    const home = recording("home");
    const withMe = (seen: boolean | null | undefined): Recording => ({
      about: home.about,
      answers: home.answers.map((a) => {
        if (a.request !== "GET /v1/me") return a;
        const body = { ...(a.body as Record<string, unknown>) };
        if (seen === undefined) delete body["welcome_seen"];
        else body["welcome_seen"] = seen;
        return { ...a, body };
      }),
    });
    const first = await openPage("/", { recording: withMe(false) });
    expect(first.status).toBe(303);
    expect(first.res.headers["location"]).toBe("/start");
    for (const seen of [true, null, undefined]) {
      const page = await openPage("/", { recording: withMe(seen) });
      expect(page.status, String(seen)).toBe(200);
    }
  });

  it("WE7 (S1-P; the adviser's 029): every built-in role, old role and the Super user preset sees the Welcome it saw before the split", () => {
    // Deliberate (`no-retired-right-in-fixtures.test.ts` allows it): the old rule names the retired whole, as it did.
    // The rule as it was before S1-P (cases and reports keyed on `investigate`), on the rights each held before the split; and
    // today's `startsFor`, on the rights `rights_for` gives it now, read as the page reads them (`withParts`). The holders and
    // both sets of rights are the Conduit's (`welcomeHolders.json`, held to `rights_for` by `test_welcome_holders.py`).
    const before = (rights: Held): StartId[] => {
      const places = rights ? placesFor(rights) : [];
      const opens: Record<StartId, boolean> = {
        cases: mayDo(rights, "investigate", "record_assessment"),
        data: places.includes("ingest"),
        reports: mayDo(rights, "read_reports") && !mayDo(rights, "investigate"),
        admin: mayDo(rights, "manage_people"),
      };
      return (["cases", "data", "reports", "admin"] as const).filter((id) => opens[id]);
    };
    const holders = Object.entries(HOLDERS as Record<string, { before: string[]; now: string[] }>);
    expect(holders.length).toBeGreaterThanOrEqual(10);
    const differ = holders.flatMap(([holder, { before: had, now }]) => {
      const was = before(new Set(had));
      const is = startsFor(new Set(withParts(now)));
      return JSON.stringify(was) === JSON.stringify(is) ? [] : [`${holder}: ${was.join(",")} -> ${is.join(",")}`];
    });
    expect(differ).toEqual([]);
    // Each set is opened for someone, so the comparison covers all four.
    const opened = new Set(holders.flatMap(([, { now }]) => startsFor(new Set(withParts(now)))));
    expect([...opened].sort()).toEqual(["admin", "cases", "data", "reports"]);
  });

  it("WE5: Help offers the Welcome page again", async () => {
    const help = await openPage("/help", { recording: { about: "FC16 Help.", answers: FRAME } });
    const link = doc(help.html).querySelector('main a[href="/start"]');
    // Cowork 019 (p08): the final prototype's Help opens with its lede, whose link offers the welcome page again.
    expect(text(link)).toBe(HELP_WORDS.landing.welcomeAgain);
  });
});
