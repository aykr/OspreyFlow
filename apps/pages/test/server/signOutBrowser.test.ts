/**
 * uxf 017 (the owner's word of 14 December 2026; the runner's check adv2): Sign out must sign the person out, in a browser.
 *
 * The defect the existing provider-logout suite could not see (rule 15): the sign-out is a form post, and a browser holds EVERY redirect of a
 * form submission to the `form-action` of the page that held the form (Chrome does). The service answered the post with 303 to its own hand-off
 * address (same origin: allowed) and that address with a 302 to the provider's end-session address (another origin: blocked), so the person ended
 * on Home, still signed in at the provider, and, with the browser holding the provider hop, never reached it. The fake provider answered that 302
 * without complaint, because a test's HTTP client does not apply `form-action`; this file does, from the CSP header the service really serves.
 *
 * Which test fails if the behaviour is wrong (rule 12):
 *  - a chain from the sign-out post that reaches another origin through a redirect                     -> SB1 (the browser model blocks it)
 *  - a hand-off that does not reach the provider, or does not carry the hint and the return address     -> SB2
 *  - a local session left alive whatever the provider does                                             -> SB3
 *  - the model itself passing a chain it must block, or the CSP loosened anywhere else                  -> SB4 (the model is red on planted chains)
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { everythingIn, request } from "../support/http.js";
import { PLAIN_PAGE } from "../support/plainPage.js";
import { directive, formActionAllows, handOffOf } from "../support/browserRules.js";
import { ORIGIN, csrfOf, rig, signInAs, stopRigs } from "../support/providerRig.js";
import type { Person, Rig } from "../support/providerRig.js";

vi.setConfig({ testTimeout: 30_000 });
afterEach(stopRigs);

interface Chain {
  /** The first hop a browser would block, if any. */
  blocked: string | null;
  /** The last response of the chain (the first one that is not a redirect). */
  last: { status: number; text: string; headers: Record<string, string> };
  hops: string[];
}

/**
 * What a browser does with a form post's answer: every redirect of the submission is held to the form-action of the page that held the form;
 * a 200 ends the submission, and whatever navigation that page then makes is not a form submission.
 */
async function followFormPost(r: Rig, person: Pick<Person, "cookie">, csrf: string, formAction: string[] | undefined): Promise<Chain> {
  let response = await request(r.app).post("/session/sign-out").set("Cookie", person.cookie).type("form").send({ _csrf: csrf });
  const hops: string[] = [];
  for (let i = 0; i < 8 && response.status >= 300 && response.status < 400; i++) {
    const target = new URL(response.headers["location"] as string, ORIGIN);
    hops.push(target.href);
    if (!formActionAllows(formAction, target)) return { blocked: target.href, last: response, hops };
    // A same-origin hop: the browser sends no session (it has been cleared by the answer); the service answers it.
    response = await request(r.app).get(target.pathname + target.search);
  }
  return { blocked: null, last: response, hops };
}

/** The `form-action` the page that holds the sign-out form is served with. */
async function formActionOfThePage(r: Rig, person: Pick<Person, "cookie">): Promise<string[]> {
  const page = await request(r.app).get(PLAIN_PAGE).set("Cookie", person.cookie);
  const sources = directive(String(page.headers["content-security-policy"] ?? ""), "form-action");
  expect(sources, "the page is served with a form-action").toBeDefined();
  return sources as string[];
}

