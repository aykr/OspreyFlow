/**
 * The front door as pages (0.7.5 foundation, slices H3, H4 and H5): "Needs you", the Welcome before sign-in, and the launcher.
 *
 * Which test fails if it is broken (rule 12):
 *  - Needs you not a page of its own, or not reached from Home, or breaking an every-page rule   -> H3a
 *  - nothing said when nothing needs the person                                                  -> H3b
 *  - the Welcome showing anything of a person or calling the Conduit before sign-in (rule 3)     -> H4a
 *  - the Welcome without its way to sign in, or its About section shown when the deployment
 *    turns it off, or the deployment's help and status links not drawn                           -> H4a, H4b
 *  - the launcher offering a place the person's rights do not open, or one not by its task name  -> H5a
 *  - the launcher saying "no place" to a person whose rights open some (a template's data shadowed
 *    by an imported macro of the same name: the preview, 2 December 2026), or offering none
 *    without saying so                                                                          -> H5a, H5b
 *
 * Each assertion reads the page's own `<main>`: the frame's service navigation names the same places, so a whole-page text
 * check passes whatever the page itself draws (rule 15).
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { request } from "../support/http.js";
import { textOf } from "../support/studioWorld.js";
import { closeAll, openPage, recording } from "./page.js";
import type { Recording } from "./page.js";
import { checkPage } from "./pageRules.js";
import { INVESTIGATE_PARTS } from "../support/rights.js";

afterEach(closeAll);

const withNeeds = (body: unknown): Recording => {
  const home = recording("home");
  return { ...home, answers: home.answers.map((a) => (a.request === "GET /v1/me/needs-you" ? { ...a, body } : a)) };
};
const withRights = (rights: string[]): Recording => {
  const home = recording("home");
  return { ...home, answers: home.answers.map((a) => (a.request === "GET /v1/me/rights" ? { ...a, body: { rights } } : a)) };
};

/** The text of the page's own `<main>`, without the frame. */
const mainText = (html: string): string => (new JSDOM(html).window.document.querySelector("main")?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The launcher's tiles inside `<main>`: each heading's words and its link. */
const tileLinks = (html: string): [string, string | null][] =>
  Array.from(new JSDOM(html).window.document.querySelectorAll("main section[aria-labelledby^='tile-'] h2")).map((h) => [
    (h.textContent ?? "").trim(),
    h.querySelector("a")?.getAttribute("href") ?? null,
  ]);

describe("the front door", () => {
  it("H3a: Needs you is a page of its own, reached from Home, keeping every every-page rule", async () => {
    const home = await openPage("/", { recording: "home" });
    expect(home.html).toMatch(/<a class="govuk-link" href="\/needs-you">[^<]*<\/a>/);
    const page = await openPage("/needs-you", { recording: "home" });
    expect(page.status).toBe(200);
    expect(mainText(page.html)).toContain("Harbour records");
    await checkPage(page);
  });

  const NOTHING = { promotions_overdue: [], schedule_notices: [], schedule_notices_total: 0, proposals: [] };
  const withNeedsAndRights = (needs: unknown, rights: string[]): Recording => {
    const r = withNeeds(needs);
    return { ...r, answers: r.answers.map((a) => (a.request === "GET /v1/me/rights" ? { ...a, body: { rights } } : a)) };
  };
  it("H3b: with nothing waiting, the page says what it covers (063: only the parts the person's rights reach) and where the alerts are", async () => {
    const all = await openPage("/needs-you", { recording: withNeedsAndRights(NOTHING, ["review_promotions", "accept_types", "read_alert_queue", "triage_alerts"]) });
    expect(mainText(all.html)).toContain("Nothing needs you just now: no promotion to review, no link type to decide, no scheduled load to look at. Alerts are in Rules and alerts.");
    expect(new JSDOM(all.html).window.document.querySelector("main a[href='/alert-queue']")?.textContent).toBe("Rules and alerts");
    await checkPage(all);
    // A part a person has no right to is not named, nor the place they do not hold.
    const few = await openPage("/needs-you", { recording: withNeedsAndRights(NOTHING, ["submit_data"]) });
    const text = mainText(few.html);
    expect(text).toContain("Nothing needs you just now: no scheduled load to look at.");
    expect(text).not.toMatch(/promotion|link type|Rules and alerts/);
    expect(new JSDOM(few.html).window.document.querySelector("main a[href='/alert-queue']")).toBeNull();
  });

  it("075-7: a person who holds read_alert_queue but not the place (a data engineer) is not linked to Rules and alerts", async () => {
    const page = await openPage("/needs-you", { recording: withNeedsAndRights(NOTHING, ["read_alert_queue"]) });
    expect(new JSDOM(page.html).window.document.querySelector("main a[href='/alert-queue']")).toBeNull();
    expect(mainText(page.html)).not.toContain("Rules and alerts");
  });

  it("H3e: with something waiting, the last sentence stands under the list for a person who holds the alerts' place", async () => {
    const needs = { ...NOTHING, schedule_notices: [{ words: "The nightly load of Harbour records did not run." }], schedule_notices_total: 1 };
    const page = await openPage("/needs-you", { recording: withNeedsAndRights(needs, ["read_alert_queue", "triage_alerts"]) });
    const doc = new JSDOM(page.html).window.document;
    const last = Array.from(doc.querySelectorAll("main p")).map((e) => (e.textContent ?? "").trim()).at(-1);
    expect(last).toBe("Alerts are in Rules and alerts.");
    expect(doc.querySelector("main ul")).not.toBeNull();
  });

  it("H4a: signed out, /welcome is the Welcome: the service's name, a way to sign in, and nothing of anyone's, with no call to the Conduit", async () => {
    const opened = await openPage("/about", { recording: "home", app: { frame: { phase: "none", serviceName: "Port intelligence" } } });
    opened.conduit.calls.splice(0);
    const res = await request(opened.app).get("/welcome");
    expect(res.status).toBe(200);
    const text = textOf(res.text);
    expect(text).toContain("Port intelligence");
    expect(res.text).toMatch(/<a [^>]*href="\/session\/sign-in"[^>]*>Sign in<\/a>/);
    expect(res.text).toMatch(/<h2>About this service<\/h2>/);
    expect(text).not.toMatch(/Signed in as|Alex Example|Harbour/);
    expect(opened.conduit.calls).toEqual([]);
    await checkPage({ html: res.text, url: "/welcome" });
  });

  it("H4b: the deployment's welcome settings: About off, its help and status links drawn", async () => {
    const opened = await openPage("/about", {
      recording: "home",
      app: { frame: { phase: "none", serviceName: "Port intelligence", welcomeAbout: false, accountHelp: "https://help.example.test/accounts", serviceStatus: "https://status.example.test/" } },
    });
    const res = await request(opened.app).get("/welcome");
    expect(res.text).not.toMatch(/<h2>About this service<\/h2>/);
    expect(res.text).toMatch(/<a [^>]*href="https:\/\/help\.example\.test\/accounts"[^>]*>Help with your account<\/a>/);
    expect(res.text).toMatch(/<a [^>]*href="https:\/\/status\.example\.test\/"[^>]*>Service status<\/a>/);
  });

  it("H4c (cowork 019, p03; RR1-F4, D-228): signed in, the Welcome greets the person by name and role, offers three things to start with that their rights open, and a way home", async () => {
    const ANALYST = ["create_case", "work_cases", ...INVESTIGATE_PARTS, "edit_graph", "record_assessment", "ask_model", "read_reports", "submit_data"];
    const ENGINEER = ["create_case", "work_cases", ...INVESTIGATE_PARTS, "run_analysis", "edit_pipelines", "run_pipelines", "merge_submitted", "read_reports"];
    const withMe = (roles: string[], rights: string[]): Recording => {
      const home = recording("home");
      return {
        ...home,
        answers: home.answers.map((a) =>
          a.request === "GET /v1/me" ? { ...a, body: { ...(a.body as object), roles } } : a.request === "GET /v1/me/rights" ? { ...a, body: { rights } } : a,
        ),
      };
    };
    const analyst = await openPage("/welcome", { recording: withMe(["analyst"], ANALYST) });
    expect(analyst.status).toBe(200);
    const main = mainText(analyst.html);
    expect(main).toMatch(/^Welcome Hello .+\. You're signed in as an Analyst, with clearance OFFICIAL\./);
    expect(main).toContain("Three things to start with");
    expect(main).not.toContain("Sign in to use this service.");
    const doc = new JSDOM(analyst.html).window.document;
    const cases = ["Open a case or start one", "Find how things connect", "Test a hypothesis"];
    const tiles = (html: string): string[] => Array.from(new JSDOM(html).window.document.querySelectorAll("main ul.app-tiles--thirds > li h3")).map((h) => (h.textContent ?? "").trim());
    expect(tiles(analyst.html)).toEqual(cases);
    expect(doc.querySelector("main a.govuk-button")?.getAttribute("href")).toBe("/");
    await checkPage(analyst);
    const engineer = mainText((await openPage("/welcome", { recording: withMe(["data_engineer"], ENGINEER) })).html);
    expect(engineer).toContain("You're signed in as a Data Engineer");
    expect(engineer).toContain("Load data into a dataset");
    // RR1-F4: the steps are the rights', never the role's: a custom role holding an analyst's rights is offered the cases' steps, and an
    // analyst holding a data engineer's rights the data's.
    expect(tiles((await openPage("/welcome", { recording: withMe(["role:field-team"], ANALYST) })).html)).toEqual(cases);
    expect(mainText((await openPage("/welcome", { recording: withMe(["analyst"], ENGINEER) })).html)).toContain("Load data into a dataset");
    // Rights that open nothing it starts from: greeted, told how to get a role, and offered nothing to start with.
    const none = mainText((await openPage("/welcome", { recording: withMe([], []) })).html);
    expect(none).not.toContain("Three things to start with");
    expect(none).toContain("Ask an administrator to give you a role.");
  });

  it("H5a: the launcher offers each place the person's rights open, by its task name, and no other", async () => {
    const page = await openPage("/places", { recording: withRights([...INVESTIGATE_PARTS, "edit_pipelines"]) });
    expect(page.status).toBe(200);
    expect(tileLinks(page.html)).toEqual([
      ["Analyse networks", "/cases"],
      ["Load data", "/studio"],
    ]);
    const main = mainText(page.html);
    expect(main).toContain("Choose what you want to do.");
    expect(main).not.toContain("Your account opens no place yet");
    expect(main).not.toContain("Rules and alerts");
    expect(main).not.toMatch(/\bAdmin\b.*look after people/);
    await checkPage(page);
  });

  it("H5b: a person whose rights open no place is told so, and offered no tile", async () => {
    const page = await openPage("/places", { recording: withRights([]) });
    expect(page.status).toBe(200);
    expect(tileLinks(page.html)).toEqual([]);
    expect(mainText(page.html)).toContain("Your account opens no place yet. Ask an administrator to give you a role.");
  });
});
