/**
 * W14 (the owner's ruling of 23 December 2026; ADR-146 Amendment 14): stopping a rule from its page, as the 0.7.7 drawing draws it
 * ("All alert rules", then a rule). A case rule running: *Stop this rule*, a confirmation, then it reads *Stopped*. A rule for every
 * case: one administrator asks, a second approves or turns it down with a reason, and the first may withdraw. A private rule an
 * administrator paused: its owner's *Start it again*. On screen the word is "Stopped", never "retired".
 *
 * The Conduit is the golden Conduit over the rule routes' goldens (`tests/glass_trees/page_goldens/rule_routes.py`: W14's worlds `stop`,
 * `ask`, `decide`, `turn-down`, `start-again` and `ask-again`, where the list's `may_…`, `…/retire`, `…/approve`, `…/reject` and
 * `…/resume` run for real over a rule store held in memory, and the reads after each write are what it left).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a control drawn to someone the route would refuse, or not to someone it would take: WS1 to WS6 (each reader's own list), WS7 (each
 *    control on its own yes alone, the rest of the body as the route sent it)
 *  - Stop without its confirmation, or the confirmation not saying what a stop does                                 -> WS1
 *  - a rule for every case stopped by its asker at once, or its withdrawal not the asker's `…/reject`               -> WS3, WS4
 *  - a turning down sent without a reason, or the reason not the one typed                                          -> WS5
 *  - a refusal of the route drawn as done, or a control's address that is not the route's                         -> WS8, WS9
 *  - the word "retired" on screen for a stopped rule                                                               -> WS10
 */
import type { Express } from "express";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { checkPage } from "../kit/pageRules.js";
import { goldenConduit, goldenOf, goldenReaders } from "../support/goldenConduit.js";
import type { GoldenConduit } from "../support/goldenConduit.js";
import { request, signIn } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor, textOf } from "../support/studioWorld.js";

const ROUTE = "rule-routes";
const CASE = "case-rulebook";
const RULES = `/v1/investigations/${CASE}/rules`;
const STOP = "rulebook-stop";
const EVERY = "rulebook-every";
const ASKED = "rulebook-every-asked";
const PAUSED = "rulebook-paused";
const rulePage = (rule: string, more = ""): string => `/rules?case=${CASE}&rule=${rule}${more}`;

function appFor(conduit: { url: string }, token: string): Express {
  return createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    log: () => undefined,
  });
}

interface Visit {
  conduit: GoldenConduit;
  get(path: string): ReturnType<ReturnType<typeof request>["get"]>;
  post(path: string, form: Record<string, string>): ReturnType<ReturnType<typeof request>["post"]>;
}

const goldens: GoldenConduit[] = [];
afterEach(async () => {
  const misses = goldens.flatMap((g) => g.misses.map((seen) => `${seen.method} ${seen.url}`));
  while (goldens.length > 0) await goldens.pop()?.stop();
  expect(misses, "asked of the golden Conduit and answered by no golden").toEqual([]);
});

async function visit(reader: string): Promise<Visit> {
  const conduit = await goldenConduit(ROUTE, Object.fromEntries(goldenReaders([ROUTE]).map((r) => [r, bearer()])));
  goldens.push(conduit);
  const app = appFor(conduit, conduit.tokens[reader] as string);
  const signed = await signIn(app);
  conduit.calls.splice(0);
  conduit.misses.splice(0);
  return {
    conduit,
    get: (path) => request(app).get(path).set("Cookie", signed.cookie),
    post: (path, form) => request(app).post(path).set("Cookie", signed.cookie).type("form").send({ _csrf: signed.csrf, ...form }),
  };
}

const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const unescaped = (text: string): string => text.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const mainOf = (html: string): string => (/<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] as string | undefined) ?? "";
const words = (html: string): string => unescaped(textOf(mainOf(html))).replace(/\s+/g, " ").trim();
const plain = (fragment: string): string => unescaped(textOf(fragment)).replace(/\s+/g, " ").trim();
/** Each button in the page's main part, by its words. */
const buttonsOf = (html: string): string[] => [...mainOf(html).matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => plain(m[1] as string));
/** Each link in the main part drawn as a button, by its words and address. */
const buttonLinksOf = (html: string): { text: string; href: string }[] =>
  [...mainOf(html).matchAll(/<a\b[^>]*href="([^"]*)"[^>]*role="button"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ text: plain(m[2] as string), href: unescaped(m[1] as string) }));