describe("Sign out signs the person out, in a browser (uxf 017)", () => {
  it("SB1: no redirect of the sign-out post leads to another origin; the chain ends on a page the service answers", async () => {
    const r = await rig();
    const person = await signInAs(r);
    const csrf = await csrfOf(r, person);
    const formAction = await formActionOfThePage(r, person);
    const chain = await followFormPost(r, person, csrf, formAction);
    expect(chain.blocked, `a browser holds this hop of the form post to form-action ${formAction.join(" ")}`).toBeNull();
    expect(chain.last.status).toBe(200);
  });

  it("SB2: the page the post ends on takes the browser to the provider's end-session address, with the hint and the return address, and that ends the provider's session", async () => {
    const r = await rig();
    const person = await signInAs(r);
    const csrf = await csrfOf(r, person);
    const idToken = r.fake.issued[person.issuedAt]!.idToken;
    const chain = await followFormPost(r, person, csrf, await formActionOfThePage(r, person));
    expect(chain.blocked).toBeNull();
    const { refresh, link } = handOffOf(chain.last.text);
    expect(refresh, "the page moves on by itself").toBeDefined();
    expect(link, "and by a link, for a browser that does not follow a refresh").toBe(refresh);
    const target = new URL(refresh as string);
    expect(target.origin + target.pathname).toBe(`${r.fake.issuer}/protocol/openid-connect/logout`);
    expect(target.searchParams.get("id_token_hint")).toBe(idToken);
    expect(chain.last.headers["cache-control"]).toBe("no-store");
    expect(chain.last.headers["referrer-policy"]).toBe("same-origin");
    // A plain navigation (the page's own, not the form's): the provider ends the session.
    const end = await fetch(target, { redirect: "manual" });
    expect(end.status).toBe(302);
    expect(r.fake.sessions.get(person.sid)?.ended, "the person is signed out at the provider").toBe(true);
  });

  it("SB3: the local session is ended before the hand-off, whatever the provider does, and a private page then sends the person to sign in", async () => {
    const r = await rig();
    const person = await signInAs(r);
    const csrf = await csrfOf(r, person);
    const formAction = await formActionOfThePage(r, person);
    await r.fake.stop();
    const chain = await followFormPost(r, person, csrf, formAction);
    expect(chain.blocked).toBeNull();
    // Back, and a private page, with the old cookie: not served, and sent to sign in.
    const again = await request(r.app).get(PLAIN_PAGE).set("Cookie", person.cookie);
    expect(again.status).not.toBe(200);
    expect(String(again.headers["location"] ?? "")).toContain("/session/sign-in");
    expect(everythingIn(again)).not.toContain("Sign out");
  });

  it("SB5: a private page opened after Sign out asks the person to sign in again; the provider's single sign-on cannot sign them back in silently", async () => {
    const r = await rig();
    const person = await signInAs(r);
    const csrf = await csrfOf(r, person);
    const chain = await followFormPost(r, person, csrf, await formActionOfThePage(r, person));
    // What a browser does next: if the hand-off page was reached, it takes the provider's end-session address.
    if (chain.blocked === null) await fetch(new URL(handOffOf(chain.last.text).refresh as string), { redirect: "manual" });
    // Back, and a private page, with the old cookie: sent to the service's sign-in, which sends on to the provider.
    const back = await request(r.app).get(PLAIN_PAGE).set("Cookie", person.cookie);
    expect(String(back.headers["location"] ?? "")).toContain("/session/sign-in");
    const started = await request(r.app).get(new URL(back.headers["location"] as string, ORIGIN).pathname + new URL(back.headers["location"] as string, ORIGIN).search);
    const authorisation = String(started.headers["location"] ?? "");
    expect(authorisation).toContain("/protocol/openid-connect/auth");
    // The person's browser still holds the provider's single sign-on cookie for the session it had: with a live provider session that is a silent
    // sign-in (the same session comes back); once the provider has ended it, the person has to sign in as someone new, with a session of their own.
    const before = r.fake.sessions.size;
    r.fake.authorise(authorisation, { sessionId: person.sid });
    expect(r.fake.sessions.get(person.sid)?.ended, "the provider's session is ended: no silent sign-in on it").toBe(true);
    expect(r.fake.sessions.size, "a new login, not the old session again").toBe(before + 1);
  });

  it("SB4: the browser model is red on a chain it must block, and the form-action is 'self' on every page (nothing loosened)", async () => {
    expect(formActionAllows(["'self'"], new URL("https://provider.example/logout"))).toBe(false);
    expect(formActionAllows(["'self'"], new URL(`${ORIGIN}/session/sign-out/provider`))).toBe(true);
    expect(formActionAllows(["'self'", "https://provider.example"], new URL("https://provider.example/logout"))).toBe(true);
    expect(handOffOf('<meta http-equiv="refresh" content="0;url=https://p.example/l?a=1&amp;b=2"><a href="https://p.example/l?a=1&amp;b=2">go</a>')).toEqual({
      refresh: "https://p.example/l?a=1&b=2",
      link: "https://p.example/l?a=1&b=2",
    });
    const r = await rig();
    const person = await signInAs(r);
    for (const path of [PLAIN_PAGE, "/session/sign-out/provider", "/session/sign-in"]) {
      const answer = await request(r.app).get(path).set("Cookie", person.cookie);
      expect(directive(String(answer.headers["content-security-policy"] ?? ""), "form-action"), path).toEqual(["'self'"]);
    }
  });
});
