// 095 (D-324; the owner on p03, v9's errors.html › Signed out): the page a person lands on after they sign out is v9's: the heading
// "You've been signed out", one paragraph ("You have signed out. Anything you saved is kept."), and Sign in again as the main button;
// the service's name alone in the header (the signed-out frame), no Search and no places. The plain start page of someone who was
// never signed in stays the Welcome.
//
// What a mistake would do, and the case that catches it:
//  - Sign out landing on the Welcome ("Sign in to use this service")                             -> SO1
//  - the page said again on every later visit to the start (the mark not used once)               -> SO2
//  - someone who never signed in shown "You've been signed out"                                   -> SO3
//  - the page drawn with the whole frame (Search, places) or without the one main button          -> SO4
//  - the mark a person could read or keep: not HTTP-only, or carrying anything but "1"            -> SO5
import { afterEach, describe, expect, it } from "vitest";

import { YOU_SIGNED_OUT } from "../../server/views/signedOutWords.js";
import { request } from "../support/http.js";
import { rig, signInAs, stopRigs } from "../support/providerRig.js";
import { textOf } from "../support/studioWorld.js";

afterEach(stopRigs);

const MARK = "osprey_signed_out";

async function signedOut(): Promise<{ r: Awaited<ReturnType<typeof rig>>; out: Awaited<ReturnType<ReturnType<typeof request>["post"]>> }> {
  const r = await rig({ tree: "govuk" });
  const person = await signInAs(r);
  const account = await request(r.app).get("/account").set("Cookie", person.cookie);
  const csrf = /name="_csrf" value="([^"]+)"/.exec(account.text)?.[1];
  if (csrf === undefined) throw new Error("no anti-forgery token on the account page");
  const out = await request(r.app).post("/session/sign-out").set("Cookie", person.cookie).type("form").send(`_csrf=${csrf}`);
  return { r, out };
}

const markOf = (res: { headers: Record<string, unknown> }): string | undefined =>
  ((res.headers["set-cookie"] as string[] | undefined) ?? []).find((c) => c.startsWith(`${MARK}=`));

describe("the page after Sign out (095)", () => {
  it("SO1: after Sign out the start is v9's signed-out page, not the Welcome", async () => {
    const { r, out } = await signedOut();
    expect(out.status).toBe(303);
    const mark = markOf(out);
    expect(mark, "Sign out leaves its mark").toBeDefined();
    const page = await request(r.app).get("/").set("Cookie", (mark as string).split(";")[0] as string);
    expect(page.status).toBe(200);
    expect(page.text).toMatch(/<h1>You(&#39;|')ve been signed out<\/h1>/);
    expect(textOf(page.text)).toContain(YOU_SIGNED_OUT.message);
    expect(page.text).not.toContain("Sign in to use this service");
  });

  it("SO2: it is said once: the next visit to the start is the Welcome again", async () => {
    const { r, out } = await signedOut();
    const first = await request(r.app).get("/").set("Cookie", (markOf(out) as string).split(";")[0] as string);
    const cleared = markOf(first);
    expect(cleared, "the page clears the mark").toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/);
    const again = await request(r.app).get("/welcome");
    expect(textOf(again.text)).toContain("Sign in to use this service");
    expect(again.text).not.toMatch(/You(&#39;|')ve been signed out/);
  });

  it("SO3: someone who never signed in is shown the Welcome, as before", async () => {
    const r = await rig({ tree: "govuk" });
    const page = await request(r.app).get("/welcome");
    expect(textOf(page.text)).toContain("Sign in to use this service");
    expect(page.text).not.toMatch(/You(&#39;|')ve been signed out/);
  });

  it("SO4: the signed-out frame, and Sign in again is the page's one main button, a link to sign in", async () => {
    const { r, out } = await signedOut();
    const page = await request(r.app).get("/welcome").set("Cookie", (markOf(out) as string).split(";")[0] as string);
    expect(page.text).toContain(`<a class="govuk-button" href="/session/sign-in">${YOU_SIGNED_OUT.signIn}</a>`);
    expect(page.text.match(/govuk-button(?!--)/g)?.length).toBe(1);
    expect(page.text).not.toMatch(/app-search-ask|data-search-ask-row/);
    expect(page.text).not.toContain('action="/session/sign-out"');
  });

  it("SO5: the mark is HTTP-only, short-lived and carries nothing of the person", async () => {
    const { out } = await signedOut();
    const mark = markOf(out) as string;
    expect(mark).toMatch(new RegExp(`^${MARK}=1;`));
    expect(mark).toMatch(/HttpOnly/i);
    expect(mark).toMatch(/SameSite=Lax/i);
    expect(mark).toMatch(/Max-Age=\d{1,3}(;|$)/);
  });
});