const linksOf = (html: string): { text: string; href: string }[] =>
  [...mainOf(html).matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ text: plain(m[2] as string), href: unescaped(m[1] as string) }));
/** Each form in the main part that posts an act, by that act. */
const actsOf = (html: string): string[] => [...mainOf(html).matchAll(/<input type="hidden" name="act" value="([^"]+)">/g)].map((m) => m[1] as string);
const posts = (v: Visit): string[] => v.conduit.calls.filter((c) => c.method === "POST").map((c) => `${c.url} ${c.body}`);

type Body = Record<string, unknown>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const CONTROL_WORDS = ["Stop this rule", "Ask to stop this rule", "Withdraw the request", "Approve: stop the rule", "Turn down", "Start it again"];
const controlsOn = (html: string): string[] => [...buttonsOf(html), ...buttonLinksOf(html).map((l) => l.text)].filter((t) => CONTROL_WORDS.includes(t));

describe("W14: stopping a rule from its page", () => {
  it("WS1: an Editor who may deploy stops a case rule: Stop this rule, its confirmation, then it reads Stopped", async () => {
    const v = await visit("rule-deployer");
    const page = await v.get(rulePage(STOP));
    expect(page.status).toBe(200);
    expect(controlsOn(page.text)).toEqual(["Stop this rule"]);
    expect(buttonLinksOf(page.text)).toContainEqual({ text: "Stop this rule", href: rulePage(STOP, "&stop=1") });
    expect(actsOf(page.text)).toEqual([]); // nothing is posted from the rule's page itself: the confirmation comes first
    // Nothing else is offered to them: a rule for every case is an administrator's, a private rule its owner's.
    for (const other of [EVERY, PAUSED]) expect(controlsOn((await v.get(rulePage(other))).text), other).toEqual([]);
    const confirm = await v.get(rulePage(STOP, "&stop=1"));
    const said = words(confirm.text);
    expect(said).toContain("Stop “Older people seen at the gate”?");
    for (const point of ["It raises no more alerts, for anyone in this case.", "Its open alerts stay open, and still need closing.", "It can't be started again. To run it again, write a new rule."]) {
      expect(said).toContain(point);
    }
    expect(actsOf(confirm.text)).toEqual(["stop"]);
    expect(linksOf(confirm.text)).toContainEqual({ text: "Keep it running", href: rulePage(STOP) });
    expect(posts(v)).toEqual([]);
    const sent = await v.post(rulePage(STOP), { act: "stop" });
    expect(sent.status).toBe(303);
    expect(sent.headers["location"]).toBe(rulePage(STOP, "&done=stopped"));
    expect(posts(v)).toEqual([`${RULES}/${STOP}/retire `]);
    const after = await v.get(sent.headers["location"] as string);
    const text = words(after.text);
    expect(text).toContain("The rule is stopped. It raises no more alerts.");
    expect(text).toMatch(/Draft or live Stopped \d/);
    expect(text).toContain("stopped by Dee Deployer");
    expect(controlsOn(after.text)).toEqual([]);
  });

  it("WS2: a Viewer is offered no control on any rule, and is told who may stop a rule for every case", async () => {
    const v = await visit("rule-stop-viewer");
    for (const rule of [STOP, EVERY, ASKED, PAUSED]) {
      const page = await v.get(rulePage(rule));
      expect(page.status, rule).toBe(200);
      expect(controlsOn(page.text), rule).toEqual([]);
      expect(actsOf(page.text), rule).toEqual([]);
    }
    expect(words((await v.get(rulePage(EVERY))).text)).toContain(
      "This rule covers every case. Only an administrator can ask to stop it, and a second one approves.",
    );
    expect(words((await v.get(rulePage(ASKED))).text)).toContain("Waiting for a second person's approval: stopping it, proposed by Ada Admin.");
    // A hand-made confirmation is the page as it is: the confirmation is drawn only where Stop is.
    const asked = await v.get(rulePage(STOP, "&stop=1"));
    expect(words(asked.text)).not.toContain("Stop “");
  });

  it("WS3: an administrator asks to stop a rule for every case, and withdraws the request they made", async () => {
    const v = await visit("rule-admin");
    const page = await v.get(rulePage(EVERY));
    expect(controlsOn(page.text)).toEqual(["Ask to stop this rule"]);
    expect(actsOf(page.text)).toEqual(["ask"]);
    const sent = await v.post(rulePage(EVERY), { act: "ask" });
    expect(sent.headers["location"]).toBe(rulePage(EVERY, "&done=asked"));
    const after = await v.get(sent.headers["location"] as string);
    expect(words(after.text)).toContain("Your request to stop this rule is with a second administrator.");
    expect(words(after.text)).toContain("You asked to stop this rule. It keeps running until a second administrator approves.");
    expect(controlsOn(after.text)).toEqual(["Withdraw the request"]); // never their own approval
    const asked = await v.get(rulePage(ASKED));
    expect(controlsOn(asked.text)).toEqual(["Withdraw the request"]);
    const withdrawn = await v.post(rulePage(ASKED), { act: "withdraw" });
    expect(withdrawn.headers["location"]).toBe(rulePage(ASKED, "&done=withdrawn"));
    // The route's own way to withdraw: its rejection by the person who asked, with the page's words as the reason.
    expect(posts(v)).toEqual([`${RULES}/${EVERY}/retire `, `${RULES}/${ASKED}/reject?withdraw=true {"reason":"Withdrawn by the administrator who asked."}`]);
    const again = await v.get(withdrawn.headers["location"] as string);
    expect(words(again.text)).toContain("Request withdrawn. The rule keeps running.");
    expect(controlsOn(again.text)).toEqual(["Ask to stop this rule"]);
  });

  it("WS4: a second administrator approves the stop, and the rule reads Stopped", async () => {
    const v = await visit("rule-admin-second");
    const page = await v.get(rulePage(ASKED));
    expect(words(page.text)).toContain("An administrator asked to stop this rule. It keeps running until you decide.");
    expect(controlsOn(page.text)).toEqual(["Approve: stop the rule", "Turn down"]);
    expect(buttonLinksOf(page.text)).toContainEqual({ text: "Turn down", href: rulePage(ASKED, "&turn-down=1") });
    const sent = await v.post(rulePage(ASKED), { act: "approve" });
    expect(sent.headers["location"]).toBe(rulePage(ASKED, "&done=approved"));
    expect(posts(v)).toEqual([`${RULES}/${ASKED}/approve `]);
    const after = words((await v.get(sent.headers["location"] as string)).text);
    expect(after).toContain("The rule is stopped in every case. Alerts already open stay open.");
    expect(after).toMatch(/Draft or live Stopped \d/);
  });

  it("WS5: turning it down asks why; no reason sends nothing, and the reason typed is the one sent", async () => {
    const v = await visit("rule-admin-third");
    const form = await v.get(rulePage(ASKED, "&turn-down=1"));
    expect(words(form.text)).toContain("Why are you turning it down?");
    expect(words(form.text)).toContain("The person who asked sees this.");
    expect(actsOf(form.text)).toEqual(["turn-down"]);
    expect(linksOf(form.text)).toContainEqual({ text: "Back", href: rulePage(ASKED) });
    const empty = await v.post(rulePage(ASKED), { act: "turn-down", reason: "   " });
    expect(empty.status).toBe(400);
    expect(words(empty.text)).toContain("There is a problem");
    expect(words(empty.text)).toContain("Enter why you are turning it down");
    expect(posts(v)).toEqual([]);
    await checkPage({ html: empty.text, url: rulePage(ASKED) });
    const sent = await v.post(rulePage(ASKED), { act: "turn-down", reason: "It still finds what the case needs." });
    expect(sent.headers["location"]).toBe(rulePage(ASKED, "&done=turned-down"));
    expect(posts(v)).toEqual([`${RULES}/${ASKED}/reject {"reason":"It still finds what the case needs."}`]);
    const after = await v.get(sent.headers["location"] as string);
    expect(words(after.text)).toContain("Turned down. The rule keeps running.");
    expect(controlsOn(after.text)).toEqual(["Ask to stop this rule"]);
  });

  it("WS6: the owner of a private rule an administrator paused starts it again", async () => {
    const v = await visit("rule-owner");
    const page = await v.get(rulePage(PAUSED));
    expect(words(page.text)).toContain("An administrator paused this rule. It raises no alerts while it is paused.");
    expect(controlsOn(page.text)).toEqual(["Start it again"]);
    const sent = await v.post(rulePage(PAUSED), { act: "start-again" });
    expect(sent.headers["location"]).toBe(rulePage(PAUSED, "&done=started-again"));
    expect(posts(v)).toEqual([`${RULES}/${PAUSED}/resume `]);
    const after = await v.get(sent.headers["location"] as string);
    expect(words(after.text)).toContain("The rule is running again, for you alone.");
    expect(controlsOn(after.text)).toEqual([]); // a private rule running: the drawing gives it no control
  });

  it("WS7: each control is drawn on the list's own yes alone: the same body with that one answer no draws none", async () => {
    const cases: [string, string, string, string][] = [
      ["rule-deployer", "stop", STOP, "may_stop"],
      ["rule-admin", "ask", EVERY, "may_stop"],
      ["rule-admin", "ask", ASKED, "may_withdraw"],
      ["rule-admin-second", "decide", ASKED, "may_approve"],
      ["rule-admin-second", "decide", ASKED, "may_turn_down"],
      ["rule-owner", "start-again", PAUSED, "may_start_again"],
    ];
    for (const [reader, world, rule, key] of cases) {
      const body = clone(goldenOf(ROUTE, world, reader, "", RULES).body) as Body[];
      const target = body.find((r) => r["id"] === rule) as Body;
      expect(target[key], `${reader} ${key}`).toBe(true);
      const v = await visit(reader);
      const yes = controlsOn((await v.get(rulePage(rule))).text);
      target[key] = false;
      v.conduit.fault = { path: RULES, status: 200, body };
      const no = controlsOn((await v.get(rulePage(rule))).text);
      expect(no.length, `${reader} ${key}`).toBe(yes.length - 1);
    }
  });

  it("WS8: a stop asked again of a rule already waiting is refused in the route's words, and the page is drawn as it now is", async () => {
    const v = await visit("rule-admin-fourth");
    const sent = await v.post(rulePage(ASKED), { act: "ask" });
    expect(sent.status).toBe(409);
    expect(words(sent.text)).toContain("That could not be done: the rule may have changed since you opened it. It is shown as it is now.");
    expect(controlsOn(sent.text)).toEqual(["Approve: stop the rule", "Turn down"]);
  });

  it("WS9: an act the page does not know, or a rule id not plain, sends nothing", async () => {
    const v = await visit("rule-deployer");
    for (const [path, act] of [[rulePage(STOP), "delete"], [rulePage(STOP), ""], [`/rules?case=${CASE}&rule=../x`, "stop"]] as const) {
      expect((await v.post(path, { act })).status, `${path} ${act}`).toBe(404);
    }
    expect(v.conduit.calls).toEqual([]);
  });

  it("WS10: on screen a stopped rule is Stopped, never retired; the views pass every every-page rule", async () => {
    const v = await visit("rule-admin-second");
    for (const page of [rulePage(EVERY), rulePage(ASKED), rulePage(ASKED, "&turn-down=1")]) {
      const res = await v.get(page);
      await checkPage({ html: res.text, url: page });
    }
    const sent = await v.post(rulePage(ASKED), { act: "approve" });
    const stopped = await v.get(sent.headers["location"] as string);
    expect(words(stopped.text)).not.toMatch(/retir/i);
    expect(words(stopped.text)).toContain("stopped by Ada Admin");
    await checkPage({ html: stopped.text, url: sent.headers["location"] as string });
    const deployer = await visit("rule-deployer");
    const confirm = await deployer.get(rulePage(STOP, "&stop=1"));
    await checkPage({ html: confirm.text, url: rulePage(STOP, "&stop=1") });
  });
});
